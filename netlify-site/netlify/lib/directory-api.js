import { createHash } from "node:crypto";
import { TRADE_LABELS, canonicalTrade } from "./trades.js";
import { agenciesForSuburbs, notificationCard, projectForDispatch, projectOrgImport, publicDirectoryCard, validateAgencyVerification } from "./directory.js";
import { juliaTradeForLabel, phoneLast9, SCHEMA_VERSION } from "./julia-schema.js";
import { commitImport, previewImport, rowsFromCsv, validateUsageConfirmation } from "./import-suppliers.js";
import { randomToken } from "./tokens.js";

function clean(value, max) {
  return String(value ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max);
}

function normName(value) {
  return clean(value, 160).toLowerCase().replace(/\b(pty|ltd|limited|the|wa|perth|service|services|group|co)\b/g, "").replace(/[^a-z0-9]+/g, "");
}

export function contractorIdFor(key) {
  return `MMC-${createHash("sha1").update(String(key)).digest("hex").slice(0, 12)}`;
}

export function normaliseSuburbs(list) {
  const out = [];
  const source = Array.isArray(list) ? list : String(list || "").split(/[,\n]/);
  for (const raw of source) {
    const text = clean(raw, 60).replace(/\s+/g, " ");
    if (text.length < 2) continue;
    if (!out.some((item) => item.toLowerCase() === text.toLowerCase())) out.push(text);
  }
  return out.slice(0, 40);
}

function supplierCard(supplier) {
  const platform = supplier.licence_verified === true && supplier.insurance_verified === true;
  return {
    contractor_id: supplier.id,
    business_name: supplier.name,
    contact_name: null,
    mm_trades: supplier.trades || [],
    verification_status: supplier.source === "import" ? "unverified" : platform ? "verified" : "partial",
    registration_status: supplier.source === "import" ? "imported" : "directory",
    service_suburbs: supplier.suburbs || [],
    service_postcodes: supplier.service_postcodes || [],
    region: supplier.region || null,
    after_hours: supplier.handles_urgent === true,
    phone: supplier.phone || null,
    email: supplier.email || null,
    abn: supplier.abn || null,
    licence_type: null,
    licence_number: supplier.licence_number || null,
    licence_expiry: supplier.licence_expires || null,
    insurance_provider: supplier.insurance_provider || null,
    insurance_policy: supplier.insurance_policy || null,
    insurance_expiry: supplier.insurance_expires || null,
    licence_verified: supplier.licence_verified === true,
    insurance_verified: supplier.insurance_verified === true,
    is_preferred: supplier.is_preferred === true,
    usage_confirmed: supplier.usage_confirmed === true,
    usage_confirmed_by: supplier.usage_confirmed_by || null,
    usage_confirmed_at: supplier.usage_confirmed_at || null,
    confirmed_job_ref: supplier.confirmed_job_ref || null,
    source: supplier.source,
    pool: supplier.pool,
    agency_links: [],
  };
}

export function createDirectoryApi({ store, now }) {
  function linkForSupplier(links, supplier, agencyId) {
    return links.find((link) => link.supplier_id === supplier.id || link.id === `org_${agencyId}_${supplier.id}`) || null;
  }

  async function candidatesFor(agencyId) {
    const suppliers = await store.listSuppliers();
    const directory = await store.listDirectory();
    const links = agencyId ? await store.listOrgContractors(agencyId) : [];
    const annotated = suppliers.map((supplier) => {
      const link = linkForSupplier(links, supplier, agencyId);
      return link ? { ...supplier, agency_links: [link] } : supplier;
    });
    const seen = new Set(annotated.map((supplier) => supplier.id));
    const extra = [];
    for (const record of directory) {
      if (record.record_status === "inactive" || record.record_status === "removed") continue;
      const row = projectForDispatch(record, links);
      if (!seen.has(row.id)) extra.push(row);
    }
    for (const link of links) {
      if (link.directory_contractor_id && directory.some((record) => record.contractor_id === link.directory_contractor_id)) continue;
      if (link.supplier_id && seen.has(link.supplier_id)) continue;
      if (seen.has(link.id)) continue;
      extra.push(projectOrgImport(link));
    }
    return annotated.concat(extra);
  }

  async function directoryFor(agencyId, filters = {}) {
    const trade = canonicalTrade(filters.trade);
    const suburb = clean(filters.suburb, 60).toLowerCase();
    const query = clean(filters.q, 80).toLowerCase();
    const directory = await store.listDirectory();
    const links = agencyId ? await store.listOrgContractors(agencyId) : [];
    const suppliers = await store.listSuppliers();
    const cards = [];
    for (const supplier of suppliers) {
      if (supplier.agency_id && supplier.agency_id !== agencyId) continue;
      const link = linkForSupplier(links, supplier, agencyId);
      cards.push(publicDirectoryCard({ ...supplierCard(supplier), agency_links: link ? [link] : [] }, agencyId));
    }
    for (const record of directory) {
      if (record.record_status === "removed") continue;
      const own = links.filter((link) => link.directory_contractor_id === record.contractor_id);
      cards.push(publicDirectoryCard({ ...record, agency_links: own }, agencyId));
    }
    for (const link of links) {
      if (link.directory_contractor_id) continue;
      cards.push(publicDirectoryCard({
        contractor_id: link.id,
        business_name: link.business_name,
        contact_name: link.contact_name,
        mm_trades: link.trades || [],
        verification_status: "unverified",
        registration_status: "imported",
        service_suburbs: link.service_suburbs || [],
        service_postcodes: link.service_postcodes || [],
        region: link.region,
        phone: link.phone,
        email: link.email,
        abn: link.abn,
        after_hours: link.after_hours === true,
        licence_type: link.licence_type,
        licence_number: link.licence_number,
        licence_expiry: link.licence_expiry,
        insurance_provider: link.insurance_provider,
        insurance_policy: link.insurance_policy,
        insurance_expiry: link.insurance_expiry,
        licence_verified: false,
        insurance_verified: false,
        agency_links: [link],
        is_preferred: link.is_preferred,
        usage_confirmed: link.usage_confirmed,
        usage_confirmed_by: link.usage_confirmed_by,
        usage_confirmed_at: link.usage_confirmed_at,
        confirmed_job_ref: link.confirmed_job_ref,
      }, agencyId));
    }
    const filtered = cards.filter((card) => {
      if (trade && !(card.trades || []).includes(trade)) return false;
      if (suburb) {
        const places = [...(card.service_suburbs || []), card.region || ""].join(" ").toLowerCase();
        if (!places.includes(suburb)) return false;
      }
      if (query && !`${card.business_name} ${card.contact_name || ""}`.toLowerCase().includes(query)) return false;
      return true;
    });
    return { total: filtered.length, contractors: filtered.slice(0, 80) };
  }

  async function verifyContractor({ orgId, contractorId, orgLinkId, actorName, input }) {
    const checked = validateAgencyVerification(input);
    if (!checked.ok) return { ok: false, status: 400, error: checked.error };
    const directory = contractorId ? await store.getDirectoryContractor(contractorId) : null;
    let link = orgLinkId ? await store.getOrgContractor(orgLinkId) : null;
    if (!link && directory) {
      link = (await store.listOrgContractors(orgId)).find((row) => row.directory_contractor_id === directory.contractor_id) || null;
    }
    if (!link && !directory) {
      const supplier = contractorId ? await store.getSupplier(contractorId) : null;
      if (!supplier || (supplier.agency_id && supplier.agency_id !== orgId)) {
        return { ok: false, status: 404, error: "That contractor was not found." };
      }
      link = (await store.listOrgContractors(orgId)).find((row) => row.id === `org_${orgId}_${supplier.id}`) || {
        id: `org_${orgId}_${supplier.id}`,
        org_id: orgId,
        directory_contractor_id: null,
        business_name: supplier.name,
        trades: supplier.trades || [],
        service_suburbs: supplier.suburbs || [],
        phone: supplier.phone || null,
        email: supplier.email || null,
        is_preferred: supplier.is_preferred === true,
        usage_confirmed: supplier.usage_confirmed === true,
        source: supplier.source || "office",
        supplier_id: supplier.id,
      };
    }
    if (link && link.org_id !== orgId) return { ok: false, status: 404, error: "That contractor was not found." };
    const saved = await store.upsertOrgContractor({
      ...link,
      id: link?.id || `org_${orgId}_${directory.contractor_id}`,
      org_id: orgId,
      directory_contractor_id: directory?.contractor_id || link?.directory_contractor_id || null,
      business_name: directory?.business_name || link?.business_name,
      trades: directory?.mm_trades || link?.trades || [],
      service_suburbs: directory?.service_suburbs || link?.service_suburbs || [],
      service_postcodes: directory?.service_postcodes || link?.service_postcodes || [],
      region: directory?.region || link?.region || null,
      phone: directory?.phone || link?.phone || null,
      email: directory?.email || link?.email || null,
      abn: directory?.abn || link?.abn || null,
      after_hours: directory ? directory.after_hours === true : link?.after_hours === true,
      licence_type: directory?.licence_type || link?.licence_type || null,
      licence_number: directory?.licence_number || link?.licence_number || null,
      licence_expiry: directory?.licence_expiry || link?.licence_expiry || null,
      insurance_provider: directory?.insurance_provider || link?.insurance_provider || null,
      insurance_policy: directory?.insurance_policy || link?.insurance_policy || null,
      insurance_expiry: directory?.insurance_expiry || link?.insurance_expiry || null,
      is_preferred: link?.is_preferred === true,
      usage_confirmed: link?.usage_confirmed === true,
      ...checked.patch,
      agency_verified_by: actorName,
      agency_verified_at: now().toISOString(),
    });
    return { ok: true, contractor: saved };
  }

  async function notify(record, suburbs) {
    const hits = agenciesForSuburbs(await store.listAgencies(), suburbs);
    const notes = [];
    for (const hit of hits) {
      const note = await store.upsertNotification({
        id: `note_${hit.agency.id}_${record.contractor_id}`,
        org_id: hit.agency.id,
        contractor_id: record.contractor_id,
        matched_suburbs: hit.matched,
        trade_label: (record.mm_trades || [])[0] || "Tradie",
        business_name: record.business_name,
        created_at: now().toISOString(),
      });
      notes.push(note);
    }
    return notes;
  }

  function validateRegistration(input) {
    const business = clean(input?.business_name, 160);
    const contact = clean(input?.contact_name, 120);
    const email = clean(input?.email, 120).toLowerCase();
    const phone = clean(input?.phone, 20);
    const abn = clean(input?.abn, 20).replace(/\s/g, "");
    const trades = [...new Set((Array.isArray(input?.trades) ? input.trades : [input?.trade_primary, ...(input?.trade_secondary || [])]).map((label) => canonicalTrade(label)).filter(Boolean))];
    const suburbs = normaliseSuburbs(input?.suburbs);
    const licenceType = clean(input?.licence_type, 80);
    const licenceNumber = clean(input?.licence_number, 40);
    const licenceExpiry = clean(input?.licence_expiry, 10);
    const insurer = clean(input?.insurance_provider || input?.insurer, 80);
    const policy = clean(input?.insurance_policy || input?.policy_number, 40);
    const insuranceExpiry = clean(input?.insurance_expiry, 10);
    if (clean(input?.company_url, 80)) return { ok: true, honeypot: true };
    if (!business || !contact) return { ok: false, status: 400, error: "Enter the business name and a contact name." };
    if (!email && !phone) return { ok: false, status: 400, error: "Enter a phone number or an email." };
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, status: 400, error: "That email doesn't look right." };
    if (phone && !/^[0-9+()\s-]{8,20}$/.test(phone)) return { ok: false, status: 400, error: "That phone number doesn't look right." };
    if (abn && !/^\d{11}$/.test(abn)) return { ok: false, status: 400, error: "An ABN has 11 digits." };
    if (!trades.length) return { ok: false, status: 400, error: "Choose at least one trade." };
    if (!suburbs.length) return { ok: false, status: 400, error: "Add at least one suburb you can work in." };
    if (!licenceType || !licenceNumber || !/^\d{4}-\d{2}-\d{2}$/.test(licenceExpiry)) {
      return { ok: false, status: 400, error: "Enter the licence type, number, and expiry." };
    }
    if (!insurer || !policy || !/^\d{4}-\d{2}-\d{2}$/.test(insuranceExpiry)) {
      return { ok: false, status: 400, error: "Enter the public liability insurer, policy number, and expiry." };
    }
    return {
      ok: true,
      value: {
        business, contact, email, phone, abn: abn || null, trades, suburbs,
        after_hours: input?.after_hours === true,
        licenceType, licenceNumber, licenceExpiry, insurer, policy, insuranceExpiry,
        primary: trades[0],
        secondary: trades.slice(1),
      },
    };
  }

  async function registerContractor(input) {
    const checked = validateRegistration(input);
    if (!checked.ok) return checked;
    if (checked.honeypot) return { ok: true, honeypot: true };
    const value = checked.value;
    const today = now().toISOString().slice(0, 10);
    const key = value.abn ? `abn:${value.abn}` : `np:${normName(value.business)}|${phoneLast9(value.phone) || "none"}`;
    const contractorId = contractorIdFor(key);
    const juliaPrimary = juliaTradeForLabel(value.primary);
    const juliaSecondary = value.secondary.map((label) => juliaTradeForLabel(label)).filter((id) => id && id !== juliaPrimary);
    const record = {
      contractor_id: contractorId,
      record_type: "contractor",
      business_name: value.business,
      legal_name: null,
      abn: value.abn,
      abn_status: value.abn ? "active" : null,
      abn_match_confidence: null,
      trade_primary: juliaPrimary,
      trade_secondary: juliaSecondary,
      supplier_categories: [],
      job_types: [],
      base_suburb: value.suburbs[0],
      base_postcode: null,
      state: "WA",
      region: value.suburbs[0],
      street_address: null,
      service_suburbs: value.suburbs,
      service_postcodes: [],
      lat: null,
      lng: null,
      phone: value.phone || null,
      phone_alt: null,
      email: value.email || null,
      email_source: null,
      email_found_on: null,
      website: null,
      website_status: null,
      facebook: null,
      instagram: null,
      licence_type: value.licenceType,
      licence_number: value.licenceNumber,
      licence_status: "unknown",
      licence_expiry: value.licenceExpiry,
      association: null,
      franchise_brand: null,
      after_hours: value.after_hours,
      strata_commercial: false,
      short_stay_turnover: false,
      verified_score: value.phone && value.email ? 2 : 1,
      verification_status: "unverified",
      verification_basis: [],
      last_verified_date: null,
      sources: ["self_registration"],
      source_urls: [],
      first_seen: today,
      last_updated: today,
      record_status: "active",
      schema_version: SCHEMA_VERSION,
      phone_last9: phoneLast9(value.phone),
      mm_trades: value.trades,
      registration_status: "self_registered_pending",
      contact_name: value.contact,
      licence_verified: false,
      insurance_verified: false,
      insurance_provider: value.insurer,
      insurance_policy: value.policy,
      insurance_expiry: value.insuranceExpiry,
      pool: "directory",
      source: "self_register",
    };
    if (input?.document?.bytes) {
      const mime = clean(input.document.type, 80).toLowerCase();
      const allowed = new Set(["application/pdf", "image/jpeg", "image/png", "image/webp"]);
      if (!allowed.has(mime)) return { ok: false, status: 415, error: "Upload the licence or insurance as a PDF, JPEG, PNG, or WebP." };
      if (input.document.bytes.length > 6 * 1024 * 1024) return { ok: false, status: 413, error: "That document is over 6 MB." };
      const keyName = `licence/${contractorId}/${randomToken(6)}`;
      await store.putFile({
        key: keyName,
        report_id: contractorId,
        mime,
        name: clean(input.document.name, 80) || "licence",
        bytes: input.document.bytes,
      });
      record.insurance_document_key = keyName;
    }
    await store.upsertDirectoryContractors([record]);
    const notes = await notify(record, value.suburbs);
    return {
      ok: true,
      status: 201,
      contractor: publicDirectoryCard(record, null),
      notified_agencies: notes.map((note) => note.org_id),
      trades: TRADE_LABELS,
    };
  }

  async function addSuburbs(contractorId, suburbs) {
    const record = await store.getDirectoryContractor(contractorId);
    if (!record || record.registration_status !== "self_registered_pending") {
      return { ok: false, status: 404, error: "That registration was not found." };
    }
    const next = normaliseSuburbs([...(record.service_suburbs || []), ...normaliseSuburbs(suburbs)]);
    if (!next.length) return { ok: false, status: 400, error: "Add at least one suburb you can work in." };
    record.service_suburbs = next;
    record.region = next[0];
    record.last_updated = now().toISOString().slice(0, 10);
    await store.upsertDirectoryContractors([record]);
    const notes = await notify(record, next);
    return { ok: true, suburbs: next, notified_agencies: notes.map((note) => note.org_id) };
  }

  async function notificationsFor(agencyId) {
    const notes = await store.listNotifications(agencyId);
    const cards = [];
    for (const note of notes) {
      const record = await store.getDirectoryContractor(note.contractor_id);
      cards.push(notificationCard(note, record));
    }
    return cards;
  }

  async function importPreview(text) {
    return previewImport(text);
  }

  async function importCommit({ text, mapping, orgId, row }) {
    const directory = await store.listDirectory();
    let rows = [];
    let usedMapping = mapping;
    if (row && typeof row === "object") {
      rows = [row];
      usedMapping = usedMapping || Object.fromEntries(Object.keys(row).map((key) => [key, key]));
    } else {
      const parsed = rowsFromCsv(text || "");
      rows = parsed.rows;
      if (!usedMapping) usedMapping = previewImport(text || "").suggested;
    }
    const upload = await store.insertUpload({
      id: randomToken(8),
      org_id: orgId,
      filename: row ? "single-contractor" : "csv",
      rows_total: rows.length,
      created_at: now().toISOString(),
    });
    const result = commitImport({ rows, mapping: usedMapping, orgId, directory, uploadId: upload.id, now: now().toISOString() });
    for (const link of result.created) await store.upsertOrgContractor(link);
    return { ok: true, accepted: result.created.length, rejected: result.rejected, contractors: result.created };
  }

  async function setSupplierFlags({ orgId, id, input }) {
    const usage = input?.usage_confirmed == null ? null : validateUsageConfirmation(input);
    if (usage && !usage.ok) return { ok: false, status: 400, error: usage.error };
    const preferred = input?.is_preferred;
    const link = await store.getOrgContractor(id);
    if (link) {
      if (link.org_id !== orgId) return { ok: false, status: 404, error: "That contractor was not found." };
      const patch = {};
      if (typeof preferred === "boolean") patch.is_preferred = preferred;
      if (usage) Object.assign(patch, usage.patch);
      const saved = await store.upsertOrgContractor({ ...link, ...patch });
      return { ok: true, contractor: saved };
    }
    const supplier = await store.getSupplier(id);
    if (!supplier || (supplier.agency_id && supplier.agency_id !== orgId)) {
      return { ok: false, status: 404, error: "That contractor was not found." };
    }
    const patch = {};
    if (typeof preferred === "boolean") patch.is_preferred = preferred;
    if (usage) Object.assign(patch, usage.patch);
    const saved = await store.updateSupplier(id, patch);
    return { ok: true, contractor: saved };
  }

  return {
    candidatesFor,
    directoryFor,
    verifyContractor,
    registerContractor,
    addSuburbs,
    notificationsFor,
    importPreview,
    importCommit,
    setSupplierFlags,
  };
}
