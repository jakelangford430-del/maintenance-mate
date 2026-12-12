/**
 * Platform retention is a proposal Jake can confirm. Nothing in Slice 1 deletes files.
 * Agencies are asked to keep their own job-pack copy for 7 years. That is their copy,
 * not a promise that Maintenance Mate will hold the file for 7 years.
 */
export const PLATFORM_RETENTION_YEARS = 5;
export const AGENCY_COPY_RECOMMENDED_YEARS = 7;

export const AGENCY_COPY_NOTE = "Recommendation for your agency, not a platform guarantee: download the job pack and keep your own copy for 7 years so it lines up with WA tenancy record-keeping if a dispute goes to the tribunal. Maintenance Mate's proposed platform retention is 5 years from the date of the job for photos, voice notes and compliance evidence. Nothing is deleted automatically.";

export function retentionPolicy(office) {
  const configured = Number(office?.retention_years);
  const retentionYears = Number.isFinite(configured) && configured > 0 ? configured : PLATFORM_RETENTION_YEARS;
  return {
    retention_years: retentionYears,
    default_retention_years: PLATFORM_RETENTION_YEARS,
    from: "job_date",
    covers: ["photos", "voice_notes", "compliance_evidence"],
    proposal: true,
    auto_purge: false,
    agency_copy_recommended_years: AGENCY_COPY_RECOMMENDED_YEARS,
    agency_note: AGENCY_COPY_NOTE,
  };
}
