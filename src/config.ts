export const VERSION = "1.0.177";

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
// Apagado hasta que la función esté creada en Supabase con sus secretos: mientras sea false, la app no enseña ninguna opción de avisar.
export const OPINIONES_LISTO: boolean = false;
