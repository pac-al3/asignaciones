export const VERSION = "1.0.198";

// Código de acceso: se guarda solo su huella (SHA-256 del código en mayúsculas y sin espacios).
// Para cambiarlo: python3 -c "import hashlib;print(hashlib.sha256('NUEVO-CODIGO'.encode()).hexdigest())"
export const ACCESO = "56a8cf54724387c98a3cde0a87c57d6a32c4930d366cbb65c731d37403a66556";

// En línea (Supabase). Esta clave es pública: por sí sola no da acceso a ningún dato (cada congregación los tiene cifrados y protegidos).
export const NUBE_URL = "https://lgzifyeeexnqrwlcrjzz.supabase.co";
export const NUBE_CLAVE = "sb_publishable_lRrlMHzr6NNlTxTvg7BfVw_71Yu17jW";

// Función de Supabase que trae la Guía de jw.org para añadirla en un paso (código en nube/guia-jw.ts).
// Si está vacío o la función no responde, el PDF se descarga en el dispositivo y se elige a mano.
export const PROXY_JW = `${NUBE_URL}/functions/v1/guia-jw`;

// Función de Supabase que manda por correo los avisos de errores y las sugerencias (código en nube/opiniones.ts).
// La dirección a la que llegan no está en la app: es un secreto de Supabase.
export const OPINIONES = `${NUBE_URL}/functions/v1/opiniones`;
// Encendido el 24 dic 2026. En false, la app no enseña ninguna opción de avisar (por si la función deja de estar en Supabase).
export const OPINIONES_LISTO: boolean = true;

// Función de Supabase que manda la notificación de versión nueva (código en nube/version-nueva.ts). Si no responde, no pasa
// nada: el aviso sale igualmente en pantalla al abrir Atril.
export const VERSION_NUEVA = `${NUBE_URL}/functions/v1/version-nueva`;

// 1.0.195 Privacidad y condiciones: el correo de contacto, público, y la fecha de los textos (src/aplicacion/textos-legales.ts).
export const CORREO_ATRIL = "atril.app.oficial@gmail.com";
export const FECHA_TEXTOS = "2026-12-25";
