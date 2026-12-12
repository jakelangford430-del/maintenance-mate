import { cloneSeed } from "./seed.js";

function clone(value) {
  return structuredClone(value);
}

export function createMemoryStore(seed = cloneSeed()) {
  const state = {
    offices: seed.offices,
    properties: seed.properties,
    suppliers: seed.suppliers,
    agencies: seed.agencies || [],
    directory: [],
    orgLinks: [],
    notifications: [],
    uploads: [],
    reports: [],
    dispatches: [],
    events: [],
    files: {},
    n: 0,
  };

  return {
    async listProperties() {
      return clone(state.properties);
    },
    async getProperty(token) {
      const key = String(token || "");
      const found = state.properties.find((property) => property.token === key || property.slug === key);
      return found ? clone(found) : null;
    },
    async listSuppliers() {
      return clone(state.suppliers);
    },
    async getSupplier(id) {
      const found = state.suppliers.find((supplier) => supplier.id === id);
      return found ? clone(found) : null;
    },
    async updateSupplier(id, patch) {
      const found = state.suppliers.find((supplier) => supplier.id === id);
      if (!found) return null;
      Object.assign(found, patch);
      return clone(found);
    },
    async getOffice(id) {
      const found = state.offices.find((office) => office.id === id);
      return found ? clone(found) : null;
    },
    async saveOffice(id, patch) {
      const found = state.offices.find((office) => office.id === id);
      if (!found) return null;
      Object.assign(found, patch);
      return clone(found);
    },
    async nextNumber() {
      state.n += 1;
      return state.n;
    },
    async insertReport(report) {
      state.reports.push(clone(report));
      return clone(report);
    },
    async updateReport(id, patch) {
      const found = state.reports.find((report) => report.id === id || report.wo === id);
      if (!found) return null;
      Object.assign(found, patch);
      return clone(found);
    },
    async getReport(id) {
      const found = state.reports.find((report) => report.id === id || report.wo === id || report.token === id);
      return found ? clone(found) : null;
    },
    async insertDispatch(dispatch) {
      state.dispatches.push(clone(dispatch));
      return clone(dispatch);
    },
    async updateDispatch(id, patch) {
      const found = state.dispatches.find((dispatch) => dispatch.id === id);
      if (!found) return null;
      Object.assign(found, patch);
      return clone(found);
    },
    async getDispatch(id) {
      const found = state.dispatches.find((dispatch) => dispatch.id === id);
      return found ? clone(found) : null;
    },
    async listDispatches(reportId) {
      return clone(state.dispatches.filter((dispatch) => dispatch.report_id === reportId));
    },
    async addEvent(event) {
      state.events.push(clone(event));
      return clone(event);
    },
    async listEvents(reportId) {
      return clone(state.events.filter((event) => event.report_id === reportId));
    },
    async putFile(file) {
      state.files[file.key] = {
        key: file.key,
        report_id: file.report_id,
        mime: file.mime,
        name: file.name,
        bytes: file.bytes instanceof Uint8Array ? file.bytes : new Uint8Array(file.bytes || []),
      };
      return { key: file.key, mime: file.mime, name: file.name, report_id: file.report_id };
    },
    async getFile(key) {
      const found = state.files[key];
      if (!found) return null;
      return { ...found, bytes: found.bytes.slice() };
    },
    async listAgencies() {
      return clone(state.agencies);
    },
    async getAgency(id) {
      const found = state.agencies.find((agency) => agency.id === id);
      return found ? clone(found) : null;
    },
    async listDirectory() {
      return clone(state.directory);
    },
    async getDirectoryContractor(id) {
      const found = state.directory.find((row) => row.contractor_id === id);
      return found ? clone(found) : null;
    },
    async upsertDirectoryContractors(records) {
      for (const record of records || []) {
        const index = state.directory.findIndex((row) => row.contractor_id === record.contractor_id);
        if (index >= 0) state.directory[index] = clone(record);
        else state.directory.push(clone(record));
      }
      return state.directory.length;
    },
    async listOrgContractors(orgId) {
      return clone(state.orgLinks.filter((link) => !orgId || link.org_id === orgId));
    },
    async getOrgContractor(id) {
      const found = state.orgLinks.find((link) => link.id === id);
      return found ? clone(found) : null;
    },
    async upsertOrgContractor(link) {
      const index = state.orgLinks.findIndex((row) => row.id === link.id);
      if (index >= 0) state.orgLinks[index] = { ...state.orgLinks[index], ...clone(link) };
      else state.orgLinks.push(clone(link));
      return clone(state.orgLinks.find((row) => row.id === link.id));
    },
    async listNotifications(orgId) {
      return clone(state.notifications.filter((note) => !orgId || note.org_id === orgId));
    },
    async upsertNotification(note) {
      const index = state.notifications.findIndex((row) => row.id === note.id);
      if (index >= 0) state.notifications[index] = { ...state.notifications[index], ...clone(note) };
      else state.notifications.push(clone(note));
      return clone(state.notifications.find((row) => row.id === note.id));
    },
    async insertUpload(upload) {
      state.uploads.push(clone(upload));
      return clone(upload);
    },
    dumpState() {
      const files = {};
      for (const [key, file] of Object.entries(state.files)) {
        files[key] = { ...file, bytes_b64: Buffer.from(file.bytes).toString("base64") };
        delete files[key].bytes;
      }
      return clone({ ...state, files });
    },
    loadState(saved) {
      if (!saved || typeof saved !== "object") return;
      for (const key of ["offices", "properties", "suppliers", "agencies", "directory", "orgLinks", "notifications", "uploads", "reports", "dispatches", "events"]) {
        if (Array.isArray(saved[key])) state[key] = saved[key];
      }
      if (Number.isInteger(saved.n)) state.n = saved.n;
      state.files = {};
      for (const [key, file] of Object.entries(saved.files || {})) {
        state.files[key] = {
          key,
          report_id: file.report_id,
          mime: file.mime,
          name: file.name,
          bytes: Buffer.from(file.bytes_b64 || "", "base64"),
        };
      }
    },
  };
}
