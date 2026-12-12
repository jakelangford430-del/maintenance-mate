/**
 * Julia contractor standard v1.2.0 — field list and the 35 locked trade ids.
 * The trade ids are mapped onto Maintenance Mate's unified list in netlify/lib/trades.js (sync.sh copies it to app/assets/trades.js for the browser).
 * This file is the schema, not a contractor export.
 */
import { canonicalTrade } from "./trades.js";

export const SCHEMA_VERSION = "1.2.0";

/** Column order matches contractors.json records (48 fields). */
export const JULIA_FIELDS = [
  "record_type",
  "business_name",
  "legal_name",
  "abn",
  "abn_status",
  "abn_match_confidence",
  "trade_primary",
  "trade_secondary",
  "supplier_categories",
  "job_types",
  "base_suburb",
  "base_postcode",
  "state",
  "region",
  "street_address",
  "service_suburbs",
  "service_postcodes",
  "lat",
  "lng",
  "phone",
  "phone_alt",
  "email",
  "email_source",
  "email_found_on",
  "website",
  "website_status",
  "facebook",
  "instagram",
  "licence_type",
  "licence_number",
  "licence_status",
  "licence_expiry",
  "association",
  "franchise_brand",
  "after_hours",
  "strata_commercial",
  "short_stay_turnover",
  "verified_score",
  "verification_status",
  "verification_basis",
  "last_verified_date",
  "sources",
  "source_urls",
  "first_seen",
  "last_updated",
  "record_status",
  "schema_version",
  "contractor_id",
];

export const ARRAY_FIELDS = new Set([
  "trade_secondary",
  "supplier_categories",
  "job_types",
  "service_suburbs",
  "service_postcodes",
  "verification_basis",
  "sources",
  "source_urls",
]);

export const BOOL_FIELDS = new Set(["after_hours", "strata_commercial", "short_stay_turnover"]);

export const VERIFICATION_STATUSES = ["verified", "partial", "unverified"];

/** Every locked trade id, in taxonomy order, onto one canonical Maintenance Mate trade. */
export const JULIA_TRADE_TO_MM = {
  plumbing: "Plumbing & gas",
  gas_fitting: "Plumbing & gas",
  electrical: "Electrical",
  air_conditioning: "Air-con & heating",
  solar: "Electrical",
  carpentry: "Building & handyman",
  building: "Building & handyman",
  handyman: "Building & handyman",
  painting: "Painting",
  plastering: "Building & handyman",
  tiling: "Building & handyman",
  flooring: "Flooring",
  roofing: "Roofing & gutters",
  glazing: "Glass & windows",
  bricklaying: "Building & handyman",
  concreting: "Building & handyman",
  fencing: "Fencing & gates",
  landscaping: "Garden & trees",
  gardening: "Garden & trees",
  reticulation: "Garden & trees",
  tree_services: "Garden & trees",
  pool_spa: "Pools",
  cleaning: "Cleaning & carpets",
  carpet_cleaning: "Cleaning & carpets",
  window_cleaning: "Cleaning & carpets",
  pressure_cleaning: "Pressure cleaning",
  pest_control: "Pest control",
  locksmith: "Locks & security",
  rubbish_removal: "Other",
  asbestos_demolition: "Other",
  earthmoving: "Other",
  scaffolding: "Other",
  antenna_security: "Locks & security",
  building_inspection: "Other",
  appliance_repair: "Appliances",
};

export const JULIA_TRADE_IDS = Object.keys(JULIA_TRADE_TO_MM);

const MM_TO_JULIA = new Map();
for (const [id, label] of Object.entries(JULIA_TRADE_TO_MM)) {
  if (!MM_TO_JULIA.has(label)) MM_TO_JULIA.set(label, id);
}

export function juliaTradeForLabel(label) {
  const canonical = canonicalTrade(label);
  if (!canonical) return null;
  return MM_TO_JULIA.get(canonical) || null;
}

export function mmTradesFromJulia(record) {
  const ids = [record?.trade_primary, ...(record?.trade_secondary || [])].filter(Boolean);
  const labels = [];
  for (const id of ids) {
    const label = JULIA_TRADE_TO_MM[id];
    if (label && !labels.includes(label)) labels.push(label);
  }
  return labels;
}

/** Last 9 dialled digits. 1300/1800 numbers are shared by franchises and are not a match key. */
export function phoneLast9(phone) {
  const digits = String(phone || "").replace(/\D/g, "");
  if (digits.length < 9) return null;
  if (/^(61|0)?1[38]00/.test(digits)) return null;
  return digits.slice(-9);
}

export function normPlace(value) {
  return String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function wholeWord(entry, want) {
  const have = ` ${normPlace(entry)} `;
  const need = normPlace(want);
  if (!need) return false;
  return have.includes(` ${need} `);
}

/**
 * service_suburbs in the v1.2.0 export is often one entry, and that entry is
 * sometimes a street address. A clean suburb name matches exactly. An address
 * matches only when the suburb is written in it.
 */
export function suburbEntryMatches(entry, suburb) {
  const want = normPlace(suburb);
  const have = normPlace(entry);
  if (!want || !have) return false;
  if (have === want) return true;
  if (/\d/.test(String(entry)) || String(entry).includes(",")) return wholeWord(entry, suburb);
  return false;
}

/** Region labels such as "Mandurah surrounds (Pinjarra)" cover the named places. */
export function regionCovers(region, suburb) {
  const have = normPlace(region);
  const want = normPlace(suburb);
  if (!have || !want) return false;
  if (have === want) return true;
  if (have.startsWith(`${want} `)) return true;
  if (/[/(]/.test(String(region))) return wholeWord(region, suburb);
  return false;
}

export function coversServiceArea(record, place) {
  const suburb = place?.suburb || "";
  const postcode = String(place?.postcode || "").trim();
  const region = place?.region || "";
  if (postcode) {
    const codes = [...(record?.service_postcodes || []), record?.base_postcode].filter(Boolean).map(String);
    if (codes.includes(postcode)) return { matched: true, via: "postcode" };
  }
  const suburbs = [...(record?.service_suburbs || []), record?.base_suburb].filter(Boolean);
  if (suburbs.some((entry) => suburbEntryMatches(entry, suburb))) return { matched: true, via: "suburb" };
  if (regionCovers(record?.region, suburb) || (region && regionCovers(record?.region, region))) {
    return { matched: true, via: "region" };
  }
  if (region && suburbs.some((entry) => suburbEntryMatches(entry, region))) return { matched: true, via: "suburb" };
  return { matched: false, via: null };
}

export function splitList(value) {
  if (Array.isArray(value)) return value.map((item) => String(item).trim()).filter(Boolean);
  return String(value || "")
    .split(";")
    .map((item) => item.trim())
    .filter(Boolean);
}
