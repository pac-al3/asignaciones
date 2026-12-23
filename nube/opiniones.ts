// Función «opiniones» de Supabase (Edge Functions): recibe un aviso de error o una sugerencia y lo manda por correo
// a quien lleva Atril. La dirección y la llave del correo NO están aquí ni en la app: son secretos de Supabase
// (Edge Functions › Secrets): OPINIONES_CORREO y RESEND_LLAVE. No se guarda ninguna copia de lo que se escribe.
// Se crea en Supabase › Edge Functions con el nombre «opiniones» y sin comprobación de JWT (se puede opinar sin cuenta).
const PERMITIDOS = ["https://mi-atril.github.io", "http://localhost:8080"];
const MAXIMO = 4000;                 // letras del aviso
const HORA = 60 * 60 * 1000;
const POR_PERSONA = 5, ENTRE_TODOS = 30;   // avisos por hora, para que nadie llene el buzón
let ultimos: { quien: string; cuando: number }[] = [];

/** Una sola línea, sin caracteres raros y con tope (para el asunto y el contacto). */
const linea = (x: unknown, tope: number) => String(x ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, tope);

Deno.serve(async (req: Request) => {
  const origen = req.headers.get("Origin") || "";
  const cabeceras: Record<string, string> = {
    "Access-Control-Allow-Origin": PERMITIDOS.includes(origen) ? origen : PERMITIDOS[0],
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "content-type",
    "Vary": "Origin",
  };
  const di = (texto: string, status: number) => new Response(texto, { status, headers: cabeceras });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cabeceras });
  const correo = (Deno.env.get("OPINIONES_CORREO") || "").trim(), llave = (Deno.env.get("RESEND_LLAVE") || "").trim();
  // al abrirla en el navegador solo dice si está preparada, nunca los datos
  if (req.method === "GET") return di(correo && llave ? "La función opiniones está lista" : "Faltan los secretos de la función opiniones", 200);
  if (req.method !== "POST") return di("No permitido", 405);
  if (!PERMITIDOS.includes(origen)) return di("Solo para Atril", 403);
  if (!correo || !llave) return di("Sin preparar", 503);

  let d: Record<string, unknown>;
  try {
    const crudo = await req.text();
    if (crudo.length > MAXIMO * 3) return di("Demasiado largo", 413);
    d = JSON.parse(crudo);
    if (!d || typeof d !== "object") throw new Error("vacío");
  } catch {
    return di("No se entiende", 400);
  }
  const texto = String(d.texto ?? "").trim().slice(0, MAXIMO);
  if (!texto) return di("Sin texto", 400);

  const ahora = Date.now(), quien = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim();
  ultimos = ultimos.filter((x) => ahora - x.cuando < HORA);
  if (ultimos.length >= ENTRE_TODOS || ultimos.filter((x) => x.quien === quien).length >= POR_PERSONA) return di("Demasiados avisos", 429);
  ultimos.push({ quien, cuando: ahora });

  const contacto = linea(d.contacto, 120), version = linea(d.version, 20);
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { "Authorization": `Bearer ${llave}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: "Atril <onboarding@resend.dev>",
        to: [correo],
        subject: `Atril ${version}: ${d.tipo === "error" ? "un error" : "una sugerencia"}`,
        // solo texto, nunca HTML: lo que escriba otra persona no puede llevar nada escondido
        text: `${texto}\n\nPara responder: ${contacto || "(no lo ha puesto)"}`,
        ...(/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(contacto) ? { reply_to: contacto } : {}),
      }),
    });
    if (!r.ok) {
      console.error("El correo ha respondido", r.status);
      return di("No se ha podido enviar", 502);
    }
    return di("Enviado", 200);
  } catch {
    return di("No se ha podido enviar", 502);
  }
});
