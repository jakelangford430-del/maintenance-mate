import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { TRADE_LABELS } from "../netlify/lib/trades.js";
import { JULIA_TRADE_IDS, JULIA_TRADE_TO_MM, coversServiceArea, phoneLast9 } from "../netlify/lib/julia-schema.js";
import { loadDirectoryCsv, loadDirectoryFile, loadDirectoryPayload } from "../netlify/lib/directory-loader.js";
import { linkDirectoryContractor, projectOrgImport, validateAgencyVerification } from "../netlify/lib/directory.js";
import { selectDispatch } from "../netlify/lib/dispatch.js";
import { createMemoryStore } from "../netlify/lib/memory-store.js";
import { createFileStore } from "../netlify/lib/file-store.js";
import { STORE_METHODS } from "../netlify/lib/open-store.js";
import { cloneSeed } from "../netlify/lib/seed.js";
import { createService } from "../netlify/lib/service.js";
import { handlePublic } from "../netlify/lib/public-http.js";
import { missingAccessPrompts } from "../netlify/lib/access-notes.js";

const root = new URL("../", import.meta.url);
const fixtureJson = new URL("../fixtures/julia-v1.2.0.sample.json", import.meta.url);
const fixtureCsv = new URL("../fixtures/julia-v1.2.0.sample.csv", import.meta.url);
const platinumCsv = new URL("../fixtures/platinum-tracker.sample.csv", import.meta.url);
const now = () => new Date("2026-12-12T00:00:00.000Z");

function read(url) {
  return readFileSync(url, "utf8");
}

function app(store = createMemoryStore()) {
  return createService({ store, secret: "test-secret", origin: "http://example.test", now });
}

const sample = loadDirectoryPayload(JSON.parse(read(fixtureJson)));
const place = { suburb: "Mandurah", postcode: "6210", region: "Mandurah" };

test("Julia trade ids map onto the shared trade list and area matching uses suburb, region, and postcode", () => {
  assert.equal(JULIA_TRADE_IDS.length, 35);
  for (const id of JULIA_TRADE_IDS) assert.ok(TRADE_LABELS.includes(JULIA_TRADE_TO_MM[id]), id);
  assert.equal(JULIA_TRADE_TO_MM.plumbing, "Plumbing & gas");
  assert.equal(JULIA_TRADE_TO_MM.appliance_repair, "Appliances");
  const street = { ...sample.records[0], base_suburb: null };
  assert.equal(coversServiceArea(street, { suburb: "Mandurah" }).via, "region");
  assert.equal(coversServiceArea(street, place).via, "postcode");
  assert.equal(coversServiceArea(street, { suburb: "Fremantle", postcode: "6160" }).matched, false);
  const compound = sample.records[3];
  assert.equal(coversServiceArea(compound, { suburb: "Pinjarra" }).via, "region");
  const south = sample.records[1];
  assert.equal(coversServiceArea(south, { suburb: "Perth", postcode: "6000", region: "Perth" }).matched, false);
  assert.equal(coversServiceArea(south, { suburb: "South Perth", postcode: "6151" }).matched, true);
  assert.equal(phoneLast9("+611300000000"), null);
  assert.equal(linkDirectoryContractor({ abn: "11111111111" }, sample.records), "MMC-a11ce0000001");
  assert.equal(linkDirectoryContractor({ phone: "+61400900002" }, sample.records), "MMC-a11ce0000002");
});

test("the v1.2.0 loader keeps verification status and does not open the dispatch gate", () => {
  assert.equal(sample.ok, true);
  assert.equal(sample.count, 4);
  assert.deepEqual(sample.byStatus, { verified: 1, partial: 1, unverified: 2 });
  for (const record of sample.records) {
    assert.equal(record.licence_verified, false);
    assert.equal(record.insurance_verified, false);
    assert.equal(record.schema_version, "1.2.0");
  }
  const csv = loadDirectoryCsv(read(fixtureCsv));
  assert.equal(csv.ok, true);
  assert.equal(csv.byStatus.verified, 1);
  assert.equal(csv.records.find((row) => row.contractor_id === "MMC-a11ce0000003").verification_status, "verified");
  const report = { trade: "Plumbing & gas", suburb: "Mandurah", postcode: "6210", region: "Mandurah", urgency: "urgent", office_id: "office_mandurah", agency_id: "agency_example" };
  const blocked = selectDispatch(report, sample.records.map((record) => ({
    id: record.contractor_id,
    name: record.business_name,
    trades: record.mm_trades,
    suburbs: record.service_suburbs,
    service_postcodes: record.service_postcodes,
    region: record.region,
    base_postcode: record.base_postcode,
    active: true,
    licence_verified: false,
    insurance_verified: false,
    handles_urgent: true,
    source: "directory",
    pool: "directory",
  })), { now: now() });
  assert.equal(blocked.matched, false);
  assert.match(blocked.reason, /never dispatched/);
});

test("loading the real Julia export, when the file is present, keeps every status and dispatches none", async () => {
  const file = process.env.JULIA_DIRECTORY_FILE || "/cursor/stores/bot/julia-directory/contractors.json";
  if (!existsSync(file)) return;
  const loaded = await loadDirectoryFile(file);
  assert.equal(loaded.ok, true);
  assert.equal(loaded.count, 3002);
  assert.equal(loaded.byStatus.verified + loaded.byStatus.partial + loaded.byStatus.unverified, 3002);
  assert.equal(loaded.records.some((row) => row.licence_verified && row.insurance_verified), false);
  assert.equal(loaded.records.every((row) => row.mm_trades.every((label) => TRADE_LABELS.includes(label))), true);
});

test("agency verification unlocks only that agency and is written into the job pack", async () => {
  const denied = validateAgencyVerification({ agency_licence_checked: true, agency_insurance_sighted: false, agency_verification_note: "licence only" });
  assert.equal(denied.ok, false);
  assert.match(denied.error, /Licence checked and Insurance sighted/);
  const seed = cloneSeed();
  seed.suppliers = [];
  const store = createMemoryStore(seed);
  await store.upsertDirectoryContractors(sample.records);
  const service = app(store);
  const hidden = await service.submit({ property: "example-mandurah-oak", urgency: "urgent", description: "Kitchen tap is leaking" });
  assert.equal(hidden.dispatch, null);
  const early = await service.directory.verifyContractor({
    orgId: "agency_example",
    contractorId: "MMC-a11ce0000001",
    actorName: "Example Manager",
    input: { agency_licence_checked: true, agency_insurance_sighted: false },
  });
  assert.equal(early.ok, false);
  const verified = await service.directory.verifyContractor({
    orgId: "agency_example",
    contractorId: "MMC-a11ce0000001",
    actorName: "Example Manager",
    input: { agency_licence_checked: true, agency_insurance_sighted: true, agency_verification_note: "Sighted the card." },
  });
  assert.equal(verified.ok, true);
  const directoryRow = await store.getDirectoryContractor("MMC-a11ce0000001");
  assert.equal(directoryRow.licence_verified, false);
  assert.equal(directoryRow.verification_status, "unverified");
  const created = await service.submit({ property: "example-mandurah-oak", urgency: "urgent", description: "Kitchen tap is leaking" });
  assert.equal(created.dispatch.tier, 1);
  assert.equal(created.dispatch.supplier.name, "Example Street Address Plumbing");
  const snap = created.dispatch.compliance_snapshot;
  assert.equal(snap.verification_label, "Agency-verified");
  assert.equal(snap.agency_id, "agency_example");
  assert.equal(snap.agency_verified_by, "Example Manager");
  assert.equal(snap.agency_licence_checked, true);
  assert.equal(snap.agency_insurance_sighted, true);
  assert.equal(snap.agency_verification_note, "Sighted the card.");
  const pack = await service.jobPack(created.report.wo, { role: "pm", officeId: "office_mandurah" });
  assert.match(pack.summary, /Agency-verified for agency_example by Example Manager/);
  assert.match(pack.summary, /Licence checked: yes/);
  assert.match(pack.summary, /Insurance sighted: yes/);
  assert.match(pack.summary, /Sighted the card/);
  const other = selectDispatch(
    { trade: "Plumbing & gas", suburb: "Mandurah", postcode: "6210", region: "Mandurah", urgency: "urgent", agency_id: "agency_coast", office_id: "office_coast" },
    await service.directory.candidatesFor("agency_coast"),
    { now: now() },
  );
  assert.equal(other.matched, false);
  const coastView = await service.directory.directoryFor("agency_coast");
  const card = coastView.contractors.find((row) => row.id === "MMC-a11ce0000001");
  assert.equal(card.agency_verified, false);
  assert.equal(card.agency_verification_note, null);
  assert.equal(card.badges.some((badge) => badge.label === "Unverified"), true);
});

test("a loaded directory does not steal a platform-verified office tradie", async () => {
  const store = createMemoryStore();
  await store.upsertDirectoryContractors(sample.records);
  const created = await app(store).submit({ property: "example-mandurah-oak", urgency: "urgent", description: "Kitchen tap is leaking" });
  assert.equal(created.dispatch.supplier.name, "Example Peel Plumbing");
  assert.equal(created.dispatch.compliance_snapshot.verification_label, "Platform-verified");
});

test("self-registration stays pending, skips auto-dispatch, and notifies only overlapping agencies", async () => {
  const service = app(createMemoryStore(Object.assign(cloneSeed(), { suppliers: [] })));
  const registered = await service.directory.registerContractor({
    business_name: "Example Self Registered Plumbing",
    contact_name: "Example Tradie",
    phone: "0400 900 201",
    email: "self.plumb@example-tradie.test",
    trades: ["Plumbing & gas", "Appliances"],
    suburbs: ["Mandurah", "Halls Head"],
    after_hours: true,
    licence_type: "plumbing_contractor",
    licence_number: "EXAMPLE-SELF-1",
    licence_expiry: "2027-12-31",
    insurance_provider: "Example Mutual",
    insurance_policy: "EX-SELF-1",
    insurance_expiry: "2027-06-30",
  });
  assert.equal(registered.ok, true);
  assert.equal(registered.contractor.badges.some((badge) => badge.label === "self-registered, pending verification"), true);
  assert.equal(registered.contractor.dispatch_unlocked, false);
  assert.deepEqual(registered.notified_agencies, ["agency_example"]);
  const home = await service.directory.notificationsFor("agency_example");
  assert.equal(home[0].title, "New contractor available in your area");
  assert.deepEqual(home[0].matched_suburbs, ["Mandurah", "Halls Head"]);
  assert.equal(home[0].licence_number, "EXAMPLE-SELF-1");
  assert.equal(home[0].insurance_provider, "Example Mutual");
  assert.equal((await service.directory.notificationsFor("agency_coast")).length, 0);
  const missed = await service.submit({ property: "example-mandurah-oak", urgency: "urgent", description: "Kitchen tap is leaking" });
  assert.equal(missed.dispatch, null);
  const fremantle = await service.directory.registerContractor({
    business_name: "Example Self Registered Glass",
    contact_name: "Example Glazier",
    phone: "0400 900 202",
    email: "self.glass@example-tradie.test",
    trades: ["Glass & windows"],
    suburbs: ["Fremantle"],
    after_hours: false,
    licence_type: "glazing",
    licence_number: "EXAMPLE-SELF-2",
    licence_expiry: "2027-01-01",
    insurer: "Example Mutual",
    policy_number: "EX-SELF-2",
    insurance_expiry: "2027-01-01",
  });
  assert.deepEqual(fremantle.notified_agencies, ["agency_coast"]);
  const added = await service.directory.addSuburbs(fremantle.contractor.id, ["South Fremantle", "Fremantle"]);
  const blocked = await handlePublic(new Request("http://example.test/api/register/suburbs", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ contractor_id: fremantle.contractor.id, suburbs: ["Perth"] }),
  }), { service, origin: "http://example.test" });
  assert.equal(blocked.status, 403);
  assert.equal(added.ok, true);
  assert.deepEqual(added.suburbs, ["Fremantle", "South Fremantle"]);
});

test("day-one import accepts Julia and Platinum headers and keeps preferred separate from usage", async () => {
  const store = createMemoryStore();
  await store.upsertDirectoryContractors(sample.records);
  const service = app(store);
  const julia = await service.directory.importPreview(read(fixtureCsv));
  assert.equal(julia.format, "julia_v1.2.0");
  assert.equal(julia.suggested.business_name, "business_name");
  const platinum = await service.directory.importPreview(read(platinumCsv));
  assert.equal(platinum.format, "platinum");
  assert.equal(platinum.suggested.is_preferred, "panel_status");
  assert.equal(platinum.row_count, 2);
  const imported = await service.directory.importCommit({ text: read(platinumCsv), orgId: "agency_example" });
  assert.equal(imported.accepted, 2);
  assert.equal(imported.rejected.length, 0);
  const plumbing = imported.contractors.find((row) => row.business_name === "Example Sheet Plumbing");
  const electrical = imported.contractors.find((row) => row.business_name === "Example Sheet Electrical");
  assert.equal(plumbing.is_preferred, true);
  assert.equal(plumbing.usage_confirmed, false);
  assert.equal(plumbing.agency_verified, false);
  assert.equal(plumbing.directory_contractor_id, "MMC-a11ce0000001");
  assert.equal(electrical.is_preferred, false);
  assert.equal(electrical.usage_confirmed, false);
  const blocked = selectDispatch(
    { trade: "Plumbing & gas", suburb: "Mandurah", postcode: "6210", region: "Mandurah", urgency: "routine", agency_id: "agency_example", office_id: "office_mandurah" },
    [projectOrgImport(plumbing)],
    { now: now() },
  );
  assert.equal(blocked.matched, false);
  const preferredOnly = await service.directory.setSupplierFlags({ orgId: "agency_example", id: plumbing.id, input: { is_preferred: false } });
  assert.equal(preferredOnly.contractor.is_preferred, false);
  assert.equal(preferredOnly.contractor.usage_confirmed, false);
  const missing = await service.directory.setSupplierFlags({ orgId: "agency_example", id: plumbing.id, input: { usage_confirmed: true, is_preferred: true } });
  assert.equal(missing.ok, false);
  const confirmed = await service.directory.setSupplierFlags({
    orgId: "agency_example",
    id: plumbing.id,
    input: { is_preferred: true, usage_confirmed: true, usage_confirmed_by: "Example Manager", usage_confirmed_at: "2026-12-12", confirmed_job_ref: "MM-EXAMPLE-9" },
  });
  assert.equal(confirmed.contractor.is_preferred, true);
  assert.equal(confirmed.contractor.usage_confirmed, true);
  assert.equal(confirmed.contractor.usage_confirmed_by, "Example Manager");
  assert.equal(confirmed.contractor.confirmed_job_ref, "MM-EXAMPLE-9");
  const one = await service.directory.importCommit({
    orgId: "agency_coast",
    row: { business_name: "Example Form Glass", phone: "0400 900 303", email: "form.glass@example-tradie.test", trade: "Glazier", suburbs: "Fremantle", is_preferred: "preferred" },
  });
  assert.equal(one.accepted, 1);
  assert.equal(one.contractors[0].usage_confirmed, false);
  assert.equal(one.contractors[0].is_preferred, true);
  assert.equal((await store.listOrgContractors("agency_example")).some((row) => row.id === one.contractors[0].id), false);
});

test("office emergency screen and the shared store adapter", async () => {
  const service = app();
  const page = await handlePublic(new Request("http://example.test/office"), { service, origin: "http://example.test", allowDemoOffice: true });
  const html = await page.text();
  assert.match(html, /data-view="office"/);
  assert.match(read(new URL("../../app/assets/desk.js", import.meta.url)), /After-hours emergency phone/);
  assert.match(read(new URL("../../app/assets/desk.js", import.meta.url)), /at least one emergency contact/);
  assert.match(read(new URL("../../app/assets/desk.js", import.meta.url)), /Verify this contractor/);
  assert.match(read(new URL("../../app/assets/desk.js", import.meta.url)), /New contractor available in your area/);
  assert.match(read(new URL("../../app/assets/desk.js", import.meta.url)), /Copy for PropertyMe/);
  assert.match(read(new URL("../../app/assets/desk.js", import.meta.url)), /Licence checked/);
  assert.match(read(new URL("../../app/assets/desk.js", import.meta.url)), /Insurance sighted/);
  const empty = await handlePublic(new Request("http://example.test/api/office-emergency", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ office_id: "office_mandurah", emergency_contacts: [], after_hours_emergency_phone: { enabled: true, phone: "" } }),
  }), { service, origin: "http://example.test", allowDemoOffice: true });
  assert.equal(empty.status, 400);
  assert.match((await empty.json()).error, /at least one emergency contact|after-hours phone/i);
  const prompts = missingAccessPrompts("");
  assert.deepEqual(prompts.map((item) => item.label), ["Gate code", "Pets", "Entry instructions", "Parking"]);
  const desk = await handlePublic(new Request("http://example.test/desk"), { service, origin: "http://example.test", allowDemoOffice: true });
  assert.match(await desk.text(), /data-view="desk"/);
  const register = await handlePublic(new Request("http://example.test/register"), { service, origin: "http://example.test" });
  assert.match(await register.text(), /data-view="register"/);
  const memory = createMemoryStore();
  for (const name of STORE_METHODS) assert.equal(typeof memory[name], "function", name);
  const dir = mkdtempSync(join(tmpdir(), "mm-store-"));
  const fileStore = createFileStore(join(dir, "state.json"));
  await fileStore.upsertDirectoryContractors(sample.records);
  const reopened = createFileStore(join(dir, "state.json"));
  assert.equal((await reopened.listDirectory()).length, 4);
  const migration = read(new URL("../netlify/database/migrations/20261212130000_slice2_directory.sql", import.meta.url));
  for (const column of ["agency_verified", "agency_verified_by", "agency_verified_at", "agency_verification_note", "agency_licence_checked", "agency_insurance_sighted", "is_preferred", "usage_confirmed"]) {
    assert.match(migration, new RegExp(column));
  }
  assert.match(migration, /mm_directory_contractors/);
  assert.match(migration, /mm_organisation_contractors/);
  assert.match(migration, /mm_area_notifications/);
  assert.match(read(new URL("../netlify/lib/open-store.js", import.meta.url)), /DATABASE_URL/);
  assert.match(read(new URL("../netlify/lib/postgres-store.js", import.meta.url)), /agency_licence_checked/);
  const bundled = read(fixtureJson) + read(fixtureCsv) + read(platinumCsv);
  assert.equal(bundled.includes("@example-tradie.test"), true);
  assert.equal(/@[a-z0-9.-]+\.(?!test\b)[a-z]{2,}/i.test(bundled), false);
});
