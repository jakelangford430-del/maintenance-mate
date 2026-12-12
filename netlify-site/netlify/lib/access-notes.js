/** Structured access details the concierge desk asks for before dispatch. */

export const ACCESS_FIELDS = [
  { id: "gate", label: "Gate code", placeholder: "Side gate code 1234" },
  { id: "pets", label: "Pets", placeholder: "Dog in the backyard" },
  { id: "entry", label: "Entry instructions", placeholder: "Lockbox on the front door, meet the tenant" },
  { id: "parking", label: "Parking", placeholder: "Park on the verge, not the driveway" },
];

const PATTERNS = {
  gate: /\bgate\b|\bcode\b/i,
  pets: /\bpets?\b|\bdog\b|\bcat\b/i,
  entry: /\bentry\b|\bkey\b|\blockbox\b|\bmeet\b/i,
  parking: /\bpark(?:ing|ed)?\b/i,
};

export function missingAccessPrompts(notes, fields = {}) {
  const text = [notes, fields.gate, fields.pets, fields.entry, fields.parking].filter(Boolean).join(" ");
  return ACCESS_FIELDS.filter((field) => {
    const own = String(fields[field.id] || "").trim();
    if (own) return false;
    return !PATTERNS[field.id].test(text);
  });
}

export function composeAccessNotes(fields = {}, extra = "") {
  const parts = [];
  for (const field of ACCESS_FIELDS) {
    const value = String(fields[field.id] || "").replace(/[\u0000-\u001f]/g, " ").trim();
    if (value) parts.push(`${field.label}: ${value}`);
  }
  const rest = String(extra || "").replace(/[\u0000-\u001f]/g, " ").trim();
  if (rest) parts.push(rest);
  return parts.join(". ").slice(0, 500);
}
