import { clientIp, rateLimit } from "./rate-limit.js";
import { TRADE_LABELS } from "./trades.js";
import { composeAccessNotes, missingAccessPrompts } from "./access-notes.js";
import { deskDocument } from "./pages.js";

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "private, no-store" },
  });
}

function html(body, status = 200) {
  return new Response(body, {
    status,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "private, no-store", "x-robots-tag": "noindex" },
  });
}

const PAGES = new Set(["/desk", "/directory", "/import", "/office"]);

async function agencyGuard(actor, service, requested) {
  if (!actor) return { ok: false, status: 401, error: "Sign in to continue." };
  let orgId = actor.agencyId || null;
  if (!orgId && actor.officeId) {
    const office = await service.officeConfig(actor.officeId);
    orgId = office?.agency_id || null;
  }
  if (actor.role === "admin" || actor.role === "staff") return { ok: true, orgId: requested || orgId || "agency_example" };
  if (actor.role === "pm" && orgId && (!requested || requested === orgId)) return { ok: true, orgId };
  return { ok: false, status: 403, error: "That agency is outside your office." };
}

async function readJson(request) {
  const data = await request.json().catch(() => null);
  return data && typeof data === "object" ? data : null;
}

async function filePart(entry) {
  if (!entry || typeof entry === "string" || !entry.size) return null;
  return { name: entry.name, type: entry.type, size: entry.size, bytes: new Uint8Array(await entry.arrayBuffer()) };
}

export function demoStaff(request, { fallback = false } = {}) {
  const cookie = request.headers.get("cookie") || "";
  const match = cookie.match(/(?:^|;\s*)mm_demo_office=([^;]+)/);
  const officeId = match ? decodeURIComponent(match[1]) : fallback ? "office_mandurah" : "";
  if (!officeId.startsWith("office_")) return null;
  return { role: "pm", name: "Example Manager", officeId, agencyId: officeId.startsWith("office_") ? "agency_example" : null };
}

export async function handleSlice2(request, { service, actor, allowDemo = false, ip = null }) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const staff = actor || (allowDemo ? demoStaff(request, { fallback: true }) : null);

  if (path === "/register" && request.method === "GET") return html(deskDocument("register"));
  if (allowDemo && PAGES.has(path) && request.method === "GET") return html(deskDocument(path.slice(1)));
  if (staff && PAGES.has(path) && request.method === "GET") return html(deskDocument(path.slice(1)));

  if (path === "/api/register" && request.method === "POST") {
    const hit = rateLimit({ key: `register:${clientIp(request, ip)}`, limit: 5, windowMs: 60 * 60 * 1000 });
    if (!hit.ok) return json({ error: "Too many registrations. Try again in an hour." }, 429);
    const type = request.headers.get("content-type") || "";
    let body = null;
    if (type.includes("application/json")) body = await readJson(request);
    else {
      const form = await request.formData().catch(() => null);
      if (!form) return json({ error: "Send the registration as a form or JSON." }, 400);
      const document = await filePart(form.get("document"));
      body = {
        business_name: form.get("business_name"),
        contact_name: form.get("contact_name"),
        phone: form.get("phone"),
        email: form.get("email"),
        abn: form.get("abn"),
        trades: form.getAll("trades"),
        trade_primary: form.get("trade_primary"),
        suburbs: form.getAll("suburbs").length ? form.getAll("suburbs") : form.get("suburbs"),
        after_hours: form.get("after_hours") === "yes" || form.get("after_hours") === "true",
        licence_type: form.get("licence_type"),
        licence_number: form.get("licence_number"),
        licence_expiry: form.get("licence_expiry"),
        insurance_provider: form.get("insurance_provider"),
        insurance_policy: form.get("insurance_policy"),
        insurance_expiry: form.get("insurance_expiry"),
        company_url: form.get("company_url"),
        document,
      };
    }
    if (!body) return json({ error: "Send the registration as a form or JSON." }, 400);
    const result = await service.directory.registerContractor(body);
    if (!result.ok) return json({ error: result.error }, result.status || 400);
    const suburb_token = result.contractor?.id ? await service.issueSuburbToken(result.contractor.id) : null;
    return json({ ...result, suburb_token }, result.honeypot ? 200 : 201);
  }

  if (path === "/api/register/suburbs" && request.method === "POST") {
    const body = await readJson(request);
    const contractorId = await service.contractorFromSuburbToken(body?.suburb_token);
    if (!contractorId) return json({ error: "That registration link has expired. Register again." }, 403);
    const result = await service.directory.addSuburbs(contractorId, body.suburbs || []);
    return json(result.ok ? result : { error: result.error }, result.ok ? 200 : result.status);
  }

  if (path === "/api/trades" && request.method === "GET") return json({ trades: TRADE_LABELS });

  if (!staff && path.startsWith("/api/") && ["/api/directory", "/api/directory/verify", "/api/notifications", "/api/import/preview", "/api/import/commit", "/api/usage", "/api/concierge", "/api/concierge/dispatch"].includes(path)) {
    return json({ error: "Sign in to continue." }, 401);
  }
  if (!staff) return null;

  if (path === "/api/directory" && request.method === "GET") {
    const gate = await agencyGuard(staff, service, url.searchParams.get("org"));
    if (!gate.ok) return json({ error: gate.error }, gate.status);
    const view = await service.directory.directoryFor(gate.orgId, {
      trade: url.searchParams.get("trade") || "",
      suburb: url.searchParams.get("suburb") || "",
      q: url.searchParams.get("q") || "",
    });
    const notifications = await service.directory.notificationsFor(gate.orgId);
    return json({ ...view, notifications, org_id: gate.orgId });
  }

  if (path === "/api/notifications" && request.method === "GET") {
    const gate = await agencyGuard(staff, service, url.searchParams.get("org"));
    if (!gate.ok) return json({ error: gate.error }, gate.status);
    return json({ notifications: await service.directory.notificationsFor(gate.orgId) });
  }

  if (path === "/api/directory/verify" && request.method === "POST") {
    const body = await readJson(request);
    if (!body) return json({ error: "Send the verification as JSON." }, 400);
    const gate = await agencyGuard(staff, service, body.org_id);
    if (!gate.ok) return json({ error: gate.error }, gate.status);
    const result = await service.directory.verifyContractor({
      orgId: gate.orgId,
      contractorId: body.contractor_id,
      orgLinkId: body.org_link_id,
      actorName: staff.name || "Staff",
      input: body,
    });
    return json(result.ok ? result : { error: result.error }, result.ok ? 200 : result.status);
  }

  if (path === "/api/usage" && request.method === "POST") {
    const body = await readJson(request);
    if (!body?.id) return json({ error: "Choose the contractor." }, 400);
    const gate = await agencyGuard(staff, service, body.org_id);
    if (!gate.ok) return json({ error: gate.error }, gate.status);
    const result = await service.directory.setSupplierFlags({ orgId: gate.orgId, id: body.id, input: body });
    return json(result.ok ? result : { error: result.error }, result.ok ? 200 : result.status);
  }

  if (path === "/api/import/preview" && request.method === "POST") {
    const body = await readJson(request);
    if (!body?.csv) return json({ error: "Paste the CSV first." }, 400);
    return json(await service.directory.importPreview(body.csv));
  }

  if (path === "/api/import/commit" && request.method === "POST") {
    const body = await readJson(request);
    const gate = await agencyGuard(staff, service, body?.org_id);
    if (!gate.ok) return json({ error: gate.error }, gate.status);
    if (!body?.csv && !body?.row) return json({ error: "Add a spreadsheet or a single contractor." }, 400);
    const result = await service.directory.importCommit({ text: body.csv, mapping: body.mapping, orgId: gate.orgId, row: body.row });
    return json(result);
  }

  if (path === "/api/concierge" && request.method === "POST") {
    const type = request.headers.get("content-type") || "";
    let body = null;
    if (type.includes("application/json")) body = await readJson(request);
    else {
      const form = await request.formData().catch(() => null);
      if (!form) return json({ error: "Send the job as a form or JSON." }, 400);
      const photos = [];
      for (const file of form.getAll("photos")) {
        const part = await filePart(file);
        if (part) photos.push(part);
      }
      body = {
        property: form.get("property"),
        description: form.get("description"),
        urgency: form.get("urgency"),
        trade: form.get("trade"),
        tenant_name: form.get("tenant_name"),
        tenant_contact: form.get("tenant_contact"),
        access: { gate: form.get("gate"), pets: form.get("pets"), entry: form.get("entry"), parking: form.get("parking") },
        photos,
        voice: await filePart(form.get("voice")),
      };
    }
    if (!body) return json({ error: "Send the job as a form or JSON." }, 400);
    if (body.access) body.access_notes = composeAccessNotes(body.access, body.access_notes);
    const result = await service.submit(body, { dispatch: false, actor: staff });
    if (!result.ok) return json({ error: result.error }, result.status || 400);
    return json({ ...result, missing_access: missingAccessPrompts(body.access_notes, body.access || {}) }, 201);
  }

  if (path === "/api/concierge/dispatch" && request.method === "POST") {
    const body = await readJson(request);
    if (!body?.ref) return json({ error: "Choose the job." }, 400);
    const result = await service.dispatchHeld(body.ref, { supplierId: body.supplier_id || null, actor: staff });
    return json(result.ok ? result : { error: result.error }, result.ok ? 200 : result.status);
  }

  if (path === "/api/office-emergency" && request.method === "GET") {
    const officeId = staff.role === "admin" ? (url.searchParams.get("office") || staff.officeId) : staff.officeId;
    const office = await service.officeConfig(officeId);
    if (!office) return json({ error: "That office was not found." }, 404);
    return json({ office });
  }

  if (path === "/api/office-emergency" && request.method === "POST") {
    const body = await readJson(request);
    if (!body?.office_id) return json({ error: "Choose the office." }, 400);
    if (staff.role !== "admin" && staff.officeId !== body.office_id) return json({ error: "That office is outside your login." }, 403);
    const saved = await service.saveOfficeEmergency(body.office_id, body);
    return json(saved.ok ? saved : { error: saved.error }, saved.ok ? 200 : saved.status);
  }

  return null;
}
