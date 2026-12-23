// 1.0.156 «Mis horas»: cada uno organiza su predicación (con el diseño de Rumbo, lo pidió el dueño): qué precursorado hace,
// sus días fijos, la PPAM y la PPOC. Los turnos de «Predicación pública» en los que está puesto entran solos en el calendario.
import * as L from "../comun/logica.js";
import * as S from "../datos/store.js";
import * as N from "../datos/nube.js";
import { t } from "../idiomas/i18n.js";
import { el, esc, ico, $, $$, dialogo, toast, menuOpciones } from "../comun/ui.js";
import { ir, refrescar, veo } from "../app.js";
import { quienSoy, elegirQuienSoy } from "../aplicacion/yo.js";
import { servidorHoras } from "../datos/nube-horas.js";
import * as H from "./horas-logica.js";
import { mias, guardarMias, cambiarMias, crono, ponerCrono } from "./mis-datos.js";
import { rico, nombreMes, nombreDia, diaLargo, nombreServicio, h1, navMes, contador, casillas, cuantoDura, opcionesServicio, copiar } from "./piezas.js";
let mes = "", asistente = null;
const TRAMOS = [["10:00", "12:00"], ["17:00", "19:00"]];
const nombreTipo = (x) => ({ predicar: t("Predicar"), ppam: "PPAM", ppoc: "PPOC", revisitas: t("Revisitas"), curso: t("Curso bíblico") })[x];
/** «PPAM T2», «Predicar»… */
const comoSeLlama = (x) => [nombreTipo(x.tipo), H.turnoPpam(x)].filter(Boolean).join(" ");
const hoy = () => L.hoyIso();
const misTurnos = (m) => H.turnosPpoc(S.datos.cfg.ppoc, quienSoy(), m, mias().sinPpoc);
/** El margen: horas de más que se planifican por si algún día no se puede salir. */
function elegirMargen(actual, fn) {
    const c = el(`<div class="hr-margen"><h3>${esc(t("Margen por si algún día no puedes salir"))}</h3></div>`), z = el(`<div></div>`);
    const pintar = (n) => {
        z.replaceChildren(casillas([0, 2, 5, 10].map((x) => ({ v: x, t: x ? `+${x} h` : t("Sin margen") })), n, (x) => { fn(x); pintar(x); }, "cuatro"), contador(t("Otra cantidad de horas"), n, 50, (x) => { fn(x); for (const b of $$(".cuatro button", z))
            b.setAttribute("aria-pressed", String(b.dataset.v === String(x))); }));
    };
    pintar(actual);
    c.appendChild(z);
    return c;
}
/** Cambia algo de lo mío, lo guarda, vuelve a pintar y deja deshacerlo. */
function cambio(fn, texto = "") {
    const antes = JSON.stringify(mias());
    fn(mias());
    guardarMias();
    refrescar();
    if (texto)
        toast(texto, { accion: { texto: t("Deshacer"), fn: () => { cambiarMias(JSON.parse(antes)); refrescar(); } } });
}
export function paginaMisHoras(cont) {
    const d = mias();
    mes ||= H.mesDe(hoy());
    if (!d.hecho)
        copiado = null;
    cont.appendChild(el(`<div class="barra"><div class="titulo-pag"><h1>${esc(t("Mis horas"))}</h1>
    <span class="suave peq">${esc(t("Organiza tu predicación. Solo lo ves tú."))}</span></div></div>`));
    if (!d.hecho) {
        cont.appendChild(pantallaAsistente());
        return;
    }
    const r = H.resumenMes(d, mes, misTurnos(mes), hoy());
    const c = el(`<div class="hr"></div>`);
    if (!quienSoy() && S.datos.hermanos.lista.length)
        c.appendChild(bandaQuien());
    if (r.sinApuntar.length)
        c.appendChild(bandaSinApuntar(r.sinApuntar));
    c.appendChild(tarjetaRegistrar(d));
    const rej = el(`<div class="hr-rejilla"><div class="hr-col"></div><div class="hr-col"></div></div>`);
    const [a, b] = $$(".hr-col", rej);
    a.append(tarjetaMes(d, r), tarjetaRegistros(d));
    b.append(tarjetaSemana(d), tarjetaDias(d, r));
    if (mes <= H.mesDe(hoy()))
        b.appendChild(tarjetaInforme(d));
    c.appendChild(rej);
    cont.appendChild(c);
}
// ---------------------------------------------------------------- la primera vez
function pantallaAsistente() {
    const x = (asistente ||= { paso: 0, t: "pub", solo: false, margen: 0, fijas: [], ppam: 0, ppoc: 0 });
    const m = H.mesDe(hoy()), c = el(`<div class="hr hr-asis"><div class="hr-pasos" role="progressbar" aria-valuemin="1" aria-valuemax="3" aria-valuenow="${x.paso + 1}"><i style="width:${(x.paso + 1) / 3 * 100}%"></i></div>
    <span class="hr-paso">${esc(t("Paso {n} de 3", { n: x.paso + 1 }))}</span><div class="hr-q"></div><div class="hr-pie"></div></div>`);
    const q = $(".hr-q", c), pie = $(".hr-pie", c);
    const titulo = (a, b) => q.append(el(`<h2>${esc(a)}</h2>`), el(`<p class="suave">${esc(b)}</p>`));
    if (x.paso === 0) {
        titulo(t("¿Qué precursorado quieres hacer?"), t("Lo puedes cambiar cuando quieras, también para un solo mes."));
        const dura = el(`<div></div>`), pintarDura = () => {
            dura.innerHTML = "";
            if (x.t === "aux15" || x.t === "aux30")
                dura.append(el(`<h3>${esc(t("¿Cuánto tiempo?"))}</h3>`), cuantoDura(m, x.solo, (v) => { x.solo = v; }));
            else
                x.solo = false;
            if (x.t === "pub")
                x.margen = 0;
            else
                dura.append(elegirMargen(x.margen, (n) => { x.margen = n; }));
        };
        q.append(casillas(opcionesServicio(), x.t, (v) => { x.t = v; pintarDura(); }, "lista"), dura);
        pintarDura();
    }
    else if (x.paso === 1) {
        titulo(t("¿Qué días sales siempre?"), t("Toca tus días fijos de predicación. Si no tienes, sigue adelante."));
        q.appendChild(editorFijas(x.fijas));
    }
    else {
        titulo(t("¿Cuántos días al mes tienes?"), t("PPAM es la predicación pública en áreas metropolitanas y PPOC la de la congregación. Si no tienes, déjalo en 0."));
        q.append(contador(t("Días de PPAM"), x.ppam, 31, (n) => { x.ppam = n; }), contador(t("Días de PPOC"), x.ppoc, 31, (n) => { x.ppoc = n; }));
        const n = misTurnos(m).length + misTurnos(H.sumaMes(m, 1)).length;
        const info = el(`<div class="hr-info">${ico("carrito")}<p>${esc(n ? t("Ya hay {n} turnos tuyos en Predicación pública: entrarán solos en tu calendario.", { n })
            : t("Cuando te pongan en un turno de Predicación pública, ese día entrará solo en tu calendario."))}</p></div>`);
        if (!quienSoy() && S.datos.hermanos.lista.length) {
            const b = el(`<button type="button" class="btn">${esc(t("Decir quién soy"))}</button>`);
            b.onclick = () => elegirQuienSoy(refrescar);
            info.appendChild(b);
        }
        q.appendChild(info);
    }
    if (x.paso) {
        const b = el(`<button type="button" class="btn" data-a="atras">${esc(t("Atrás"))}</button>`);
        b.onclick = () => { x.paso--; refrescar(); };
        pie.appendChild(b);
    }
    const s = el(`<button type="button" class="btn acento grande" data-a="seguir">${esc(x.paso < 2 ? t("Siguiente") : t("Empezar"))}</button>`);
    s.onclick = () => {
        if (x.paso < 2) {
            x.paso++;
            refrescar();
            window.scrollTo(0, 0);
            return;
        }
        cambio((d) => {
            d.hecho = true;
            d.empece = hoy();
            H.ponerPlan(d, m, { t: x.t, h: H.HORAS[x.t], ...(x.margen ? { margen: x.margen } : {}) }, x.solo);
            d.fijas = x.fijas;
            d.dias = { ppam: x.ppam, ppoc: x.ppoc };
        });
        asistente = null;
    };
    pie.appendChild(s);
    return c;
}
function bandaQuien() {
    const b = el(`<div class="hr-banda">${ico("persona")}<p>${esc(t("Di quién eres y tus turnos de Predicación pública entrarán solos en tu calendario."))}</p><button type="button" class="btn acento">${esc(t("Decir quién soy"))}</button></div>`);
    $("button", b).onclick = () => elegirQuienSoy(refrescar);
    return b;
}
function bandaSinApuntar(dias) {
    const n = dias.length, b = el(`<div class="hr-banda" data-b="sin">${ico("reloj")}<p>${rico(n === 1 ? t("El **{d}** tenías una salida y no está apuntada. ¿La hiciste?", { d: diaLargo(dias[0].f).toLowerCase() })
        : t("Tienes **{n} días** sin apuntar ({h}). ¿Los hiciste?", { n, h: h1(dias.reduce((s, x) => s + x.min, 0)) }))}</p>
    <button type="button" class="btn acento">${esc(n === 1 ? t("Sí, apuntarla") : t("Sí, apuntar todos"))}</button></div>`);
    $("button", b).onclick = () => cambio((d) => { for (const x of dias)
        d.registros.push({ id: H.nuevoId(), f: x.f, min: x.min }); }, t("Apuntado."));
    return b;
}
function apuntarHoy(min) {
    const f = hoy();
    mes = H.mesDe(f);
    cambio((x) => { x.registros.push({ id: H.nuevoId(), f, min }); }, t("Apuntado: {h}", { h: H.durTxt(min) }));
}
/** 1.0.159 El cronómetro: empezar, pausar y terminar (al terminar se repasa el tiempo antes de guardarlo). */
function cajaCrono() {
    const x = crono(), c = el(`<div class="hr-crono ${x ? "va" : ""}"></div>`);
    const boton = (a, icono, texto, fn, clase = "") => {
        const b = el(`<button type="button" data-a="${a}" class="${clase}">${icono ? ico(icono) : ""}<span>${esc(texto)}</span></button>`);
        b.onclick = fn;
        c.appendChild(b);
    };
    const poner = (n) => { ponerCrono(n); refrescar(); };
    if (!x) {
        boton("crono", "reloj", t("Empezar el cronómetro"), () => poner({ f: hoy(), desde: Date.now(), suma: 0 }), "fuerte");
        return c;
    }
    const reloj = el(`<div class="hr-reloj" role="timer"><b></b><small>${esc(x.desde === null ? t("En pausa") : t("Contando. Puedes cerrar Atril: sigue contando."))}</small></div>`);
    const pintar = () => { $("b", reloj).textContent = H.relojTxt(H.contado(x, Date.now())); };
    pintar();
    if (x.desde !== null) {
        const i = setInterval(() => { if (reloj.isConnected)
            pintar();
        else
            clearInterval(i); }, 1000);
    }
    c.appendChild(reloj);
    if (x.desde === null)
        boton("crono-seguir", "reloj", t("Seguir"), () => poner(H.seguir(x, Date.now())));
    else
        boton("crono-pausa", "", t("Pausar"), () => poner(H.pausar(x, Date.now())));
    boton("crono-fin", "check", t("Terminar"), () => {
        const y = H.pausar(x, Date.now());
        poner(y);
        hojaTiempo(y.f, undefined, Math.min(1440, Math.max(1, Math.round(y.suma / 60000))));
    }, "fuerte");
    boton("crono-borrar", "papelera", t("Descartar"), () => {
        poner(null);
        toast(t("Cronómetro descartado."), { accion: { texto: t("Deshacer"), fn: () => poner(x) } });
    });
    return c;
}
/** 1.0.159 Lo primero de la pantalla: apuntar lo de hoy con un toque. */
function tarjetaRegistrar(d) {
    const f = hoy(), hecho = d.registros.filter((r) => r.f === f).reduce((s, r) => s + r.min, 0);
    const plan = hecho ? 0 : H.minutos(H.turnosDia(d, f, misTurnos(H.mesDe(f)))), tiempos = [60, 90, 120, 180].filter((m) => m !== plan);
    const c = el(`<section class="carta hr-c hr-reg"><div><h2>${esc(t("Registrar tiempo"))}</h2><p>${esc(hecho ? t("Hoy llevas {h}. ¿Has hecho más?", { h: H.durTxt(hecho) }) : t("¿Cuánto has predicado hoy? Tócalo o escríbelo tú."))}</p></div><div class="hr-toques"></div></section>`);
    c.insertBefore(cajaCrono(), $(".hr-toques", c));
    const z = $(".hr-toques", c);
    for (const m of [...(plan ? [plan] : []), ...tiempos]) {
        const b = el(`<button type="button" data-min="${m}" class="${m === plan ? "plan" : ""}">${m === plan ? ico("check") : ""}<span>${esc(H.durTxt(m))}</span>${m === plan ? `<small>${esc(t("lo planificado"))}</small>` : ""}</button>`);
        b.onclick = () => apuntarHoy(m);
        z.appendChild(b);
    }
    const m = el(`<form class="hr-mano"><label><input type="number" data-c="h" min="0" max="24" inputmode="numeric" placeholder="0" aria-label="${esc(t("Horas"))}"><span>h</span></label>
    <label><input type="number" data-c="m" min="0" max="59" inputmode="numeric" placeholder="00" aria-label="${esc(t("Minutos"))}"><span>min</span></label><button type="submit">${esc(t("Apuntar"))}</button></form>`);
    m.onsubmit = (e) => {
        e.preventDefault();
        const [h, n] = $$("input", m).map((i) => Math.max(0, Math.floor(Number(i.value) || 0))), min = h * 60 + n;
        if (!min) {
            toast(t("Pon cuánto tiempo."), { error: true });
            return;
        }
        if (min > 1440) {
            toast(t("Un día no tiene más de 24 horas."), { error: true });
            return;
        }
        apuntarHoy(min);
    };
    z.appendChild(m);
    const o = el(`<button type="button" data-a="tiempo" class="otro">${ico("calendario")}<span>${esc(t("Otro día"))}</span></button>`);
    o.onclick = () => hojaTiempo(mes === H.mesDe(f) ? f : `${mes}-01`);
    z.appendChild(o);
    return c;
}
// ---------------------------------------------------------------- el mes
function tarjetaMes(d, r) {
    const plan = H.planDe(d, mes), meta = H.metaDe(plan), ahora = H.mesDe(hoy()), pasado = mes < ahora;
    const tope = Math.max(meta * 60, r.total, 60), pc = (m) => Math.min(100, m / tope * 100);
    let msg;
    if (!plan.h)
        msg = pasado ? t("Hiciste **{h}**.", { h: h1(r.hecho) }) : r.total ? t("Con tus salidas harás unas **{h}** este mes.", { h: h1(r.total) }) : t("Añade tus salidas para organizarte el mes.");
    else if (r.hecho >= meta * 60)
        msg = t("¡Ya has llegado a tus **{h} h**!", { h: meta });
    else if (pasado)
        msg = r.hecho >= plan.h * 60 ? t("¡Llegaste a tus **{h} h**!", { h: plan.h }) : t("Hiciste **{h}**. Faltaron {f} para llegar a {m} h.", { h: h1(r.hecho), f: h1(plan.h * 60 - r.hecho), m: plan.h });
    else {
        msg = t("Te faltan **{f}** para llegar a **{m} h**.", { f: h1(meta * 60 - r.hecho), m: meta }).replace(/\.$/, "") + (plan.margen ? ` (${t("{a} h y {b} de margen", { a: plan.h, b: plan.margen })})` : "") + ". ";
        const quedan = r.dias.filter((x) => x.f >= hoy()).length, n = Math.ceil((meta * 60 - r.total) / Math.max(1, quedan / 7) / 120);
        msg += r.total >= meta * 60 ? t("Con lo que tienes planificado llegas.")
            : n === 1 ? t("Con lo planificado harás {h}: añade una salida de 2 h a la semana.", { h: h1(r.total) }) : t("Con lo planificado harás {h}: añade {n} salidas de 2 h a la semana.", { h: h1(r.total), n });
    }
    const c = el(`<section class="carta hr-c hr-mes"><div class="hr-top"><div>
      <div class="hr-gran"><b>${esc(h1(r.hecho))}</b><span>${esc([plan.h ? t("de {n} h", { n: plan.h }) : t("hechas"), !pasado && r.plan ? t("{h} planificadas", { h: h1(r.plan) }) : ""].filter(Boolean).join(" · "))}</span></div>
      ${plan.h ? `<div class="hr-barra"><i style="width:${pc(r.hecho)}%"></i>${pasado ? "" : `<i class="pl" style="width:${Math.min(100 - pc(r.hecho), pc(r.plan))}%"></i>`}<s style="left:${pc(plan.h * 60)}%"><em>${plan.h} h</em></s>${meta !== plan.h ? `<s class="mg" style="left:${pc(meta * 60)}%"></s>` : ""}</div>` : ""}
      <p class="hr-msg">${rico(msg)}</p>
      <button type="button" class="hr-plan" data-a="plan">${esc(nombreServicio(plan.t))}<span>${esc(t("Cambiar"))}</span></button>
      ${plan.h ? `<button type="button" class="hr-plan" data-a="margen">${esc(plan.margen ? t("Margen: +{n} h", { n: plan.margen }) : t("Sin margen"))}<span>${esc(plan.margen ? t("Cambiar") : t("Poner margen"))}</span></button>` : ""}</div>
    <div class="hr-acc"><button type="button" class="btn acento" data-a="salida">${ico("mas1")}<span>${esc(t("Añadir salida"))}</span></button></div></div>
    <p class="suave peq hr-pista">${esc(t("Toca un día para añadir una salida o cambiarla."))}</p><div class="hr-dias"></div></section>`);
    c.prepend(navMes(mes, (m) => { mes = m; refrescar(); }));
    const g = $(".hr-dias", c);
    for (let i = 0; i < 7; i++)
        g.appendChild(el(`<small aria-hidden="true">${esc(nombreDia(i).slice(0, 2))}</small>`));
    for (let i = L.diaSemana(`${mes}-01`); i > 0; i--)
        g.appendChild(el(`<span></span>`));
    for (const x of r.dias) {
        const b = el(`<button type="button" class="hr-d ${x.f === hoy() ? "hoy" : ""} ${x.f < hoy() ? "pas" : ""}" data-f="${x.f}" aria-label="${esc([diaLargo(x.f), ...x.turnos.map((y) => `${comoSeLlama(y)} ${y.ini}`), x.hecho ? t("hecho {h}", { h: h1(x.hecho) }) : ""].filter(Boolean).join(", "))}"><b>${Number(x.f.slice(8))}</b>
      ${x.turnos.map((y) => `<i class="${y.origen} t-${y.tipo}">${esc(y.ini)}<span> ${esc(comoSeLlama(y))} · ${esc(H.enHoras(H.dura(y.ini, y.fin)))}h</span></i>`).join("")}${x.hecho ? `<u>✓ ${esc(H.enHoras(x.hecho))}h</u>` : ""}</button>`);
        if (copiado?.dias.has(x.f))
            b.classList.add("elegido");
        if (copiado)
            b.setAttribute("aria-pressed", String(copiado.dias.has(x.f)));
        b.onclick = () => {
            if (!copiado) {
                hojaDia(x.f);
                return;
            }
            const si = !copiado.dias.has(x.f);
            if (si)
                copiado.dias.add(x.f);
            else
                copiado.dias.delete(x.f);
            b.classList.toggle("elegido", si);
            b.setAttribute("aria-pressed", String(si));
            $(".hr-pegar", c).replaceWith(barraPegar());
        };
        g.appendChild(b);
    }
    if (copiado) {
        $(".hr-pista", c).textContent = t("Toca los días donde quieras ponerlo. También puedes cambiar de mes.");
        c.classList.add("pegando");
        c.appendChild(barraPegar());
    }
    $("[data-a=plan]", c).onclick = hojaPlan;
    const bm = $("[data-a=margen]", c);
    if (bm)
        bm.onclick = hojaMargen;
    $("[data-a=salida]", c).onclick = () => hojaDia(mes === ahora ? hoy() : `${mes}-01`, true);
    return c;
}
function hojaMargen() {
    let n = H.planDe(mias(), mes).margen || 0;
    const c = el(`<div class="hr-hoja"><p class="suave" style="margin-top:0">${esc(t("Son horas de más que planificas. Así, si un día no puedes salir, llegas igual a tu meta."))}</p></div>`);
    c.appendChild(elegirMargen(n, (x) => { n = x; }));
    dialogo({ titulo: t("Margen de horas"), cuerpo: c, clase: "hr-dlg sin-foco", pie: [{ texto: t("Cancelar") }, { texto: t("Guardar"), clase: "acento", accion: (d) => {
                    d.cerrar();
                    cambio((x) => { const p = H.planDe(x, mes); if (n)
                        p.margen = n;
                    else
                        delete p.margen; }, t("Guardado."));
                } }] });
}
function hojaPlan() {
    const p = H.planDe(mias(), mes);
    let s = p.t, margen = p.margen || 0, solo = !!mias().solo[mes];
    const c = el(`<div class="hr-hoja"></div>`), resto = el(`<div></div>`);
    const pintarResto = () => {
        resto.innerHTML = "";
        if (s !== "pub")
            resto.append(elegirMargen(margen, (n) => { margen = n; }));
    };
    c.append(casillas(opcionesServicio(), s, (v) => { s = v; pintarResto(); }, "lista"), el(`<h3>${esc(t("¿Cuánto tiempo?"))}</h3>`), cuantoDura(mes, solo, (v) => { solo = v; }), resto);
    pintarResto();
    dialogo({ titulo: t("¿Qué precursorado haces?"), cuerpo: c, clase: "hr-dlg", pie: [{ texto: t("Cancelar") }, { texto: t("Guardar"), clase: "acento", accion: (d) => {
                    d.cerrar();
                    cambio((x) => H.ponerPlan(x, mes, { t: s, h: H.HORAS[s], ...(margen && s !== "pub" ? { margen } : {}) }, solo), t("Guardado."));
                } }] });
}
/** Abajo, mientras se pega: qué se ha copiado y en cuántos días va. */
function barraPegar() {
    const x = copiado, n = x.dias.size;
    const c = el(`<div class="hr-pegar"><p><b>${esc(t("Copiado: {d}", { d: `${diaLargo(x.de)} · ${nombreMes(H.mesDe(x.de))}` }))}</b><small>${esc(x.salidas.map((y) => `${y.ini} – ${y.fin} ${comoSeLlama(y)}`).join(", "))}</small></p>
    <button type="button" class="btn" data-a="no-pegar">${esc(t("Cancelar"))}</button><button type="button" class="btn acento" data-a="pegar" ${n ? "" : "disabled"}>${esc(n === 1 ? t("Pegar en 1 día") : n ? t("Pegar en {n} días", { n }) : t("Pegar"))}</button></div>`);
    $("[data-a=no-pegar]", c).onclick = () => { copiado = null; refrescar(); };
    $("[data-a=pegar]", c).onclick = () => {
        copiado = null;
        cambio((d) => {
            for (const f of x.dias) {
                const hay = H.turnosDia(d, f, misTurnos(H.mesDe(f))); // lo que ya está igual no se repite
                for (const y of x.salidas)
                    if (!hay.some((z) => z.ini === y.ini && z.fin === y.fin && z.tipo === y.tipo))
                        d.sueltas.push({ id: H.nuevoId(), f, ...y });
            }
        }, n === 1 ? t("Pegado en 1 día.") : t("Pegado en {n} días.", { n }));
    };
    return c;
}
// ---------------------------------------------------------------- un día
/** 1.0.159 Un día copiado, y los días donde se va a pegar (se puede cambiar de mes mientras). */
let copiado = null;
/** Elegir hora: mañana, tarde u otra; en la PPAM, sus cuatro turnos (T1 a T4). */
function elegirHora(v, alCambiar) {
    const ppam = v.tipo === "ppam", tramos = ppam ? H.TURNOS_PPAM : TRAMOS;
    const c = el(`<div class="hr-cuando"></div>`), k = tramos.findIndex(([a, b]) => a === v.ini && b === v.fin);
    const otra = el(`<div class="hr-otra ${k < 0 ? "" : "oculto"}"><label>${esc(t("Desde"))}<input type="time" data-h="ini" value="${v.ini}"></label><label>${esc(t("Hasta"))}<input type="time" data-h="fin" value="${v.fin}"></label></div>`);
    const [i0, i1] = $$("input", otra), corta = (h) => String(Number(h.slice(0, 2)));
    c.append(casillas([...tramos.map(([a, b], i) => ({ v: i, t: ppam ? `T${i + 1}` : i ? t("Tarde") : t("Mañana"), s: ppam ? `${corta(a)} – ${corta(b)} h` : `${a} – ${b}` })), { v: -1, t: t("Otra hora"), s: k < 0 ? `${v.ini} – ${v.fin}` : t("Tú eliges") }], k, (i) => {
        otra.classList.toggle("oculto", i >= 0);
        if (i >= 0) {
            [v.ini, v.fin] = tramos[i];
            i0.value = v.ini;
            i1.value = v.fin;
        }
        alCambiar();
    }, ppam ? "ppam" : "tres"), otra);
    for (const i of [i0, i1])
        i.oninput = () => { if (i.value) {
            if (i === i0)
                v.ini = i.value;
            else
                v.fin = i.value;
            alCambiar();
        } };
    return c;
}
/** Al pasar a PPAM se pone un turno suyo; al salir de PPAM, la mañana (si no había puesto una hora a mano). */
function cambiarTipo(v, tipo) {
    const deTurno = !!H.turnoPpam(v), deTramo = TRAMOS.some(([a, b]) => a === v.ini && b === v.fin);
    v.tipo = tipo;
    if (tipo === "ppam" && deTramo)
        [v.ini, v.fin] = H.TURNOS_PPAM[v.ini === TRAMOS[0][0] ? 0 : 2];
    if (tipo !== "ppam" && deTurno)
        [v.ini, v.fin] = TRAMOS[0];
}
/** Qué salida es y a qué hora (la hora cambia según lo que sea). */
function elegirSalida(v, alCambiar) {
    const c = el(`<div></div>`), z = el(`<div></div>`), pintar = () => { z.replaceChildren(elegirHora(v, alCambiar)); };
    c.append(casillas(H.TIPOS_SALIDA.map((x) => ({ v: x, t: nombreTipo(x) })), v.tipo, (x) => { cambiarTipo(v, x); pintar(); alCambiar(); }, "chips"), z);
    pintar();
    return c;
}
function hojaDia(f0, elegirFecha = false) {
    const d = mias(), v = { ini: "10:00", fin: "12:00", tipo: "predicar" };
    let f = f0;
    const c = el(`<div class="hr-hoja"></div>`), turnos = elegirFecha ? [] : H.turnosDia(d, f, misTurnos(H.mesDe(f)));
    const regs = elegirFecha ? [] : d.registros.filter((r) => r.f === f), hecho = regs.reduce((s, r) => s + r.min, 0);
    const quitados = elegirFecha ? [] : H.turnosPpoc(S.datos.cfg.ppoc, quienSoy(), H.mesDe(f)).filter((x) => x.f === f && d.sinPpoc.includes(x.id));
    const cerrarY = (fn) => { dlg.cerrar(); setTimeout(fn, 60); };
    if (turnos.length) {
        c.appendChild(el(`<h3>${esc(t("Ya tienes"))}</h3>`));
        for (const x of turnos) {
            const b = el(`<button type="button" class="hr-fila"><span class="hr-hora t-${x.tipo}">${esc(x.ini)}</span><span><b>${esc(comoSeLlama(x))}</b><small>${esc([x.origen === "ppoc" ? (x.dirige ? t("Diriges la salida") : t("De Predicación pública")) : x.origen === "fija" ? t("Día fijo") : t("Solo este día"), t("hasta las {h}", { h: x.fin }), x.zona || ""].filter(Boolean).join(" · "))}</small></span>${ico("der")}</button>`);
            b.onclick = () => cerrarY(() => menuTurno(x));
            c.appendChild(b);
        }
        const bc = el(`<button type="button" class="btn hr-ancho" data-a="copiar-dia">${ico("copia")}<span>${esc(t("Copiar este día en otros"))}</span></button>`);
        bc.onclick = () => { copiado = { de: f, salidas: turnos.map(({ ini, fin, tipo }) => ({ ini, fin, tipo })), dias: new Set() }; dlg.cerrar(); refrescar(); };
        if (f <= hoy() && !hecho) {
            const b = el(`<button type="button" class="btn acento hr-ancho" data-a="hecho">${ico("check")}<span>${esc(t("Ya lo he hecho: apuntar {h}", { h: h1(H.minutos(turnos)) }))}</span></button>`);
            b.onclick = () => { dlg.cerrar(); cambio((x) => { x.registros.push({ id: H.nuevoId(), f, min: H.minutos(turnos) }); }, t("Apuntado.")); };
            c.appendChild(b);
        }
        c.appendChild(bc);
    }
    for (const x of quitados) {
        const b = el(`<button type="button" class="hr-fila"><span class="hr-hora">${esc(x.ini)}</span><span><b>${esc(nombreTipo(x.tipo))}</b><small>${esc(t("No cuenta en tus horas"))}</small></span><em>${esc(t("Contarlo"))}</em></button>`);
        b.onclick = () => { dlg.cerrar(); cambio((y) => { y.sinPpoc = y.sinPpoc.filter((z) => z !== x.id); }, t("Vuelve a contar en tus horas.")); };
        c.appendChild(b);
    }
    if (hecho)
        c.appendChild(el(`<p class="hr-ok">${ico("check")}${esc(t("Apuntado este día: {h}", { h: H.durTxt(hecho) }))}</p>`));
    if (turnos.length || quitados.length)
        c.appendChild(el(`<h3>${esc(t("Añadir otra salida"))}</h3>`));
    const suma = el(`<p class="hr-suma"></p>`), rep = el(`<label class="hr-rep"><input type="checkbox"><span></span></label>`), pintar = () => {
        $("span", rep).textContent = t("Repetir cada semana ({d})", { d: nombreDia(L.diaSemana(f)).toLowerCase() });
        const m = H.dura(v.ini, v.fin);
        suma.textContent = m ? H.durTxt(m) : t("Pon a qué hora acabas.");
    };
    if (elegirFecha) {
        const i = el(`<label class="hr-campo">${esc(t("Fecha"))}<input type="date" value="${f}"></label>`);
        $("input", i).onchange = (e) => { const n = e.target.value; if (n) {
            f = n;
            pintar();
        } };
        c.appendChild(i);
    }
    c.append(elegirSalida(v, pintar), rep, suma);
    pintar();
    const dlg = dialogo({ titulo: elegirFecha ? t("Añadir salida") : `${diaLargo(f)} · ${nombreMes(f.slice(0, 7))}`, cuerpo: c, clase: "hr-dlg sin-foco", pie: [
            ...(f <= hoy() ? [{ texto: t("Registrar tiempo"), accion: () => cerrarY(() => hojaTiempo(f)) }] : []),
            { texto: t("Añadir"), clase: "acento", accion: () => {
                    if (!H.dura(v.ini, v.fin)) {
                        toast(t("Pon a qué hora acabas."), { error: true });
                        return;
                    }
                    const siempre = $("input", rep).checked;
                    dlg.cerrar();
                    mes = H.mesDe(f);
                    cambio((x) => { if (siempre)
                        x.fijas.push({ id: H.nuevoId(), dia: L.diaSemana(f), ...v });
                    else
                        x.sueltas.push({ id: H.nuevoId(), f, ...v }); }, t("Salida añadida."));
                } }
        ] });
}
async function menuTurno(x) {
    const ops = x.origen === "ppoc"
        ? [{ valor: "no", titulo: t("No contarlo en mis horas"), texto: t("Sigue en Predicación pública, pero no en tu calendario."), icono: "ojo" },
            ...(veo("ppoc") ? [{ valor: "ver", titulo: t("Abrir Predicación pública"), texto: t("El programa del mes."), icono: "carrito" }] : [])]
        : [{ valor: "cambiar", titulo: t("Cambiar"), texto: x.origen === "fija" ? t("Cambia tus días fijos.") : t("La hora o el tipo de esta salida."), icono: "reloj" },
            ...(x.origen === "fija" ? [{ valor: "este", titulo: t("Quitar solo este día"), texto: t("Las demás semanas se queda igual."), icono: "calendario" }] : []),
            { valor: "borrar", titulo: x.origen === "fija" ? t("Quitarla de todas las semanas") : t("Quitar esta salida"), icono: "papelera", color: "var(--rojo)" }];
    const q = await menuOpciones(`${comoSeLlama(x)} · ${x.ini} – ${x.fin}`, ops);
    if (q === "ver")
        ir("ppoc");
    if (q === "no")
        cambio((d) => { d.sinPpoc.push(x.id); }, t("Ya no cuenta en tus horas."));
    if (q === "este")
        cambio((d) => { const y = d.fijas.find((z) => z.id === x.id); if (y)
            y.sin = [...(y.sin || []), x.f]; }, t("Quitada ese día."));
    if (q === "borrar")
        cambio((d) => { d.fijas = d.fijas.filter((y) => y.id !== x.id); d.sueltas = d.sueltas.filter((y) => y.id !== x.id); }, t("Salida quitada."));
    if (q === "cambiar") {
        if (x.origen === "fija")
            hojaFijas();
        else
            cambiarSuelta(x);
    }
}
function cambiarSuelta(x) {
    const v = { ini: x.ini, fin: x.fin, tipo: x.tipo };
    const c = el(`<div class="hr-hoja"></div>`);
    c.append(elegirSalida(v, () => { }));
    dialogo({ titulo: diaLargo(x.f), cuerpo: c, clase: "hr-dlg sin-foco", pie: [{ texto: t("Cancelar") }, { texto: t("Guardar"), clase: "acento", accion: (d) => {
                    if (!H.dura(v.ini, v.fin)) {
                        toast(t("Pon a qué hora acabas."), { error: true });
                        return;
                    }
                    d.cerrar();
                    cambio((y) => { const s = y.sueltas.find((z) => z.id === x.id); if (s)
                        Object.assign(s, v); }, t("Guardado."));
                } }] });
}
/** Apuntar lo que se ha hecho (o cambiar un registro). */
/** «cronometrado»: los minutos que ha contado el cronómetro; al guardar, se pone a cero. */
function hojaTiempo(f0, reg, cronometrado = 0) {
    const min0 = reg?.min ?? (cronometrado || 60);
    let h = Math.floor(min0 / 60), m = min0 % 60, cursos = mias().cursos[H.mesDe(f0)] || 0;
    const c = el(`<div class="hr-hoja"><label class="hr-campo">${esc(t("Fecha"))}<input type="date" data-c="f" max="${hoy()}" value="${f0 > hoy() ? hoy() : f0}"></label></div>`);
    // los cuartos con un toque, o los minutos que sean
    const minutos = () => {
        const z = el(`<div></div>`), pintar = () => z.replaceChildren(contador(t("Minutos"), m, 59, (n) => { m = n; for (const b of $$(".cuatro button", z))
            b.setAttribute("aria-pressed", String(b.dataset.v === String(n))); }), casillas([0, 15, 30, 45].map((n) => ({ v: n, t: String(n) })), m, (n) => { m = n; pintar(); }, "cuatro"));
        pintar();
        return z;
    };
    c.append(contador(t("Horas"), h, 24, (n) => { h = n; }), minutos(), contador(t("Cursos bíblicos este mes"), cursos, 50, (n) => { cursos = n; }), el(`<label class="hr-campo">${esc(t("Nota (opcional)"))}<input type="text" data-c="n" maxlength="120" value="${esc(reg?.nota || "")}" placeholder="${esc(t("Ej.: PPAM en la plaza, revisitas…"))}"></label>`));
    dialogo({ titulo: reg ? t("Cambiar lo apuntado") : cronometrado ? t("Has predicado {h}", { h: H.durTxt(cronometrado) }) : t("Registrar tiempo"), cuerpo: c, clase: "hr-dlg sin-foco", pie: [
            ...(reg ? [{ texto: t("Borrar"), clase: "peligro", accion: (d) => { d.cerrar(); cambio((x) => { x.registros = x.registros.filter((r) => r.id !== reg.id); }, t("Registro borrado.")); } }] : [{ texto: t("Cancelar") }]),
            { texto: t("Guardar"), clase: "acento", accion: (d) => {
                    const f = $("[data-c=f]", c).value || hoy(), min = h * 60 + m, k = H.mesDe(f), nota = $("[data-c=n]", c).value.trim();
                    if (f > hoy()) {
                        toast(t("Ese día aún no ha llegado."), { error: true });
                        return;
                    }
                    if (!min && cursos === (mias().cursos[k] || 0)) {
                        toast(t("Pon cuánto tiempo."), { error: true });
                        return;
                    }
                    d.cerrar();
                    mes = k;
                    if (cronometrado)
                        ponerCrono(null);
                    cambio((x) => {
                        x.registros = x.registros.filter((r) => r.id !== reg?.id);
                        if (min)
                            x.registros.push({ id: reg?.id || H.nuevoId(), f, min, ...(nota ? { nota } : {}) });
                        if (cursos)
                            x.cursos[k] = cursos;
                        else
                            delete x.cursos[k];
                    }, min ? t("Apuntado: {h}", { h: H.durTxt(min) }) : t("Guardado."));
                } }
        ] });
}
// ---------------------------------------------------------------- los días fijos
const SEMANAS = [["", () => t("Todas las semanas")], ["1,3", () => t("1.ª y 3.ª semana del mes")], ["2,4", () => t("2.ª y 4.ª semana del mes")],
    ["1", () => t("Solo la 1.ª semana")], ["2", () => t("Solo la 2.ª semana")], ["3", () => t("Solo la 3.ª semana")], ["4", () => t("Solo la 4.ª semana")]];
/** Los siete días para marcar y, en cada uno, sus salidas. Cambia la lista que se le da. */
function editorFijas(fijas) {
    const c = el(`<div class="hr-fijas"></div>`);
    const nueva = (dia) => ({ id: H.nuevoId(), dia, ini: fijas.some((x) => x.dia === dia && x.ini === "10:00") ? "17:00" : "10:00", fin: fijas.some((x) => x.dia === dia && x.ini === "10:00") ? "19:00" : "12:00", tipo: "predicar" });
    const quitar = (que) => { for (let i = fijas.length - 1; i >= 0; i--)
        if (que(fijas[i]))
            fijas.splice(i, 1); };
    const pintar = () => {
        c.innerHTML = "";
        const dias = el(`<div class="hr-casillas siete"></div>`);
        for (let i = 0; i < 7; i++) {
            const n = fijas.filter((x) => x.dia === i).length;
            const b = el(`<button type="button" data-dia="${i}" aria-pressed="${n > 0}" aria-label="${esc(nombreDia(i))}"><b>${esc(nombreDia(i).slice(0, 2))}</b>${n > 1 ? `<small>×${n}</small>` : ""}</button>`);
            b.onclick = () => { if (n)
                quitar((x) => x.dia === i);
            else
                fijas.push(nueva(i)); pintar(); };
            dias.appendChild(b);
        }
        const suma = el(`<p class="hr-suma"></p>`), sumar = () => { const m = H.porSemana(fijas); suma.innerHTML = rico(t("**{a} a la semana**, unas {b} al mes", { a: h1(m), b: h1(m * 52 / 12) })); };
        c.appendChild(dias);
        for (let i = 0; i < 7; i++) {
            const suyas = fijas.filter((x) => x.dia === i);
            if (!suyas.length)
                continue;
            const caja = el(`<div class="hr-dia"><h3>${esc(nombreDia(i))}</h3></div>`);
            for (const x of suyas) {
                const e = el(`<div class="hr-ent"><div class="hr-sel"><select aria-label="${esc(t("Qué haces"))}">${H.TIPOS_SALIDA.map((y) => `<option value="${y}" ${y === x.tipo ? "selected" : ""}>${esc(nombreTipo(y))}</option>`).join("")}</select>
          <select aria-label="${esc(t("Qué semanas"))}">${SEMANAS.map(([k, n]) => `<option value="${k}" ${k === (x.semanas || []).join(",") ? "selected" : ""}>${esc(n())}</option>`).join("")}</select>
          <button type="button" aria-label="${esc(t("Quitar esta salida"))}">${ico("papelera")}</button></div></div>`);
                e.prepend(elegirHora(x, sumar));
                const [s1, s2] = $$("select", e);
                s1.onchange = () => { cambiarTipo(x, s1.value); $(".hr-cuando", e).replaceWith(elegirHora(x, sumar)); sumar(); };
                s2.onchange = () => { if (s2.value)
                    x.semanas = s2.value.split(",").map(Number);
                else
                    delete x.semanas; sumar(); };
                $(".hr-sel button", e).onclick = () => { quitar((y) => y === x); pintar(); };
                caja.appendChild(e);
            }
            const b = el(`<button type="button" class="btn enlace">${ico("mas1")}<span>${esc(t("Otra salida ese día"))}</span></button>`);
            b.onclick = () => { fijas.push(nueva(i)); pintar(); };
            caja.appendChild(b);
            c.appendChild(caja);
        }
        if (fijas.length) {
            c.appendChild(suma);
            sumar();
        }
    };
    pintar();
    return c;
}
function hojaFijas(dia) {
    const fijas = JSON.parse(JSON.stringify(mias().fijas));
    if (dia !== undefined && !fijas.some((x) => x.dia === dia))
        fijas.push({ id: H.nuevoId(), dia, ini: "10:00", fin: "12:00", tipo: "predicar" });
    const c = el(`<div class="hr-hoja"></div>`);
    c.appendChild(editorFijas(fijas));
    dialogo({ titulo: t("Mis días fijos"), cuerpo: c, clase: "hr-dlg sin-foco", pie: [{ texto: t("Cancelar") }, { texto: t("Guardar"), clase: "acento", accion: (d) => {
                    if (fijas.some((x) => !H.dura(x.ini, x.fin))) {
                        toast(t("Pon a qué hora acabas."), { error: true });
                        return;
                    }
                    d.cerrar();
                    cambio((x) => { x.fijas = fijas; }, t("Días fijos guardados."));
                } }] });
}
function tarjetaSemana(d) {
    const m = H.porSemana(d.fijas);
    const c = el(`<section class="carta hr-c hr-sem"><h2>${esc(t("Tu semana de predicación"))}</h2>
    ${m ? `<p class="suave">${rico(t("**{a} a la semana**, unas {b} al mes", { a: h1(m), b: h1(m * 52 / 12) }))}</p>` : `<p class="suave">${esc(t("Lo que haces todas las semanas entra solo en el calendario."))}</p>`}
    <button type="button" class="btn ${m ? "" : "acento"} hr-ancho" data-a="fijas">${ico("calendario")}<span>${esc(m ? t("Cambiar mis días fijos") : t("Elegir mis días fijos"))}</span></button></section>`);
    $("[data-a=fijas]", c).onclick = () => hojaFijas();
    for (let i = 0; i < 7; i++) {
        const suyas = d.fijas.filter((x) => x.dia === i).sort((a, b) => a.ini.localeCompare(b.ini));
        const f = el(`<div class="hr-sfila ${i === L.diaSemana(hoy()) ? "hoy" : ""}"><b>${esc(nombreDia(i))}</b><div>${suyas.map((x) => `<span class="t-${x.tipo}"><b>${esc(x.ini)} – ${esc(x.fin)}</b><small>${esc([comoSeLlama(x), x.semanas?.length ? (SEMANAS.find(([k]) => k === x.semanas.join(","))?.[1]() || "") : ""].filter(Boolean).join(" · "))}</small></span>`).join("") || `<em>${esc(t("Libre"))}</em>`}</div>
      <button type="button" aria-label="${esc(t("Añadir el {d}", { d: nombreDia(i).toLowerCase() }))}">${ico(suyas.length ? "der" : "mas1")}</button></div>`);
        $("button", f).onclick = () => hojaFijas(i);
        c.appendChild(f);
    }
    return c;
}
/** Los días de PPAM y de PPOC que quiero al mes y los que ya tengo. */
function tarjetaDias(d, r) {
    const c = el(`<section class="carta hr-c hr-pp"><h2>PPAM y PPOC</h2></section>`);
    $("h2", c).textContent = t("PPAM y PPOC este mes");
    for (const k of ["ppam", "ppoc"]) {
        const n = r[k], de = d.dias[k];
        c.appendChild(el(`<div class="hr-ppf ${de && n >= de ? "ok" : ""}" data-k="${k}"><b>${k.toUpperCase()}</b><div class="hr-barra"><i style="width:${de ? Math.min(100, n / de * 100) : n ? 100 : 0}%"></i></div><span>${esc(de ? t("{n} de {m} días", { n, m: de }) : n === 1 ? t("1 día") : t("{n} días", { n }))}</span></div>`));
    }
    c.appendChild(el(`<p class="suave peq">${esc(t("Los turnos de Predicación pública en los que te pongan entran solos."))}</p>`));
    const b = el(`<button type="button" class="btn enlace">${esc(t("Cambiar cuántos días"))}</button>`);
    b.onclick = () => {
        const v = { ...d.dias }, z = el(`<div class="hr-hoja"></div>`);
        z.append(contador(t("Días de PPAM"), v.ppam, 31, (n) => { v.ppam = n; }), contador(t("Días de PPOC"), v.ppoc, 31, (n) => { v.ppoc = n; }));
        dialogo({ titulo: t("¿Cuántos días al mes tienes?"), cuerpo: z, clase: "hr-dlg sin-foco", pie: [{ texto: t("Cancelar") }, { texto: t("Guardar"), clase: "acento", accion: (x) => { x.cerrar(); cambio((y) => { y.dias = v; }, t("Guardado.")); } }] });
    };
    c.appendChild(b);
    return c;
}
// ---------------------------------------------------------------- lo apuntado y el informe
function tarjetaRegistros(d) {
    const rs = d.registros.filter((r) => H.mesDe(r.f) === mes).sort((a, b) => b.f.localeCompare(a.f)), { a0 } = H.anioServicio(mes), anio = H.hechoAnio(d, mes);
    const reg = H.planDe(d, mes).t === "reg";
    const c = el(`<section class="carta hr-c hr-regs"><h2>${esc(t("Lo que has apuntado"))}</h2>${rs.length ? "" : `<p class="suave">${esc(t("Aún no hay nada este mes."))}</p>`}</section>`);
    for (const r of rs) {
        const b = el(`<button type="button" class="hr-fila"><span class="hr-hora">${Number(r.f.slice(8))}</span><span><b>${esc(r.nota || nombreDia(L.diaSemana(r.f)))}</b>${r.nota ? `<small>${esc(nombreDia(L.diaSemana(r.f)))}</small>` : ""}</span><em>${esc(H.durTxt(r.min))}</em></button>`);
        b.onclick = () => hojaTiempo(r.f, r);
        c.appendChild(b);
    }
    c.appendChild(el(`<p class="hr-anio">${rico(t("Año de servicio {a}: **{h}**", { a: `${a0}-${a0 + 1}`, h: h1(anio) }) + (reg ? " " + t("de {n} h", { n: H.HORAS_ANIO }) : ""))}</p>`));
    return c;
}
function tarjetaInforme(d) {
    const inf = H.informeDe(d, mes), env = d.enviados[mes], yo = quienSoy(), llevo = N.llevoHoras();
    const igual = !!env && env.p === inf.p && (env.c || 0) === (inf.c || 0) && env.h === inf.h && env.t === inf.t;
    const falta = !llevo && servidorHoras() === "falta";
    const c = el(`<section class="carta hr-c hr-inf"><h2>${esc(t("Informe de {m}", { m: nombreMes(mes) }))}</h2>
    <dl><dt>${esc(t("Participé en el ministerio"))}</dt><dd>${esc(inf.p ? t("Sí") : t("No"))}</dd>${inf.h === undefined ? "" : `<dt>${esc(t("Horas"))}</dt><dd>${inf.h}</dd>`}</dl></section>`);
    c.appendChild(contador(t("Cursos bíblicos"), d.cursos[mes] || 0, 50, (n) => { if (n)
        d.cursos[mes] = n;
    else
        delete d.cursos[mes]; guardarMias(); }));
    if (env)
        c.appendChild(el(`<p class="${igual ? "hr-ok" : "hr-aviso"}">${igual ? ico("check") : ""}${esc(igual ? t("Enviado el {f}.", { f: L.fechaCorta(env.ts.slice(0, 10)) }) : t("Has cambiado algo después de enviarlo."))}</p>`));
    if (falta)
        c.appendChild(el(`<p class="suave peq">${esc(t("Enviarlo aún no está activado en tu congregación. Mientras, puedes copiarlo."))}</p>`));
    const pie = el(`<div class="hr-acc"><button type="button" class="btn acento" data-a="enviar" ${falta ? "disabled" : ""}>${ico("subir")}<span>${esc(env ? t("Enviar otra vez") : t("Enviar mi informe"))}</span></button>
    <button type="button" class="btn" data-a="copiar">${ico("copia")}<span>${esc(t("Copiar"))}</span></button></div>`);
    $("[data-a=copiar]", pie).onclick = () => { const x = H.informeDe(mias(), mes); copiar([t("Informe de {m}", { m: `${nombreMes(mes)} ${mes.slice(0, 4)}` }), `${t("Participé en el ministerio")}: ${x.p ? t("Sí") : t("No")}`, `${t("Cursos bíblicos")}: ${x.c || 0}`, ...(x.h === undefined ? [] : [`${t("Horas")}: ${x.h}`])].join("\n"), t("Informe copiado.")); };
    $("[data-a=enviar]", pie).onclick = () => {
        if (!yo) {
            elegirQuienSoy(refrescar);
            return;
        }
        const x = { ...H.informeDe(mias(), mes), ts: new Date().toISOString() };
        mias().enviados[mes] = x;
        if (llevo && H.recibirInforme(S.datos.horas, yo, mes, x))
            S.guardar("horas");
        guardarMias();
        refrescar();
        toast(llevo ? t("Tu informe ya está en Horas.") : t("Informe enviado a quien lleva las horas."));
    };
    c.appendChild(pie);
    return c;
}
