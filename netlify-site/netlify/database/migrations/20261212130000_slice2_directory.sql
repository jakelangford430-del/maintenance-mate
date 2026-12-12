-- Slice 2: Julia v1.2.0 directory, per-agency verification, self-registration, imports.
-- Plain Postgres (Neon, Netlify Postgres, or Supabase). No Supabase auth schema is required.
-- Agency ids are the text ids Slice 1 already uses.
-- The 48 standard columns match schema 1.2.0. phone_last9, registration_status,
-- contact_name, mm_trades, and the platform licence/insurance flags are load helpers.
-- Platform auto-dispatch still requires licence_verified AND insurance_verified.
-- agency_verified* is stored only on mm_organisation_contractors and never copies across agencies.

ALTER TABLE property ADD COLUMN IF NOT EXISTS postcode TEXT;
ALTER TABLE property ADD COLUMN IF NOT EXISTS region TEXT;
ALTER TABLE mm_report ADD COLUMN IF NOT EXISTS postcode TEXT;
ALTER TABLE mm_report ADD COLUMN IF NOT EXISTS region TEXT;

CREATE SEQUENCE IF NOT EXISTS mm_report_n_seq;

CREATE TABLE IF NOT EXISTS mm_agencies (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  service_suburbs TEXT[] NOT NULL DEFAULT '{}',
  service_postcodes TEXT[] NOT NULL DEFAULT '{}',
  regions TEXT[] NOT NULL DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS mm_directory_contractors (
  contractor_id TEXT PRIMARY KEY CHECK (contractor_id ~ '^MM[CS]-[0-9a-f]{12}$'),
  record_type TEXT NOT NULL CHECK (record_type IN ('contractor', 'supplier')),
  business_name TEXT NOT NULL,
  legal_name TEXT,
  abn TEXT CHECK (abn IS NULL OR abn ~ '^\d{11}$'),
  abn_status TEXT CHECK (abn_status IS NULL OR abn_status IN ('active', 'cancelled')),
  abn_match_confidence TEXT CHECK (abn_match_confidence IS NULL OR abn_match_confidence IN ('high', 'medium', 'low')),
  trade_primary TEXT,
  trade_secondary TEXT[] NOT NULL DEFAULT '{}',
  supplier_categories TEXT[] NOT NULL DEFAULT '{}',
  job_types TEXT[] NOT NULL DEFAULT '{}',
  base_suburb TEXT,
  base_postcode TEXT,
  state TEXT NOT NULL DEFAULT 'WA',
  region TEXT,
  street_address TEXT,
  service_suburbs TEXT[] NOT NULL DEFAULT '{}',
  service_postcodes TEXT[] NOT NULL DEFAULT '{}',
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  phone TEXT,
  phone_alt TEXT,
  email TEXT,
  email_source TEXT,
  email_found_on TEXT,
  website TEXT,
  website_status TEXT,
  facebook TEXT,
  instagram TEXT,
  licence_type TEXT,
  licence_number TEXT,
  licence_status TEXT,
  licence_expiry DATE,
  association TEXT,
  franchise_brand TEXT,
  after_hours BOOLEAN NOT NULL DEFAULT FALSE,
  strata_commercial BOOLEAN NOT NULL DEFAULT FALSE,
  short_stay_turnover BOOLEAN NOT NULL DEFAULT FALSE,
  verified_score SMALLINT NOT NULL DEFAULT 0,
  verification_status TEXT NOT NULL CHECK (verification_status IN ('verified', 'partial', 'unverified')),
  verification_basis TEXT[] NOT NULL DEFAULT '{}',
  last_verified_date DATE,
  sources TEXT[] NOT NULL DEFAULT '{}',
  source_urls TEXT[] NOT NULL DEFAULT '{}',
  first_seen DATE NOT NULL,
  last_updated DATE NOT NULL,
  record_status TEXT NOT NULL CHECK (record_status IN ('active', 'inactive', 'removed')),
  schema_version TEXT NOT NULL,
  phone_last9 TEXT,
  loaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  registration_status TEXT NOT NULL DEFAULT 'directory',
  contact_name TEXT,
  mm_trades TEXT[] NOT NULL DEFAULT '{}',
  licence_verified BOOLEAN NOT NULL DEFAULT FALSE,
  insurance_verified BOOLEAN NOT NULL DEFAULT FALSE,
  insurance_provider TEXT,
  insurance_policy TEXT,
  insurance_expiry DATE,
  insurance_document_key TEXT
);

CREATE INDEX IF NOT EXISTS mm_directory_contractors_trade_primary_idx ON mm_directory_contractors (trade_primary);
CREATE INDEX IF NOT EXISTS mm_directory_contractors_region_idx ON mm_directory_contractors (region);
CREATE INDEX IF NOT EXISTS mm_directory_contractors_status_idx ON mm_directory_contractors (verification_status);
CREATE INDEX IF NOT EXISTS mm_directory_contractors_abn_idx ON mm_directory_contractors (abn) WHERE abn IS NOT NULL;
CREATE INDEX IF NOT EXISTS mm_directory_contractors_phone_last9_idx ON mm_directory_contractors (phone_last9) WHERE phone_last9 IS NOT NULL;
CREATE INDEX IF NOT EXISTS mm_directory_contractors_postcodes_gin ON mm_directory_contractors USING GIN (service_postcodes);
CREATE INDEX IF NOT EXISTS mm_directory_contractors_suburbs_gin ON mm_directory_contractors USING GIN (service_suburbs);

CREATE TABLE IF NOT EXISTS mm_contractor_uploads (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  filename TEXT,
  rows_total INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS mm_organisation_contractors (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  directory_contractor_id TEXT REFERENCES mm_directory_contractors (contractor_id) ON DELETE SET NULL,
  supplier_id TEXT,
  upload_id TEXT REFERENCES mm_contractor_uploads (id) ON DELETE SET NULL,
  business_name TEXT NOT NULL,
  contact_name TEXT,
  legal_name TEXT,
  abn TEXT,
  trade_primary TEXT,
  trade_secondary TEXT[] NOT NULL DEFAULT '{}',
  trades TEXT[] NOT NULL DEFAULT '{}',
  job_types TEXT[] NOT NULL DEFAULT '{}',
  base_suburb TEXT,
  base_postcode TEXT,
  state TEXT DEFAULT 'WA',
  region TEXT,
  service_suburbs TEXT[] NOT NULL DEFAULT '{}',
  service_postcodes TEXT[] NOT NULL DEFAULT '{}',
  street_address TEXT,
  phone TEXT,
  phone_alt TEXT,
  email TEXT,
  website TEXT,
  licence_type TEXT,
  licence_number TEXT,
  licence_status TEXT,
  licence_expiry DATE,
  after_hours BOOLEAN NOT NULL DEFAULT FALSE,
  record_status TEXT NOT NULL DEFAULT 'active',
  is_preferred BOOLEAN NOT NULL DEFAULT FALSE,
  usage_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  usage_confirmed_by TEXT,
  usage_confirmed_at DATE,
  confirmed_job_ref TEXT,
  notes TEXT,
  phone_last9 TEXT,
  source TEXT,
  agency_verified BOOLEAN NOT NULL DEFAULT FALSE,
  agency_verified_by TEXT,
  agency_verified_at TIMESTAMPTZ,
  agency_verification_note TEXT,
  agency_licence_checked BOOLEAN NOT NULL DEFAULT FALSE,
  agency_insurance_sighted BOOLEAN NOT NULL DEFAULT FALSE,
  insurance_provider TEXT,
  insurance_policy TEXT,
  insurance_expiry DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS mm_org_contractors_org_idx ON mm_organisation_contractors (org_id);
CREATE INDEX IF NOT EXISTS mm_org_contractors_directory_idx ON mm_organisation_contractors (directory_contractor_id);
CREATE INDEX IF NOT EXISTS mm_org_contractors_abn_idx ON mm_organisation_contractors (org_id, abn);
CREATE INDEX IF NOT EXISTS mm_org_contractors_phone_idx ON mm_organisation_contractors (org_id, phone_last9);

CREATE TABLE IF NOT EXISTS mm_area_notifications (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL,
  contractor_id TEXT NOT NULL,
  matched_suburbs TEXT[] NOT NULL DEFAULT '{}',
  trade_label TEXT,
  business_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (org_id, contractor_id)
);

-- Link an agency row to the shared directory by ABN, otherwise by the last 9 phone digits.
-- 1300/1800 numbers are ignored because franchises share them.
CREATE OR REPLACE FUNCTION mm_link_directory_contractor()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_digits TEXT := regexp_replace(coalesce(NEW.phone, ''), '\D', '', 'g');
BEGIN
  NEW.phone_last9 := NULLIF(right(v_digits, 9), '');
  IF length(coalesce(NEW.phone_last9, '')) < 9 OR v_digits ~ '^(61|0)?1[38]00' THEN
    NEW.phone_last9 := NULL;
  END IF;
  IF NEW.directory_contractor_id IS NULL THEN
    IF NEW.abn IS NOT NULL THEN
      SELECT d.contractor_id INTO NEW.directory_contractor_id
      FROM mm_directory_contractors d
      WHERE d.abn = NEW.abn
      ORDER BY (d.record_status = 'active') DESC
      LIMIT 1;
    END IF;
    IF NEW.directory_contractor_id IS NULL AND NEW.phone_last9 IS NOT NULL THEN
      SELECT d.contractor_id INTO NEW.directory_contractor_id
      FROM mm_directory_contractors d
      WHERE d.phone_last9 = NEW.phone_last9
      ORDER BY (d.record_status = 'active') DESC
      LIMIT 1;
    END IF;
  END IF;
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS mm_org_contractors_link ON mm_organisation_contractors;
CREATE TRIGGER mm_org_contractors_link
  BEFORE INSERT OR UPDATE OF abn, phone, directory_contractor_id
  ON mm_organisation_contractors
  FOR EACH ROW EXECUTE FUNCTION mm_link_directory_contractor();

INSERT INTO mm_agencies (id, name, service_suburbs, service_postcodes, regions) VALUES
  ('agency_example', 'Example Property Co', ARRAY['Mandurah','Halls Head','Dawesville','South Perth','Perth','Bunbury'], ARRAY['6210','6211','6151','6000','6230'], ARRAY['Mandurah','Perth','South Perth','Bunbury','Peel']),
  ('agency_coast', 'Example Coast Realty', ARRAY['Fremantle','South Fremantle'], ARRAY['6160'], ARRAY['Fremantle'])
ON CONFLICT (id) DO NOTHING;

UPDATE property SET postcode = '6210', region = 'Mandurah' WHERE token = 'example-mandurah-oak' AND postcode IS NULL;
UPDATE property SET postcode = '6151', region = 'South Perth' WHERE token = 'example-perth-river' AND postcode IS NULL;
UPDATE property SET postcode = '6230', region = 'Bunbury' WHERE token = 'example-bunbury-bay' AND postcode IS NULL;
