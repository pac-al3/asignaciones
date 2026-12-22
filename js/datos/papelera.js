// 1.0.80 Papelera: lo borrado (meses, hermanos y territorios) se puede recuperar durante 30 días. Solo en este dispositivo.
import * as L from "../comun/logica.js";
import * as S from "./store.js";
import * as T from "../territorios/terr.js";
import { t, idiomaActual } from "../idiomas/i18n.js";
import { el, esc, ico, $, dialogo, toast } from "../comun/ui.js";
import { refrescar } from "../app.js";
const TIPOS = { mes: ["reunion", "#2c5aa0", "Programa del mes"], hermano: ["persona", "#a8456f", "Hermano"], territorio: ["mapa", "#8a5a2b", "Territorio"] };
export function abrirPapelera() {
    const cuerpo = el(`<div><p class="suave" style="margin-top:0">${esc(t("Lo que borres se queda aquí 30 días, por si te equivocas. Solo en este dispositivo."))}</p><div class="anp-lista"></div></div>`);
    const pintar = () => {
        const zona = $(".anp-lista", cuerpo);
        zona.innerHTML = "";
        const l = S.papelera().slice().reverse();
        if (!l.length)
            zona.appendChild(el(`<p class="suave">${esc(t("La papelera está vacía."))}</p>`));
        for (const x of l) {
            const [icono, color, tipo] = TIPOS[x.tipo] || TIPOS.mes;
            const dias = 30 - Math.floor((Date.now() - x.ts) / 86400000);
            const f = el(`<div class="at-fila" style="--c:${color}"><span class="at-ico">${ico(icono)}</span><span class="esp"><b>${esc(x.titulo)}</b>
        <span class="suave peq">${esc(t(tipo))} · ${esc(t("borrado el {f}", { f: L.fechaCorta(new Date(x.ts).toISOString().slice(0, 10), idiomaActual()) }))} · ${esc(t("quedan {n} días", { n: dias }))}</span></span>
        <button class="btn peq acento">${esc(t("Recuperar"))}</button></div>`);
            $("button", f).onclick = () => { if (recuperar(x)) {
                S.sacarDePapelera(x.id);
                pintar();
                refrescar();
            } };
            zona.appendChild(f);
        }
    };
    pintar();
    dialogo({ titulo: t("Papelera"), cuerpo });
}
export function recuperar(x) {
    const d = x.datos;
    if (x.tipo === "mes") {
        const k = `${d.anio}-${String(d.mes).padStart(2, "0")}`;
        if (S.datos.programas[k]) {
            toast(t("Ya hay un programa de ese mes. Bórralo antes si quieres recuperar este."), { error: true });
            return false;
        }
        S.guardarPrograma(d);
    }
    else if (x.tipo === "hermano") {
        if (L.buscarHermano(S.datos.hermanos, d.nombre)) {
            toast(t("Ya hay un hermano con ese nombre en la lista."), { error: true });
            return false;
        }
        S.datos.hermanos.lista.push(d);
        // 1.0.138: vuelve a unirlo con su cónyuge, si sigue en la lista y no consta con otra persona
        const lista = S.datos.hermanos.lista, c = d.conyuge ? lista.find((y) => L.clave(y.nombre) === L.clave(d.conyuge)) : null, suelto = d.juntos_ppoc === false;
        delete d.conyuge;
        delete d.juntos_ppoc;
        if (c && !L.conyuge(lista, c)) {
            L.casar(lista, d, c);
            if (suelto)
                L.ponerJuntos(lista, d, false);
        }
        S.datos.hermanos.lista.sort((a, b) => a.nombre.localeCompare(b.nombre));
        S.guardar("hermanos");
    }
    else if (x.tipo === "territorio") {
        const TT = S.datos.territorios, n = d.t && d.t.numero;
        if (!n)
            return false;
        T.hacerHueco(TT, n); // los siguientes suben un número, como estaban antes de quitarlo
        const i = TT.lista.findIndex((y) => y.numero === n);
        if (i >= 0)
            TT.lista[i] = { ...d.t, numero: n };
        else
            TT.lista.push({ ...d.t, numero: n });
        TT.registros.push(...(d.registros || []).map((r) => ({ ...r, numero: n })));
        S.guardar("territorios");
    }
    else
        return false;
    toast(t("Recuperado: {n}", { n: x.titulo }));
    return true;
}
