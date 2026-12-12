import { officeIdFromName } from "./scope.js";

/** Who may open a portal API. PM sessions use an explicit allow-list. */

export const PM_PAGES = ["/pm.html", "/directory.html"];

/** Directory reads the PM workspace already uses. Job rows are filtered after this gate. */
export const PM_API = new Set([
  "/api/me",
  "/api/jobs",
  "/api/photo",
  "/api/archive",
  "/api/vacate",
  "/api/email-log",
  "/api/contacts",
  "/api/reach",
  "/api/optouts",
  "/api/job-pack",
  "/api/office-emergency",
  "/api/directory",
  "/api/directory/verify",
  "/api/notifications",
  "/api/import/preview",
  "/api/import/commit",
  "/api/usage",
  "/api/concierge",
  "/api/concierge/dispatch",
]);

/**
 * The previous gate. `&&` binds tighter than `||`, so a path such as `/api/archive`
 * never entered the branch that returned "admin only".
 */
export function legacyPageGate(pathname) {
  return pathname === "/" || pathname === "/login" || pathname.endsWith(".html") && !PM_PAGES.includes(pathname);
}

export function pmBlockedPage(pathname) {
  return pathname === "/" || pathname === "/login" || (pathname.endsWith(".html") && !PM_PAGES.includes(pathname));
}

/** Admin is the PIN session, or an email listed in PORTAL_ADMINS. An empty list grants nothing. */
export function isPortalAdmin(user, adminsEnv) {
  if (user === "pin") return true;
  const email = String(user || "").trim().toLowerCase();
  if (!email || email.startsWith("pm:")) return false;
  const list = String(adminsEnv || "").split(",").map((item) => item.trim().toLowerCase()).filter(Boolean);
  return list.includes(email);
}

export function actorFromUser(user, people = [], { admin = false } = {}) {
  const name = String(user || "");
  if (!name) return null;
  if (name.startsWith("pm:")) {
    const person = people.find((row) => row.name === name.slice(3));
    return { role: "pm", name: name.slice(3), officeId: officeIdFromName(person?.office), officeName: person?.office || null };
  }
  return { role: admin ? "admin" : "staff", name, officeId: null, officeName: null };
}

export function guardApi({ pathname, role }) {
  if (!String(pathname || "").startsWith("/api/")) return { ok: true, scope: role || "page" };
  if (role === "admin") return { ok: true, scope: "admin" };
  if (role !== "pm") return { ok: false, status: 401, error: "Sign in to continue." };
  if (!PM_API.has(pathname)) return { ok: false, status: 403, error: "That area is for an admin." };
  return { ok: true, scope: "pm" };
}
