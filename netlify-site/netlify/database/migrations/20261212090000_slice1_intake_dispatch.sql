-- Slice 1: example offices, properties, verified tradies, reports and dispatch.
-- Every seeded row is fictional. Nothing here is purged automatically.
-- Platform retention_years defaults to 5 from the job date (proposal).
-- Agencies are asked to keep their own job-pack copy for 7 years. That is their copy,
-- not a promise that this database will hold the files for 7 years.

CREATE TABLE IF NOT EXISTS office (
  id TEXT PRIMARY KEY,
  agency_id TEXT NOT NULL,
  name TEXT NOT NULL,
  after_hours_phone JSONB NOT NULL DEFAULT '{"enabled":false,"phone":""}',
  emergency_contacts JSONB NOT NULL DEFAULT '[]',
  retention_years INTEGER NOT NULL DEFAULT 5,
  example BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS property (
  token TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  agency_id TEXT NOT NULL,
  agency_name TEXT NOT NULL,
  office_id TEXT NOT NULL,
  office_name TEXT NOT NULL,
  address TEXT NOT NULL,
  suburb TEXT NOT NULL,
  example BOOLEAN NOT NULL DEFAULT FALSE,
  label TEXT
);

CREATE TABLE IF NOT EXISTS supplier (
  id TEXT PRIMARY KEY,
  agency_id TEXT,
  office_id TEXT,
  name TEXT NOT NULL,
  trades JSONB NOT NULL DEFAULT '[]',
  suburbs JSONB NOT NULL DEFAULT '[]',
  is_preferred BOOLEAN NOT NULL DEFAULT FALSE,
  usage_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  usage_confirmed_at TEXT,
  usage_confirmed_by TEXT,
  confirmed_job_ref TEXT,
  licence_verified BOOLEAN NOT NULL DEFAULT FALSE,
  licence_number TEXT,
  licence_expires TEXT,
  abn TEXT,
  abn_active BOOLEAN NOT NULL DEFAULT FALSE,
  insurance_verified BOOLEAN NOT NULL DEFAULT FALSE,
  insurance_provider TEXT,
  insurance_policy TEXT,
  insurance_expires TEXT,
  active BOOLEAN NOT NULL DEFAULT FALSE,
  handles_urgent BOOLEAN NOT NULL DEFAULT FALSE,
  opted_out BOOLEAN NOT NULL DEFAULT FALSE,
  source TEXT NOT NULL,
  pool TEXT NOT NULL,
  phone TEXT,
  email TEXT
);

CREATE TABLE IF NOT EXISTS mm_report (
  id TEXT PRIMARY KEY,
  n INTEGER NOT NULL,
  wo TEXT NOT NULL UNIQUE,
  token TEXT NOT NULL UNIQUE,
  agency_id TEXT NOT NULL,
  agency_name TEXT NOT NULL,
  office_id TEXT NOT NULL,
  office_name TEXT NOT NULL,
  property_token TEXT NOT NULL,
  address TEXT NOT NULL,
  suburb TEXT NOT NULL,
  description TEXT,
  access_notes TEXT,
  location TEXT,
  urgency TEXT NOT NULL,
  urgency_label TEXT,
  expectation TEXT,
  triage TEXT,
  p1 BOOLEAN NOT NULL DEFAULT FALSE,
  trade TEXT,
  triage_reason TEXT,
  photos JSONB NOT NULL DEFAULT '[]',
  voice JSONB,
  tenant_name TEXT,
  tenant_contact TEXT,
  status TEXT NOT NULL,
  supplier_id TEXT,
  supplier_name TEXT,
  dispatch_id TEXT,
  quoted_price NUMERIC,
  response_note TEXT,
  responded_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS mm_dispatch (
  id TEXT PRIMARY KEY,
  report_id TEXT NOT NULL,
  supplier_id TEXT NOT NULL,
  supplier_name TEXT NOT NULL,
  tier INTEGER,
  status TEXT NOT NULL,
  reason TEXT,
  filters JSONB,
  fallback JSONB,
  queue JSONB,
  quote_cap JSONB,
  compliance_snapshot JSONB NOT NULL,
  notification JSONB,
  token TEXT NOT NULL,
  quoted_price NUMERIC,
  response_note TEXT,
  availability TEXT,
  decline_reason TEXT,
  responded_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS mm_event (
  id TEXT PRIMARY KEY,
  report_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  summary TEXT NOT NULL,
  data JSONB
);

CREATE TABLE IF NOT EXISTS mm_file (
  key TEXT PRIMARY KEY,
  report_id TEXT NOT NULL,
  mime TEXT NOT NULL,
  name TEXT,
  bytes_b64 TEXT NOT NULL
);

INSERT INTO office (id, agency_id, name, after_hours_phone, emergency_contacts, retention_years, example) VALUES
  ('office_mandurah', 'agency_example', 'Mandurah', '{"enabled":true,"phone":"08 9555 0190"}', '[{"name":"Example After-hours Lead","role":"Office principal","phone":"0400 111 001","email":"afterhours.mandurah@example-property.test"}]', 5, TRUE),
  ('office_perth', 'agency_example', 'Perth', '{"enabled":false,"phone":""}', '[{"name":"Example Perth Principal","role":"Principal","phone":"0400 111 002","email":"principal.perth@example-property.test"}]', 5, TRUE),
  ('office_bunbury', 'agency_example', 'Bunbury', '{"enabled":false,"phone":""}', '[]', 5, TRUE)
ON CONFLICT (id) DO NOTHING;

INSERT INTO property (token, slug, agency_id, agency_name, office_id, office_name, address, suburb, example, label) VALUES
  ('example-mandurah-oak', 'example-mandurah-oak', 'agency_example', 'Example Property Co', 'office_mandurah', 'Mandurah', '12 Example Oak Street, Mandurah WA 6210', 'Mandurah', TRUE, 'EXAMPLE — not a real tenancy'),
  ('example-perth-river', 'example-perth-river', 'agency_example', 'Example Property Co', 'office_perth', 'Perth', '4 Example River Road, South Perth WA 6151', 'South Perth', TRUE, 'EXAMPLE — not a real tenancy'),
  ('example-bunbury-bay', 'example-bunbury-bay', 'agency_example', 'Example Property Co', 'office_bunbury', 'Bunbury', '8 Example Bay View, Bunbury WA 6230', 'Bunbury', TRUE, 'EXAMPLE — not a real tenancy')
ON CONFLICT (token) DO NOTHING;
