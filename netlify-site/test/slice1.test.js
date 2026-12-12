import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { TRADE_LABELS, canonicalTrade, classifyTrade } from "../netlify/lib/trades.js";
import { isPublicFlagOn } from "../netlify/lib/flags.js";
import { photoError, validatePhotoList } from "../netlify/lib/photos.js";
import { guardApi, isPortalAdmin, legacyPageGate } from "../netlify/lib/access.js";
import { canDownloadJobPack, jobVisibleToPm } from "../netlify/lib/scope.js";
import { defaultMaxQuotes, isVerified, selectDispatch } from "../netlify/lib/dispatch.js";
import { validateEmergencySetup } from "../netlify/lib/emergency.js";
import { PLATFORM_RETENTION_YEARS, retentionPolicy } from "../netlify/lib/retention.js";
import { propertyMeSummary } from "../netlify/lib/propertyme.js";
import { createMemoryStore } from "../netlify/lib/memory-store.js";
import { createService } from "../netlify/lib/service.js";
import { handlePublic } from "../netlify/lib/public-http.js";
import { unzipStore } from "../netlify/lib/zip.js";
import { qrSvg } from "../netlify/lib/qr.js";
import { SUPPLIERS } from "../netlify/lib/seed.js";

const root = new URL("../../", import.meta.url);

function read(path) {
  return readFileSync(new URL(path, root), "utf8");
}

function service() {
  return createService({
    store: createMemoryStore(),
    secret: "test-secret",
    origin: "http://example.test",
    now: () => new Date("2026-12-12T00:00:00.000Z"),
  });
}

const photo = { name: "leak.jpg", type: "image/jpeg", size: 4, bytes: new Uint8Array([1, 2, 3, 4]) };
const voice = { name: "note.webm", type: "audio/webm", size: 3, bytes: new Uint8Array([9, 9, 9]), transcript: "The tap is dripping" };

test("public flags accept 1, true, and on", () => {
  for (const value of ["1", "true", "TRUE", "on", "On", "yes"]) assert.equal(isPublicFlagOn(value), true);
  for (const value of ["", "0", "off", "false", "no"]) assert.equal(isPublicFlagOn(value), false);
  const auth = read("netlify-site/netlify/edge-functions/auth.js");
  assert.match(auth, /isPublicFlagOn\(env\("PORTAL_PUBLIC_REQUEST"\)\)/);
  assert.match(auth, /isPublicFlagOn\(env\("PORTAL_PUBLIC_JOIN"\)\)/);
  assert.match(read(".env.example"), /1, true, or on/);
});

test("PM API gate runs for /api and does not use the old unreachable check", () => {
  assert.equal(legacyPageGate("/api/archive"), false);
  assert.equal(legacyPageGate("/api/email-log"), false);
  assert.equal(guardApi({ pathname: "/api/archive", role: "pm" }).ok, true);
  assert.equal(guardApi({ pathname: "/api/join-review", role: "pm" }).status, 403);
  assert.equal(guardApi({ pathname: "/api/secret-export", role: "pm" }).status, 403);
  assert.equal(guardApi({ pathname: "/api/archive", role: "anon" }).status, 401);
  const auth = read("netlify-site/netlify/edge-functions/auth.js");
  assert.match(auth, /guardApi\(\{ pathname: url\.pathname, role: "pm" \}\)/);
  assert.doesNotMatch(auth, /p\.startsWith\("\/api\/"\)\) return json\(\{ error: "admin only" \}/);
  assert.match(auth, /pmScope\(user\)/);
  assert.equal(jobVisibleToPm({ pm: "Sample Manager", office: "Perth" }, "Sample Manager", "Perth"), true);
  assert.equal(jobVisibleToPm({ pm: "Other", office: "Perth" }, "Sample Manager", "Perth"), false);
});

test("rejected photos are an error and the old request form does not skip them", () => {
  const bad = validatePhotoList([{ name: "notes.pdf", type: "application/pdf", size: 20 }], { maxCount: 3 });
  assert.equal(bad.ok, false);
  assert.match(photoError(bad), /isn’t a photo/);
  const big = validatePhotoList([{ name: "huge.jpg", type: "image/jpeg", size: 7 * 1024 * 1024 }]);
  assert.match(photoError(big), /6 MB/);
  const jobs = read("netlify-site/netlify/lib/jobs_api.js");
  assert.match(jobs, /validatePhotoList/);
  assert.doesNotMatch(jobs, /if \(!IMG\[type\] \|\| p\.size > MAXB\) continue/);
});

test("one canonical trade list maps the old join-form labels", () => {
  const legacy = ["Air conditioning", "Handyman & carpentry", "Glass & glazing", "Gardening & lawns", "Tree services", "Cleaning", "Carpet cleaning", "Garage doors", "Building & renovation", "Pools", "Pressure cleaning", "Flooring", "Blinds & curtains"];
  for (const label of legacy) assert.ok(canonicalTrade(label), label);
  assert.equal(canonicalTrade("Air conditioning"), canonicalTrade("Air-con & heating"));
  assert.equal(canonicalTrade("Glass & glazing"), "Glass & windows");
  assert.equal(classifyTrade("the kitchen tap is leaking").trade, "Plumbing & gas");
  assert.ok(TRADE_LABELS.includes("Pools"));
  const portal = read("app/assets/portal.js");
  assert.equal(portal.match(/pm\(\)\{/g).length, 1);
  assert.doesNotMatch(portal, /Good evening/);
  assert.match(portal, /classifyTrade/);
  assert.match(read("netlify-site/netlify/lib/suppliers_api.js"), /canonicalTrade/);
  assert.match(read("netlify-site/netlify/lib/jobs_api.js"), /canonicalTrade/);
});

test("tier 1 preferred usage-confirmed beats the network, and a spreadsheet row never wins", () => {
  const report = { trade: "Plumbing & gas", suburb: "Mandurah", urgency: "urgent", office_id: "office_mandurah", agency_id: "agency_example" };
  const picked = selectDispatch(report, SUPPLIERS, { now: new Date("2026-12-12T00:00:00Z") });
  assert.equal(picked.tier, 1);
  assert.equal(picked.supplier.name, "Example Peel Plumbing");
  assert.equal(picked.supplier.name.includes("Spreadsheet"), false);
  const withoutOffice = SUPPLIERS.filter((row) => row.office_id !== "office_mandurah");
  const fallback = selectDispatch(report, withoutOffice, { now: new Date("2026-12-12T00:00:00Z") });
  assert.equal(fallback.tier, 2);
  assert.equal(fallback.supplier.name, "Example Network Plumbing");
  const onlySheet = SUPPLIERS.filter((row) => row.source === "import");
  const blocked = selectDispatch(report, onlySheet, { now: new Date("2026-12-12T00:00:00Z") });
  assert.equal(blocked.matched, false);
  const lapsed = SUPPLIERS.find((row) => row.id === "sup_lapsed_plumbing");
  assert.equal(isVerified({ ...lapsed, licence_verified: true }, new Date("2026-12-12T00:00:00Z")), false);
  const urgentLapsed = selectDispatch({ ...report, urgency: "emergency" }, [{ ...lapsed, licence_verified: true }], { now: new Date("2026-12-12T00:00:00Z") });
  assert.equal(urgentLapsed.matched, false);
  assert.ok(urgentLapsed.failed.includes("licence"));
});

test("intake dispatches, keeps access notes, and ignores a body address", async () => {
  const app = service();
  const rejected = await app.submit({
    property: "example-mandurah-oak",
    urgency: "routine",
    description: "Tap",
    photos: [{ name: "notes.pdf", type: "application/pdf", size: 10, bytes: new Uint8Array([1]) }],
  });
  assert.equal(rejected.ok, false);
  assert.match(rejected.error, /isn’t a photo/);
  const result = await app.submit({
    property: "example-mandurah-oak",
    urgency: "urgent",
    description: "Kitchen tap is leaking",
    access_notes: "Side gate code 1234. Dog in the yard.",
    address: "99 Somewhere Else",
    agency_id: "agency_other",
    photos: [photo],
    voice,
    tenant_name: "Example Tenant",
    tenant_contact: "0400 555 010",
  });
  assert.equal(result.ok, true);
  assert.equal(result.report.wo, "MM-1001");
  assert.equal(result.report.address, "12 Example Oak Street, Mandurah WA 6210");
  assert.equal(result.report.trade, "Plumbing & gas");
  assert.equal(result.dispatch.tier, 1);
  assert.equal(result.dispatch.supplier.name, "Example Peel Plumbing");
  assert.equal(result.dispatch.notification.sent, false);
  assert.match(result.dispatch.notification.respondUrl, /\/respond\?token=/);
  assert.match(result.notices[0].body, /MM-1001/);
  assert.equal(result.notices[0].sent, false);
  const tradie = await app.getTradieJob(result.dispatch.respond_token);
  assert.equal(tradie.job.access_notes, "Side gate code 1234. Dog in the yard.");
  assert.equal(tradie.job.suburb, "Mandurah");
  assert.equal(JSON.stringify(tradie.job).includes("0400 555 010"), false);
  assert.equal(JSON.stringify(tradie.job).includes("Example Tenant"), false);
  const accepted = await app.respond(result.dispatch.respond_token, {
    action: "accept",
    quoted_price: "180.50",
    response_note: "Thursday",
    availability: "Thursday morning",
  });
  assert.equal(accepted.report.status, "accepted");
  assert.equal(accepted.report.quoted_price, 180.5);
  assert.match(accepted.notice.body, /Example Peel Plumbing has accepted your job MM-1001/);
  assert.equal(accepted.notice.sent, false);
  const job = await app.getJob(result.report.token);
  assert.equal(job.report.quoted_price, 180.5);
  assert.equal(job.report.token, undefined);
  assert.ok(job.events.some((event) => event.kind === "tenant_notice" && /accepted/i.test(event.summary)));
  assert.equal(JSON.stringify(job).includes("respond_token"), false);
  assert.equal(JSON.stringify(job).includes("afterhours.mandurah@"), false);
  const byWorkOrder = await app.getJob(result.report.wo);
  assert.equal(byWorkOrder.ok, false);
  assert.equal(byWorkOrder.status, 404);
  assert.match(job.propertyMeSummary, /MM-1001/);
  assert.match(job.propertyMeSummary, /Side gate code 1234/);
  assert.match(job.propertyMeSummary, /\$180\.50 AUD/);
  assert.match(job.propertyMeSummary, /Nothing is sent automatically/);
  assert.match(propertyMeSummary(job.report), /Paste this into PropertyMe/);
});

test("decline falls forward and the fourth offer is only a soft warning", async () => {
  const app = service();
  const created = await app.submit({ property: "example-mandurah-oak", urgency: "urgent", description: "Burst pipe in the kitchen" });
  assert.equal(created.dispatch.supplier.name, "Example Peel Plumbing");
  const names = [created.dispatch.supplier.name];
  let token = created.dispatch.respond_token;
  let cap = null;
  for (let i = 0; i < 3; i++) {
    const next = await app.respond(token, { action: "decline", decline_reason: "Away" });
    assert.equal(next.dispatch.notification.sent, false);
    names.push(next.dispatch.supplier.name);
    token = next.dispatch.respond_token;
    cap = next.quoteCap;
  }
  assert.deepEqual(names, [
    "Example Peel Plumbing",
    "Example Dawesville Plumbing",
    "Example Network Plumbing",
    "Example Network Plumbing Two",
  ]);
  assert.equal(names.includes("Example Spreadsheet Drains"), false);
  assert.equal(cap.defaultMaxQuotes, defaultMaxQuotes);
  assert.equal(cap.softCapReached, true);
  assert.equal(cap.blocked, false);
  assert.ok(cap.warning);
});

test("P1 alerts office contacts and still dispatches when contacts are missing", async () => {
  const ready = service();
  const mandurah = await ready.submit({ property: "example-mandurah-oak", urgency: "emergency", description: "Water is coming through the ceiling" });
  assert.equal(mandurah.report.p1, true);
  assert.ok(mandurah.dispatch.supplier.name);
  assert.equal(mandurah.emergency.missing_emergency_contacts, false);
  assert.equal(mandurah.emergency.after_hours_phone, "08 9555 0190");
  assert.equal(mandurah.emergency.alerts.length, 2);
  assert.equal(mandurah.emergency.alerts.every((alert) => alert.sent === false), true);
  const sms = mandurah.emergency.alerts.find((alert) => alert.channel === "sms");
  assert.match(sms.body, new RegExp(mandurah.report.wo));
  assert.match(sms.body, /12 Example Oak Street/);
  assert.match(sms.body, /Plumbing & gas/);
  assert.match(sms.body, /emergency/);
  assert.match(sms.body, /08 9555 0190/);
  const job = await ready.getJob(mandurah.report.token);
  assert.equal(job.emergency.after_hours_phone, "08 9555 0190");
  const quiet = await ready.submit({ property: "example-mandurah-oak", urgency: "routine", description: "Garden tidy" });
  assert.equal(quiet.emergency, null);
  const missing = await ready.submit({ property: "example-bunbury-bay", urgency: "emergency", description: "Gas smell in the kitchen" });
  assert.equal(missing.emergency.missing_emergency_contacts, true);
  assert.equal(missing.dispatch.tier, 2);
  assert.equal(missing.emergency.alerts.length, 0);
  const setup = validateEmergencySetup({ emergency_contacts: [], after_hours_emergency_phone: { enabled: false, phone: "" } });
  assert.equal(setup.ok, false);
  const saved = await ready.saveOfficeEmergency("office_bunbury", {
    emergency_contacts: [{ name: "Example Bunbury Lead", role: "Principal", phone: "0400 111 003", email: "bunbury@example-property.test" }],
    after_hours_emergency_phone: { enabled: true, phone: "08 9791 0190" },
  });
  assert.equal(saved.ok, true);
});

test("job pack is office scoped and keeps the compliance snapshot plus the 7-year note", async () => {
  const store = createMemoryStore();
  const app = createService({ store, secret: "test-secret", origin: "http://example.test", now: () => new Date("2026-12-12T00:00:00.000Z") });
  const created = await app.submit({
    property: "example-mandurah-oak",
    urgency: "urgent",
    description: "Kitchen tap is leaking",
    access_notes: "Dog in the yard",
    photos: [photo],
    voice,
  });
  await store.updateSupplier("sup_peel_plumbing", { licence_number: "CHANGED-AFTER" });
  const pack = await app.jobPack(created.report.wo, { role: "pm", officeId: "office_mandurah" });
  assert.equal(pack.ok, true);
  assert.equal(pack.manifest.retention.retention_years, PLATFORM_RETENTION_YEARS);
  assert.equal(pack.manifest.retention.auto_purge, false);
  assert.match(pack.summary, /7 years/);
  assert.match(pack.summary, /not a platform guarantee/);
  assert.match(pack.summary, /EXAMPLE-PL-1001/);
  assert.equal(pack.summary.includes("CHANGED-AFTER"), false);
  const files = unzipStore(pack.zip);
  const summary = new TextDecoder().decode(files.find((file) => file.name === "summary.txt").bytes);
  assert.match(summary, /Dog in the yard/);
  assert.deepEqual(files.find((file) => file.name === "photos/leak.jpg").bytes, photo.bytes);
  assert.deepEqual(files.find((file) => file.name === "voice/note.webm").bytes, voice.bytes);
  const otherOffice = await app.jobPack(created.report.wo, { role: "pm", officeId: "office_perth" });
  assert.equal(otherOffice.status, 404);
  const anon = await app.jobPack(created.report.wo, null);
  assert.equal(anon.status, 401);
  assert.equal(canDownloadJobPack({ role: "admin" }, { office_id: "office_mandurah" }), true);
  assert.equal(canDownloadJobPack({ role: "staff" }, { office_id: "office_mandurah" }), true);
  const photoKey = created.report.photo_count ? (await store.getReport(created.report.wo)).photos[0].key : null;
  assert.equal(await app.fileForToken(photoKey, created.report.wo), null);
  assert.equal(await app.fileForToken(photoKey, created.report.token), null);
  const tradieFile = await app.fileForToken(photoKey, created.dispatch.respond_token);
  assert.deepEqual(tradieFile.bytes, photo.bytes);
  const otherOfficeDispatch = await app.dispatchHeld(created.report.wo, { actor: { role: "pm", officeId: "office_perth" } });
  assert.equal(otherOfficeDispatch.status, 404);
  assert.equal(isPortalAdmin("staff@example.test", ""), false);
  assert.equal(isPortalAdmin("staff@example.test", "staff@example.test"), true);
  assert.equal(isPortalAdmin("pin", ""), true);
  const policy = retentionPolicy({ retention_years: 5 });
  assert.equal(policy.auto_purge, false);
  assert.equal(policy.agency_copy_recommended_years, 7);
  assert.equal(read("netlify-site/netlify/lib/service.js").includes("DELETE FROM"), false);
});

test("public HTTP intake and QR helper", async () => {
  const app = service();
  const created = await handlePublic(new Request("http://example.test/api/intake", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ property: "example-perth-river", urgency: "routine", description: "Paint scuff in the hall" }),
  }), { service: app, origin: "http://example.test" });
  assert.equal(created.status, 201);
  const body = await created.json();
  assert.equal(body.report.office_id, "office_perth");
  assert.equal(body.report.triage, "P4");
  assert.equal(JSON.stringify(body).includes("respond_token"), false);
  assert.equal(body.urls.respond, undefined);
  const byWorkOrder = await handlePublic(new Request(`http://example.test/api/job?token=${body.report.wo}`), { service: app, origin: "http://example.test" });
  assert.equal(byWorkOrder.status, 404);
  const page = await handlePublic(new Request("http://example.test/p/example-mandurah-oak"), { service: app, origin: "http://example.test" });
  assert.match(await page.text(), /data-view="intake"/);
  const qr = await handlePublic(new Request("http://example.test/api/intake/qr?property=example-mandurah-oak"), { service: app, origin: "http://example.test" });
  const qrBody = await qr.json();
  assert.match(qrBody.url, /\/p\/example-mandurah-oak/);
  assert.match(qrBody.svg, /<svg/);
  assert.match(qrSvg("http://example.test/p/example-mandurah-oak"), /<rect/);
  const status = read("app/assets/intake.js");
  assert.match(status, /Copy summary for PropertyMe/);
  assert.match(status, /7 years/);
  assert.match(read("netlify-site/netlify/lib/pages.js"), /7 years/);
});
