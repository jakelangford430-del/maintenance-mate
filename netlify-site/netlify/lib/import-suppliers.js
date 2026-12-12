/**
 * Day-one supplier import. is_preferred is taken from the sheet.
 * usage_confirmed is never set here — a named staff member confirms use later.
 * Imported rows stay unverified and are not platform-dispatchable.
 */
import { canonicalTrade, classifyTrade } from "../../../app/assets/trades.js";
import { parseCsv } from "./directory-loader.js";
import { JULIA_FIELDS, juliaTradeForLabel, mmTradesFromJulia, phoneLast9, splitList } from "./julia-schema.js";
import { linkDirectoryContractor } from "./directory.js";

export const PLATINUM_HEADERS = [
  "row_type", "supplier_id", "business_name", "contact_name", "trade", "regions_covered", "mobile",
  "email_jobs", "email_accounts", "preferred_channel", "after_hours_number", "abn", "abn_checked_date",
  "gst_registered", "licence_type", "licence_number", "licence_register_checked_date", "licence_expiry",
  "public_liability_insurer", "public_liability_amount", "public_liability_expiry", "workers_comp_expiry",
  "swms_on_file", "agency_relationship_disclosed", "rate_hourly_ex_gst", "call_out_fee_ex_gst",
  "after_hours_rate_ex_gst", "payment_terms", "panel_status", "jobs_requested", "quotes_received",
  "avg_quote_turnaround_hrs", "avg_first_response_hrs", "jobs_won", "on_time_attendance_pct",
  "urgent_24_48h_met_pct", "invoice_over_quote_count", "callbacks_30d", "completion_docs_complete_pct",
  "pm_rating_1_5", "tenant_rating_1_5", "last_job_date", "last_review_date", "notes",
];

const INTERNAL = [
  "business_name", "contact_name", "phone", "email", "abn", "trade", "suburbs", "postcodes", "region",
  "licence_type", "licence_number", "licence_expiry", "insurance_provider", "insurance_policy",
  "insurance_expiry", "after_hours", "is_preferred", "notes", "external_id",
];

const PLATINUM_MAP = {
  business_name: "business_name",
  contact_name: "contact_name",
  phone: "mobile",
  email: "email_jobs",
  abn: "abn",
  trade: "trade",
  region: "regions_covered",
  suburbs: "regions_covered",
  licence_type: "licence_type",
  licence_number: "licence_number",
  licence_expiry: "licence_expiry",
  insurance_provider: "public_liability_insurer",
  insurance_policy: "public_liability_amount",
  insurance_expiry: "public_liability_expiry",
  after_hours: "after_hours_number",
  is_preferred: "panel_status",
  notes: "notes",
  external_id: "supplier_id",
};

const JULIA_MAP = {
  business_name: "business_name",
  phone: "phone",
  email: "email",
  abn: "abn",
  trade: "trade_primary",
  suburbs: "service_suburbs",
  postcodes: "service_postcodes",
  region: "region",
  licence_type: "licence_type",
  licence_number: "licence_number",
  licence_expiry: "licence_expiry",
  after_hours: "after_hours",
  external_id: "contractor_id",
};

export function detectImportFormat(headers) {
  const set = new Set(headers);
  if (set.has("contractor_id") && set.has("verification_status") && set.has("schema_version")) return "julia_v1.2.0";
  if (set.has("panel_status") && set.has("public_liability_insurer") && set.has("supplier_id")) return "platinum";
  return "custom";
}

export function suggestMapping(headers) {
  const format = detectImportFormat(headers);
  const suggested = {};
  const source = format === "platinum" ? PLATINUM_MAP : format === "julia_v1.2.0" ? JULIA_MAP : {};
  for (const [internal, header] of Object.entries(source)) {
    if (headers.includes(header)) suggested[internal] = header;
  }
  if (format === "custom") {
    for (const header of headers) {
      const key = header.trim().toLowerCase().replace(/\s+/g, "_");
      if (INTERNAL.includes(key) && !suggested[key]) suggested[key] = header;
    }
  }
  return { format, suggested, fields: INTERNAL };
}

export function mapFreeformTrades(value) {
  const parts = splitList(String(value || "").replace(/\//g, ";"));
  const labels = [];
  for (const part of parts) {
    const cleaned = part.replace(/\(.*\)/g, "").trim();
    const direct = canonicalTrade(part) || canonicalTrade(cleaned);
    if (direct) { if (!labels.includes(direct)) labels.push(direct); continue; }
    const julia = mmTradesFromJulia({ trade_primary: part, trade_secondary: [] });
    if (julia.length) { for (const label of julia) if (!labels.includes(label)) labels.push(label); continue; }
    const guessed = classifyTrade(cleaned || part);
    if (guessed.trade !== "Other" && !labels.includes(guessed.trade)) labels.push(guessed.trade);
  }
  return labels;
}

function preferredFrom(value) {
  const text = String(value || "").trim().toLowerCase();
  if (!text) return false;
  if (["true", "yes", "y", "1", "preferred"].includes(text)) return true;
  if (text.startsWith("preferred")) return true;
  return false;
}

function cleanAbn(value) {
  const digits = String(value || "").replace(/\D/g, "");
  return digits.length === 11 ? digits : null;
}

export function rowsFromCsv(text) {
  const table = parseCsv(text);
  if (!table.length) return { headers: [], rows: [] };
  const headers = table[0].map((header) => header.trim());
  const rows = table.slice(1).map((cells) => {
    const row = {};
    headers.forEach((header, index) => { row[header] = cells[index] == null ? "" : String(cells[index]).trim(); });
    return row;
  });
  return { headers, rows };
}

export function previewImport(text) {
  const { headers, rows } = rowsFromCsv(text);
  const mapping = suggestMapping(headers);
  return {
    ...mapping,
    headers,
    row_count: rows.length,
    sample_rows: rows.slice(0, 5),
  };
}

export function commitImport({ rows, mapping, orgId, directory = [], uploadId, now = new Date().toISOString() }) {
  const created = [];
  const rejected = [];
  rows.forEach((row, index) => {
    const pick = (field) => {
      const header = mapping?.[field];
      if (!header) return "";
      return row[header] == null ? "" : String(row[header]).trim();
    };
    const business = pick("business_name");
    const phone = pick("phone");
    const email = pick("email").toLowerCase();
    if (!business || (!phone && !email)) {
      rejected.push({ row: index + 2, reason: "Business name and a phone or email are required." });
      return;
    }
    const trades = mapFreeformTrades(pick("trade"));
    const juliaTrades = trades.map((label) => juliaTradeForLabel(label)).filter(Boolean);
    const suburbs = splitList(pick("suburbs")).filter((item) => !/^\d/.test(item) || item.includes(","));
    const postcodes = splitList(pick("postcodes")).filter((item) => /^\d{4}$/.test(item.replace(/\s/g, "")));
    const regions = splitList(pick("region"));
    const abn = cleanAbn(pick("abn"));
    const draft = { business_name: business, phone, abn, email };
    const directoryId = linkDirectoryContractor(draft, directory);
    const id = `org_${orgId}_${directoryId || pick("external_id") || `row${index + 1}`}`.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 80);
    created.push({
      id,
      org_id: orgId,
      directory_contractor_id: directoryId,
      upload_id: uploadId || null,
      business_name: business,
      contact_name: pick("contact_name") || null,
      abn,
      phone: phone || null,
      phone_last9: phoneLast9(phone),
      email: email || null,
      trades: trades.length ? trades : ["Other"],
      trade_primary: juliaTrades[0] || null,
      trade_secondary: juliaTrades.slice(1),
      service_suburbs: suburbs,
      service_postcodes: postcodes,
      region: regions[0] || pick("region") || null,
      licence_type: pick("licence_type") || null,
      licence_number: pick("licence_number") || null,
      licence_expiry: pick("licence_expiry") || null,
      insurance_provider: pick("insurance_provider") || null,
      insurance_policy: pick("insurance_policy") || null,
      insurance_expiry: pick("insurance_expiry") || null,
      after_hours: Boolean(pick("after_hours")),
      is_preferred: preferredFrom(pick("is_preferred")),
      usage_confirmed: false,
      usage_confirmed_by: null,
      usage_confirmed_at: null,
      confirmed_job_ref: null,
      agency_verified: false,
      agency_verified_by: null,
      agency_verified_at: null,
      agency_verification_note: null,
      agency_licence_checked: false,
      agency_insurance_sighted: false,
      notes: pick("notes") || null,
      source: "import",
      record_status: "active",
      verification_status: "unverified",
      created_at: now,
    });
  });
  return { created, rejected };
}

export function validateUsageConfirmation(input) {
  const confirmed = input?.usage_confirmed === true;
  const by = String(input?.usage_confirmed_by || "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 80);
  const at = String(input?.usage_confirmed_at || "").trim();
  const ref = String(input?.confirmed_job_ref || "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 40);
  if (!confirmed) {
    return { ok: true, patch: { usage_confirmed: false, usage_confirmed_by: null, usage_confirmed_at: null, confirmed_job_ref: null } };
  }
  if (!by || !/^\d{4}-\d{2}-\d{2}$/.test(at) || !ref) {
    return { ok: false, error: "Confirming use needs the staff member's name, the date, and a job reference." };
  }
  return { ok: true, patch: { usage_confirmed: true, usage_confirmed_by: by, usage_confirmed_at: at, confirmed_job_ref: ref } };
}

export { JULIA_FIELDS };
