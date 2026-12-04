// Google Drive: abrir y guardar el S-13 de Word que está en el Drive de quien lleva los territorios.
// Solo con el permiso «drive.file»: la app solo ve los archivos que la persona elige con el selector de Google.
import { GOOGLE_CLIENT_ID, GOOGLE_API_KEY, GOOGLE_PROYECTO } from "./config.js";

const ALCANCE = "https://www.googleapis.com/auth/drive.file";
const K_TOKEN = "asig.drive.token";
export const configurado = () => !!(GOOGLE_CLIENT_ID && GOOGLE_API_KEY);
let cliente = null;

function cargarScript(src) {
  return new Promise((ok, mal) => {
    if (document.querySelector(`script[src="${src}"]`)) { ok(); return; }
    const s = document.createElement("script");
    s.src = src; s.async = true; s.onload = ok; s.onerror = () => mal(new Error("sin conexión con Google"));
    document.head.appendChild(s);
  });
}
async function gis() {
  if (!(window.google && window.google.accounts && window.google.accounts.oauth2)) await cargarScript("https://accounts.google.com/gsi/client");
}
/** Se llama al abrir Territorios, para que al tocar «Entregar» Google ya esté listo (si no, el navegador bloquea la ventana). */
export function preparar() { if (configurado()) gis().catch(() => {}); }

function guardado() {
  try { const t = JSON.parse(sessionStorage.getItem(K_TOKEN) || "null"); return t && t.caduca > Date.now() ? t.valor : null; } catch { return null; }
}
function pedirToken(prompt) {
  return new Promise((ok, mal) => {
    cliente ||= window.google.accounts.oauth2.initTokenClient({ client_id: GOOGLE_CLIENT_ID, scope: ALCANCE, callback: () => {} });
    cliente.callback = (r) => {
      if (r.error) { mal(new Error(r.error)); return; }
      try { sessionStorage.setItem(K_TOKEN, JSON.stringify({ valor: r.access_token, caduca: Date.now() + (Number(r.expires_in || 3600) - 120) * 1000 })); } catch {}
      ok(r.access_token);
    };
    cliente.error_callback = (e) => mal(new Error((e && e.type) || "cancelado"));
    cliente.requestAccessToken({ prompt });
  });
}
/** El permiso para usar el Drive (la primera vez sale la ventana de Google para elegir la cuenta y aceptar). */
export async function acceso(forzar = false) {
  if (!configurado()) throw new Error("Drive sin configurar");
  const t = !forzar && guardado();
  if (t) return t;
  await gis();
  return pedirToken(forzar ? "consent" : "");
}
export function olvidar() { try { sessionStorage.removeItem(K_TOKEN); } catch {} }

/** El selector de Google para elegir el S-13 (.docx). Devuelve {id, nombre} o null. */
export async function elegirS13() {
  const token = await acceso();
  if (!(window.google && window.google.picker)) {
    await cargarScript("https://apis.google.com/js/api.js");
    await new Promise((ok) => window.gapi.load("picker", ok));
  }
  const P = window.google.picker;
  return new Promise((ok, mal) => {
    let cargado = false, hecho = false, picker = null;
    const fin = (fn, v) => { if (hecho) return; hecho = true; clearTimeout(reloj); fn(v); };
    // si en 20 segundos no ha salido el selector, se quita (si no, se queda la pantalla en gris) y se avisa
    const reloj = setTimeout(() => { if (!cargado) { try { picker && picker.dispose(); } catch {} fin(mal, Object.assign(new Error("el selector de Google no ha cargado"), { codigo: "selector" })); } }, 20000);
    const vista = new P.DocsView(P.ViewId.DOCS).setMimeTypes("application/vnd.openxmlformats-officedocument.wordprocessingml.document")
      .setMode(P.DocsViewMode.LIST).setQuery("S-13");
    const b = new P.PickerBuilder().addView(vista).addView(new P.DocsView(P.ViewId.DOCS).setIncludeFolders(true).setMimeTypes("application/vnd.openxmlformats-officedocument.wordprocessingml.document"))
      .setOAuthToken(token).setDeveloperKey(GOOGLE_API_KEY).setLocale("es").setTitle("Elige el S-13 (Word)")
      .setOrigin(location.protocol + "//" + location.host)
      .setSize(Math.max(320, Math.min(1051, window.innerWidth - 20)), Math.max(400, Math.min(650, window.innerHeight - 40)))
      .setCallback((d) => {
        if (d.action === "loaded" || d.action === P.Action.LOADED) cargado = true;
        else if (d.action === P.Action.PICKED) fin(ok, { id: d.docs[0].id, nombre: d.docs[0].name });
        else if (d.action === P.Action.CANCEL) fin(ok, null);
      });
    if (GOOGLE_PROYECTO) b.setAppId(GOOGLE_PROYECTO);
    picker = b.build();
    picker.setVisible(true);
  });
}
async function llamar(url, opciones = {}) {
  for (let intento = 0; intento < 2; intento++) {
    const r = await fetch(url, { ...opciones, headers: { ...(opciones.headers || {}), Authorization: "Bearer " + (await acceso(intento > 0)) } });
    if (r.status === 401 && intento === 0) { olvidar(); continue; }
    if (!r.ok) {
      let m = ""; try { m = (await r.json()).error.message; } catch {}
      throw Object.assign(new Error(m || "Drive " + r.status), { estado: r.status });
    }
    return r;
  }
}
export async function bajar(id) {
  const r = await llamar(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}?alt=media&supportsAllDrives=true`);
  return new Uint8Array(await r.arrayBuffer());
}
export async function subir(id, bytes) {
  await llamar(`https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(id)}?uploadType=media&supportsAllDrives=true`, {
    method: "PATCH", body: bytes, headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document" } });
}
