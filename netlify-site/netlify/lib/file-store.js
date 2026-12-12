import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { createMemoryStore } from "./memory-store.js";

const WRITES = new Set([
  "updateSupplier",
  "saveOffice",
  "nextNumber",
  "insertReport",
  "updateReport",
  "insertDispatch",
  "updateDispatch",
  "addEvent",
  "putFile",
  "upsertDirectoryContractors",
  "upsertOrgContractor",
  "upsertNotification",
  "insertUpload",
]);

/** JSON file fallback for local dev. The file is runtime data, not a git commit. */
export function createFileStore(file) {
  const store = createMemoryStore();
  try {
    store.loadState(JSON.parse(readFileSync(file, "utf8")));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  const save = () => {
    mkdirSync(dirname(file), { recursive: true });
    const tmp = `${file}.tmp`;
    writeFileSync(tmp, JSON.stringify(store.dumpState()));
    renameSync(tmp, file);
  };
  const wrapped = {};
  for (const key of Object.keys(store)) {
    const fn = store[key];
    if (typeof fn !== "function") continue;
    wrapped[key] = async (...args) => {
      const result = await fn(...args);
      if (WRITES.has(key)) save();
      return result;
    };
  }
  return wrapped;
}
