// Función «opiniones» de Supabase (Edge Functions): recibe un aviso de error o una sugerencia y lo manda por correo
// a quien lleva Atril. La dirección y la llave del correo NO están aquí ni en la app: son secretos de Supabase
// (Edge Functions › Secrets): OPINIONES_CORREO y RESEND_LLAVE. No se guarda ninguna copia de lo que se escribe.
// Se crea en Supabase › Edge Functions con el nombre «opiniones» y sin comprobación de JWT (se puede opinar sin cuenta).
const PERMITIDOS = ["https://mi-atril.github.io", "http://localhost:8080"];
const MAXIMO = 4000;                 // letras del aviso
const HORA = 60 * 60 * 1000;
const POR_PERSONA = 5, ENTRE_TODOS = 30;   // avisos por hora, para que nadie llene el buzón
const WEB = PERMITIDOS[0];
let ultimos: { quien: string; cuando: number }[] = [];

/** Una sola línea, sin caracteres raros y con tope (para el asunto y el contacto). */
const linea = (x: unknown, tope: number) => String(x ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, tope);

/** Lo que escribe otra persona, siempre como texto: así no puede colar enlaces, imágenes ni nada escondido. */
const seguro = (x: string) => x.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** El correo con el estilo de Atril. Tablas y estilos en cada etiqueta, que es lo que entienden los programas de correo. */
function correoAtril(error: boolean, texto: string, contacto: string, version: string, conRespuesta: boolean): string {
  const corte = texto.indexOf("\n\n--- Detalles ---\n");
  const mensaje = corte < 0 ? texto : texto.slice(0, corte);
  const detalles = corte < 0 ? "" : texto.slice(corte).replace("--- Detalles ---", "").trim();
  const letra = "font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;";
  const rotulo = `${letra}font-size:13px;line-height:18px;font-weight:600;color:#6b6a66;`;
  const [color, fondo, tipo] = error ? ["#9a3412", "#fdeee4", "Un error"] : ["#2b4f9e", "#e9eef9", "Una sugerencia"];
  const responder = conRespuesta ? "Pulsa «Responder» y le llegará a su correo."
    : contacto ? "No ha dejado un correo, así que no se puede responder desde aquí." : "";
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Atril</title></head>
<body style="margin:0;padding:0;background:#f6f5f2;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6f5f2;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #e3e1db;border-radius:12px;">
<tr><td style="padding:18px 24px;background:#2b4f9e;border-radius:11px 11px 0 0;">
  <table role="presentation" cellpadding="0" cellspacing="0"><tr>
    <td style="padding-right:12px;"><img src="${WEB}/iconos/icono-192.png" width="40" height="40" alt="" style="display:block;border:0;border-radius:9px;"></td>
    <td style="${letra}font-size:20px;line-height:26px;font-weight:700;color:#ffffff;">Atril</td>
  </tr></table>
</td></tr>
<tr><td style="padding:24px 24px 0;"><span style="${letra}display:inline-block;padding:4px 12px;border-radius:99px;background:${fondo};color:${color};font-size:14px;line-height:20px;font-weight:600;">${tipo}</span></td></tr>
<tr><td style="${letra}padding:14px 24px 24px;font-size:17px;line-height:26px;color:#23221f;white-space:pre-wrap;word-break:break-word;">${seguro(mensaje)}</td></tr>
<tr><td style="padding:16px 24px;border-top:1px solid #e3e1db;">
  <div style="${rotulo}">De parte de</div>
  <div style="${letra}padding-top:2px;font-size:16px;line-height:24px;color:#23221f;word-break:break-word;">${seguro(contacto) || "No ha puesto su nombre ni su correo"}</div>
  ${responder ? `<div style="${letra}font-size:14px;line-height:20px;color:#6b6a66;">${responder}</div>` : ""}
</td></tr>
${detalles ? `<tr><td style="padding:16px 24px;border-top:1px solid #e3e1db;">
  <div style="${rotulo}">Detalles técnicos</div>
  <div style="padding-top:6px;font-family:Consolas,Menlo,monospace;font-size:12px;line-height:18px;color:#55534e;white-space:pre-wrap;word-break:break-word;">${seguro(detalles)}</div>
</td></tr>` : ""}
</table>
<div style="${letra}padding-top:14px;font-size:13px;line-height:18px;color:#6b6a66;">Enviado desde Atril${version ? " " + seguro(version) : ""}</div>
</td></tr></table>
</body></html>`;
}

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

  const contacto = linea(d.contacto, 120), version = linea(d.version, 20), error = d.tipo === "error";
  const conRespuesta = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(contacto);
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { "Authorization": `Bearer ${llave}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: "Atril <onboarding@resend.dev>",
        to: [correo],
        subject: `Atril ${version}: ${error ? "un error" : "una sugerencia"}`,
        text: `${texto}\n\nPara responder: ${contacto || "(no lo ha puesto)"}`,   // para los programas que no enseñan el diseño
        html: correoAtril(error, texto, contacto, version, conRespuesta),
        ...(conRespuesta ? { reply_to: contacto } : {}),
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
