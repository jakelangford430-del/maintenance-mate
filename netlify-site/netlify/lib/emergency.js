/** Office-scoped after-hours contacts. Dispatch never waits on this list. */

function clean(value, max) {
  return String(value ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max);
}

export function validateEmergencySetup(input) {
  const raw = Array.isArray(input?.emergency_contacts) ? input.emergency_contacts : [];
  if (!raw.length) {
    return { ok: false, error: "Add at least one emergency contact for this office. Include a name, role, phone and email." };
  }
  const contacts = [];
  for (const row of raw) {
    const name = clean(row?.name, 80);
    const role = clean(row?.role, 80);
    const phone = clean(row?.phone, 40);
    const email = clean(row?.email, 120).toLowerCase();
    if (!name || !role || !phone || !email) {
      return { ok: false, error: "Each emergency contact needs a name, role, phone and email." };
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "That emergency contact email doesn't look right." };
    if (!/^[0-9+()\s-]{6,40}$/.test(phone)) return { ok: false, error: "That emergency contact phone doesn't look right." };
    contacts.push({ name, role, phone, email });
  }
  const enabled = input?.after_hours_emergency_phone?.enabled === true;
  const phone = clean(input?.after_hours_emergency_phone?.phone, 40);
  if (enabled && !/^[0-9+()\s-]{6,40}$/.test(phone)) {
    return { ok: false, error: "Add the after-hours phone number, or turn it off." };
  }
  return { ok: true, config: { after_hours_emergency_phone: { enabled, phone }, emergency_contacts: contacts } };
}

export function oneLine(text) {
  const sentence = String(text || "").replace(/\s+/g, " ").trim();
  if (sentence.length <= 140) return sentence;
  return `${sentence.slice(0, 137)}...`;
}

export function emergencyPlan(office, report) {
  const contacts = Array.isArray(office?.emergency_contacts) ? office.emergency_contacts : [];
  const afterHours = office?.after_hours_emergency_phone;
  const afterHoursPhone = afterHours?.enabled && afterHours.phone ? afterHours.phone : null;
  const body = [
    `Maintenance Mate P1 ${report.wo}`,
    report.address,
    report.trade,
    report.urgency,
    oneLine(report.description),
    afterHoursPhone ? `After-hours ${afterHoursPhone}` : "After-hours phone not set",
  ].join(" · ");
  if (!contacts.length) {
    return {
      missing_emergency_contacts: true,
      warning: "No after-hours emergency contacts are set for this office. Dispatch was not blocked. Add a name, role, phone and email.",
      after_hours_phone: afterHoursPhone,
      alerts: [],
    };
  }
  const alerts = contacts.flatMap((contact) => [
    { transport: "stub", channel: "sms", sent: false, to: contact.phone, name: contact.name, role: contact.role, body },
    { transport: "stub", channel: "email", sent: false, to: contact.email, name: contact.name, role: contact.role, body },
  ]);
  return { missing_emergency_contacts: false, warning: null, after_hours_phone: afterHoursPhone, alerts };
}
