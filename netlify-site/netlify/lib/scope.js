/** Office scope for portal reads and the job pack. */

export function jobVisibleToPm(job, pm, office) {
  if (!job || !pm) return false;
  if (job.pm && job.pm === pm) return true;
  if (!job.pm && job.office && office && job.office === office) return true;
  return false;
}

export function filterByIds(rows, ids, key) {
  return (rows || []).filter((row) => ids.has(row[key]));
}

export function officeIdFromName(name) {
  const text = String(name || "").trim().toLowerCase();
  if (!text) return null;
  if (text.startsWith("office_")) return text.replace(/[^a-z0-9_]/g, "");
  const first = text.split("/")[0].split(/\s+/)[0].replace(/[^a-z0-9]/g, "");
  return first ? `office_${first}` : null;
}

export function canDownloadJobPack(actor, report) {
  if (!actor || !report) return false;
  if (actor.role === "admin" || actor.role === "staff") return true;
  if (actor.role !== "pm") return false;
  return !!actor.officeId && actor.officeId === report.office_id;
}
