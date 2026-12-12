/** Public form switches. Documented values and the historical runtime value all count. */
const ON = new Set(["1", "true", "on", "yes"]);

export function isPublicFlagOn(value) {
  return ON.has(String(value ?? "").trim().toLowerCase());
}
