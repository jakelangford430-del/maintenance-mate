import { cloneSeed } from "./seed.js";

function clone(value) {
  return structuredClone(value);
}

export function createMemoryStore(seed = cloneSeed()) {
  const state = {
    offices: seed.offices,
    properties: seed.properties,
    suppliers: seed.suppliers,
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
  };
}
