// Datos del autor de la app: a dónde llegan los avisos de errores y sugerencias.
export const CONTACTO = {
  nombre: "Félix",
  whatsapp: "34664699498",      // con prefijo de país, sin «+»
  correo: "",                   // si se deja vacío, solo se ofrece WhatsApp
};
// Intermediario (Cloudflare Worker gratuito) para descargar la Guía de jw.org e importarla en un paso.
// Vacío = no hay: la app abre el PDF de jw.org y luego se añade con un toque. Código en herramientas/cloudflare-worker.js
export const PROXY_JW = "";
export const VERSION = "1.0.53";

// Código de acceso: se guarda solo su huella (SHA-256 del código en mayúsculas y sin espacios).
// Para cambiarlo: python3 -c "import hashlib;print(hashlib.sha256('NUEVO-CODIGO'.encode()).hexdigest())"
export const ACCESO = "d0d34a696ed93f77c80bddfdbbfe871c0a5d8998f81d04bcba8cd4a57b917e2d";

// En línea (Supabase). Esta clave es pública: por sí sola no da acceso a ningún dato (cada congregación los tiene cifrados y protegidos).
export const NUBE_URL = "https://lgzifyeeexnqrwlcrjzz.supabase.co";
export const NUBE_CLAVE = "sb_publishable_lRrlMHzr6NNlTxTvg7BfVw_71Yu17jW";

// Google Drive (para apuntar solo en el S-13 del Drive al entregar y devolver territorios). Son datos públicos: solo
// funcionan desde la web de la app y cada persona tiene que dar permiso con su cuenta. Vacíos = sin Drive.
// Se sacan de Google Cloud › APIs y servicios (ver herramientas/google-drive.md).
export const GOOGLE_CLIENT_ID = "1070207793459-8f8hdbvdd8dn4koa5barkvvfj9e6k6a4.apps.googleusercontent.com";   // «ID de cliente» de OAuth (aplicación web), termina en .apps.googleusercontent.com
export const GOOGLE_API_KEY = "AIzaSyDSEdvdn0b_mRcTM-yg22nhVqbDU6zagBQ";     // «Clave de API» (limitada a pac-al3.github.io)
export const GOOGLE_PROYECTO = "1070207793459";    // «Número del proyecto» (solo cifras)
