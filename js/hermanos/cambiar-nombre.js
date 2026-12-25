// 1.0.165 Cambiar el nombre de un hermano en todo Atril. Los nombres se guardan tal cual en cada sitio (programa, servicios,
// territorios, predicación, discursos…): si uno se quedara con el de antes, ahí dejaría de ser la misma persona.
import * as L from "../comun/logica.js";
import * as S from "../datos/store.js";
import { renombrarFinde } from "../comun/finde.js";
import { renombrarEnGrupos } from "../comun/grupos-logica.js";
import { renombrarEnHoras } from "../horas/horas-logica.js";
import { renombrarPreferencias } from "../predicacion/ppoc-logica.js";
/** Lo que se corrige solo al leer un programa: «viejo» pasa a «nuevo», también lo que ya apuntaba a «viejo»,
 *  y si se vuelve al nombre de antes no queda una corrección al revés. */
export function apuntarCorreccion(hs, viejo, nuevo) {
    const c = hs.correcciones;
    for (const [mal, bien] of Object.entries(c)) {
        if (L.clave(mal) === L.clave(nuevo))
            delete c[mal];
        else if (L.clave(bien) === L.clave(viejo))
            c[mal] = nuevo;
    }
    if (L.clave(viejo) !== L.clave(nuevo))
        c[viejo] = nuevo;
}
/** Pone «nuevo» donde estuviera «viejo» en todos los apartados y lo guarda. La ficha la cambia quien llama. */
export function cambiarNombreEnTodo(viejo, nuevo) {
    const k = L.clave(viejo), es = (n) => typeof n === "string" && !!n && (n === viejo || L.clave(n) === k);
    const lista = (l) => l.map((n) => (es(n) ? nuevo : n));
    const sinRepetir = (l) => lista(l).filter((n, i, t) => t.findIndex((x) => L.clave(x) === L.clave(n)) === i);
    const d = S.datos, cfg = d.cfg;
    for (const p of S.todosLosProgramas())
        for (const s of p.semanas) {
            for (const [dic, campo] of L.huecos(s, true))
                if (es(dic[campo]))
                    dic[campo] = nuevo;
            const sup = s.suplentes || {};
            for (const i of Object.keys(sup))
                if (es(sup[i]))
                    sup[i] = nuevo;
        }
    for (const x of d.historial)
        for (const campo of ["estudiante", "ayudante"])
            if (es(x[campo]))
                x[campo] = nuevo;
    const enServicio = (o) => {
        for (const [campo, v] of Object.entries(o)) {
            if (Array.isArray(v))
                o[campo] = lista(v);
            else if (v && typeof v === "object")
                enServicio(v);
        }
    };
    for (const s of Object.values(d.servicios))
        enServicio(s);
    for (const r of d.territorios.registros)
        if (es(r.hermano))
            r.hermano = nuevo;
    for (const h of d.hermanos.lista) {
        if (es(h.pareja))
            h.pareja = nuevo;
        if (h.no_con?.some(es))
            h.no_con = sinRepetir(h.no_con).filter((n) => L.clave(n) !== L.clave(h.nombre));
        if (h.mejor_con?.some(es))
            h.mejor_con = sinRepetir(h.mejor_con).filter((n) => L.clave(n) !== L.clave(h.nombre));
        if (h.pareja && L.clave(h.pareja) === L.clave(h.nombre))
            delete h.pareja;
    }
    renombrarPreferencias(d.hermanos.lista, viejo, nuevo);
    apuntarCorreccion(d.hermanos, viejo, nuevo);
    renombrarFinde(cfg, viejo, nuevo);
    renombrarEnGrupos(cfg, viejo, nuevo);
    renombrarEnHoras(d.horas, viejo, nuevo);
    for (const m of Object.values(cfg.ppoc?.meses || {}))
        for (const s of m.salidas || []) {
            if (es(s.enc))
                s.enc = nuevo;
            if (s.hs?.some(es))
                s.hs = sinRepetir(s.hs);
            for (const x of s.sitios || [])
                if (es(x.enc))
                    x.enc = nuevo;
        }
    const D = cfg.discursos;
    if (D) {
        for (const x of [...(D.dados || []), ...(D.salidas || [])])
            if (es(x.o))
                x.o = nuevo;
        const suyo = (D.oradores || []).find((o) => !o.cong && es(o.nombre));
        if (suyo) {
            const otro = D.oradores.find((o) => o !== suyo && L.clave(o.nombre) === L.clave(nuevo));
            if (otro) {
                otro.nums = [...new Set([...(otro.nums || []), ...(suyo.nums || [])])];
                D.oradores = D.oradores.filter((o) => o !== suyo);
            }
            else
                suyo.nombre = nuevo;
        }
    }
    for (const r of Object.values(cfg.responsables || {}))
        if (es(r?.nombre))
            r.nombre = nuevo;
    for (const [mal, bien] of Object.entries(cfg.ocr_alias || {}))
        if (es(bien))
            cfg.ocr_alias[mal] = nuevo;
    // lo ya mandado sigue mandado: esas marcas llevan el nombre al final
    const marca = (x) => (x.endsWith("|" + k) ? x.slice(0, -k.length) + L.clave(nuevo) : x);
    if (cfg.hojitas_hechas)
        cfg.hojitas_hechas = Object.fromEntries(Object.entries(cfg.hojitas_hechas).map(([x, f]) => [marca(x), f]));
    for (const [f, l] of Object.entries(cfg.recordados || {}))
        cfg.recordados[f] = l.map(marca);
    for (const [f, l] of Object.entries(cfg.rec_si || {}))
        cfg.rec_si[f] = l.map(marca);
    S.guardar("programas", "historial", "servicios", "territorios", "hermanos", "cfg", "horas");
}
