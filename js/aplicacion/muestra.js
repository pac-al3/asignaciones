// 1.0.170 La muestra animada de la bienvenida: cuatro escenas de Atril (el programa, las hojitas, los territorios y las
// horas) que pasan solas. Están dibujadas aquí, con nombres inventados: no son datos de nadie ni capturas que se queden viejas.
// Con «reducir movimiento» no se mueve nada: sale la escena ya terminada y se cambia con los puntos.
import { t } from "../idiomas/i18n.js";
import { el, esc, ico, $, $$ } from "../comun/ui.js";
const DURA = 5200; // lo que está cada escena
/** Lo que falta se cambia por lo hecho a los `d` segundos. */
const cambia = (antes, despues, d) => `<span class="mu-cambia" style="--d:${d}s"><span class="mu-no">${antes}</span><span class="mu-si">${despues}</span></span>`;
const hecho = (texto) => `${ico("check")}${esc(texto)}`;
const escenas = () => [
    { icono: "reunion", color: "#2c5aa0", titulo: t("Reunión"), pie: t("El programa, en un toque"),
        accion: `<span class="mu-boton mu-toque" style="--d:.5s">${ico("varita")}${esc(t("Rellenar"))}</span>`,
        html: () => ([["#2c5aa0", t("Presidente"), "Daniel Ruiz"], ["#2e6b78", t("Tesoros de la Biblia"), "Hugo Navarro"], ["#a8770f", t("Seamos mejores maestros"), "Ana Gómez"], ["#8b2824", t("Nuestra vida cristiana"), "Pablo Herrera"]])
            .map(([c, parte, quien], i) => `<div class="mu-fila" style="--c:${c}"><i class="mu-raya"></i><span>${esc(parte)}</span>${cambia(esc(t("Sin poner")), `<b>${esc(quien)}</b>`, 1.1 + i * .45)}</div>`).join("") },
    { icono: "hojitas", color: "#2c7a4b", titulo: t("Hojitas"), pie: t("Cada uno recibe la suya"), accion: "",
        html: () => ([["Ana Gómez", "AG"], ["Rubén Castillo", "RC"], ["Lucía Ruiz", "LR"], ["Marcos Vidal", "MV"]])
            .map(([quien, ini], i) => `<div class="mu-fila"><i class="mu-ini">${ini}</i><span>${esc(quien)}</span>${cambia(`<span class="mu-boton">${esc(t("Mandar"))}</span>`, `<span class="mu-ok">${hecho(t("Mandada"))}</span>`, .9 + i * .6)}</div>`).join("") },
    { icono: "mapa", color: "#6b4f2a", titulo: t("Territorios"), pie: t("Quién tiene cada uno"), accion: "",
        html: () => {
            const zonas = [
                ["2,2 88,2 78,50 2,58", 40, 30, .9], ["88,2 196,2 186,56 78,50", 136, 31, 0], ["196,2 298,2 298,46 186,56", 246, 29, 2.1],
                ["2,58 78,50 98,104 2,112", 44, 83, 0], ["78,50 186,56 176,110 98,104", 134, 82, 1.5], ["186,56 298,46 298,102 176,110", 240, 80, 0],
                ["2,112 98,104 104,158 2,158", 52, 135, 2.7], ["98,104 176,110 190,158 104,158", 141, 135, 0], ["176,110 298,102 298,158 190,158", 242, 133, 3.3]
            ];
            return `<svg class="mu-plano" viewBox="0 0 390 160">${zonas.map(([p, x, y, d], i) => `<g class="${d ? "sale" : ""}" style="--d:${d}s"><polygon points="${p.replace(/(\d+),/g, (_, a) => `${Math.round(Number(a) * 1.3)},`)}"/><text x="${Math.round(x * 1.3)}" y="${y}">${i + 1}</text></g>`).join("")}</svg>
        <div class="mu-leyenda"><span><i class="si"></i>${esc(t("Entregados"))}</span><span><i></i>${esc(t("Libres"))}</span></div>`;
        } },
    { icono: "horas", color: "#5a4fd6", titulo: t("Mis horas"), pie: t("Tu mes, siempre al día"), accion: "",
        html: () => `<div class="mu-horas"><b><span class="mu-cuenta">38</span> h</b><span>${esc(t("de {n} h este mes", { n: 50 }))}</span></div><div class="mu-barra"><i></i></div>
      <div class="mu-dias">${[35, 60, 20, 80, 45, 100, 55].map((h, i) => `<i style="--h:${h}%;--d:${(.5 + i * .16).toFixed(2)}s"></i>`).join("")}</div>` },
];
/** La muestra, ya en marcha. Se para sola al quitarla de la pantalla. */
export function muestra() {
    const xs = escenas(), quieto = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const c = el(`<div class="muestra"><div class="mu-caja" aria-hidden="true"></div>
    <div class="mu-pie"><p></p><div class="mu-puntos">${xs.map((x, i) => `<button type="button" data-m="${i}" aria-label="${esc(x.titulo)}"><i></i></button>`).join("")}
      ${quieto ? "" : `<button type="button" class="mu-pausa" data-a="pausa"></button>`}</div></div></div>`);
    const caja = $(".mu-caja", c), pausa = c.querySelector("[data-a=pausa]");
    let i = 0, parada = quieto, reloj = 0;
    c.style.setProperty("--dura", `${DURA}ms`);
    const contar = () => {
        const n = caja.querySelector(".mu-cuenta");
        if (!n || quieto)
            return;
        const ini = performance.now(), paso = (a) => {
            const k = Math.min(1, Math.max(0, (a - ini - 400) / 1500));
            n.textContent = String(Math.round(38 * (1 - (1 - k) ** 3)));
            if (k < 1 && n.isConnected)
                requestAnimationFrame(paso);
        };
        requestAnimationFrame(paso);
    };
    const programar = () => {
        clearTimeout(reloj);
        if (!parada)
            reloj = window.setTimeout(() => {
                if (!c.isConnected)
                    return; // ya no está en la pantalla
                if (document.hidden)
                    programar();
                else
                    ver((i + 1) % xs.length);
            }, DURA);
    };
    const ver = (n) => {
        i = n;
        const x = xs[i];
        caja.innerHTML = `<div class="mu-escena" style="--pc:${x.color}"><div class="mu-cab"><span class="ini-ico" style="--c:${x.color}">${ico(x.icono)}</span><b>${esc(x.titulo)}</b>${x.accion}</div>${x.html()}</div>`;
        $("p", c).textContent = x.pie;
        $$("[data-m]", c).forEach((b, k) => { b.classList.toggle("activa", k === i); b.setAttribute("aria-current", String(k === i)); });
        contar();
        programar();
    };
    const pintaPausa = () => {
        if (!pausa)
            return;
        c.classList.toggle("parada", parada);
        pausa.setAttribute("aria-label", parada ? t("Poner en marcha") : t("Pausar"));
        pausa.innerHTML = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${parada ? `<path d="M8 5.5v13l11-6.5z"/>` : `<path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/>`}</svg>`;
    };
    $$("[data-m]", c).forEach((b) => { b.onclick = () => ver(Number(b.dataset.m)); });
    if (pausa)
        pausa.onclick = () => { parada = !parada; pintaPausa(); if (parada)
            clearTimeout(reloj);
        else
            ver(i); };
    pintaPausa();
    ver(0);
    return c;
}
