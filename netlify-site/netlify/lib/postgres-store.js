/**
 * Postgres adapter for Slice 1 + Slice 2.
 * Uses DATABASE_URL (Supabase, Neon, or Netlify Postgres) and the SQL migrations.
 * Arrays and JSON are stored in the columns those migrations declare.
 */
import { AGENCIES, OFFICES, PROPERTIES, SUPPLIERS } from "./seed.js";
import { JULIA_FIELDS } from "./julia-schema.js";

const DIRECTORY_EXTRAS = [
  "phone_last9", "registration_status", "contact_name", "mm_trades",
  "licence_verified", "insurance_verified", "insurance_provider", "insurance_policy",
  "insurance_expiry", "insurance_document_key",
];
const DIRECTORY_COLUMNS = [...JULIA_FIELDS, ...DIRECTORY_EXTRAS];
const DIRECTORY_ARRAYS = new Set(["trade_secondary", "supplier_categories", "job_types", "service_suburbs", "service_postcodes", "verification_basis", "sources", "source_urls", "mm_trades"]);
const DIRECTORY_DATES = new Set(["licence_expiry", "last_verified_date", "first_seen", "last_updated", "insurance_expiry"]);

const ORG_COLUMNS = [
  "id", "org_id", "directory_contractor_id", "supplier_id", "upload_id", "business_name", "contact_name",
  "abn", "trade_primary", "trade_secondary", "trades", "region", "service_suburbs", "service_postcodes",
  "phone", "email", "licence_type", "licence_number", "licence_expiry", "after_hours", "record_status",
  "is_preferred", "usage_confirmed", "usage_confirmed_by", "usage_confirmed_at", "confirmed_job_ref",
  "notes", "phone_last9", "source", "agency_verified", "agency_verified_by", "agency_verified_at",
  "agency_verification_note", "agency_licence_checked", "agency_insurance_sighted",
  "insurance_provider", "insurance_policy", "insurance_expiry",
];
const ORG_ARRAYS = new Set(["trade_secondary", "trades", "service_suburbs", "service_postcodes"]);

function jsonb(value) {
  if (value == null) return null;
  if (typeof value === "string") return value;
  return JSON.stringify(value);
}

function day(value) {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

function stamp(value) {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function mapDirectory(row) {
  if (!row) return null;
  const record = { ...row };
  for (const field of DIRECTORY_DATES) record[field] = day(row[field]);
  record.loaded_at = stamp(row.loaded_at);
  return record;
}

function mapOrg(row) {
  if (!row) return null;
  return {
    ...row,
    licence_expiry: day(row.licence_expiry),
    insurance_expiry: day(row.insurance_expiry),
    usage_confirmed_at: day(row.usage_confirmed_at),
    agency_verified_at: stamp(row.agency_verified_at),
    created_at: stamp(row.created_at),
    updated_at: stamp(row.updated_at),
  };
}

function mapOffice(row) {
  return {
    id: row.id,
    agency_id: row.agency_id,
    name: row.name,
    retention_years: row.retention_years,
    after_hours_emergency_phone: row.after_hours_phone || { enabled: false, phone: "" },
    emergency_contacts: row.emergency_contacts || [],
    example: row.example === true,
  };
}

function mapProperty(row) {
  return { ...row, example: row.example === true };
}

function mapSupplier(row) {
  return {
    ...row,
    trades: row.trades || [],
    suburbs: row.suburbs || [],
    usage_confirmed_at: day(row.usage_confirmed_at),
    licence_expires: day(row.licence_expires),
    insurance_expires: day(row.insurance_expires),
  };
}

function mapReport(row) {
  if (!row) return null;
  return {
    ...row,
    n: Number(row.n),
    p1: row.p1 === true,
    photos: row.photos || [],
    quoted_price: row.quoted_price == null ? null : Number(row.quoted_price),
    created_at: stamp(row.created_at),
    responded_at: stamp(row.responded_at),
  };
}

function mapDispatch(row) {
  if (!row) return null;
  return {
    ...row,
    quoted_price: row.quoted_price == null ? null : Number(row.quoted_price),
    created_at: stamp(row.created_at),
    responded_at: stamp(row.responded_at),
  };
}

export function createPostgresStore(connectionString, pool) {
  let client = pool;
  let ready;

  async function query(text, params = []) {
    client ??= await connect(connectionString);
    const result = await client.query(text, params);
    return result.rows;
  }

  async function ensure() {
    ready ??= seed(query);
    await ready;
  }

  function valuesFor(record, columns, arrays, dates) {
    return columns.map((column) => {
      const value = record[column];
      if (arrays.has(column)) return asArray(value);
      if (dates.has(column)) return value ? day(value) : null;
      if (value === undefined) return null;
      return value;
    });
  }

  return {
    async listProperties() {
      await ensure();
      return (await query(`SELECT * FROM property ORDER BY token`)).map(mapProperty);
    },
    async getProperty(token) {
      await ensure();
      const rows = await query(`SELECT * FROM property WHERE token = $1 OR slug = $1 LIMIT 1`, [String(token || "")]);
      return rows[0] ? mapProperty(rows[0]) : null;
    },
    async listSuppliers() {
      await ensure();
      return (await query(`SELECT * FROM supplier ORDER BY name`)).map(mapSupplier);
    },
    async getSupplier(id) {
      await ensure();
      const rows = await query(`SELECT * FROM supplier WHERE id = $1`, [id]);
      return rows[0] ? mapSupplier(rows[0]) : null;
    },
    async updateSupplier(id, patch) {
      await ensure();
      const saved = await updateRow(query, "supplier", "id", id, patch, [
        "is_preferred", "usage_confirmed", "usage_confirmed_at", "usage_confirmed_by", "confirmed_job_ref",
        "licence_verified", "licence_number", "licence_expires", "insurance_verified", "active",
      ]);
      return saved ? mapSupplier(saved) : null;
    },
    async getOffice(id) {
      await ensure();
      const rows = await query(`SELECT * FROM office WHERE id = $1`, [id]);
      return rows[0] ? mapOffice(rows[0]) : null;
    },
    async saveOffice(id, patch) {
      await ensure();
      const current = await query(`SELECT * FROM office WHERE id = $1`, [id]);
      if (!current[0]) return null;
      const phone = patch.after_hours_emergency_phone ?? current[0].after_hours_phone;
      const contacts = patch.emergency_contacts ?? current[0].emergency_contacts;
      const rows = await query(
        `UPDATE office SET after_hours_phone = $2::jsonb, emergency_contacts = $3::jsonb WHERE id = $1 RETURNING *`,
        [id, JSON.stringify(phone), JSON.stringify(contacts)],
      );
      return mapOffice(rows[0]);
    },
    async nextNumber() {
      await ensure();
      const rows = await query(`SELECT nextval('mm_report_n_seq')::int AS n`);
      return rows[0].n;
    },
    async insertReport(report) {
      await ensure();
      await query(
        `INSERT INTO mm_report (
          id, n, wo, token, agency_id, agency_name, office_id, office_name, property_token, address, suburb,
          postcode, region, description, access_notes, location, urgency, urgency_label, expectation, triage, p1,
          trade, triage_reason, photos, voice, tenant_name, tenant_contact, status, supplier_id, supplier_name,
          dispatch_id, quoted_price, response_note, responded_at, created_at
        ) VALUES (
          $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24::jsonb,$25::jsonb,
          $26,$27,$28,$29,$30,$31,$32,$33,$34,$35
        )`,
        [
          report.id, report.n, report.wo, report.token, report.agency_id, report.agency_name, report.office_id,
          report.office_name, report.property_token, report.address, report.suburb, report.postcode, report.region,
          report.description, report.access_notes, report.location, report.urgency, report.urgency_label,
          report.expectation, report.triage, report.p1 === true, report.trade, report.triage_reason,
          JSON.stringify(report.photos || []), report.voice ? JSON.stringify(report.voice) : null,
          report.tenant_name, report.tenant_contact, report.status, report.supplier_id, report.supplier_name,
          report.dispatch_id, report.quoted_price, report.response_note, report.responded_at, report.created_at,
        ],
      );
      return mapReport(report);
    },
    async updateReport(id, patch) {
      await ensure();
      const saved = await updateRow(query, "mm_report", "id", id, {
        ...patch,
        photos: patch.photos == null ? undefined : jsonb(patch.photos),
        voice: patch.voice === undefined ? undefined : patch.voice ? jsonb(patch.voice) : null,
      }, [
        "status", "supplier_id", "supplier_name", "dispatch_id", "quoted_price", "response_note", "responded_at",
        "description", "access_notes", "trade", "photos", "voice",
      ]);
      if (!saved) {
        const byWo = await query(`SELECT id FROM mm_report WHERE wo = $1`, [id]);
        if (!byWo[0]) return null;
        return this.updateReport(byWo[0].id, patch);
      }
      return mapReport(saved);
    },
    async getReport(id) {
      await ensure();
      const rows = await query(`SELECT * FROM mm_report WHERE id = $1 OR wo = $1 OR token = $1 LIMIT 1`, [id]);
      return mapReport(rows[0]);
    },
    async insertDispatch(dispatch) {
      await ensure();
      await query(
        `INSERT INTO mm_dispatch (
          id, report_id, supplier_id, supplier_name, tier, status, reason, filters, fallback, queue, quote_cap,
          compliance_snapshot, notification, token, quoted_price, response_note, availability, decline_reason,
          responded_at, created_at
        ) VALUES (
          $1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9::jsonb,$10::jsonb,$11::jsonb,$12::jsonb,$13::jsonb,$14,$15,$16,$17,$18,$19,$20
        )`,
        [
          dispatch.id, dispatch.report_id, dispatch.supplier_id, dispatch.supplier_name, dispatch.tier, dispatch.status,
          dispatch.reason, JSON.stringify(dispatch.filters || null), JSON.stringify(dispatch.fallback || []),
          JSON.stringify(dispatch.queue || []), JSON.stringify(dispatch.quote_cap || null),
          JSON.stringify(dispatch.compliance_snapshot || {}), JSON.stringify(dispatch.notification || null),
          dispatch.token, dispatch.quoted_price, dispatch.response_note, dispatch.availability, dispatch.decline_reason,
          dispatch.responded_at, dispatch.created_at,
        ],
      );
      return dispatch;
    },
    async updateDispatch(id, patch) {
      await ensure();
      const saved = await updateRow(query, "mm_dispatch", "id", id, patch, [
        "status", "quoted_price", "response_note", "availability", "decline_reason", "responded_at",
      ]);
      return saved ? mapDispatch(saved) : null;
    },
    async getDispatch(id) {
      await ensure();
      const rows = await query(`SELECT * FROM mm_dispatch WHERE id = $1`, [id]);
      return mapDispatch(rows[0]);
    },
    async listDispatches(reportId) {
      await ensure();
      return (await query(`SELECT * FROM mm_dispatch WHERE report_id = $1 ORDER BY created_at, id`, [reportId])).map(mapDispatch);
    },
    async addEvent(event) {
      await ensure();
      await query(
        `INSERT INTO mm_event (id, report_id, kind, at, summary, data) VALUES ($1,$2,$3,$4,$5,$6::jsonb)`,
        [event.id, event.report_id, event.kind, event.at, event.summary, JSON.stringify(event.data || {})],
      );
      return event;
    },
    async listEvents(reportId) {
      await ensure();
      const rows = await query(`SELECT * FROM mm_event WHERE report_id = $1 ORDER BY at, id`, [reportId]);
      return rows.map((row) => ({ ...row, at: stamp(row.at) }));
    },
    async putFile(file) {
      await ensure();
      const bytes = Buffer.from(file.bytes || []).toString("base64");
      await query(
        `INSERT INTO mm_file (key, report_id, mime, name, bytes_b64) VALUES ($1,$2,$3,$4,$5)
         ON CONFLICT (key) DO UPDATE SET mime = EXCLUDED.mime, name = EXCLUDED.name, bytes_b64 = EXCLUDED.bytes_b64`,
        [file.key, file.report_id, file.mime, file.name, bytes],
      );
      return { key: file.key, mime: file.mime, name: file.name, report_id: file.report_id };
    },
    async getFile(key) {
      await ensure();
      const rows = await query(`SELECT * FROM mm_file WHERE key = $1`, [key]);
      if (!rows[0]) return null;
      return { key: rows[0].key, report_id: rows[0].report_id, mime: rows[0].mime, name: rows[0].name, bytes: Buffer.from(rows[0].bytes_b64 || "", "base64") };
    },
    async listAgencies() {
      await ensure();
      return query(`SELECT * FROM mm_agencies ORDER BY name`);
    },
    async getAgency(id) {
      await ensure();
      const rows = await query(`SELECT * FROM mm_agencies WHERE id = $1`, [id]);
      return rows[0] || null;
    },
    async listDirectory() {
      await ensure();
      return (await query(`SELECT * FROM mm_directory_contractors ORDER BY business_name`)).map(mapDirectory);
    },
    async getDirectoryContractor(id) {
      await ensure();
      const rows = await query(`SELECT * FROM mm_directory_contractors WHERE contractor_id = $1`, [id]);
      return mapDirectory(rows[0]);
    },
    async upsertDirectoryContractors(records) {
      await ensure();
      const columns = DIRECTORY_COLUMNS;
      const assignments = columns.filter((column) => column !== "contractor_id").map((column) => `${column} = EXCLUDED.${column}`);
      const sql = `INSERT INTO mm_directory_contractors (${columns.join(", ")}) VALUES (${columns.map((_, index) => `$${index + 1}`).join(", ")})
        ON CONFLICT (contractor_id) DO UPDATE SET ${assignments.join(", ")}, loaded_at = NOW()`;
      for (const record of records || []) {
        await query(sql, valuesFor(record, columns, DIRECTORY_ARRAYS, DIRECTORY_DATES));
      }
      return (records || []).length;
    },
    async listOrgContractors(orgId) {
      await ensure();
      const rows = orgId
        ? await query(`SELECT * FROM mm_organisation_contractors WHERE org_id = $1 ORDER BY business_name`, [orgId])
        : await query(`SELECT * FROM mm_organisation_contractors ORDER BY business_name`);
      return rows.map(mapOrg);
    },
    async getOrgContractor(id) {
      await ensure();
      const rows = await query(`SELECT * FROM mm_organisation_contractors WHERE id = $1`, [id]);
      return mapOrg(rows[0]);
    },
    async upsertOrgContractor(link) {
      await ensure();
      const columns = ORG_COLUMNS;
      const dates = new Set(["licence_expiry", "insurance_expiry", "usage_confirmed_at"]);
      const assignments = columns.filter((column) => column !== "id").map((column) => `${column} = EXCLUDED.${column}`);
      const sql = `INSERT INTO mm_organisation_contractors (${columns.join(", ")}) VALUES (${columns.map((_, index) => `$${index + 1}`).join(", ")})
        ON CONFLICT (id) DO UPDATE SET ${assignments.join(", ")} RETURNING *`;
      const rows = await query(sql, valuesFor(link, columns, ORG_ARRAYS, dates));
      return mapOrg(rows[0]);
    },
    async listNotifications(orgId) {
      await ensure();
      const rows = orgId
        ? await query(`SELECT * FROM mm_area_notifications WHERE org_id = $1 ORDER BY created_at`, [orgId])
        : await query(`SELECT * FROM mm_area_notifications ORDER BY created_at`);
      return rows.map((row) => ({ ...row, created_at: stamp(row.created_at) }));
    },
    async upsertNotification(note) {
      await ensure();
      const rows = await query(
        `INSERT INTO mm_area_notifications (id, org_id, contractor_id, matched_suburbs, trade_label, business_name, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7)
         ON CONFLICT (id) DO UPDATE SET matched_suburbs = EXCLUDED.matched_suburbs, trade_label = EXCLUDED.trade_label
         RETURNING *`,
        [note.id, note.org_id, note.contractor_id, asArray(note.matched_suburbs), note.trade_label, note.business_name, note.created_at],
      );
      return { ...rows[0], created_at: stamp(rows[0].created_at) };
    },
    async insertUpload(upload) {
      await ensure();
      const rows = await query(
        `INSERT INTO mm_contractor_uploads (id, org_id, filename, rows_total, created_at) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
        [upload.id, upload.org_id, upload.filename || null, upload.rows_total || 0, upload.created_at],
      );
      return rows[0];
    },
  };
}

async function connect(connectionString) {
  const pg = await import("pg");
  const Pool = pg.default?.Pool || pg.Pool;
  return new Pool({ connectionString, max: 3 });
}

async function seed(query) {
  const existing = await query(`SELECT id FROM office LIMIT 1`);
  const haveSuppliers = await query(`SELECT id FROM supplier LIMIT 1`);
  if (!existing.length) {
    for (const office of OFFICES) {
      await query(
        `INSERT INTO office (id, agency_id, name, after_hours_phone, emergency_contacts, retention_years, example)
         VALUES ($1,$2,$3,$4::jsonb,$5::jsonb,$6,TRUE) ON CONFLICT (id) DO NOTHING`,
        [office.id, office.agency_id, office.name, JSON.stringify(office.after_hours_emergency_phone), JSON.stringify(office.emergency_contacts), office.retention_years],
      );
    }
    for (const property of PROPERTIES) {
      await query(
        `INSERT INTO property (token, slug, agency_id, agency_name, office_id, office_name, address, suburb, example, label, postcode, region)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,TRUE,$9,$10,$11) ON CONFLICT (token) DO NOTHING`,
        [property.token, property.slug, property.agency_id, property.agency_name, property.office_id, property.office_name, property.address, property.suburb, property.label, property.postcode, property.region],
      );
    }
  }
  if (!haveSuppliers.length) {
    for (const supplier of SUPPLIERS) {
      await query(
        `INSERT INTO supplier (
          id, agency_id, office_id, name, trades, suburbs, is_preferred, usage_confirmed, usage_confirmed_at,
          usage_confirmed_by, confirmed_job_ref, licence_verified, licence_number, licence_expires, abn, abn_active,
          insurance_verified, insurance_provider, insurance_policy, insurance_expires, active, handles_urgent,
          opted_out, source, pool, phone, email
        ) VALUES (
          $1,$2,$3,$4,$5::jsonb,$6::jsonb,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27
        ) ON CONFLICT (id) DO NOTHING`,
        [
          supplier.id, supplier.agency_id, supplier.office_id, supplier.name, JSON.stringify(supplier.trades), JSON.stringify(supplier.suburbs),
          supplier.is_preferred === true, supplier.usage_confirmed === true, supplier.usage_confirmed_at || null,
          supplier.usage_confirmed_by || null, supplier.confirmed_job_ref || null, supplier.licence_verified === true,
          supplier.licence_number || null, supplier.licence_expires || null, supplier.abn || null, supplier.abn_active === true,
          supplier.insurance_verified === true, supplier.insurance_provider || null, supplier.insurance_policy || null,
          supplier.insurance_expires || null, supplier.active === true, supplier.handles_urgent === true, supplier.opted_out === true,
          supplier.source, supplier.pool, supplier.phone || null, supplier.email || null,
        ],
      );
    }
  }
  for (const agency of AGENCIES) {
    await query(
      `INSERT INTO mm_agencies (id, name, service_suburbs, service_postcodes, regions) VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (id) DO NOTHING`,
      [agency.id, agency.name, agency.service_suburbs, agency.service_postcodes, agency.regions],
    );
  }
  const [{ max }] = await query(`SELECT COALESCE(MAX(n), 0)::int AS max FROM mm_report`);
  if (max > 0) await query(`SELECT setval('mm_report_n_seq', $1, true)`, [max]);
}

async function updateRow(query, table, idColumn, id, patch, columns) {
  const sets = [];
  const params = [];
  for (const column of columns) {
    if (patch[column] === undefined) continue;
    params.push(patch[column]);
    const cast = column === "photos" || column === "voice" ? "::jsonb" : "";
    sets.push(`${column} = $${params.length}${cast}`);
  }
  if (!sets.length) {
    const rows = await query(`SELECT * FROM ${table} WHERE ${idColumn} = $1`, [id]);
    return rows[0] || null;
  }
  params.push(id);
  const rows = await query(`UPDATE ${table} SET ${sets.join(", ")} WHERE ${idColumn} = $${params.length} RETURNING *`, params);
  return rows[0] || null;
}
