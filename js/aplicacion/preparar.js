// 1.0.81 Preparar el mes en un solo paso: la Guía, las partes, los servicios, la revisión y las hojitas.
import * as L from "../comun/logica.js";
import * as S from "../datos/store.js";
import * as Sem from "../reunion/semanas.js";
import { t, idiomaActual } from "../idiomas/i18n.js";
import { el, esc, ico, $, toast, cargando } from "../comun/ui.js";
import { ir, refrescar, veo } from "../app.js";
import { hojitaHecha } from "../reunion/hojitas.js";
import { huecosServicios, rellenarServiciosDe } from "../servicios/servicios.js";
const cfg = () => S.datos.cfg;
const yo = () => { try {
    return JSON.parse(localStorage.getItem("asig.nube") || "{}").yo || "";
}
catch {
    return "";
} };
/** El mes que toca preparar: el siguiente a partir del día 10; antes, este si le falta algo. */
export function mesAPreparar(hoy = L.hoyIso()) {
    const { a, m, d } = L.partes(hoy);
    const sig = m === 12 ? [a + 1, 1] : [a, m + 1];
    if (d >= 10)
        return sig;
    return pasos(a, m).every((x) => x.hecho) ? sig : [a, m];
}
export function pasos(a, m) {
    const p = S.programa(a, m), hoy = L.hoyIso();
    const conAux = cfg().sala_auxiliar !== false;
    const guia = !!p && p.semanas.some((s) => (s.tesoros || []).length);
    let vacios = 0;
    if (p)
        for (const s of p.semanas) {
            if (s.asamblea || Sem.asamblea(s.fecha) || Sem.sinReunion(s.fecha, "entre"))
                continue;
            vacios += L.huecos(s, conAux).filter(([dic, k, rol]) => rol !== "oracion" && !(dic[k] || "").trim()).length;
            if (cfg().oracion_final_en_reunion && !(s.oracion_final || "").trim())
                vacios++;
        }
    const res = [{ k: "guia", tit: t("La Guía"), hecho: guia, txt: guia ? t("Añadida") : t("Falta añadirla"), boton: t("Añadir la Guía") },
        { k: "partes", tit: t("Las partes"), hecho: guia && !vacios, txt: !guia ? "" : vacios ? t("{n} sin nadie", { n: vacios }) : t("Todas puestas"), boton: t("Rellenar") }];
    if (veo("servicios")) {
        const hs = huecosServicios(a, m);
        res.push({ k: "servicios", tit: t("Los servicios"), hecho: !hs, txt: hs ? t("{n} sin nadie", { n: hs }) : t("Todos puestos"), boton: t("Rellenar") });
    }
    const rv = (p && p.revision) || {};
    res.push({ k: "revision", tit: t("La revisión"), hecho: rv.estado === "aprobado", espera: rv.estado === "revisar",
        txt: rv.estado === "aprobado" ? t("Con el visto bueno") : rv.estado === "revisar" ? t("Esperando el visto bueno") : t("Sin pedir"), boton: t("Pedir revisión") });
    let sin = 0;
    if (p)
        for (const x of L.aAsignaciones(p, p.idioma || "es"))
            if (L.diaReunion(x.fecha, x.visita, Number(cfg().dia_reunion ?? 2)) >= hoy && !hojitaHecha(x))
                sin++;
    res.push({ k: "hojitas", tit: t("Las hojitas"), hecho: guia && !vacios && !sin, txt: !guia ? "" : sin ? t("{n} por mandar", { n: sin }) : t("Todas mandadas"), boton: t("Mandar") });
    return res;
}
async function hacerPaso(k, a, m) {
    const p = S.programa(a, m);
    if (k === "guia") {
        const R = await import("../reunion/reunion.js");
        return R.abrirImportar();
    }
    if (k === "partes" && p) {
        const R = await import("../reunion/reunion.js");
        const n = R.rellenarMesEntero(p);
        toast(t("He puesto {n} nombres.", { n }), deshacer());
    }
    if (k === "servicios") {
        const reparto = rellenarServiciosDe(a, m);
        if (!reparto)
            return;
        toast(t("He puesto {n} servicios sin chocar con la reunión.", { n: reparto.puestos }), reparto.deshacer ? deshacer(reparto.deshacer) : undefined);
    }
    if (k === "revision" && p) {
        p.revision = { estado: "revisar", por: yo(), fecha: L.hoyIso(), nota: "" };
        S.guardar("programas");
        toast(t("Pedida la revisión. Otro anciano la verá en Coordinación."));
    }
    if (k === "hojitas")
        return ir("hojitas");
    refrescar();
}
const deshacer = (reponer = S.deshacer) => ({
    accion: { texto: t("Deshacer"), fn: () => {
            if (reponer() !== false)
                refrescar();
            else if (reponer !== S.deshacer)
                toast(t("El reparto ya cambió."));
        } },
    ms: 7000,
});
/** Hace seguido todo lo que se puede hacer solo: partes, servicios y pedir la revisión. */
export async function prepararTodo(a, m) {
    const ps = pasos(a, m);
    if (!ps[0].hecho) {
        toast(t("Primero añade la Guía de {m}.", { m: L.mesTxt(m, idiomaActual()) }));
        return hacerPaso("guia", a, m);
    }
    const fin = cargando(t("Preparando {m}…", { m: L.mesTxt(m, idiomaActual()) }));
    await new Promise((ok) => setTimeout(ok, 50));
    const hechos = [];
    try {
        const p = S.programa(a, m);
        const R = await import("../reunion/reunion.js");
        const np = R.rellenarMesEntero(p);
        if (np)
            hechos.push(t("{n} partes", { n: np }));
        if (veo("servicios")) {
            const reparto = rellenarServiciosDe(a, m);
            if (!reparto) {
                refrescar();
                return;
            }
            if (reparto.puestos)
                hechos.push(t("{n} servicios", { n: reparto.puestos }));
        }
        if (!(p.revision && ["revisar", "aprobado"].includes(p.revision.estado))) {
            p.revision = { estado: "revisar", por: yo(), fecha: L.hoyIso(), nota: "" };
            S.guardar("programas");
            hechos.push(t("revisión pedida"));
        }
    }
    finally {
        fin();
    }
    refrescar();
    toast(hechos.length ? t("Listo: {l}. Ahora revísalo y, con el visto bueno, manda las hojitas.", { l: hechos.join(", ") }) : t("Ya estaba todo hecho."), deshacer());
}
/** La tarjeta de «Esta semana». */
export function tarjetaPreparar(hoy = L.hoyIso()) {
    if (!veo("reunion"))
        return null;
    const [a, m] = mesAPreparar(hoy);
    const ps = pasos(a, m);
    if (ps.every((x) => x.hecho))
        return null;
    const n = ps.filter((x) => x.hecho).length;
    const c = el(`<section class="carta pad prep"><div class="ini-cab"><h2>${ico("varita")} ${esc(t("Preparar {m}", { m: L.mesTxt(m, idiomaActual()) }))}</h2>
    <span class="chip-rev">${n}/${ps.length}</span></div>
    <div class="prep-pasos"></div>
    <div class="prep-pie"><button class="btn acento" data-a="todo">${ico("varita")}<span>${esc(ps[0].hecho ? t("Hacer lo que falta") : t("Empezar por la Guía"))}</span></button>
    <span class="suave peq">${esc(t("Pone las partes y los servicios que faltan y pide la revisión. Luego tú revisas y mandas las hojitas."))}</span></div></section>`);
    ps.forEach((x, i) => {
        const f = el(`<div class="prep-paso ${x.hecho ? "hecho" : x.espera ? "espera" : ""}"><span class="prep-n">${x.hecho ? ico("hecho") : i + 1}</span>
      <span class="esp"><b>${esc(x.tit)}</b><span class="suave peq">${esc(x.txt)}</span></span>
      ${x.hecho || x.espera || (!ps[0].hecho && i > 0) ? "" : `<button class="btn peq">${esc(x.boton)}</button>`}</div>`);
        const b = $("button", f);
        if (b)
            b.onclick = () => hacerPaso(x.k, a, m);
        $(".prep-pasos", c).appendChild(f);
    });
    $("[data-a=todo]", c).onclick = () => prepararTodo(a, m);
    return c;
}
