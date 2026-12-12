import { createMemoryStore } from "./memory-store.js";
import { createFileStore } from "./file-store.js";

export const STORE_METHODS = [
  "listProperties",
  "getProperty",
  "listSuppliers",
  "getSupplier",
  "updateSupplier",
  "getOffice",
  "saveOffice",
  "nextNumber",
  "insertReport",
  "updateReport",
  "getReport",
  "insertDispatch",
  "updateDispatch",
  "getDispatch",
  "listDispatches",
  "addEvent",
  "listEvents",
  "putFile",
  "getFile",
  "listAgencies",
  "getAgency",
  "listDirectory",
  "getDirectoryContractor",
  "upsertDirectoryContractors",
  "listOrgContractors",
  "getOrgContractor",
  "upsertOrgContractor",
  "listNotifications",
  "upsertNotification",
  "insertUpload",
];

/**
 * DATABASE_URL selects Postgres (Supabase, Neon, or Netlify Postgres).
 * MM_DATA_FILE selects the JSON file fallback. Otherwise the process keeps an in-memory store.
 */
export async function openStore(env = process.env) {
  if (env.DATABASE_URL) {
    const { createPostgresStore } = await import("./postgres-store.js");
    return createPostgresStore(env.DATABASE_URL);
  }
  if (env.MM_DATA_FILE) return createFileStore(env.MM_DATA_FILE);
  return createMemoryStore();
}
