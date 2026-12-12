import { createMemoryStore } from "./memory-store.js";
import { createService } from "./service.js";

let service;

/** One in-process store so a report and its tradie link stay on the same server. */
export function getSliceService(origin, secret) {
  service ??= createService({
    store: createMemoryStore(),
    secret: secret || "example-intake-secret",
    origin: origin || "http://localhost",
  });
  service.setOrigin(origin);
  return service;
}
