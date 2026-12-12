/** Canonical trade list for intake, jobs, the supplier join form, and dispatch. */

export const TRADES = [
  { label: "Plumbing & gas", aliases: ["Plumbing", "Gas", "Plumber"] },
  { label: "Electrical", aliases: ["Electrician", "Sparky"] },
  { label: "Air-con & heating", aliases: ["Air conditioning", "HVAC", "Heating"] },
  { label: "Locks & security", aliases: ["Locksmith", "Security"] },
  { label: "Glass & windows", aliases: ["Glass & glazing", "Glazing"] },
  { label: "Roofing & gutters", aliases: ["Roofing", "Gutters"] },
  { label: "Fencing & gates", aliases: ["Fencing"] },
  { label: "Garden & trees", aliases: ["Gardening & lawns", "Tree services", "Gardening"] },
  { label: "Pest control", aliases: ["Pest"] },
  { label: "Cleaning & carpets", aliases: ["Cleaning", "Carpet cleaning"] },
  { label: "Painting", aliases: [] },
  { label: "Appliances", aliases: [] },
  { label: "Doors & garage", aliases: ["Garage doors"] },
  { label: "Building & handyman", aliases: ["Handyman & carpentry", "Building & renovation", "Handyman"] },
  { label: "Pools", aliases: ["Pool"] },
  { label: "Pressure cleaning", aliases: ["Pressure wash"] },
  { label: "Flooring", aliases: [] },
  { label: "Blinds & curtains", aliases: ["Blinds"] },
  { label: "Other", aliases: [] },
];

export const TRADE_LABELS = TRADES.map((trade) => trade.label);

const ALIAS = new Map();
for (const trade of TRADES) {
  ALIAS.set(trade.label.toLowerCase(), trade.label);
  for (const alias of trade.aliases) ALIAS.set(alias.toLowerCase(), trade.label);
}

/** Map a current or legacy label onto the one canonical name. */
export function canonicalTrade(value) {
  const key = String(value ?? "").trim().toLowerCase();
  if (!key) return null;
  return ALIAS.get(key) || null;
}

export function isTrade(value) {
  return canonicalTrade(value) !== null;
}

const KEYWORDS = [
  ["Plumbing & gas", /\b(leak\w*|drip\w*|tap|taps|toilet|cistern|drain\w*|blocked|pipe\w*|plumb\w*|shower|basin|sink|hot water|hws|sewer|sewage|burst|flood\w*|gas|water)\b/i],
  ["Electrical", /\b(electric\w*|power|gpo|power ?points?|switch(?:board)?|circuit|breaker|wiring|lights?|downlights?|sparking|rcd|safety switch|smoke (?:alarm|detector)s?)\b/i],
  ["Air-con & heating", /\b(air ?con\w*|split system|evaporative|cooler|heater|heating|a\/c|hvac)\b/i],
  ["Locks & security", /\b(lock\w*|keys?|deadlock|security|break[ -]?in|not secure)\b/i],
  ["Blinds & curtains", /\b(blinds?|curtains?|shutters?)\b/i],
  ["Glass & windows", /\b(window\w*|glass|glazing|fly ?screens?)\b/i],
  ["Roofing & gutters", /\b(roof\w*|gutter\w*|downpipes?)\b/i],
  ["Fencing & gates", /\b(fenc\w*|gates?)\b/i],
  ["Pools", /\b(pools?|spa)\b/i],
  ["Garden & trees", /\b(garden\w*|lawn|trees?|retic\w*|hedge|weeds?|branch\w*)\b/i],
  ["Pest control", /\b(pests?|termites?|ants|cockroach\w*|rodents?|rats?|mice|wasps?|bees)\b/i],
  ["Pressure cleaning", /\b(pressure clean\w*|pressure wash\w*)\b/i],
  ["Cleaning & carpets", /\b(clean\w*|carpets?|mould|mold)\b/i],
  ["Painting", /\b(paint\w*|scuff\w*|touch[ -]?ups?)\b/i],
  ["Appliances", /\b(oven|stove|cooktop|dishwasher|rangehood|washing machine|dryer|appliance\w*)\b/i],
  ["Flooring", /\b(floorboards?|flooring)\b/i],
  ["Doors & garage", /\b(doors?|garage|roller door|sliding door)\b/i],
  ["Building & handyman", /\b(cupboard\w*|cabinet\w*|drawers?|deck\w*|skirting|wardrobe\w*|towel rail|letterbox|repair)\b/i],
];

export function classifyTrade(text, hints = []) {
  const src = String(text || "");
  for (const [label, pattern] of KEYWORDS) {
    const match = src.match(pattern);
    if (match) return { trade: label, keyword: match[0] };
  }
  const picked = new Set(hints || []);
  if (picked.has("gas") || picked.has("water")) return { trade: "Plumbing & gas", keyword: picked.has("gas") ? "gas" : "water" };
  if (picked.has("power")) return { trade: "Electrical", keyword: "power" };
  if (picked.has("security")) return { trade: "Locks & security", keyword: "security" };
  return { trade: "Other", keyword: "" };
}

const NOUN = {
  "Plumbing & gas": "plumber",
  Electrical: "electrician",
  "Air-con & heating": "air-con tradie",
  "Locks & security": "locksmith",
  "Glass & windows": "glazier",
  "Roofing & gutters": "roofer",
  "Fencing & gates": "fencing tradie",
  "Garden & trees": "gardener",
  "Pest control": "pest controller",
  "Cleaning & carpets": "cleaner",
  Painting: "painter",
  Appliances: "appliance tradie",
  "Doors & garage": "door tradie",
  "Building & handyman": "handyman",
  Pools: "pool tradie",
  "Pressure cleaning": "pressure cleaner",
  Flooring: "flooring tradie",
  "Blinds & curtains": "blinds tradie",
};

export function tradeNoun(label) {
  return NOUN[canonicalTrade(label) || ""] || "tradie";
}
