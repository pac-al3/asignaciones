// Datos del autor de la app: a dónde llegan los avisos de errores y sugerencias.
export const CONTACTO = {
  nombre: "Félix",
  whatsapp: "34664699498",      // con prefijo de país, sin «+»
  correo: "",                   // si se deja vacío, solo se ofrece WhatsApp
};
// Intermediario (Cloudflare Worker gratuito) para descargar la Guía de jw.org e importarla en un paso.
// Vacío = no hay: la app abre el PDF de jw.org y luego se añade con un toque. Código en herramientas/cloudflare-worker.js
export const PROXY_JW = "";
export const VERSION = "1.0.21";

// Código de acceso: se guarda solo su huella (SHA-256 del código en mayúsculas y sin espacios).
// Para cambiarlo: python3 -c "import hashlib;print(hashlib.sha256('NUEVO-CODIGO'.encode()).hexdigest())"
export const ACCESO = "d0d34a696ed93f77c80bddfdbbfe871c0a5d8998f81d04bcba8cd4a57b917e2d";
