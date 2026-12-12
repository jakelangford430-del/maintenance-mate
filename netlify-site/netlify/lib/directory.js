/**
 * Directory projection, per-agency verification, and area notifications.
 * Agency verification never writes another agency's link and never sets the
 * platform licence_verified / insurance_verified flags.
 */
import { canonicalTrade } from "../../../app/assets/trades.js";
import { coversServiceArea, mmTradesFromJulia, normPlace, phoneLast9 } from "./julia-schema.js";

export function agencyLinkFor(supplier, agencyId) {
  if (!supplier || !agencyId) return null;
  const links = supplier.agency_links || [];
  const found = links.find((link) => link.org_id === agencyId);
  if (found) return found;
  if (supplier.org_id === agencyId && supplier.agency_verified != null && supplier.agency_licence_checked != null) return supplier;
  return null;
}

/** Both sighting boxes are required. A note alone does not unlock dispatch. */
export function agencyDispatchUnlocked(supplier, agencyId) {
  const link = agencyLinkFor(supplier, agencyId);
  if (!link) return false;
  return link.agency_verified === true && link.agency_licence_checked === true && link.agency_insurance_sighted === true;
}

export function validateAgencyVerification(input) {
  const licence = input?.agency_licence_checked === true;
  const insurance = input?.agency_insurance_sighted === true;
  const note = String(input?.agency_verification_note ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 500);
  if (!licence || !insurance) {
    return {
      ok: false,
      error: "Tick Licence checked and Insurance sighted to verify this contractor for your agency.",
    };
  }
  return {
    ok: true,
    patch: {
      agency_verified: true,
      agency_licence_checked: true,
      agency_insurance_sighted: true,
      agency_verification_note: note || null,
    },
  };
}

export function statusBadges(record, viewerOrgId) {
  const link = agencyLinkFor(record, viewerOrgId);
  const agencyVerified = !!(link && link.agency_verified === true && link.agency_licence_checked === true && link.agency_insurance_sighted === true);
  const badges = [];
  if (record?.registration_status === "self_registered_pending") {
    badges.push({ code: "self_registered_pending", label: "self-registered, pending verification" });
  } else {
    const status = record?.verification_status || "unverified";
    const label = status === "verified" ? "Verified" : status === "partial" ? "Partial" : "Unverified";
    badges.push({ code: status, label });
  }
  if (record?.licence_verified === true && record?.insurance_verified === true) {
    badges.push({ code: "platform_verified", label: "Platform-verified" });
  } else if (agencyVerified) {
    badges.push({ code: "agency_verified", label: "Agency-verified" });
  }
  return badges;
}

export function directoryTrades(record) {
  if (Array.isArray(record?.mm_trades) && record.mm_trades.length) {
    return [...new Set(record.mm_trades.map((label) => canonicalTrade(label)).filter(Boolean))];
  }
  return mmTradesFromJulia(record);
}

export function projectForDispatch(record, links) {
  const trades = directoryTrades(record);
  const ownLinks = (links || []).filter((link) => link.directory_contractor_id === record.contractor_id || link.id === record.id);
  return {
    id: record.contractor_id || record.id,
    name: record.business_name || record.name,
    trades,
    suburbs: record.service_suburbs || record.suburbs || [],
    service_postcodes: record.service_postcodes || [],
    base_postcode: record.base_postcode || null,
    base_suburb: record.base_suburb || null,
    region: record.region || null,
    agency_id: null,
    office_id: null,
    pool: record.pool || "directory",
    source: record.registration_status === "self_registered_pending" ? "self_register" : (record.source || "directory"),
    is_preferred: false,
    usage_confirmed: false,
    usage_confirmed_at: null,
    licence_verified: record.licence_verified === true,
    licence_number: record.licence_number || null,
    licence_expires: record.licence_expiry || record.licence_expires || null,
    abn: record.abn || null,
    abn_active: record.abn_status === "active" || record.abn_active === true,
    insurance_verified: record.insurance_verified === true,
    insurance_provider: record.insurance_provider || null,
    insurance_policy: record.insurance_policy || null,
    insurance_expires: record.insurance_expiry || record.insurance_expires || null,
    active: record.record_status ? record.record_status === "active" : record.active !== false,
    handles_urgent: record.after_hours === true || record.handles_urgent === true,
    opted_out: record.opted_out === true,
    phone: record.phone || null,
    email: record.email || null,
    verification_status: record.verification_status || "unverified",
    registration_status: record.registration_status || "directory",
    agency_links: ownLinks,
    contact_name: record.contact_name || null,
    licence_type: record.licence_type || null,
  };
}

export function projectOrgImport(link) {
  return {
    id: link.id,
    name: link.business_name,
    trades: link.trades || [],
    suburbs: link.service_suburbs || [],
    service_postcodes: link.service_postcodes || [],
    base_postcode: link.base_postcode || null,
    base_suburb: link.base_suburb || null,
    region: link.region || null,
    agency_id: link.org_id,
    office_id: link.office_id || null,
    pool: "office",
    source: "import",
    is_preferred: link.is_preferred === true,
    usage_confirmed: link.usage_confirmed === true,
    usage_confirmed_at: link.usage_confirmed_at || null,
    usage_confirmed_by: link.usage_confirmed_by || null,
    confirmed_job_ref: link.confirmed_job_ref || null,
    licence_verified: false,
    licence_number: link.licence_number || null,
    licence_expires: link.licence_expiry || null,
    abn: link.abn || null,
    abn_active: false,
    insurance_verified: false,
    insurance_provider: link.insurance_provider || null,
    insurance_policy: link.insurance_policy || null,
    insurance_expires: link.insurance_expiry || null,
    active: link.record_status !== "inactive",
    handles_urgent: link.after_hours === true,
    opted_out: false,
    phone: link.phone || null,
    email: link.email || null,
    verification_status: "unverified",
    registration_status: "imported",
    agency_links: [link],
    org_id: link.org_id,
    agency_verified: link.agency_verified === true,
    agency_licence_checked: link.agency_licence_checked === true,
    agency_insurance_sighted: link.agency_insurance_sighted === true,
    agency_verified_by: link.agency_verified_by || null,
    agency_verified_at: link.agency_verified_at || null,
    agency_verification_note: link.agency_verification_note || null,
  };
}

export function linkDirectoryContractor(row, directory) {
  const rows = directory || [];
  const activeFirst = [...rows].sort((a, b) => Number(b.record_status === "active") - Number(a.record_status === "active"));
  if (row.abn) {
    const byAbn = activeFirst.find((item) => item.abn && item.abn === row.abn);
    if (byAbn) return byAbn.contractor_id;
  }
  const last9 = phoneLast9(row.phone);
  if (last9) {
    const byPhone = activeFirst.find((item) => phoneLast9(item.phone) === last9);
    if (byPhone) return byPhone.contractor_id;
  }
  return null;
}

export function agenciesForSuburbs(agencies, suburbs) {
  const wanted = (suburbs || []).map((suburb) => String(suburb).trim()).filter(Boolean);
  const hits = [];
  for (const agency of agencies || []) {
    const matched = wanted.filter((suburb) => agencyCoversSuburb(agency, suburb));
    if (matched.length) hits.push({ agency, matched });
  }
  return hits;
}

export function agencyCoversSuburb(agency, suburb) {
  const places = [...(agency?.service_suburbs || []), ...(agency?.regions || [])];
  const want = normPlace(suburb);
  if (!want) return false;
  return places.some((place) => {
    const have = normPlace(place);
    return have === want || have.startsWith(`${want} `) || ` ${have} `.includes(` ${want} `);
  });
}

export function areaOverlap(record, place) {
  return coversServiceArea(record, place);
}

export function publicDirectoryCard(record, viewerOrgId) {
  const link = (record.agency_links || []).find((item) => item.org_id === viewerOrgId) || null;
  const agencyVerified = !!(link && link.agency_verified && link.agency_licence_checked && link.agency_insurance_sighted);
  return {
    id: record.contractor_id || record.id,
    business_name: record.business_name || record.name,
    contact_name: record.contact_name || null,
    trades: directoryTrades(record),
    trade_primary: record.trade_primary || null,
    verification_status: record.verification_status || "unverified",
    registration_status: record.registration_status || "directory",
    badges: statusBadges({ ...record, agency_links: link ? [link] : [] }, viewerOrgId),
    service_suburbs: record.service_suburbs || record.suburbs || [],
    service_postcodes: record.service_postcodes || [],
    region: record.region || null,
    base_suburb: record.base_suburb || null,
    after_hours: record.after_hours === true || record.handles_urgent === true,
    phone: record.phone || null,
    email: record.email || null,
    abn: record.abn || null,
    licence_type: record.licence_type || null,
    licence_number: record.licence_number || null,
    licence_status: record.licence_status || null,
    licence_expiry: record.licence_expiry || record.licence_expires || null,
    insurance_provider: record.insurance_provider || null,
    insurance_policy: record.insurance_policy || null,
    insurance_expiry: record.insurance_expiry || record.insurance_expires || null,
    is_preferred: link?.is_preferred === true || record.is_preferred === true,
    usage_confirmed: link?.usage_confirmed === true || record.usage_confirmed === true,
    usage_confirmed_by: link?.usage_confirmed_by || record.usage_confirmed_by || null,
    usage_confirmed_at: link?.usage_confirmed_at || record.usage_confirmed_at || null,
    confirmed_job_ref: link?.confirmed_job_ref || record.confirmed_job_ref || null,
    agency_verified: agencyVerified,
    agency_verified_by: agencyVerified ? link.agency_verified_by : null,
    agency_verified_at: agencyVerified ? link.agency_verified_at : null,
    agency_verification_note: agencyVerified ? link.agency_verification_note : null,
    agency_licence_checked: agencyVerified ? true : link?.agency_licence_checked === true,
    agency_insurance_sighted: agencyVerified ? true : link?.agency_insurance_sighted === true,
    org_link_id: link?.id || null,
    dispatch_unlocked: record.licence_verified === true && record.insurance_verified === true || agencyVerified,
  };
}

export function notificationCard(note, record) {
  return {
    id: note.id,
    org_id: note.org_id,
    contractor_id: note.contractor_id,
    title: "New contractor available in your area",
    trade: note.trade_label,
    matched_suburbs: note.matched_suburbs || [],
    business_name: record?.business_name || note.business_name || "New contractor",
    licence_type: record?.licence_type || null,
    licence_number: record?.licence_number || null,
    licence_expiry: record?.licence_expiry || null,
    insurance_provider: record?.insurance_provider || null,
    insurance_policy: record?.insurance_policy || null,
    insurance_expiry: record?.insurance_expiry || null,
    badge: "self-registered, pending verification",
    created_at: note.created_at,
  };
}
