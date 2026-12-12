import { canonicalTrade } from "../../../app/assets/trades.js";
import { coversServiceArea } from "./julia-schema.js";
import { agencyDispatchUnlocked, agencyLinkFor } from "./directory.js";

/** Soft cap. A fourth offer is flagged and still sent. */
export const defaultMaxQuotes = 3;

export function quoteCap(outreachCount) {
  const count = Math.max(0, Number(outreachCount) || 0);
  const softCapReached = count > defaultMaxQuotes;
  return {
    defaultMaxQuotes,
    outreachCount: count,
    softCapReached,
    blocked: false,
    warning: softCapReached
      ? `This job has already been offered to ${defaultMaxQuotes} tradies. Sending another anyway so the office is not stuck.`
      : null,
  };
}

function suburbKey(value) {
  return String(value || "").trim().toLowerCase();
}

export function isVerified(supplier, now = new Date()) {
  if (!supplier || supplier.active !== true) return false;
  if (supplier.licence_verified !== true || supplier.insurance_verified !== true) return false;
  if (supplier.abn_active === false) return false;
  if (supplier.opted_out === true) return false;
  if (supplier.source === "import") return false;
  if (supplier.licence_expires) {
    const expiry = new Date(supplier.licence_expires);
    if (!Number.isNaN(expiry.getTime()) && expiry.getTime() < now.getTime()) return false;
  }
  return true;
}

function coversTrade(supplier, trade) {
  const want = canonicalTrade(trade);
  if (!want) return false;
  return (supplier.trades || []).some((label) => canonicalTrade(label) === want);
}

function coversSuburb(supplier, suburb) {
  const want = suburbKey(suburb);
  return (supplier.suburbs || []).some((label) => suburbKey(label) === want);
}

function coversArea(supplier, report) {
  if (coversSuburb(supplier, report.suburb)) return true;
  return coversServiceArea({
    service_suburbs: supplier.service_suburbs || [],
    service_postcodes: supplier.service_postcodes || [],
    base_postcode: supplier.base_postcode,
    base_suburb: supplier.base_suburb,
    region: supplier.region,
  }, { suburb: report.suburb, postcode: report.postcode, region: report.region }).matched;
}

function takesUrgency(supplier, urgency) {
  if (urgency === "emergency" || urgency === "urgent") return supplier.handles_urgent === true;
  return true;
}

function tierFor(supplier, report, now) {
  const platform = isVerified(supplier, now);
  const agencyUnlocked = agencyDispatchUnlocked(supplier, report.agency_id);
  if (!platform && !agencyUnlocked) return 0;
  if (!coversTrade(supplier, report.trade) || !coversArea(supplier, report)) return 0;
  if (!takesUrgency(supplier, report.urgency)) return 0;
  const sameOffice = supplier.office_id === report.office_id && supplier.agency_id === report.agency_id;
  if (sameOffice && platform && supplier.is_preferred === true && supplier.usage_confirmed === true) return 1;
  if (agencyUnlocked) return 1;
  if (platform && (supplier.pool === "network" || supplier.pool === "directory") && (supplier.agency_id == null || supplier.agency_id === "")) return 2;
  return 0;
}

export function complianceSnapshot(supplier, at, agencyId) {
  const platform = supplier.licence_verified === true && supplier.insurance_verified === true;
  const link = agencyLinkFor(supplier, agencyId);
  const agency = !platform && agencyDispatchUnlocked(supplier, agencyId);
  return {
    captured_at: at,
    supplier_id: supplier.id,
    supplier_name: supplier.name,
    licence_number: supplier.licence_number || null,
    licence_status: supplier.licence_verified ? "verified" : "not_verified",
    licence_expires: supplier.licence_expires || null,
    abn: supplier.abn || null,
    abn_status: supplier.abn_active ? "active" : "not_confirmed",
    insurance_provider: supplier.insurance_provider || null,
    insurance_policy: supplier.insurance_policy || null,
    insurance_expires: supplier.insurance_expires || null,
    insurance_verified: supplier.insurance_verified === true,
    active: supplier.active === true,
    verification_kind: platform ? "platform" : agency ? "agency" : "unverified",
    verification_label: platform ? "Platform-verified" : agency ? "Agency-verified" : "Not verified",
    agency_id: agency ? (link?.org_id || agencyId) : null,
    agency_verified: agency,
    agency_verified_by: agency ? link?.agency_verified_by || null : null,
    agency_verified_at: agency ? link?.agency_verified_at || null : null,
    agency_verification_note: agency ? link?.agency_verification_note || null : null,
    agency_licence_checked: agency ? true : false,
    agency_insurance_sighted: agency ? true : false,
  };
}

export function publicSupplier(supplier) {
  return {
    id: supplier.id,
    name: supplier.name,
    tier: supplier.tier,
    trades: supplier.trades || [],
    suburbs: supplier.suburbs || [],
  };
}

export function rankSuppliers(report, candidates, { now = new Date(), excludeIds = [] } = {}) {
  const skip = new Set(excludeIds);
  const ranked = [];
  for (const supplier of candidates || []) {
    if (!supplier || skip.has(supplier.id)) continue;
    const tier = tierFor(supplier, report, now);
    if (!tier) continue;
    ranked.push({ ...supplier, tier });
  }
  ranked.sort((a, b) => {
    if (a.tier !== b.tier) return a.tier - b.tier;
    const aPlatform = a.licence_verified === true && a.insurance_verified === true ? 0 : 1;
    const bPlatform = b.licence_verified === true && b.insurance_verified === true ? 0 : 1;
    if (aPlatform !== bPlatform) return aPlatform - bPlatform;
    if (a.tier === 1) {
      const left = a.usage_confirmed_at || "";
      const right = b.usage_confirmed_at || "";
      if (left !== right) return right.localeCompare(left);
    }
    return String(a.name).localeCompare(String(b.name));
  });
  return ranked;
}

export function failureTags(report, candidates, now = new Date()) {
  const tags = new Set();
  let sawTrade = false;
  for (const supplier of candidates || []) {
    if (!supplier || supplier.source === "import") continue;
    if (!coversTrade(supplier, report.trade)) continue;
    sawTrade = true;
    if (!coversArea(supplier, report)) tags.add("suburb");
    else if (!isVerified(supplier, now)) {
      const expired = supplier.licence_expires && new Date(supplier.licence_expires).getTime() < now.getTime();
      tags.add(supplier.licence_verified !== true || expired ? "licence" : "insurance_or_active");
    }
    else if (!takesUrgency(supplier, report.urgency)) tags.add("urgency");
    else if (supplier.pool !== "network" && !(supplier.is_preferred === true && supplier.usage_confirmed === true)) tags.add("not_confirmed");
  }
  if (!sawTrade) tags.add("trade");
  return [...tags];
}

export function selectDispatch(report, candidates, options = {}) {
  const now = options.now || new Date();
  const excludeIds = options.excludeIds || [];
  const alreadyOffered = options.alreadyOffered || 0;
  const ranked = rankSuppliers(report, candidates, { now, excludeIds });
  const trade = canonicalTrade(report.trade) || "this trade";
  if (!ranked.length) {
    const failed = failureTags(report, candidates, now);
    return {
      matched: false,
      tier: null,
      supplier: null,
      queue: [],
      failed,
      reason: `No verified ${trade.toLowerCase()} covers ${report.suburb} for this job. An unverified spreadsheet row is never dispatched.`,
      quoteCap: quoteCap(alreadyOffered),
      fallback: options.fallback || [],
    };
  }
  const winner = ranked[0];
  const outreachCount = alreadyOffered + 1;
  return {
    matched: true,
    tier: winner.tier,
    supplier: publicSupplier(winner),
    compliance: complianceSnapshot(winner, now.toISOString(), report.agency_id),
    queue: ranked.map((supplier) => publicSupplier(supplier)),
    failed: [],
    reason: winner.tier === 1
      ? "Your office has used this tradie, the licence and insurance are verified, and they cover this suburb."
      : "No preferred tradie with confirmed use was available. Matched a verified tradie from the wider pool.",
    quoteCap: quoteCap(outreachCount),
    fallback: options.fallback || (winner.tier === 2 ? ["Tier 1 had no preferred usage-confirmed match."] : []),
  };
}
