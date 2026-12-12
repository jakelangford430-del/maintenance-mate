import { AGENCY_COPY_NOTE } from "./retention.js";
import { zipStore } from "./zip.js";
import { canDownloadJobPack } from "./scope.js";

function verificationLine(snap) {
  if (snap.verification_kind === "agency" || (snap.agency_verified === true && snap.verification_kind !== "platform")) {
    return ` Verification: Agency-verified${snap.agency_id ? ` for ${snap.agency_id}` : ""} by ${snap.agency_verified_by || "unknown"} at ${snap.agency_verified_at || "unknown"}. Licence checked: ${snap.agency_licence_checked ? "yes" : "no"}. Insurance sighted: ${snap.agency_insurance_sighted ? "yes" : "no"}. Note: ${snap.agency_verification_note || "none"}.`;
  }
  if (snap.verification_kind === "platform" || (snap.licence_status === "verified" && snap.insurance_verified === true)) {
    return " Verification: Platform-verified (licence and insurance).";
  }
  return " Verification: Not verified for auto-dispatch.";
}

function textBytes(value) {
  return new TextEncoder().encode(value);
}

export function jobSummaryText(report, dispatches, events, retention) {
  const lines = [
    `Maintenance Mate job pack`,
    `Reference: ${report.wo}`,
    `Property: ${report.address}`,
    `Suburb: ${report.suburb}`,
    `Office: ${report.office_name}`,
    `Agency: ${report.agency_name}`,
    `Trade: ${report.trade}`,
    `Urgency: ${report.urgency_label}`,
    `Status: ${report.status}`,
    `Description: ${report.description || "None"}`,
    `Access: ${report.access_notes || "None given"}`,
    `Tenant: ${report.tenant_name || "Not given"}`,
    `Tenant contact: ${report.tenant_contact || "Not given"}`,
    `Dispatched tradie: ${report.supplier_name || "Not dispatched"}`,
    `Quoted price: ${report.quoted_price == null ? "None yet" : `$${Number(report.quoted_price).toFixed(2)} AUD`}`,
    "",
    "Timeline",
  ];
  for (const event of events) lines.push(`- ${event.at} · ${event.summary}`);
  lines.push("", "Compliance captured at dispatch");
  const snapshots = dispatches.map((dispatch) => dispatch.compliance_snapshot).filter(Boolean);
  if (!snapshots.length) lines.push("No tradie was dispatched.");
  for (const snap of snapshots) {
    lines.push(`${snap.supplier_name}: licence ${snap.licence_number || "not on file"} (${snap.licence_status}, expires ${snap.licence_expires || "n/a"}), ABN ${snap.abn || "n/a"} (${snap.abn_status}), insurance ${snap.insurance_provider || "n/a"} ${snap.insurance_policy || ""} expires ${snap.insurance_expires || "n/a"}. Captured ${snap.captured_at}.${verificationLine(snap)}`);
  }
  lines.push("", retention.agency_note, "");
  return lines.join("\n");
}

export async function buildJobPack(store, report, actor, retention) {
  if (!actor) return { ok: false, status: 401, error: "Sign in to download a job pack." };
  if (!report) return { ok: false, status: 404, error: "That report was not found." };
  if (!canDownloadJobPack(actor, report)) return { ok: false, status: 404, error: "That report was not found." };
  const dispatches = await store.listDispatches(report.id);
  const events = await store.listEvents(report.id);
  const files = [];
  for (const photo of report.photos || []) {
    const stored = await store.getFile(photo.key);
    if (stored) files.push({ name: `photos/${stored.name || photo.key}`, bytes: stored.bytes, mime: stored.mime });
  }
  if (report.voice?.key) {
    const stored = await store.getFile(report.voice.key);
    if (stored) files.push({ name: `voice/${stored.name || "voice-note"}`, bytes: stored.bytes, mime: stored.mime });
  }
  const summary = jobSummaryText(report, dispatches, events, retention);
  const manifest = {
    wo: report.wo,
    office_id: report.office_id,
    agency_id: report.agency_id,
    original_photos: (report.photos || []).map((photo) => photo.name || photo.key),
    voice_note: report.voice?.name || null,
    compliance_snapshots: dispatches.map((dispatch) => dispatch.compliance_snapshot).filter(Boolean),
    retention,
    agency_copy_note: AGENCY_COPY_NOTE,
    full_zip_streaming: "This pack is a stored zip of the original files. A streaming archive can follow in Slice 1.1 if packs grow.",
  };
  const zip = zipStore([
    { name: "summary.txt", bytes: textBytes(summary) },
    { name: "manifest.json", bytes: textBytes(JSON.stringify(manifest, null, 2)) },
    { name: "compliance.json", bytes: textBytes(JSON.stringify(manifest.compliance_snapshots, null, 2)) },
    ...files.map((file) => ({ name: file.name, bytes: file.bytes })),
  ]);
  return { ok: true, status: 200, summary, manifest, files, zip, filename: `${report.wo}-job-pack.zip` };
}
