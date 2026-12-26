// Función «version-nueva» de Supabase (Edge Functions): manda una notificación a los dispositivos que la han pedido
// cuando se publica una versión de Atril. Se crea con el nombre «version-nueva» y sin comprobación de JWT.
// - De cada dispositivo se guarda solo la dirección de avisos que da su navegador: ni nombres, ni cuenta, ni congregación.
// - El aviso va vacío: el texto lo pone Atril en el dispositivo (sw.js).
// - No hay que poner secretos: la llave de los avisos la crea ella misma y la guarda en la tabla privada «ajustes».
// - La llama cada hora la tarea «atril-version-nueva» (nube/esquema.sql). Mira la versión publicada en la web, así que
//   llamarla de más no manda nada: un aviso por versión, a la hora que sea (sin horario: lo pidió Félix el 26 dic 2026).
//   Al publicar se llama a mano con «?revisar=1» y así sale al momento.
// - Al abrirla en el navegador dice cuántos dispositivos hay apuntados y cómo fue el último envío, sin direcciones.
const WEB = "https://mi-atril.github.io";
const PERMITIDOS = [WEB, "http://localhost:8080"];
const TOPE = 5000;                        // dispositivos apuntados como mucho
const HORA = 60 * 60 * 1000, POR_PERSONA = 20;
/** Solo los servicios de avisos de los navegadores (Chrome, Safari, Firefox y Edge): a ninguna otra dirección se manda nada. */
const SERVICIOS = /^https:\/\/(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com)\/[\x21-\x7e]+$/;
const SERVICIO_CORTO = ["googleapis.com", "apple.com", "mozilla.com", "windows.com"];
let ultimos: { quien: string; cuando: number }[] = [];

function llaveBase(): string {
  try {
    const nuevas = Object.values(JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}"));
    if (typeof nuevas[0] === "string") return nuevas[0];
  } catch { /* se usa la de antes */ }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
}
/** Las tablas privadas de Supabase, que solo lee y escribe esta función. */
async function base(camino: string, metodo = "GET", cuerpo?: unknown, preferir = ""): Promise<any> {
  const llave = llaveBase();
  const r = await fetch(`${Deno.env.get("SUPABASE_URL")}/rest/v1/${camino}`, {
    method: metodo,
    headers: { apikey: llave, "Content-Type": "application/json", ...(llave.startsWith("sb_") ? {} : { Authorization: `Bearer ${llave}` }), ...(preferir ? { Prefer: preferir } : {}) },
    ...(cuerpo === undefined ? {} : { body: JSON.stringify(cuerpo) }),
  });
  if (!r.ok) throw new Error(`base ${metodo} ${r.status}`);
  const texto = await r.text();
  return texto ? JSON.parse(texto) : null;
}
const ajuste = async (clave: string): Promise<string | null> => (await base(`ajustes?clave=eq.${clave}&select=valor`))[0]?.valor ?? null;
/** Lo guarda solo si no estaba: si dos llegan a la vez, vale el primero. */
const estrenar = (clave: string, valor: string) => base("ajustes?on_conflict=clave", "POST", { clave, valor }, "resolution=ignore-duplicates");

const b64 = (x: ArrayBuffer | Uint8Array | string) => btoa(String.fromCharCode(...(typeof x === "string" ? new TextEncoder().encode(x) : new Uint8Array(x))))
  .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** La llave que identifica a Atril ante los servicios de avisos (VAPID). */
async function llaves(): Promise<{ publica: string; privada: CryptoKey }> {
  let guardada = await ajuste("push_llave");
  if (!guardada) {
    const par = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
    await estrenar("push_llave", JSON.stringify({ publica: b64(await crypto.subtle.exportKey("raw", par.publicKey)), privada: await crypto.subtle.exportKey("jwk", par.privateKey) }));
    guardada = await ajuste("push_llave");
  }
  const { publica, privada } = JSON.parse(guardada!);
  return { publica, privada: await crypto.subtle.importKey("jwk", privada, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]) };
}

async function versionPublicada(): Promise<string> {
  const r = await fetch(`${WEB}/js/config.js?t=${Date.now()}`, { cache: "no-store" });
  const v = r.ok ? (await r.text()).match(/export const VERSION = "(\d+\.\d+\.\d+)"/)?.[1] : "";
  if (!v) throw new Error("no se ha podido leer la versión publicada");
  return v;
}
const numero = (v: string) => v.split(".").map(Number).reduce((a, n) => a * 1000 + n, 0);

/** Prepara el envío: devuelve cómo mandar un aviso a una dirección. Contesta «» si ha ido bien, o qué ha fallado. */
async function cartero(): Promise<(direccion: string) => Promise<string>> {
  const { publica, privada } = await llaves();
  const permisos = new Map<string, string>();      // uno firmado por cada servicio
  return async (direccion) => {
    const { origin: aud, hostname } = new URL(direccion);
    if (!permisos.has(aud)) {
      const texto = `${b64(JSON.stringify({ typ: "JWT", alg: "ES256" }))}.${b64(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: `${WEB}/` }))}`;
      permisos.set(aud, `${texto}.${b64(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, privada, new TextEncoder().encode(texto)))}`);
    }
    const servicio = SERVICIO_CORTO.find((x) => hostname.endsWith(x)) || "otro";
    try {
      const r = await fetch(direccion, { method: "POST", redirect: "manual", signal: AbortSignal.timeout(15000),
        headers: { Authorization: `vapid t=${permisos.get(aud)}, k=${publica}`, TTL: "172800", Urgency: "high" } });      // sin «Topic»: Apple lo rechaza (BadWebPushTopic)
      const motivo = (await r.text().catch(() => "")).match(/"reason"\s*:\s*"([A-Za-z]{1,40})"/)?.[1] || "";
      if (r.ok) return "";
      if (r.status === 404 || r.status === 410) await base(`avisos_version?direccion=eq.${encodeURIComponent(direccion)}`, "DELETE");   // ya no quiere avisos
      return `${servicio} ${r.status} ${motivo}`.trim();
    } catch { return `${servicio} no responde`; }
  };
}

/** Si hay versión nueva, avisa a todos. Devuelve lo que ha hecho. */
async function revisar(): Promise<string> {
  const version = await versionPublicada();
  const antes = await ajuste("push_version");      // la última avisada
  if (!antes) { await estrenar("push_version", version); return `Apuntada la ${version}`; }
  const nueva = numero(version) > numero(antes.split(" ")[0]);      // las primeras llevaban detrás el día
  // si la última vez no salió ningún aviso, se vuelve a intentar
  const ultimo = await ajuste("push_ultimo"), u = JSON.parse(ultimo || "null");
  if (!nueva && !(u && u.version === version && u.de && !u.bien)) return "Sin versión nueva";
  // quien consigue cambiarlo es quien avisa: dos llamadas a la vez no avisan dos veces
  const [clave, valor, otro] = nueva ? ["push_version", antes, version] : ["push_ultimo", ultimo!, "null"];
  const mia = await base(`ajustes?clave=eq.${clave}&valor=eq.${encodeURIComponent(valor)}`, "PATCH", { valor: otro }, "return=representation");
  if (!mia?.length) return "Ya se está avisando";
  const filas: { direccion: string }[] = [];
  for (;;) {       // Supabase entrega como mucho mil de cada vez
    const tanda = await base(`avisos_version?select=direccion&order=direccion&limit=1000&offset=${filas.length}`);
    filas.push(...tanda);
    if (tanda.length < 1000) break;
  }
  const mandar = await cartero(), fallos: Record<string, number> = {};
  let bien = 0;
  for (let i = 0; i < filas.length; i += 50) {
    for (const x of await Promise.all(filas.slice(i, i + 50).map((f) => mandar(f.direccion)))) {
      if (x) fallos[x] = (fallos[x] || 0) + 1;
      else bien++;
    }
  }
  await base("ajustes?on_conflict=clave", "POST", { clave: "push_ultimo", valor: JSON.stringify({ version, cuando: new Date().toISOString(), bien, de: filas.length, fallos }) }, "resolution=merge-duplicates");
  return `Avisada la ${version}: ${bien} de ${filas.length}`;
}

Deno.serve(async (req: Request) => {
  const origen = req.headers.get("Origin") || "";
  const cabeceras: Record<string, string> = {
    "Access-Control-Allow-Origin": PERMITIDOS.includes(origen) ? origen : WEB,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "content-type",
    "Vary": "Origin",
  };
  const di = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { ...cabeceras, "Content-Type": "application/json; charset=utf-8" } });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cabeceras });
  try {
    if (req.method === "GET") {
      if (new URL(req.url).searchParams.has("revisar")) return di({ hecho: await revisar() });
      const apuntados = (await base("avisos_version?select=direccion&limit=1000")).length;      // si falta la tabla, no está lista
      return di({ estado: "La función version-nueva está lista", clave: (await llaves()).publica, apuntados, ultimo: JSON.parse(await ajuste("push_ultimo") || "null") });
    }
    if (req.method !== "POST") return di({ error: "No permitido" }, 405);
    if (!PERMITIDOS.includes(origen)) return di({ error: "Solo para Atril" }, 403);
    const crudo = await req.text();
    let d: any = null;
    try { d = crudo.length < 3000 ? JSON.parse(crudo) : null; } catch { /* se contesta abajo */ }
    const direccion = typeof d?.direccion === "string" && d.direccion.length <= 1000 && SERVICIOS.test(d.direccion) ? d.direccion : "";
    if (!direccion) return di({ error: "No se entiende" }, 400);
    if (d.quitar) {
      await base(`avisos_version?direccion=eq.${encodeURIComponent(direccion)}`, "DELETE");
      return di({ hecho: "Quitado" });
    }
    const ahora = Date.now(), quien = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim();
    ultimos = ultimos.filter((x) => ahora - x.cuando < HORA);
    if (ultimos.filter((x) => x.quien === quien).length >= POR_PERSONA) return di({ error: "Demasiados" }, 429);
    ultimos.push({ quien, cuando: ahora });
    if (d.probar) {        // un aviso de prueba, solo a quien lo pide y ya está apuntado
      if (!(await base(`avisos_version?select=direccion&direccion=eq.${encodeURIComponent(direccion)}`)).length) return di({ error: "Sin apuntar" }, 404);
      const fallo = await (await cartero())(direccion);
      return fallo ? di({ error: fallo }, 502) : di({ hecho: "Enviado" });
    }
    if ((await base(`avisos_version?select=direccion&limit=1&offset=${TOPE - 1}`)).length) return di({ error: "Lleno" }, 503);
    await base("avisos_version?on_conflict=direccion", "POST", { direccion }, "resolution=ignore-duplicates");
    return di({ hecho: "Apuntado" });
  } catch (e) {
    console.error(String(e));
    return di({ error: "Sin preparar" }, 503);
  }
});
