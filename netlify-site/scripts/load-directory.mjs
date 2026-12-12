#!/usr/bin/env node
/**
 * Load a Julia v1.2.0 contractors.json or .csv at runtime.
 * The source file is never copied into git. This script prints counts only.
 *
 *   JULIA_DIRECTORY_FILE=/path/to/contractors.json node scripts/load-directory.mjs
 *   node scripts/load-directory.mjs --file /path/to/contractors.csv
 *
 * Set DATABASE_URL or MM_DATA_FILE to store the rows. MM_DATA_FILE must sit
 * outside the repository or in the gitignored netlify-site/data directory.
 */
import { resolve, sep } from "node:path";
import { loadDirectoryFile, countsOnly } from "../netlify/lib/directory-loader.js";
import { openStore } from "../netlify/lib/open-store.js";

const args = process.argv.slice(2);
const fileFlag = args.indexOf("--file");
const file = fileFlag >= 0 ? args[fileFlag + 1] : process.env.JULIA_DIRECTORY_FILE;
if (!file) {
  console.error("Pass --file or set JULIA_DIRECTORY_FILE. The export is read at runtime and is not committed.");
  process.exit(1);
}

const repoRoot = resolve(import.meta.dirname, "../..");
const dataFile = process.env.MM_DATA_FILE ? resolve(process.env.MM_DATA_FILE) : "";
const allowedData = resolve(repoRoot, "netlify-site", "data") + sep;
if (dataFile && dataFile.startsWith(repoRoot + sep) && !dataFile.startsWith(allowedData)) {
  console.error("MM_DATA_FILE must be outside the repository or under netlify-site/data, which is gitignored.");
  process.exit(1);
}

const loaded = await loadDirectoryFile(resolve(file));
console.log(JSON.stringify(countsOnly(loaded)));
if (!loaded.ok) process.exit(1);
if (!process.env.DATABASE_URL && !process.env.MM_DATA_FILE) {
  console.log("Validated only. Set DATABASE_URL or MM_DATA_FILE to store the rows.");
  process.exit(0);
}
const store = await openStore(process.env);
const count = await store.upsertDirectoryContractors(loaded.records);
console.log(JSON.stringify({ stored: count }));
