// 1.0.179 Las canciones que salgan después de esta versión: si se escribe un número que Atril no conoce, busca su nombre en
// jw.org y lo recuerda en este dispositivo. El texto bíblico llega con la versión siguiente (herramientas/canciones.py).
import * as C from "../comun/canciones.js";
import * as S from "../datos/store.js";
import { t, idiomaActual } from "../idiomas/i18n.js";
import { esc } from "../comun/ui.js";
const API = "https://b.jw-cdn.org/apis/pub-media/GETPUBMEDIALINKS";
const CLAVE = "asig.canciones_nuevas";
let estado = "";
let nuevas = {};
try {
    nuevas = JSON.parse(localStorage.getItem(CLAVE) || "{}") || {};
}
catch { /* sin almacenamiento: se vuelven a pedir */ }
C.ponerNuevas(nuevas);
/** Una vez por sesión, y solo si hace falta. Al llegar avisa con «atril-canciones» para que se vuelva a pintar. */
async function buscar() {
    if (estado)
        return;
    estado = "buscando";
    try {
        for (const [idioma, lengua] of [["es", "S"], ["va", "VLC"]]) {
            const q = new URLSearchParams({ pub: "sjjm", output: "json", fileformat: "MP3", alllangs: "0", langwritten: lengua, txtCMSLang: lengua });
            const r = await fetch(`${API}?${q}`);
            if (!r.ok)
                throw new Error("jw.org " + r.status);
            nuevas[idioma] = { ...nuevas[idioma], ...C.nuevasDeRespuesta(await r.json()) };
        }
        try {
            localStorage.setItem(CLAVE, JSON.stringify(nuevas));
        }
        catch { /* solo se recuerda si se puede */ }
        estado = "hecho";
    }
    catch (e) {
        estado = "error";
        if (navigator.onLine)
            S.registrarError(e, "canciones nuevas");
        else
            addEventListener("online", () => { estado = ""; }, { once: true });
    }
    dispatchEvent(new Event("atril-canciones"));
}
/** «Tu nombre es Jehová (Salmo 83:18)». Si el número no está en la lista, lo busca y mientras tanto no dice nada. */
export function nombreCancion(x, idioma = idiomaActual()) {
    const txt = C.nombreYTexto(x, idioma);
    if (!txt && C.numeroCancion(x))
        void buscar();
    return txt;
}
/** «12. Nombre (texto)» para enseñar debajo del número, o por qué no sale. Ya preparado para HTML. */
export function htmlCancion(x) {
    const n = C.numeroCancion(x), txt = nombreCancion(x);
    if (!n)
        return "";
    if (txt)
        return `<b>${n}</b> ${esc(txt)}`;
    return `<b>${n}</b> <span class="suave">${esc(estado === "buscando" ? t("Buscando el nombre en jw.org…") : estado === "error" ? t("No he podido conectar con jw.org") : t("No encuentro esa canción"))}</span>`;
}
/** Vuelve a pintar cuando llegan los nombres de jw.org, mientras ese panel siga a la vista. */
export function alLlegarCanciones(nodo, fn) {
    addEventListener("atril-canciones", () => { if (nodo.isConnected)
        fn(); }, { once: true });
}
