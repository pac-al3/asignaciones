// Lo mínimo del navegador para poder cargar los módulos de la app en Node.
const mem = {};
globalThis.localStorage ??= { getItem: (k) => mem[k] ?? null, setItem: (k, v) => (mem[k] = String(v)), removeItem: (k) => delete mem[k] };
globalThis.window ??= { addEventListener() {}, dispatchEvent() {} };
globalThis.document ??= { addEventListener() {}, visibilityState: "visible" };
globalThis.CustomEvent ??= class { constructor(t, o) { this.type = t; Object.assign(this, o); } };
