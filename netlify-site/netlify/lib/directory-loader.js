/**
 * Load Julia v1.2.0 contractors.json or contractors.csv as-is.
 * verification_status is preserved. Platform licence_verified and
 * insurance_verified stay false: Julia's "verified" is not the dispatch gate.
 */
import { readFile } from "node:fs/promises";
import {
  ARRAY_FIELDS,
  BOOL_FIELDS,
  JULIA_FIELDS,
  SCHEMA_VERSION,
  VERIFICATION_STATUSES,
  mmTradesFromJulia,
  phoneLast9,
  splitList,
} from "./julia-schema.js";

const NULLISH = new Set(["", "null", "none"]);

export function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  const src = String(text || "").replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') { cell += '"'; i += 1; }
        else quoted = false;
      } else cell += ch;
      continue;
    }
    if (ch === '"') { quoted = true; continue; }
    if (ch === ",") { row.push(cell); cell = ""; continue; }
    if (ch === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; continue; }
    if (ch === "\r") continue;
    cell += ch;
  }
  if (cell.length || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((item) => item.some((value) => String(value).trim() !== ""));
}

function coerce(field, raw) {
  if (raw == null) return ARRAY_FIELDS.has(field) ? [] : null;
  const text = String(raw).trim();
  if (ARRAY_FIELDS.has(field)) return splitList(text);
  if (BOOL_FIELDS.has(field)) return text.toLowerCase() === "true" || text === "1";
  if (NULLISH.has(text.toLowerCase())) return null;
  if (field === "verified_score") return Number(text);
  if (field === "lat" || field === "lng") return text === "" ? null : Number(text);
  return text;
}

function normaliseRecord(raw, index) {
  const record = {};
  for (const field of JULIA_FIELDS) {
    const value = raw[field];
    if (ARRAY_FIELDS.has(field)) record[field] = Array.isArray(value) ? value.map((item) => String(item).trim()).filter(Boolean) : splitList(value);
    else if (BOOL_FIELDS.has(field)) record[field] = value === true || value === "true" || value === "1";
    else if (value == null || value === "") record[field] = null;
    else record[field] = value;
  }
  if (typeof raw.verified_score === "number") record.verified_score = raw.verified_score;
  else if (record.verified_score != null && record.verified_score !== "") record.verified_score = Number(record.verified_score);
  const errors = [];
  if (!/^MM[CS]-[0-9a-f]{12}$/.test(record.contractor_id || "")) errors.push(`row ${index}: contractor_id`);
  if (!VERIFICATION_STATUSES.includes(record.verification_status)) errors.push(`row ${index}: verification_status`);
  if (record.schema_version && record.schema_version !== SCHEMA_VERSION) errors.push(`row ${index}: schema_version`);
  if (!record.business_name) errors.push(`row ${index}: business_name`);
  record.schema_version = SCHEMA_VERSION;
  record.phone_last9 = phoneLast9(record.phone);
  record.mm_trades = mmTradesFromJulia(record);
  record.registration_status = "directory";
  record.licence_verified = false;
  record.insurance_verified = false;
  record.insurance_provider = null;
  record.insurance_policy = null;
  record.insurance_expiry = null;
  record.contact_name = null;
  record.pool = "directory";
  record.source = "directory";
  return { record, errors };
}

export function loadDirectoryPayload(payload) {
  const recordsIn = Array.isArray(payload) ? payload : payload?.records;
  if (!Array.isArray(recordsIn)) return { ok: false, errors: ["Expected a records array or a v1.2.0 export object."], records: [] };
  const schema = Array.isArray(payload) ? SCHEMA_VERSION : (payload.schema_version || SCHEMA_VERSION);
  const errors = [];
  if (schema !== SCHEMA_VERSION) errors.push("schema_version");
  const records = [];
  recordsIn.forEach((raw, index) => {
    const parsed = normaliseRecord(raw, index + 1);
    errors.push(...parsed.errors);
    if (!parsed.errors.length) records.push(parsed.record);
  });
  return summarise(records, errors, schema);
}

export function loadDirectoryCsv(text) {
  const table = parseCsv(text);
  if (!table.length) return { ok: false, errors: ["Empty CSV."], records: [] };
  const headers = table[0].map((header) => header.trim());
  const missing = ["contractor_id", "verification_status", "business_name"].filter((field) => !headers.includes(field));
  if (missing.length) return { ok: false, errors: missing.map((field) => `missing column ${field}`), records: [] };
  const records = [];
  const errors = [];
  for (let i = 1; i < table.length; i++) {
    const raw = {};
    headers.forEach((header, col) => { if (JULIA_FIELDS.includes(header)) raw[header] = coerce(header, table[i][col]); });
    const parsed = normaliseRecord(raw, i + 1);
    errors.push(...parsed.errors);
    if (!parsed.errors.length) records.push(parsed.record);
  }
  return summarise(records, errors, SCHEMA_VERSION);
}

function summarise(records, errors, schema) {
  const byStatus = { verified: 0, partial: 0, unverified: 0 };
  for (const record of records) byStatus[record.verification_status] += 1;
  return { ok: errors.length === 0, schema_version: schema, records, errors, byStatus, count: records.length };
}

export async function loadDirectoryFile(file) {
  const text = await readFile(file, "utf8");
  if (file.endsWith(".csv")) return loadDirectoryCsv(text);
  return loadDirectoryPayload(JSON.parse(text));
}

export function countsOnly(result) {
  return { count: result.count, byStatus: result.byStatus, schema_version: result.schema_version, errors: result.errors.length, ok: result.ok };
}
