import { openStore } from "./open-store.js";
import { createService } from "./service.js";

let service;
let opening;

/** One store per process. DATABASE_URL keeps it across serverless invocations. */
export function getSliceService(origin, secret) {
  opening ??= openStore().then((store) => {
    service = createService({
      store,
      secret: secret || process.env.INTAKE_TOKEN_SECRET || process.env.SESSION_SECRET || "example-intake-secret",
      origin: origin || "http://localhost",
    });
    return service;
  });
  return opening.then((ready) => {
    ready.setOrigin(origin);
    return ready;
  });
}
