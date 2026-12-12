import { classifyTrade } from "../../../app/assets/trades.js";

const SAFETY = /\b(gas smell|smell of gas|sparking|smoke|fire|flood|burst pipe|no power|exposed wire|carbon monoxide)\b/i;
const COSMETIC = /\b(scuff\w*|touch[ -]?ups?|cosmetic)\b/i;

export const URGENCY = {
  routine: { label: "Routine", expectation: "3–5 days", triage: "P3" },
  urgent: { label: "Urgent", expectation: "24–48 hours", triage: "P2" },
  emergency: { label: "Emergency", expectation: "Emergency — call 000 if anyone is in danger", triage: "P1" },
};

export function triageReport({ description = "", location = "", hints = [], urgency = "routine" }) {
  const choice = URGENCY[urgency] ? urgency : "routine";
  const base = URGENCY[choice];
  const text = `${description} ${location}`.trim();
  const classified = classifyTrade(text, hints);
  let triage = base.triage;
  let why = `${base.label} (${base.expectation})`;
  if (choice === "emergency" || SAFETY.test(text)) {
    triage = "P1";
    why = SAFETY.test(text) ? "The description reads as a safety issue." : "Marked as an emergency.";
  } else if (choice === "routine" && COSMETIC.test(text)) {
    triage = "P4";
    why = "It reads as cosmetic work and was marked routine.";
  }
  return {
    urgency: choice,
    urgency_label: `${base.label} · ${base.expectation}`,
    expectation: base.expectation,
    triage,
    p1: triage === "P1",
    trade: classified.trade,
    keyword: classified.keyword,
    reason: `${triage}: ${why} Trade: ${classified.trade}.`,
  };
}
