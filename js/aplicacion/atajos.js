// 1.0.84 Atajos de teclado (en el ordenador). «?» enseña la lista.
import * as S from "../datos/store.js";
import { t } from "../idiomas/i18n.js";
import { el, esc, dialogo, toast, esMovil } from "../comun/ui.js";
import { modoElegido } from "./tema.js";
import { ir, veo, refrescar } from "../app.js";
const IR = [["1", "inicio", "Esta semana"], ["2", "reunion", "Reunión"], ["3", "hojitas", "Hojitas"], ["4", "servicios", "Servicios"],
    ["5", "hermanos", "Hermanos"], ["6", "coordinacion", "Coordinación"], ["7", "mas", "Más"]];
const visible = (sel) => [...document.querySelectorAll(sel)].find((b) => b.offsetParent !== null && !b.disabled && !b.closest(".velo"));
export function verAtajos() {
    const filas = [["Ctrl K", t("Buscar")], ["?", t("Ver los atajos")],
        ...IR.filter(([, p]) => p === "inicio" || p === "mas" || veo(p)).map(([k, , n]) => [k, t(n)]),
        ["← →", t("Semana anterior o siguiente")], ["Ctrl Z", t("Deshacer")], ["P", t("PDF del programa")], ["Esc", t("Cerrar la ventana")]];
    dialogo({ titulo: t("Atajos de teclado"), cuerpo: el(`<div class="atajos">${filas.map(([k, n]) => `<div class="at-k"><kbd>${esc(k)}</kbd><span>${esc(n)}</span></div>`).join("")}</div>`) });
}
export function montarAtajos() {
    document.addEventListener("keydown", (e) => {
        const a = /** @type {HTMLElement} */ document.activeElement;
        const enCampo = /^(INPUT|TEXTAREA|SELECT)$/.test(a?.tagName || "") || a?.isContentEditable;
        if (enCampo || e.altKey || document.querySelector(".velo, .bloqueo"))
            return;
        // 1.0.85: en «sencillo», una tecla suelta no cambia de pantalla sin querer (Ctrl K y Ctrl Z sí funcionan)
        const simple = modoElegido() === "sencillo";
        if (e.key === "?" && !simple) {
            e.preventDefault();
            return verAtajos();
        }
        if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "z") {
            e.preventDefault();
            const b = visible("[data-a=deshacer]");
            if (b)
                b.click();
            else if (S.deshacer()) {
                refrescar();
                toast(t("Deshecho."));
            }
            return;
        }
        if (e.ctrlKey || e.metaKey || simple)
            return;
        const dest = IR.find(([k]) => k === e.key);
        if (dest && (dest[1] === "inicio" || dest[1] === "mas" || veo(dest[1]))) {
            e.preventDefault();
            return ir(dest[1]);
        }
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
            const b = visible(e.key === "ArrowLeft" ? ".semana-nav [data-a=ant]" : ".semana-nav [data-a=sig]");
            if (b) {
                e.preventDefault();
                b.click();
            }
            return;
        }
        if (e.key.toLowerCase() === "p") {
            const b = visible("[data-a=pdf]");
            if (b) {
                e.preventDefault();
                b.click();
            }
        }
    });
    if (!esMovil() && modoElegido() === "avanzado" && !localStorage.getItem("asig.atajos_visto")) {
        localStorage.setItem("asig.atajos_visto", "1");
        setTimeout(() => toast(t("Consejo: pulsa «?» para ver los atajos de teclado."), { ms: 6000 }), 8000);
    }
}
