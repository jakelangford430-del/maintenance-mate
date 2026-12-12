/** Plain text a property manager pastes into PropertyMe. This does not send anything. */

function money(value) {
  if (value == null || value === "") return "None yet";
  return `$${Number(value).toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} AUD`;
}

export function propertyMeSummary(job) {
  const photos = Array.isArray(job.photos) ? job.photos.length : Number(job.photo_count) || 0;
  const voice = job.voice || job.has_voice ? "Voice note attached" : "No voice note";
  return [
    `Maintenance job ${job.wo}`,
    `Property: ${job.address || ""}`,
    `Trade: ${job.trade || "Not set"}`,
    `Urgency: ${job.urgency_label || job.urgency || "Not set"}`,
    `Description: ${job.description || "None"}`,
    `Access: ${job.access_notes || "None given"}`,
    `Attachments: ${photos} photo(s). ${voice}.`,
    `Tradie: ${job.supplier_name || "Not dispatched"}`,
    `Quoted price: ${money(job.quoted_price)}`,
    `Status: ${job.status || "received"}`,
    "",
    "Paste this into PropertyMe. Nothing is sent automatically.",
  ].join("\n");
}
