// Intermediario para descargar la Guía de jw.org desde la app (jw.org no deja descargar sus PDF desde otra web).
// Se pega tal cual en un Worker de Cloudflare (plan gratuito). Solo sirve archivos de jw.org / jw-cdn.org
// y solo a la app (pac-al3.github.io), así que nadie más puede usarlo.
const PERMITIDOS = ["https://pac-al3.github.io"];

export default {
  /** @param {Request} req */
  async fetch(req) {
    const origen = req.headers.get("Origin") || "";
    const cors = {
      "Access-Control-Allow-Origin": PERMITIDOS.includes(origen) ? origen : PERMITIDOS[0],
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Vary": "Origin",
    };
    if (req.method === "OPTIONS") return new Response(null, { headers: cors });
    if (!PERMITIDOS.includes(origen)) return new Response("Solo para la app de Asignaciones", { status: 403, headers: cors });
    let destino;
    try { destino = new URL(new URL(req.url).searchParams.get("url") || ""); }
    catch { return new Response("Falta la dirección", { status: 400, headers: cors }); }
    if (destino.protocol !== "https:" || !/(^|\.)(jw-cdn\.org|jw\.org)$/.test(destino.hostname)) {
      return new Response("Solo jw.org", { status: 403, headers: cors });
    }
    const r = await fetch(destino.toString(), { headers: { "User-Agent": "Mozilla/5.0 (Asignaciones)" } });
    const h = new Headers(cors);
    h.set("Content-Type", r.headers.get("Content-Type") || "application/pdf");
    h.set("Cache-Control", "public, max-age=86400");
    return new Response(r.body, { status: r.status, headers: h });
  },
};
