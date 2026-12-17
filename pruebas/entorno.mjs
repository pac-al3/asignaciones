// @ts-check
// Lo mínimo del navegador para poder cargar los módulos de la app en Node.
const mem = {};
const simulaciones = {
  localStorage: {
    /** @param {string} k */
    getItem: (k) => mem[k] ?? null,
    /** @param {string} k @param {string} v */
    setItem: (k, v) => { mem[k] = String(v); },
    /** @param {string} k */
    removeItem: (k) => { delete mem[k]; },
  },
  window: { addEventListener() {}, dispatchEvent() {} },
  document: { addEventListener() {}, visibilityState: "visible" },
  CustomEvent: class { constructor(t, o) { this.type = t; Object.assign(this, o); } },
};
for (const [clave, value] of Object.entries(simulaciones)) {
  if (globalThis[clave] == null) Object.defineProperty(globalThis, clave, { value, writable: true, configurable: true });
}
