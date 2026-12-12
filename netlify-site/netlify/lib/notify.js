import { tradeNoun } from "../../../app/assets/trades.js";

/** Stubbed outbound messages. `sent` stays false so tests never contact a real person. */

export function tradieDispatchNotice({ report, supplier, respondUrl }) {
  return {
    transport: "stub",
    sent: false,
    channel: supplier.phone ? "sms" : "email",
    to: supplier.phone || supplier.email || null,
    respondUrl,
    body: `Maintenance Mate: Job ${report.wo} in ${report.suburb}. ${report.trade}. ${report.urgency_label}. Respond: ${respondUrl}`,
  };
}

export function tenantDispatchNotice(report) {
  return {
    kind: "tenant_notice",
    trigger: "dispatch",
    transport: "stub",
    sent: false,
    body: `Maintenance Mate: Your report ${report.wo} has been sent to a verified ${tradeNoun(report.trade)}.`,
  };
}

export function tenantAcceptNotice(report, supplierName) {
  return {
    kind: "tenant_notice",
    trigger: "accept",
    transport: "stub",
    sent: false,
    body: `Maintenance Mate: ${supplierName} has accepted your job ${report.wo} and will be in touch to book a time.`,
  };
}
