// Función «guia-jw» de Supabase (Edge Functions): trae la Guía de jw.org para que Atril la añada sola.
// jw.org no deja que otra web lea sus PDF. Esta función solo los pasa: no guarda ninguna copia, no usa
// claves ni datos de Atril y solo admite los PDF de la Guía, en castellano o en valenciano.
// Se crea en Supabase › Edge Functions con el nombre «guia-jw» y sin comprobación de JWT.
const PERMITIDOS = ["https://mi-atril.github.io", "http://localhost:8080"];
const GUIA = /^https:\/\/cfp2\.jw-cdn\.org\/a\/[A-Za-z0-9/]+\/mwb_(S|VLC)_20\d{4}\.pdf$/;

Deno.serve(async (req: Request) => {
  const origen = req.headers.get("Origin") || "";
  const cabeceras: Record<string, string> = {
    "Access-Control-Allow-Origin": PERMITIDOS.includes(origen) ? origen : PERMITIDOS[0],
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Vary": "Origin",
  };
  const no = (texto: string, status: number) => new Response(texto, { status, headers: cabeceras });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cabeceras });
  if (req.method !== "GET") return no("Solo lectura", 405);
  const direccion = new URL(req.url).searchParams.get("url") || "";
  if (!direccion) return no("La función guia-jw está lista", 200);
  if (!PERMITIDOS.includes(origen)) return no("Solo para Atril", 403);
  if (!GUIA.test(direccion)) return no("Solo la Guía de jw.org", 403);
  try {
    const r = await fetch(direccion, { redirect: "error" });
    if (!r.ok) return no("jw.org ha respondido " + r.status, 502);
    return new Response(r.body, { headers: { ...cabeceras, "Content-Type": "application/pdf", "Cache-Control": "public, max-age=86400" } });
  } catch {
    return no("No se ha podido conectar con jw.org", 502);
  }
});
