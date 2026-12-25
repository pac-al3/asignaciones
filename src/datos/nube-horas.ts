// 1.0.156 Las horas en línea, en sus propias tablas (no en «docs»: un Atril anterior las borraría y las verían todos):
//  · «reservados»: lo de la congregación («horas», solo quien las lleva) y el informe que manda cada uno («inf:…», él y quien las lleva).
//    Cifrado con el código de la congregación, como lo demás.
//  · «personales»: «Mis horas», cifrado con la llave privada de cada cuenta. Ni el responsable lo puede leer.
import * as S from "./store.js";
import * as N from "./nube.js";
import * as H from "../horas/horas-logica.js";
import { fusion, igual } from "./nube-fusion.js";
import { cifrarConClave, descifrarConClave } from "./nube-cripto.js";
import { mias, cambiarMias, cuentaMias } from "../horas/mis-datos.js";
import { hermanoDe } from "../aplicacion/yo.js";

type Base = Record<string, { v: number; j: string }>;
type Conexion = NonNullable<Awaited<ReturnType<typeof N.conexionHoras>>>;
const K = "asig.nube.horas", K_MIAS = "asig.nube.mishoras";
let servidor: "" | "ok" | "falta" = "";
/** ¿Están ya las tablas de las horas en el servidor? ("" = aún no se sabe) */
export const servidorHoras = () => servidor;
const falta = (e: { code?: string; message?: string }) => ["PGRST202", "PGRST205", "42P01", "42883"].includes(e.code || "") || /could not find|does not exist/i.test(e.message || "");

function leerBase(k: string, de: string): Base {
  try { const x = JSON.parse(localStorage.getItem(k) || "null"); return x && x.de === de ? x.b : {}; } catch { return {}; }
}
const guardarBase = (k: string, de: string, b: Base) => { try { localStorage.setItem(k, JSON.stringify({ de, b })); } catch (e) { S.registrarError(e, "base horas"); } };

interface Doc {
  clave: string;
  /** La versión que hay en el servidor (0 = no hay). */
  version: number;
  leer: () => Promise<{ version: number; datos: string } | null>;
  subir: (datos: string, version: number) => Promise<number>;
  cifrar: (v: unknown) => Promise<string>;
  descifrar: (x: string) => Promise<unknown>;
  local: () => unknown;
  poner?: (v: unknown) => void;
  /** Lo del servidor iba cerrado con una llave que ya no existe (contraseña olvidada): se empieza otra vez con lo de aquí. */
  empezar?: boolean;
}
/** Junta un documento con el del servidor (tres bandas) y sube lo que falte. */
async function juntar(doc: Doc, base: Base) {
  let v = doc.version;
  for (let i = 0; i < 4; i++) {
    let b: Base[string] | undefined = base[doc.clave];
    if (b && !v) { delete base[doc.clave]; b = undefined; }   // se cambió el código de la congregación: se vuelve a subir
    if (v && b?.v !== v) {
      const fila = await doc.leer();
      if (!fila) { v = 0; continue; }
      let remoto: unknown;
      try { remoto = await doc.descifrar(fila.datos); } catch { if (!doc.empezar) return; remoto = null; }       // de otro código o de otra llave: no se toca
      const antes = doc.local(), junto = fusion(b ? JSON.parse(b.j) : null, antes, remoto);
      if (doc.poner && !igual(junto, antes)) doc.poner(junto);
      b = base[doc.clave] = { v: fila.version, j: JSON.stringify(remoto) };
    }
    const valor = doc.local();
    if (valor == null || (b && igual(JSON.parse(b.j), valor))) return;
    const nueva = await doc.subir(await doc.cifrar(valor), b?.v || 0);
    if (nueva > 0) { base[doc.clave] = { v: nueva, j: JSON.stringify(valor) }; return; }
    v = -1;                                                                     // otro guardó antes: traer lo suyo y juntar
  }
}
async function sincCongregacion(x: Conexion) {
  const base = leerBase(K, x.cong), llevo = N.llevoHoras(), mio = "inf:" + x.uid;
  // con un código nuevo, los informes se vuelven a subir y su versión empieza de cero: se miran todos otra vez
  if (base.ver?.v !== x.ver) { for (const k of Object.keys(base)) if (k.startsWith("inf:")) delete base[k]; base.ver = { v: x.ver, j: "null" }; }
  const { data, error } = await x.c.from("reservados").select("clave,version").eq("cong", x.cong);
  if (error) { if (falta(error)) { servidor = "falta"; return; } throw error; }
  servidor = "ok";
  const version = (k: string): number => Number((data as Array<{ clave: string; version: number }>).find((f) => f.clave === k)?.version || 0);
  const leer = async (clave: string) => {
    const { data: f, error: e } = await x.c.from("reservados").select("clave,version,datos").eq("cong", x.cong).eq("clave", clave);
    if (e) throw e;
    return f[0] ? { version: Number(f[0].version), datos: f[0].datos as string } : null;
  };
  const doc = (clave: string, local: () => unknown, poner?: (v: unknown) => void): Doc => ({ clave, version: version(clave), leer: () => leer(clave), local, ...(poner ? { poner } : {}),
    cifrar: x.cifrar, descifrar: x.descifrar,
    subir: async (p_datos, p_version) => {
      const { data: v, error: e } = await x.c.rpc("guardar_reservado", { p_cong: x.cong, p_clave: clave, p_datos, p_version });
      if (e) throw e;
      return Number(v);
    } });
  // mis informes enviados
  await juntar(doc(mio, () => (Object.keys(mias().enviados).length ? { nombre: x.yo, meses: mias().enviados } : null)), base);
  if (llevo) {
    // primero lo que ha apuntado otro que también las lleva; luego los informes que han mandado los hermanos
    const suyo = () => (Object.keys(S.datos.horas.meses).length || Object.keys(S.datos.horas.tipos).length ? S.datos.horas : null);
    const horas = doc("horas", suyo, (v) => { S.datos.horas = H.normalizarCongregacion(v); S.guardarRemoto("horas"); cambio = true; });
    let cambio = false;
    await juntar(horas, base);
    for (const f of data as Array<{ clave: string; version: number }>) {
      if (!f.clave.startsWith("inf:") || (f.clave !== mio && base[f.clave]?.v === Number(f.version))) continue;
      const fila = await leer(f.clave);
      if (!fila) continue;
      let r: { nombre?: string; meses?: Record<string, H.Informe> };
      try { r = await x.descifrar(fila.datos) as typeof r; } catch { continue; }
      const h = hermanoDe(N.nombreDe(f.clave.slice(4))) || hermanoDe(r.nombre);
      if (!h) continue;                                                         // aún no está en la lista: se vuelve a mirar
      for (const [mes, inf] of Object.entries(r.meses || {})) if (/^\d{4}-\d{2}$/.test(mes) && H.recibirInforme(S.datos.horas, h.nombre, mes, inf)) cambio = true;
      if (f.clave !== mio) base[f.clave] = { v: fila.version, j: "null" };
    }
    if (cambio) {
      S.guardarRemoto("horas");
      await juntar({ ...horas, version: base.horas?.v || 0 }, base);
      window.dispatchEvent(new CustomEvent("horas-cambio"));
    }
  } else if (N.mandaOtro()) {
    // ya no las llevo (o nunca): aquí no se queda nada de los demás
    delete base.horas;
    if (Object.keys(S.datos.horas.meses).length || Object.keys(S.datos.horas.tipos).length) { S.datos.horas = H.vaciasCongregacion(); S.guardarRemoto("horas"); }
  }
  guardarBase(K, x.cong, base);
}
async function claveMia(priv: string) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("atril-mis-horas-v1:" + priv));
  return crypto.subtle.importKey("raw", h, "AES-GCM", false, ["encrypt", "decrypt"]);
}
async function sincMias(x: Conexion) {
  if (!x.priv) return;                                                          // sin cuenta: solo en este dispositivo
  const { data, error } = await x.c.from("personales").select("version").eq("usuario", x.uid);
  if (error) { if (falta(error)) { servidor = "falta"; return; } throw error; }
  const key = await claveMia(x.priv), de = cuentaMias(), base = leerBase(K_MIAS, de);
  await juntar({ clave: "mias", empezar: x.recuperada, version: Number(data[0]?.version || 0),
    leer: async () => {
      const { data: f, error: e } = await x.c.from("personales").select("version,datos").eq("usuario", x.uid);
      if (e) throw e;
      return f[0] ? { version: Number(f[0].version), datos: f[0].datos as string } : null;
    },
    subir: async (p_datos, p_version) => {
      const { data: v, error: e } = await x.c.rpc("guardar_personal", { p_datos, p_version });
      if (e) throw e;
      return Number(v);
    },
    cifrar: (v) => cifrarConClave(v, key), descifrar: (t) => descifrarConClave(t, key),
    local: () => (igual(mias(), H.vacias()) ? null : mias()),
    poner: (v) => { cambiarMias(v, { aviso: false }); window.dispatchEvent(new CustomEvent("horas-cambio")); } }, base);
  guardarBase(K_MIAS, de, base);
}

let enMarcha: Promise<void> | null = null, otraVez = false, ultima = 0, temporizador: ReturnType<typeof setTimeout> | undefined;
/** Pone al día las horas con el servidor. Si no hay conexión, se queda para la próxima vez. */
export function sincronizarHoras(): Promise<void> {
  if (enMarcha) { otraVez = true; return enMarcha; }
  enMarcha = (async () => {
    do {
      otraVez = false;
      const x = await N.conexionHoras();
      if (!x) return;
      ultima = Date.now();
      await sincMias(x);
      await sincCongregacion(x);
    } while (otraVez);
  })().catch((e) => { if (!/fetch|network|Failed|conexi/i.test(String(e?.message || e))) S.registrarError(e, "horas en línea"); }).finally(() => { enMarcha = null; });
  return enMarcha;
}
const pedir = (ms = 1500) => { clearTimeout(temporizador); temporizador = setTimeout(sincronizarHoras, ms); };
export function montarHoras() {
  window.addEventListener("mis-horas", () => pedir());
  window.addEventListener("datos-guardados", (e) => { if ((e.detail || []).includes("horas")) pedir(); });
  // cada vez que se pone al día lo demás (al abrir, cada minuto…)
  N.alCambiar(({ estado }: { estado: string }) => { if (estado === "al-dia" && Date.now() - ultima > 20000) { ultima = Date.now(); pedir(300); } });
  if (N.activo()) pedir(3000);
}
