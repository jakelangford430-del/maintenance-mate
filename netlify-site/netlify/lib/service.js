import { canonicalTrade } from "../../../app/assets/trades.js";
import { validatePhotoList, validateVoice, photoError } from "./photos.js";
import { URGENCY, triageReport } from "./triage.js";
import { selectDispatch } from "./dispatch.js";
import { createDirectoryApi } from "./directory-api.js";
import { emergencyPlan, validateEmergencySetup } from "./emergency.js";
import { tenantAcceptNotice, tenantDispatchNotice, tradieDispatchNotice } from "./notify.js";
import { propertyMeSummary } from "./propertyme.js";
import { retentionPolicy } from "./retention.js";
import { buildJobPack } from "./job-pack.js";
import { randomToken, readPayload, signPayload } from "./tokens.js";

function clean(value, max) {
  const text = String(value ?? "").replace(/[\u0000-\u0008\u000b-\u001f]/g, " ").trim().slice(0, max);
  return text;
}

function asBytes(file) {
  if (!file) return new Uint8Array();
  if (file.bytes instanceof Uint8Array) return file.bytes;
  if (typeof file.bytes_base64 === "string" && file.bytes_base64) {
    const raw = atob(file.bytes_base64);
    const out = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }
  return new Uint8Array(Math.min(file.size || 0, 32));
}

function publicProperty(property) {
  return {
    token: property.token,
    slug: property.slug,
    example: !!property.example,
    label: property.label,
    agency_name: property.agency_name,
    office_name: property.office_name,
    address: property.address,
    suburb: property.suburb,
  };
}

function publicReport(report) {
  return {
    wo: report.wo,
    token: report.token,
    example: true,
    agency_name: report.agency_name,
    office_name: report.office_name,
    office_id: report.office_id,
    address: report.address,
    suburb: report.suburb,
    description: report.description,
    access_notes: report.access_notes,
    location: report.location,
    urgency: report.urgency,
    urgency_label: report.urgency_label,
    expectation: report.expectation,
    triage: report.triage,
    p1: report.p1,
    trade: report.trade,
    photos: report.photos || [],
    voice: report.voice
      ? { key: report.voice.key, name: report.voice.name, type: report.voice.type, transcript: report.voice.transcript || "" }
      : null,
    status: report.status,
    supplier_name: report.supplier_name,
    quoted_price: report.quoted_price,
    response_note: report.response_note,
    responded_at: report.responded_at,
    created_at: report.created_at,
  };
}

function publicDispatch(dispatch) {
  return {
    id: dispatch.id,
    tier: dispatch.tier,
    status: dispatch.status,
    supplier: { id: dispatch.supplier_id, name: dispatch.supplier_name },
    reason: dispatch.reason,
    filters: dispatch.filters,
    fallback: dispatch.fallback,
    quote_cap: dispatch.quote_cap,
    notification: dispatch.notification,
    respond_token: dispatch.token,
    quoted_price: dispatch.quoted_price,
    response_note: dispatch.response_note,
    availability: dispatch.availability,
    decline_reason: dispatch.decline_reason,
    responded_at: dispatch.responded_at,
    compliance_snapshot: dispatch.compliance_snapshot,
  };
}

function tradieView(report, dispatch) {
  return {
    wo: report.wo,
    suburb: report.suburb,
    address: report.address,
    trade: report.trade,
    urgency: report.urgency,
    urgency_label: report.urgency_label,
    description: report.description,
    voice_transcript: report.voice?.transcript || "",
    access_notes: report.access_notes || "",
    photos: (report.photos || []).map((photo) => ({ key: photo.key, name: photo.name, type: photo.type })),
    voice: report.voice ? { key: report.voice.key, name: report.voice.name, type: report.voice.type } : null,
    status: dispatch.status,
  };
}

function timelineFor(report, dispatch) {
  const steps = [{ title: "Report received", detail: `Reference ${report.wo} is with ${report.agency_name}.` }];
  if (report.supplier_name && report.status !== "escalated") {
    steps.push({ title: "Verified tradie matched", detail: `${report.supplier_name} has the job.` });
  } else {
    steps.push({ title: "No verified tradie yet", detail: "The office will arrange the next step. An unverified list was not used." });
  }
  if (report.status === "accepted") {
    const price = report.quoted_price == null ? "" : ` and quoted $${Number(report.quoted_price).toFixed(2)}`;
    steps.push({ title: "Tradie accepted", detail: `${report.supplier_name} accepted${price}.` });
  } else {
    steps.push({
      title: "What happens next",
      detail: dispatch ? "They can accept or decline from their link. No text or email is sent in this test." : "Your property manager has the report.",
    });
  }
  return steps;
}

export function createService({ store, secret, now = () => new Date(), origin = "http://localhost" }) {
  let publicOrigin = origin;
  const directory = createDirectoryApi({ store, now });
  async function offer(report, excludeIds, fallback) {
    const candidates = await directory.candidatesFor(report.agency_id);
    const decision = selectDispatch(
      {
        trade: report.trade,
        suburb: report.suburb,
        postcode: report.postcode,
        region: report.region,
        urgency: report.urgency,
        office_id: report.office_id,
        agency_id: report.agency_id,
      },
      candidates,
      { now: now(), excludeIds, alreadyOffered: excludeIds.length, fallback },
    );
    if (!decision.matched) {
      await store.updateReport(report.id, { status: "escalated", supplier_name: null, supplier_id: null, dispatch_id: null });
      await store.addEvent({
        id: randomToken(9),
        report_id: report.id,
        kind: "escalated",
        at: now().toISOString(),
        summary: decision.reason,
        data: { failed: decision.failed },
      });
      return { decision, dispatch: null, tenantNotice: null };
    }
    const supplier = candidates.find((row) => row.id === decision.supplier.id);
    const dispatchId = randomToken(12);
    const token = await signPayload({ d: dispatchId, s: supplier.id, r: report.id }, secret);
    const respondUrl = `${publicOrigin}/respond?token=${encodeURIComponent(token)}`;
    const notification = tradieDispatchNotice({ report, supplier, respondUrl });
    const created = now().toISOString();
    const dispatch = {
      id: dispatchId,
      report_id: report.id,
      supplier_id: supplier.id,
      supplier_name: supplier.name,
      tier: decision.tier,
      status: "offered",
      reason: decision.reason,
      filters: { trade: report.trade, suburb: report.suburb, urgency: report.urgency, office_id: report.office_id },
      fallback: decision.fallback,
      queue: decision.queue,
      quote_cap: decision.quoteCap,
      compliance_snapshot: decision.compliance,
      notification,
      token,
      quoted_price: null,
      response_note: null,
      availability: null,
      decline_reason: null,
      responded_at: null,
      created_at: created,
    };
    await store.insertDispatch(dispatch);
    const tenantNotice = tenantDispatchNotice(report);
    await store.addEvent({
      id: randomToken(9),
      report_id: report.id,
      kind: "dispatched",
      at: created,
      summary: `Offered to ${supplier.name} (tier ${decision.tier}).`,
      data: { supplier_id: supplier.id, tier: decision.tier, quote_cap: decision.quoteCap },
    });
    await store.addEvent({
      id: randomToken(9),
      report_id: report.id,
      kind: "tenant_notice",
      at: created,
      summary: tenantNotice.body,
      data: tenantNotice,
    });
    await store.updateReport(report.id, {
      status: "dispatched",
      supplier_name: supplier.name,
      supplier_id: supplier.id,
      dispatch_id: dispatch.id,
    });
    return { decision, dispatch, tenantNotice };
  }

  return {
    setOrigin(value) { if (value) publicOrigin = value; },
    async getProperty(token) {
      const property = await store.getProperty(token);
      if (!property) return { ok: false, status: 404, error: "This property link isn't valid." };
      return { ok: true, property: publicProperty(property) };
    },
    async listExampleProperties() {
      const rows = await store.listProperties();
      return rows.filter((property) => property.example).map(publicProperty);
    },
    async submit(input, options = {}) {
      if (clean(input?.website, 80)) return { ok: true, honeypot: true, report: null };
      const property = await store.getProperty(input?.property);
      if (!property) return { ok: false, status: 404, error: "This property link isn't valid." };
      const urgency = String(input?.urgency || "");
      if (!URGENCY[urgency]) return { ok: false, status: 400, error: "Choose routine, urgent, or emergency." };
      const description = clean(input?.description, 2000);
      const photos = Array.isArray(input?.photos) ? input.photos : [];
      const checked = validatePhotoList(photos, { maxCount: 6 });
      if (!checked.ok) return { ok: false, status: 400, error: photoError(checked) };
      const voice = input?.voice && typeof input.voice === "object" ? input.voice : null;
      const voiceCheck = validateVoice(voice);
      if (!voiceCheck.ok) return { ok: false, status: 400, error: voiceCheck.message };
      if (!description && !checked.accepted.length && !voice) {
        return { ok: false, status: 400, error: "Add a photo, a voice note, or a short description." };
      }
      const triage = triageReport({
        description,
        location: input?.location,
        hints: Array.isArray(input?.hints) ? input.hints : [],
        urgency,
      });
      if (canonicalTrade(input?.trade)) triage.trade = canonicalTrade(input.trade);
      const n = await store.nextNumber();
      const wo = `MM-${1000 + n}`;
      const created = now().toISOString();
      const storedPhotos = [];
      for (const photo of checked.accepted) {
        const key = `photos/${randomToken(12)}`;
        await store.putFile({ key, report_id: wo, mime: String(photo.type || ""), name: photo.name || "photo", bytes: asBytes(photo) });
        storedPhotos.push({ key, name: photo.name || "photo", type: photo.type, size: photo.size || asBytes(photo).length });
      }
      let storedVoice = null;
      if (voice) {
        const key = `voice/${randomToken(12)}`;
        await store.putFile({ key, report_id: wo, mime: String(voice.type || ""), name: voice.name || "voice-note", bytes: asBytes(voice) });
        storedVoice = {
          key,
          name: voice.name || "voice-note",
          type: voice.type,
          size: voice.size || asBytes(voice).length,
          transcript: clean(voice.transcript, 2000),
        };
      }
      const report = {
        id: wo,
        n,
        wo,
        token: randomToken(18),
        agency_id: property.agency_id,
        agency_name: property.agency_name,
        office_id: property.office_id,
        office_name: property.office_name,
        property_token: property.token,
        address: property.address,
        suburb: property.suburb,
        postcode: property.postcode || null,
        region: property.region || null,
        description,
        access_notes: clean(input?.access_notes, 500),
        location: clean(input?.location, 120),
        urgency: triage.urgency,
        urgency_label: triage.urgency_label,
        expectation: triage.expectation,
        triage: triage.triage,
        p1: triage.p1,
        trade: triage.trade,
        triage_reason: triage.reason,
        photos: storedPhotos,
        voice: storedVoice,
        tenant_name: clean(input?.tenant_name, 120),
        tenant_contact: clean(input?.tenant_contact, 160),
        status: "received",
        supplier_id: null,
        supplier_name: null,
        dispatch_id: null,
        quoted_price: null,
        response_note: null,
        responded_at: null,
        created_at: created,
      };
      await store.insertReport(report);
      await store.addEvent({
        id: randomToken(9),
        report_id: wo,
        kind: "created",
        at: created,
        summary: `Report ${wo} received for ${property.address}.`,
        data: {},
      });
      const offered = options.dispatch === false
        ? { decision: null, dispatch: null, tenantNotice: null }
        : await offer(report, [], []);
      let emergency = null;
      if (triage.p1) {
        const office = await store.getOffice(property.office_id);
        emergency = emergencyPlan(office, report);
        const at = now().toISOString();
        if (emergency.missing_emergency_contacts) {
          await store.addEvent({
            id: randomToken(9),
            report_id: wo,
            kind: "emergency_warning",
            at,
            summary: emergency.warning,
            data: { missing_emergency_contacts: true },
          });
        }
        for (const alert of emergency.alerts) {
          await store.addEvent({
            id: randomToken(9),
            report_id: wo,
            kind: "emergency_alert",
            at,
            summary: alert.body,
            data: alert,
          });
        }
      }
      const fresh = await store.getReport(wo);
      const office = await store.getOffice(property.office_id);
      return {
        ok: true,
        status: 201,
        report: publicReport(fresh),
        dispatch: offered.dispatch ? publicDispatch(offered.dispatch) : null,
        emergency,
        notices: offered.tenantNotice ? [offered.tenantNotice] : [],
        propertyMeSummary: propertyMeSummary(fresh),
        retention: retentionPolicy(office),
        timeline: timelineFor(fresh, offered.dispatch),
        urls: {
          status: `${publicOrigin}/job?token=${encodeURIComponent(fresh.token)}`,
          respond: offered.dispatch ? `${publicOrigin}/respond?token=${encodeURIComponent(offered.dispatch.token)}` : null,
        },
      };
    },
    async getJob(token) {
      const report = await store.getReport(token);
      if (!report) return { ok: false, status: 404, error: "That report was not found." };
      const dispatch = report.dispatch_id ? await store.getDispatch(report.dispatch_id) : null;
      const office = await store.getOffice(report.office_id);
      const events = await store.listEvents(report.id);
      const afterHours = office?.after_hours_emergency_phone;
      return {
        ok: true,
        report: publicReport(report),
        dispatch: dispatch ? publicDispatch(dispatch) : null,
        emergency: report.p1
          ? { after_hours_phone: afterHours?.enabled && afterHours.phone ? afterHours.phone : null, missing_emergency_contacts: !(office?.emergency_contacts || []).length }
          : null,
        propertyMeSummary: propertyMeSummary(report),
        retention: retentionPolicy(office),
        events: events.map((event) => ({ at: event.at, kind: event.kind, summary: event.summary, data: event.data })),
        timeline: timelineFor(report, dispatch),
      };
    },
    async getTradieJob(token) {
      const payload = await readPayload(token, secret);
      if (!payload?.d) return { ok: false, status: 404, error: "This response link isn't valid." };
      const dispatch = await store.getDispatch(payload.d);
      const report = dispatch ? await store.getReport(dispatch.report_id) : null;
      if (!dispatch || !report || payload.s !== dispatch.supplier_id) {
        return { ok: false, status: 404, error: "This response link isn't valid." };
      }
      return { ok: true, job: tradieView(report, dispatch) };
    },
    async respond(token, input) {
      const payload = await readPayload(token, secret);
      if (!payload?.d) return { ok: false, status: 404, error: "This response link isn't valid." };
      const dispatch = await store.getDispatch(payload.d);
      const report = dispatch ? await store.getReport(dispatch.report_id) : null;
      if (!dispatch || !report || payload.s !== dispatch.supplier_id) {
        return { ok: false, status: 404, error: "This response link isn't valid." };
      }
      if (dispatch.status !== "offered") return { ok: false, status: 409, error: "This job has already been answered." };
      const action = String(input?.action || "");
      if (action === "accept") {
        let price = null;
        if (input?.quoted_price != null && input.quoted_price !== "") {
          price = Number(input.quoted_price);
          if (!Number.isFinite(price) || price < 0 || price >= 1e7) {
            return { ok: false, status: 400, error: "Enter the quote in Australian dollars." };
          }
        }
        const at = now().toISOString();
        const note = clean(input?.response_note, 500);
        const availability = clean(input?.availability, 120);
        await store.updateDispatch(dispatch.id, {
          status: "accepted",
          quoted_price: price,
          response_note: note,
          availability,
          responded_at: at,
        });
        await store.updateReport(report.id, {
          status: "accepted",
          quoted_price: price,
          response_note: note,
          responded_at: at,
          supplier_name: dispatch.supplier_name,
          supplier_id: dispatch.supplier_id,
        });
        const notice = tenantAcceptNotice(report, dispatch.supplier_name);
        const priceBit = price == null ? "" : ` at $${price.toFixed(2)}`;
        await store.addEvent({
          id: randomToken(9),
          report_id: report.id,
          kind: "tradie_accept",
          at,
          summary: `${dispatch.supplier_name} accepted${priceBit}.`,
          data: { quoted_price: price, response_note: note, availability },
        });
        await store.addEvent({
          id: randomToken(9),
          report_id: report.id,
          kind: "tenant_notice",
          at,
          summary: notice.body,
          data: notice,
        });
        const fresh = await store.getReport(report.id);
        return { ok: true, status: "accepted", report: publicReport(fresh), notice, propertyMeSummary: propertyMeSummary(fresh) };
      }
      if (action === "decline") {
        const at = now().toISOString();
        const reason = clean(input?.decline_reason, 300);
        await store.updateDispatch(dispatch.id, { status: "declined", decline_reason: reason, responded_at: at });
        await store.addEvent({
          id: randomToken(9),
          report_id: report.id,
          kind: "tradie_decline",
          at,
          summary: `${dispatch.supplier_name} declined${reason ? `: ${reason}` : "."}`,
          data: { decline_reason: reason },
        });
        const previous = await store.listDispatches(report.id);
        const offered = await offer(report, previous.map((row) => row.supplier_id), [`${dispatch.supplier_name} declined.`]);
        const fresh = await store.getReport(report.id);
        return {
          ok: true,
          status: offered.dispatch ? "fallback" : "escalated",
          report: publicReport(fresh),
          dispatch: offered.dispatch ? publicDispatch(offered.dispatch) : null,
          quoteCap: offered.decision.quoteCap,
          notice: offered.tenantNotice,
        };
      }
      return { ok: false, status: 400, error: "Choose accept or decline." };
    },
    async officeConfig(officeId) {
      const office = await store.getOffice(officeId);
      if (!office) return null;
      const retention = retentionPolicy(office);
      return {
        id: office.id,
        name: office.name,
        agency_id: office.agency_id,
        after_hours_emergency_phone: office.after_hours_emergency_phone,
        emergency_contacts: office.emergency_contacts || [],
        retention,
      };
    },
    async saveOfficeEmergency(officeId, input) {
      const office = await store.getOffice(officeId);
      if (!office) return { ok: false, status: 404, error: "That office was not found." };
      const checked = validateEmergencySetup(input);
      if (!checked.ok) return { ok: false, status: 400, error: checked.error };
      const saved = await store.saveOffice(officeId, checked.config);
      return { ok: true, office: { id: saved.id, name: saved.name, ...checked.config, retention_years: saved.retention_years } };
    },
    async jobPack(reportId, actor) {
      const report = await store.getReport(reportId);
      const office = report ? await store.getOffice(report.office_id) : null;
      return buildJobPack(store, report, actor, retentionPolicy(office));
    },
    async dispatchHeld(reportId, { supplierId } = {}) {
      const report = await store.getReport(reportId);
      if (!report) return { ok: false, status: 404, error: "That report was not found." };
      if (report.status === "accepted") return { ok: false, status: 409, error: "This job has already been accepted." };
      const previous = await store.listDispatches(report.id);
      const exclude = previous.map((row) => row.supplier_id);
      let fallback = [];
      if (supplierId) {
        const candidates = await directory.candidatesFor(report.agency_id);
        const chosen = candidates.find((row) => row.id === supplierId);
        if (!chosen) return { ok: false, status: 404, error: "That contractor was not found." };
        const others = candidates.filter((row) => row.id !== supplierId).map((row) => row.id);
        exclude.push(...others);
        fallback = ["The office chose this contractor."];
      }
      const offered = await offer(report, exclude, fallback);
      if (!offered.dispatch) {
        return { ok: false, status: 409, error: offered.decision?.reason || "That contractor cannot be dispatched until they are platform-verified or verified by your agency." };
      }
      const fresh = await store.getReport(report.id);
      return { ok: true, report: publicReport(fresh), dispatch: publicDispatch(offered.dispatch), propertyMeSummary: propertyMeSummary(fresh) };
    },
    async fileForToken(key, token) {
      const payload = await readPayload(token, secret);
      const report = payload?.r ? await store.getReport(payload.r) : await store.getReport(token);
      if (!report) return null;
      const owned = (report.photos || []).some((photo) => photo.key === key) || report.voice?.key === key;
      if (!owned) return null;
      return store.getFile(key);
    },
    directory,
  };
}
