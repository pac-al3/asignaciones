// Sustituciones: quién tiene algo en una reunión y, si alguien no puede, buscar a otro (o que lo elija la app).
import * as L from "../comun/logica.js";
import * as S from "../datos/store.js";
import * as Sem from "./semanas.js";
import { t, idiomaActual } from "../idiomas/i18n.js";
import { el, esc, ico, $, dialogo, toast } from "../comun/ui.js";
import { refrescar, ir } from "../app.js";
import { elegirPersona, puedoCambiarMes, rankingPersonas } from "./reunion.js";
const cfg = () => S.datos.cfg;
const dia = () => Number(cfg().dia_reunion ?? 2);
const conAux = () => cfg().sala_auxiliar !== false;
const ROLES_HOJITA = ["lectura", "demostracion", "discurso", "diria", "ayudante"];
let elegida = null;
function reflejarOraciones(s) {
    if (!cfg().oracion_final_en_reunion)
        return;
    L.sincronizarOracionInicial(s, cfg());
    const sv = (S.datos.servicios[s.fecha] ||= {});
    const oraciones = [s.oracion_inicial || "", s.oracion_final || ""];
    if (JSON.stringify(sv.oracion || []) === JSON.stringify(oraciones))
        return;
    sv.oracion = oraciones;
    S.guardar("servicios");
}
/** Las semanas con programa desde la de esta reunión en adelante. */
function semanasProximas() {
    const hoy = L.hoyIso();
    const res = [];
    for (const p of S.todosLosProgramas())
        for (const s of p.semanas) {
            if (s.asamblea || Sem.asamblea(s.fecha))
                continue;
            if (L.diaReunion(s.fecha, s.visita, dia()) >= hoy)
                res.push([p, s]);
        }
    return res.sort((a, b) => (a[1].fecha < b[1].fecha ? -1 : 1)).slice(0, 8);
}
export function etiqueta(dic, k, rol, s) {
    const r = L.rolTxt(rol, idiomaActual());
    if (["tesoros", "perlas", "vida", "necesidades"].includes(rol) && dic.titulo)
        return dic.titulo.replace(/^\d+\.\s*/, "");
    if (rol === "oracion")
        return k === "oracion_inicial" ? t("Oración de inicio") : t("Oración de conclusión");
    if (["lectura", "demostracion", "discurso", "diria"].includes(rol) && dic.titulo)
        return `${dic.titulo.replace(/^\d+\.\s*/, "").replace(/\s*\(.*$/, "")}`;
    if (rol === "ayudante")
        return t("Ayudante de {n}", { n: dic[k === "p2" ? "p" : "a"] || "" });
    return r;
}
function porSalas(hs) {
    const enAux = ([, , rol, sala]) => sala === "A" || rol === "consejero";
    return [
        { titulo: t("Sala principal"), clase: "principal", huecos: hs.filter((h) => !enAux(h)) },
        { titulo: t("Sala auxiliar"), clase: "auxiliar", huecos: hs.filter(enAux) },
    ].filter((x) => x.huecos.length);
}
/** Todos los que tienen algo en la reunión. La oración de inicio no sale si la hace siempre el presidente. */
const conNombre = (s) => L.huecos(s, true).filter(([dic, k, , sala]) => (conAux() || sala !== "A") && !(cfg().oracion_final_en_reunion && dic === s && k === "oracion_inicial") && (dic[k] || "").trim());
/** «semana»: la que se estaba viendo en Reunión, para empezar por ella. */
export function paginaSustituciones(cont, semana = "") {
    if (semana)
        elegida = semana;
    const sems = semanasProximas();
    if (!sems.length) {
        cont.appendChild(el(`<div class="carta vacio"><h2>${esc(t("No hay reuniones próximas"))}</h2>
      <p>${esc(t("Cuando esté el programa del mes, aquí verás quién tiene parte en cada reunión."))}</p></div>`));
        return;
    }
    if (!elegida || !sems.some(([, s]) => s.fecha === elegida))
        elegida = sems[0][1].fecha;
    const par = sems.find(([, x]) => x.fecha === elegida);
    if (!par)
        return;
    const [p, s] = par;
    const id = idiomaActual();
    const chips = el(`<div class="sus-dias"></div>`);
    for (const [, x] of sems) {
        const f = L.diaReunion(x.fecha, x.visita, dia()), d = L.partes(f);
        const b = el(`<button class="sus-dia ${x.fecha === elegida ? "activa" : ""}"><span>${esc((id === "va" ? L.DIAS_VA : L.DIAS)[L.diaSemana(f)].slice(0, 3))}</span><b>${d.d}</b><span>${esc(L.mesTxt(d.m, id).slice(0, 3))}</span></button>`);
        b.onclick = () => { elegida = x.fecha; refrescar(); };
        chips.appendChild(b);
    }
    cont.appendChild(chips);
    const caja = el(`<div class="carta pad sus-lista"><div class="ini-cab"><h2>${esc(L.textoDia(s.fecha, s.visita, { idioma: id, mayuscula: true, diaNormal: dia() }))}</h2>
    <span class="suave peq">${esc(t("Si alguien no puede, toca «No puede»"))}</span></div></div>`);
    const grupos = [
        [t("Presidencia y oraciones"), (rol) => ["presidente", "consejero", "oracion"].includes(rol)],
        [t("Tesoros de la Biblia"), (rol) => ["tesoros", "perlas", "lectura"].includes(rol)],
        [t("Seamos mejores maestros"), (rol) => ["demostracion", "discurso", "diria", "ayudante"].includes(rol)],
        [t("Nuestra vida cristiana"), (rol) => ["vida", "necesidades", "conductor", "lector"].includes(rol)],
    ];
    const salas = porSalas(conNombre(s));
    if (!salas.length)
        caja.appendChild(el(`<p class="suave">${esc(t("Aún no hay nadie asignado."))}</p>`));
    const dos = el(`<div class="sus-salas ${salas.length > 1 ? "dos" : ""}"></div>`);
    for (const { titulo: nombreSala, clase, huecos } of salas) {
        const zona = el(`<section class="sus-sala ${clase}"><h3>${esc(nombreSala)}</h3></section>`);
        for (const [titulo, es] of grupos) {
            const deEste = huecos.filter(([, , rol]) => es(rol));
            if (!deEste.length)
                continue;
            zona.appendChild(el(`<div class="sus-grupo">${esc(titulo)}</div>`));
            for (const [dic, k, rol, sala] of deEste) {
                const nombre = dic[k].trim();
                const f = el(`<div class="sus-fila"><div class="esp"><b>${esc(nombre)}</b>
          <span class="suave peq">${esc(etiqueta(dic, k, rol, s))}</span></div>
          <button class="btn peq no-puede" aria-label="${esc(t("{n} no puede", { n: nombre }))}">${ico("error")}<span>${esc(t("No puede"))}</span></button></div>`);
                $("button", f).onclick = async () => { if (await puedoCambiarMes(p))
                    noPuede(p, s, dic, k, rol, sala, nombre); };
                zona.appendChild(f);
            }
        }
        dos.appendChild(zona);
    }
    caja.appendChild(dos);
    cont.appendChild(caja);
    const sup = el(`<button class="btn sus-suplentes" data-a="suplentes">${ico("hermanos")}<span>${esc(t("Suplentes de reserva"))}</span></button>`);
    sup.title = t("Un hermano libre para cada parte, por si alguien no puede.");
    sup.onclick = () => verSuplentes(p);
    cont.appendChild(sup);
    const hechos = (cfg().sustituciones || []).filter((x) => x.fecha >= L.masDias(L.hoyIso(), -7)).slice(-8).reverse();
    if (hechos.length) {
        const c = el(`<div class="carta pad sus-hechos"><h3>${esc(t("Cambios recientes"))}</h3>
      <p class="suave peq" style="margin:2px 0 8px">${esc(t("Recuerda avisar a quien entra (y mandarle su hojita si es de estudiante)."))}</p></div>`);
        for (const x of hechos)
            c.appendChild(el(`<div class="sus-cambio"><span class="suave">${esc(L.fechaCorta(x.fecha, id))}</span>
      <span><s>${esc(x.antes)}</s> → <b>${esc(x.despues)}</b></span><span class="suave peq">${esc(x.que)}</span></div>`));
        cont.appendChild(c);
    }
}
function sexoDe(dic, k, rol) {
    if (rol !== "ayudante")
        return null;
    const est = dic[k === "p2" ? "p" : "a"];
    return est ? (L.buscarHermano(S.datos.hermanos, est) || {}).sexo || null : null;
}
function cambiar(p, s, dic, k, rol, antes, nuevo) {
    dic[k] = nuevo;
    if (dic === s && (k === "presidente" || k === "oracion_final"))
        reflejarOraciones(s);
    S.guardarPrograma(p);
    const lista = (cfg().sustituciones ||= []);
    lista.push({ fecha: s.fecha, antes, despues: nuevo, que: etiqueta(dic, k, rol, s) });
    if (lista.length > 60)
        lista.splice(0, lista.length - 60);
    S.guardar("cfg");
    refrescar();
    const accion = ROLES_HOJITA.includes(rol) ? { accion: { texto: t("Mandar hojita"), fn: () => ir("hojitas") }, ms: 8000 } : {};
    toast(t("Cambiado: {a} → {b}", { a: antes, b: nuevo }), accion);
}
// ---------------------------------------------------------------- 1.0.81 suplentes de reserva
const idxDe = (s, dic, k) => L.huecos(s, true).findIndex(([d, kk]) => d === dic && kk === k);
export const suplenteDe = (s, dic, k) => ((s.suplentes || {})[idxDe(s, dic, k)] || "");
/** Para cada parte puesta, un suplente libre esa semana (distinto en cada parte de la misma semana). */
export function ponerSuplentes(p) {
    let n = 0;
    for (const s of p.semanas) {
        if (s.asamblea || Sem.asamblea(s.fecha) || Sem.sinReunion(s.fecha, "entre") || s.fecha < Sem.miercolesDe(L.hoyIso()))
            continue;
        const usados = new Set(L.huecos(s, true).map(([d, k]) => L.clave(d[k] || "")).filter(Boolean));
        s.suplentes = {};
        L.huecos(s, true).forEach(([dic, k, rol, sala], i) => {
            const n0 = (dic[k] || "").trim();
            if (!n0 || rol === "oracion")
                return;
            const rk = rankingPersonas(s, dic, k, rol, sala, sexoDe(dic, k, rol)).filter((y) => !usados.has(L.clave(y.h.nombre)));
            const x = rk.find((y) => y.info.estado === "libre") || rk.find((y) => y.info.estado === "cerca"); // si nadie está libre, alguien con parte cerca
            if (!x)
                return;
            s.suplentes[i] = x.h.nombre;
            usados.add(L.clave(x.h.nombre));
            n++;
        });
    }
    S.guardarPrograma(p);
    return n;
}
export function verSuplentes(p) {
    const id = idiomaActual();
    const cuerpo = el(`<div><p class="suave" style="margin-top:0">${esc(t("Para cada parte, un hermano libre esa semana por si el que la tiene avisa de que no puede. En «Alguien no puede» te lo propongo primero."))}</p><div class="sup-lista"></div></div>`);
    const pintar = () => {
        const z = $(".sup-lista", cuerpo);
        z.innerHTML = "";
        for (const s of p.semanas) {
            const filas = L.huecos(s, true).map(([dic, k, rol], i) => [dic, k, rol, (s.suplentes || {})[i]]).filter(([dic, k, , sup]) => (dic[k] || "").trim() && sup);
            if (!filas.length)
                continue;
            z.appendChild(el(`<div class="es-tit">${esc(L.textoDia(s.fecha, s.visita, { idioma: id, diaNormal: dia() }))}</div>`));
            for (const [dic, k, rol, sup] of filas)
                z.appendChild(el(`<div class="bus-fila"><span>${esc(etiqueta(dic, k, rol, s))}</span><span><b>${esc(dic[k])}</b> <span class="suave">→ ${esc(sup)}</span></span></div>`));
        }
        if (!z.children.length)
            z.appendChild(el(`<p class="suave">${esc(t("Aún no hay suplentes. Toca «Calcular»."))}</p>`));
    };
    pintar();
    dialogo({ titulo: t("Suplentes de {m}", { m: L.mesTxt(p.mes, id) }), cuerpo, ancho: true, pie: [{ texto: t("Cerrar"), valor: null },
            { texto: t("Calcular"), clase: "acento", accion: () => { const n = ponerSuplentes(p); pintar(); toast(t("{n} suplentes apuntados.", { n })); } }] });
}
function noPuede(p, s, dic, k, rol, sala, nombre) {
    const sexo = sexoDe(dic, k, rol);
    const lista = rankingPersonas(s, dic, k, rol, sala, sexo).filter((x) => L.clave(x.h.nombre) !== L.clave(nombre));
    const sup = suplenteDe(s, dic, k);
    const recom = lista.filter((x) => x.info.estado === "libre").slice(0, 4);
    // 1.0.81: el suplente apuntado, el primero
    const iSup = sup ? recom.findIndex((x) => L.clave(x.h.nombre) === L.clave(sup)) : -1;
    if (iSup > 0)
        recom.unshift(...recom.splice(iSup, 1));
    else if (sup && iSup < 0) {
        const x = lista.find((y) => L.clave(y.h.nombre) === L.clave(sup));
        if (x) {
            recom.unshift(x);
            recom.length = Math.min(recom.length, 4);
        }
    }
    if (sup && recom[0] && L.clave(recom[0].h.nombre) === L.clave(sup))
        recom[0] = { ...recom[0], texto: t("Suplente apuntado") + " · " + recom[0].texto };
    const cuerpo = el(`<div class="elegir-serv"><p class="suave" style="margin-top:0">${esc(t("¿Quién lo hace en lugar de {n}? Primero, los que están libres esa semana y llevan más tiempo sin parte.", { n: nombre }))}</p>
    <button class="btn acento auto" style="width:100%;margin-bottom:12px">${ico("varita")}<span>${esc(t("Que lo elija la app"))}</span></button>
    ${recom.length ? `<div class="es-tit">${esc(t("Te recomiendo"))}</div><div class="es-recom"></div>` : `<p class="suave">${esc(t("No hay nadie libre esa semana: mira la lista completa."))}</p>`}
    <button class="btn enlace" data-a="todos">${esc(t("Ver a todos ({n})", { n: lista.length }))}</button>
    <button class="btn" data-a="cambio" style="width:100%;margin-top:10px">${ico("deshacer")}<span>${esc(t("Cambiar con otro hermano"))}</span></button></div>`);
    let d;
    for (const x of recom) {
        const b = el(`<button class="es-boton"><span class="es-ini">${esc(x.h.nombre.split(" ").filter((w) => w.length > 2).map((w) => w[0]).slice(0, 2).join("").toUpperCase())}</span>
      <span class="esp"><b>${esc(x.h.nombre)}</b><span class="suave peq">${esc(x.texto)}</span></span>${ico("mas1")}</button>`);
        b.onclick = () => { d.cerrar(); cambiar(p, s, dic, k, rol, nombre, x.h.nombre); };
        $(".es-recom", cuerpo).appendChild(b);
    }
    $(".auto", cuerpo).onclick = () => {
        const mejor = lista[0];
        d.cerrar();
        if (!mejor) {
            toast(t("No hay nadie que pueda hacerlo."), { error: true });
            return;
        }
        cambiar(p, s, dic, k, rol, nombre, mejor.h.nombre);
    };
    $("[data-a=todos]", cuerpo).onclick = async () => {
        d.cerrar();
        const v = await elegirPersona(p, s, dic, k, rol, sala, sexo);
        if (v && L.clave(v) !== L.clave(nombre))
            cambiar(p, s, dic, k, rol, nombre, v);
    };
    $("[data-a=cambio]", cuerpo).onclick = () => { d.cerrar(); intercambio(p, s, dic, k, rol, sala, nombre); };
    d = dialogo({ titulo: t("{n} no puede", { n: nombre }), cuerpo });
}
/** 1.0.78: intercambio. Quien no puede esta semana se cambia con alguien que tiene una parte parecida otra semana. */
export function posiblesCambios(s, rol, sala, nombre) {
    const yo = L.buscarHermano(S.datos.hermanos, nombre);
    const res = [];
    for (const [p2, s2] of semanasProximas()) {
        if (s2.fecha === s.fecha)
            continue;
        for (const [dic2, k2, rol2, sala2] of L.huecos(s2, conAux())) {
            const otro = (dic2[k2] || "").trim();
            const oracionInicialDerivada = cfg().oracion_final_en_reunion && dic2 === s2 && k2 === "oracion_inicial";
            if (!otro || oracionInicialDerivada || rol2 !== rol || L.clave(otro) === L.clave(nombre))
                continue;
            const h2 = L.buscarHermano(S.datos.hermanos, otro);
            if (h2 && !L.puede(h2, rol, sala))
                continue;
            if (yo && !L.puede(yo, rol2, sala2))
                continue;
            if (rol === "ayudante" && yo && h2 && yo.sexo !== h2.sexo)
                continue;
            res.push({ p2, s2, dic2, k2, rol2, otro });
        }
    }
    return res;
}
function intercambio(p, s, dic, k, rol, sala, nombre) {
    const l = posiblesCambios(s, rol, sala, nombre);
    const id = idiomaActual();
    const cuerpo = el(`<div class="anp"><p class="suave" style="margin-top:0">${esc(t("{n} hace la parte del otro hermano otra semana, y el otro hace esta. Los dos tienen que estar de acuerdo.", { n: nombre }))}</p><div class="anp-lista"></div></div>`);
    let d;
    for (const x of l) {
        const b = el(`<button class="es-boton"><span class="esp"><b>${esc(x.otro)}</b><span class="suave peq">${esc(L.textoDia(x.s2.fecha, x.s2.visita, { idioma: id, diaNormal: dia() }))} · ${esc(etiqueta(x.dic2, x.k2, x.rol2, x.s2))}</span></span>${ico("der")}</button>`);
        b.onclick = () => {
            d.cerrar();
            dic[k] = x.otro;
            x.dic2[x.k2] = nombre;
            if (dic === s && (k === "presidente" || k === "oracion_final"))
                reflejarOraciones(s);
            if (x.dic2 === x.s2 && (x.k2 === "presidente" || x.k2 === "oracion_final"))
                reflejarOraciones(x.s2);
            S.guardarPrograma(p);
            if (x.p2 !== p)
                S.guardarPrograma(x.p2);
            const lista = (cfg().sustituciones ||= []);
            lista.push({ fecha: s.fecha, antes: nombre, despues: x.otro, que: etiqueta(dic, k, rol, s), intercambio: x.s2.fecha });
            if (lista.length > 60)
                lista.splice(0, lista.length - 60);
            S.guardar("cfg");
            refrescar();
            toast(t("Intercambio hecho: {a} ⇄ {b}", { a: nombre, b: x.otro }), ROLES_HOJITA.includes(rol) ? { accion: { texto: t("Mandar hojita"), fn: () => ir("hojitas") }, ms: 8000 } : {});
        };
        $(".anp-lista", cuerpo).appendChild(b);
    }
    if (!l.length)
        $(".anp-lista", cuerpo).appendChild(el(`<p class="suave">${esc(t("No hay nadie con una parte parecida en las próximas semanas."))}</p>`));
    d = dialogo({ titulo: t("Cambiar con otro hermano"), cuerpo });
}
/** 1.0.76: «Alguien no puede» desde Esta semana: eliges quién y luego a quién pones (sin salir de la pantalla). */
export function alguienNoPuede(mier, quien = "") {
    const par = semanasProximas().find(([, s]) => s.fecha === mier) || semanasProximas()[0];
    if (!par) {
        toast(t("Aún no hay programa para esta semana."), { error: true });
        return;
    }
    const [p, s] = par;
    // 1.0.196: desde Recordatorios ya se sabe quién es; si tiene una sola cosa, se va derecho a buscar a otro
    const suyos = quien ? conNombre(s).filter(([dic, k]) => L.clave(dic[k]) === L.clave(quien)) : [];
    if (suyos.length === 1) {
        const [dic, k, rol, sala] = suyos[0];
        noPuede(p, s, dic, k, rol, sala, dic[k].trim());
        return;
    }
    const salas = porSalas(suyos.length ? suyos : conNombre(s));
    const cuerpo = el(`<div class="anp"><p class="suave" style="margin-top:0">${esc(t("¿Quién ha avisado de que no puede?"))}</p><div class="anp-lista"></div></div>`);
    let d;
    for (const { titulo, clase, huecos } of salas) {
        const zona = el(`<section class="sus-sala ${clase}"><h3>${esc(titulo)}</h3></section>`);
        for (const [dic, k, rol, sala] of huecos) {
            const nombre = dic[k].trim();
            const b = el(`<button class="es-boton"><span class="esp"><b>${esc(nombre)}</b><span class="suave peq">${esc(etiqueta(dic, k, rol, s))}</span></span>${ico("der")}</button>`);
            b.onclick = () => { d.cerrar(); noPuede(p, s, dic, k, rol, sala, nombre); };
            zona.appendChild(b);
        }
        $(".anp-lista", cuerpo).appendChild(zona);
    }
    if (!salas.length)
        $(".anp-lista", cuerpo).appendChild(el(`<p class="suave">${esc(t("Aún no hay nadie asignado."))}</p>`));
    d = dialogo({ titulo: t("Alguien no puede"), cuerpo });
}
