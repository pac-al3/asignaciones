// Hermanos: lista por grupos, ficha de cada uno y la tabla de «Responsabilidades».
import * as L from "./logica.js";
import * as S from "./store.js";
import { t, idiomaActual } from "./i18n.js";
import { el, esc, ico, $, $$, dialogo, confirmar, toast } from "./ui.js";
import { refrescar } from "./app.js";

const estado = { vista: "lista", filtro: "todos", q: "", eligiendo: false, sel: new Set() };
const FILTROS = [["todos", "Todos"], ["anciano", "Ancianos"], ["siervo", "Siervos ministeriales"], ["hermanos", "Hermanos"],
  ["hermanas", "Hermanas"], ["no_bautizado", "No bautizados"], ["estudiante", "Estudiantes de la Biblia"], ["sin", "Sin asignaciones"], ["fuera", "Ya no están"]];
const CABECERA = { presidente: "Pres.", consejero: "Cons.", oracion: "Orac.", tesoros: "Tes.", perlas: "Perlas", vida: "Vida",
  necesidades: "Nec.", conductor: "Est.", lector: "Lector", lectura: "Lect.", demostracion: "Demo", discurso: "Disc.",
  diria: "Diría", ayudante: "Ayud." };
const ROLES_TABLA = [...L.ROLES_REUNION, ...L.ROLES_ESTUDIANTE];

function filtrados() {
  const q = L.clave(estado.q);
  return S.datos.hermanos.lista.filter((h) => {
    if (q && !L.clave(h.nombre).includes(q)) return false;
    const f = estado.filtro;
    if (["anciano", "siervo", "no_bautizado", "estudiante"].includes(f) && (h.privilegio || "") !== f) return false;
    if (f === "hermanos" && h.sexo !== "H") return false;
    if (f === "hermanas" && h.sexo !== "M") return false;
    if (f === "sin" && (h.activo !== false || h.situacion)) return false;
    if ((f === "fuera") !== !!h.situacion) return false;
    return true;
  });
}
function porGrupo(lista) {
  const g = Object.fromEntries(L.GRUPOS.map((x) => [x, []]));
  for (const h of lista) g[L.grupo(h)].push(h);
  for (const k of Object.keys(g)) g[k].sort((a, b) => a.nombre.localeCompare(b.nombre));
  return Object.entries(g).filter(([, v]) => v.length);
}
function estadoTxt(h) {
  if (h.situacion) return t(Object.fromEntries(L.SITUACIONES)[h.situacion] || "");
  if (h.activo === false) return t("De momento no");
  if (h.solo_ayudante) return t("Solo de ayudante");
  if (h.solo_auxiliar) return t("Solo sala auxiliar");
  return "";
}

export function paginaHermanos(cont) {
  const hs = S.datos.hermanos.lista;
  const dentro = hs.filter((h) => !h.situacion);
  const nH = dentro.filter((h) => h.sexo === "H").length;
  const barra = el(`<div class="barra">
    <div class="titulo-pag"><h1>${esc(t("Hermanos"))}</h1><span class="suave peq">${esc(t("{n} en la congregación · {h} hermanos · {m} hermanas", { n: dentro.length, h: nH, m: dentro.length - nH }))}</span></div>
    <div class="esp"></div>
    <button class="btn" data-a="varios">${ico("lista")}<span>${esc(t("Añadir varios"))}</span></button>
    <button class="btn acento" data-a="nuevo">${ico("mas1")}<span>${esc(t("Añadir"))}</span></button></div>`);
  $("[data-a=nuevo]", barra).onclick = () => ficha(null);
  $("[data-a=varios]", barra).onclick = anadirVarios;
  cont.appendChild(barra);

  const herr = el(`<div class="barra">
    <div class="segmento"><button data-v="lista">${esc(t("Lista"))}</button><button data-v="tabla">${esc(t("Responsabilidades"))}</button></div>
    <input type="search" placeholder="${esc(t("Buscar"))}" value="${esc(estado.q)}" style="max-width:240px">
    <div class="esp"></div>
    <button class="btn ${estado.eligiendo ? "acento" : ""}" data-a="elegir">${ico("hecho")}<span>${esc(estado.eligiendo ? t("Terminar") : t("Seleccionar varios"))}</span></button></div>`);
  $$("[data-v]", herr).forEach((b) => { b.classList.toggle("activa", b.dataset.v === estado.vista); b.onclick = () => { estado.vista = b.dataset.v; refrescar(); }; });
  const q = $("input", herr);
  q.oninput = () => { estado.q = q.value; pintarCuerpo(); };
  $("[data-a=elegir]", herr).onclick = () => { estado.eligiendo = !estado.eligiendo; estado.sel.clear(); if (estado.eligiendo) estado.vista = "lista"; refrescar(); };
  cont.appendChild(herr);
  const chips = el(`<div class="filtros"></div>`);
  for (const [k, txt] of FILTROS) {
    const n = k === "todos" ? hs.filter((h) => !h.situacion).length : null;
    const b = el(`<button class="filtro ${estado.filtro === k ? "activa" : ""}">${esc(t(txt))}${n !== null ? ` <span>${n}</span>` : ""}</button>`);
    b.onclick = () => { estado.filtro = k; refrescar(); };
    chips.appendChild(b);
  }
  cont.appendChild(chips);

  const cuerpo = el(`<div></div>`);
  cont.appendChild(cuerpo);
  const pintarCuerpo = () => {
    cuerpo.innerHTML = "";
    if (!hs.length) {
      cuerpo.appendChild(el(`<div class="carta vacio"><h2>${esc(t("Aún no hay hermanos"))}</h2>
        <p>${esc(t("Añádelos uno a uno, pega una lista de nombres o pasa los datos desde la app de Windows (Más › Copia de seguridad)."))}</p></div>`));
      return;
    }
    cuerpo.appendChild(estado.vista === "tabla" ? tabla() : lista(pintarCuerpo));
    if (estado.eligiendo) cuerpo.appendChild(barraSeleccion(pintarCuerpo));
  };
  pintarCuerpo();
}

function lista(repintar) {
  const usos = L.usoPorPersona(S.todosLosProgramas(), S.datos.historial);
  const hoy = L.hoyIso(), hace = L.masDias(hoy, -365), mes = hoy.slice(0, 7);
  const c = el(`<div class="carta"><ul class="lista"></ul></div>`);
  const ul = $("ul", c);
  for (const [g, hs] of porGrupo(filtrados())) {
    const cab = el(`<li class="grupo ${estado.eligiendo ? "toca" : ""}">${estado.eligiendo ? `<input type="checkbox" ${hs.every((h) => estado.sel.has(h)) ? "checked" : ""}>` : ""}${esc(t(g))} <span class="suave" style="font-weight:400">· ${hs.length}</span></li>`);
    if (estado.eligiendo) cab.onclick = () => {
      const todos = hs.every((h) => estado.sel.has(h));
      hs.forEach((h) => (todos ? estado.sel.delete(h) : estado.sel.add(h)));
      repintar();
    };
    ul.appendChild(cab);
    for (const h of hs) {
      const u = usos[L.clave(h.nombre)] || [];
      const pasadas = u.filter(([f]) => f <= hoy).map(([f]) => f);
      const ult = pasadas.length ? pasadas.sort().at(-1) : null;
      const n12 = u.filter(([f]) => f >= hace && f <= hoy).length, nMes = u.filter(([f]) => f.slice(0, 7) === mes).length;
      const est = estadoTxt(h);
      const marcado = estado.sel.has(h);
      const li = el(`<li class="toca ${h.activo === false || h.situacion ? "fuera" : ""} ${marcado ? "sel" : ""}">
        ${estado.eligiendo ? `<input type="checkbox" ${marcado ? "checked" : ""}>` : `<span class="punto" style="background:${h.sexo === "H" ? "#9db4d9" : "#e3b3c4"}"></span>`}
        <div class="princ"><div class="t">${esc(h.nombre)}</div><div class="s">${esc([est, ult ? t("última: {f}", { f: L.fechaCorta(ult, idiomaActual()) }) : t("sin partes aún")].filter(Boolean).join(" · "))}</div></div>
        <div class="marca-dcha">${nMes ? esc(t("{n} este mes", { n: nMes })) + "<br>" : ""}${esc(t("{n} en 12 meses", { n: n12 }))}</div></li>`);
      li.onclick = () => {
        if (!estado.eligiendo) return ficha(h);
        marcado ? estado.sel.delete(h) : estado.sel.add(h);
        repintar();
      };
      ul.appendChild(li);
    }
  }
  if (!ul.children.length) ul.appendChild(el(`<li class="suave">${esc(t("Nadie coincide con la búsqueda."))}</li>`));
  return c;
}

function tabla() {
  const c = el(`<div><p class="suave peq" style="margin:0 0 8px">${esc(t("Toca una casilla para marcarla o quitarla.  ✓ la hace · ○ podría · – no le corresponde por su privilegio"))}</p>
    <div class="carta tabla-resp"><table><thead><tr><th>${esc(t("Nombre"))}</th>${ROLES_TABLA.map((r) => `<th title="${esc(L.rolTxt(r, idiomaActual()))}">${esc(t(CABECERA[r]))}</th>`).join("")}</tr></thead><tbody></tbody></table></div></div>`);
  const tb = $("tbody", c);
  for (const [g, hs] of porGrupo(filtrados())) {
    tb.appendChild(el(`<tr class="grupo"><td colspan="${ROLES_TABLA.length + 1}">${esc(t(g))}</td></tr>`));
    for (const h of hs) {
      const tr = el(`<tr><td>${esc(h.nombre)}</td></tr>`);
      for (const rol of ROLES_TABLA) {
        const td = el(`<td class="c"></td>`);
        const pintar = () => {
          const per = L.permitido(h, rol), m = L.marcado(h, rol);
          td.className = "c " + (!per ? "nunca" : m ? "si" : "no");
          td.textContent = !per ? "–" : m ? "✓" : "○";
          td.title = `${h.nombre}: ${L.rolTxt(rol, idiomaActual())}`;
        };
        pintar();
        td.onclick = () => {
          if (!L.permitido(h, rol)) { toast(t("«{r}» no le corresponde por su privilegio.", { r: L.rolTxt(rol, idiomaActual()) })); return; }
          L.ponerRol(h, rol, !L.marcado(h, rol));
          S.guardar("hermanos");
          pintar();
        };
        tr.appendChild(td);
      }
      tr.firstChild.style.cursor = "pointer";
      tr.firstChild.onclick = () => ficha(h);
      tb.appendChild(tr);
    }
  }
  return c;
}

// ---------------------------------------------------------------- ficha
function ficha(h) {
  const nuevo = !h;
  const x = h ? h : L.nuevoHermano("", { sexo: "H", lectura: true, discurso: true });
  let pest = "datos";
  const cuerpo = el(`<div>
    ${nuevo ? `<label class="campo" style="margin-bottom:10px"><span>${esc(t("Nombre"))}</span><input type="text" class="nombre" placeholder="${esc(t("Nombre y apellido"))}"></label>` : ""}
    <div class="segmento" style="margin-bottom:12px"><button data-p="datos">${esc(t("Datos"))}</button><button data-p="partes">${esc(t("Qué puede hacer"))}</button><button data-p="contacto">${esc(t("Contacto"))}</button></div>
    <div class="zona"></div></div>`);
  const zona = $(".zona", cuerpo);
  const guardar = () => { if (!nuevo) S.guardar("hermanos"); };
  const grupoPildoras = (titulo, opciones, actual, fn) => {
    const g = el(`<div style="margin-bottom:12px"><div style="font-weight:600;margin-bottom:6px">${esc(titulo)}</div><div class="pildoras"></div></div>`);
    for (const [v, txt, desact] of opciones) {
      const b = el(`<button class="pildora ${actual === v ? "activa" : ""}" ${desact ? "disabled" : ""}>${esc(txt)}</button>`);
      b.onclick = () => { fn(v); guardar(); pintar(); };
      $(".pildoras", g).appendChild(b);
    }
    return g;
  };
  const pintar = () => {
    $$("[data-p]", cuerpo).forEach((b) => b.classList.toggle("activa", b.dataset.p === pest));
    zona.innerHTML = "";
    const mujer = x.sexo === "M";
    if (pest === "datos") {
      zona.appendChild(grupoPildoras(t("Es"), [["H", t("Hermano")], ["M", t("Hermana")]], x.sexo, (v) => {
        x.sexo = v;
        if (v === "M" && ["anciano", "siervo"].includes(x.privilegio)) L.cambiarPrivilegio(x, "bautizado");
      }));
      zona.appendChild(grupoPildoras(t("Privilegio"), [["bautizado", mujer ? t("Bautizada") : t("Bautizado")],
        ["no_bautizado", mujer ? t("No bautizada") : t("No bautizado")], ["siervo", t("Siervo ministerial"), mujer],
        ["anciano", t("Anciano"), mujer], ["estudiante", t("Estudiante de la Biblia")]], x.privilegio, (v) => L.cambiarPrivilegio(x, v)));
      zona.appendChild(grupoPildoras(t("Asignaciones"), [["si", t("Disponible")], ["no", t("De momento no")]],
        x.activo === false ? "no" : "si", (v) => { x.activo = v === "si"; }));
      zona.appendChild(grupoPildoras(t("Sala"), [["no", t("Ambas salas")], ["si", t("Solo sala auxiliar")]],
        x.solo_auxiliar ? "si" : "no", (v) => { x.solo_auxiliar = v === "si"; }));
      zona.appendChild(grupoPildoras(t("Situación"), [["", t("En la congregación")], ["se_fue", t("Se ha ido")],
        ["censurado", t("Censurado")], ["sacado", t("Sacado")]], x.situacion || "", (v) => { x.situacion = v; }));
    } else if (pest === "partes") {
      const bloque = (titulo, roles) => {
        const b = el(`<div style="margin-bottom:12px"><div style="font-weight:600;margin-bottom:4px">${esc(titulo)}</div><div class="pildoras"></div></div>`);
        for (const rol of roles) {
          const per = L.permitido(x, rol);
          const c = el(`<label class="check" style="${per ? "" : "opacity:.4"}"><input type="checkbox" ${L.marcado(x, rol) ? "checked" : ""} ${per ? "" : "disabled"}> ${esc(L.rolTxt(rol, idiomaActual()))}</label>`);
          $("input", c).onchange = (e) => { L.ponerRol(x, rol, e.target.checked); guardar(); };
          $(".pildoras", b).appendChild(c);
        }
        return b;
      };
      zona.appendChild(bloque(t("En la reunión"), L.ROLES_REUNION));
      zona.appendChild(bloque(t("Como estudiante"), L.ROLES_ESTUDIANTE));
      const bs = el(`<div style="margin-bottom:12px"><div style="font-weight:600;margin-bottom:4px">${esc(t("Servicios"))}</div><div class="pildoras"></div></div>`);
      for (const pu of L.CAPACIDADES) {
        if (!L.puedeSerPuesto(x, pu)) continue;
        const c = el(`<label class="check"><input type="checkbox" ${L.puedePuesto(x, pu) ? "checked" : ""}> ${esc(L.puestoTxt(pu, idiomaActual(), true))}</label>`);
        $("input", c).onchange = (e) => { L.ponerPuesto(x, pu, e.target.checked); guardar(); };
        $(".pildoras", bs).appendChild(c);
      }
      zona.appendChild(bs);
      const sa = el(`<label class="check"><input type="checkbox" ${x.solo_ayudante ? "checked" : ""}> ${esc(t("Solo de ayudante"))}</label>`);
      $("input", sa).onchange = (e) => { x.solo_ayudante = e.target.checked; guardar(); };
      zona.appendChild(sa);
      if (!x.privilegio) zona.appendChild(el(`<p class="suave peq">${esc(t("Elige su privilegio en «Datos» para ver lo que puede hacer en la reunión."))}</p>`));
    } else {
      const campo = (k, etq, tipo = "text", ayuda = "") => {
        const c = el(`<label class="campo" style="margin-bottom:10px"><span>${esc(etq)}</span><input type="${tipo}" value="${esc(x[k] || "")}">${ayuda ? `<span class="peq">${esc(ayuda)}</span>` : ""}</label>`);
        $("input", c).onchange = (e) => {
          const v = e.target.value.trim();
          if (k === "nombre" && !nuevo) {
            if (!v) { e.target.value = x.nombre; return; }
            const otro = L.buscarHermano(S.datos.hermanos, v);
            if (otro && otro !== x) { toast(t("Ya existe «{n}».", { n: otro.nombre })); e.target.value = x.nombre; return; }
            renombrar(x, v);
          } else x[k] = v;
          guardar();
        };
        return c;
      };
      if (!nuevo) zona.appendChild(campo("nombre", t("Nombre")));
      zona.appendChild(campo("telefono", t("Teléfono (para WhatsApp)"), "tel", t("Por ejemplo 664 12 34 56")));
      zona.appendChild(campo("notas", t("Notas")));
      if (!nuevo) {
        const hist = S.datos.historial.filter((y) => [y.estudiante, y.ayudante].some((n) => L.clave(n || "") === L.clave(x.nombre)))
          .sort((a, b) => (a.fecha < b.fecha ? 1 : -1)).slice(0, 5);
        zona.appendChild(el(`<div class="suave peq" style="margin:6px 0 10px">${hist.length ? esc(t("Últimas asignaciones de estudiante")) + "<br>" +
          hist.map((y) => esc(`${L.fechaCorta(y.fecha, idiomaActual())} · ${y.intervencion || ""}`)).join("<br>") : esc(t("Sin asignaciones de estudiante registradas."))}</div>`));
        const b = el(`<button class="btn enlace peligro peq">${esc(t("Borrar (solo si lo añadiste por error)"))}</button>`);
        b.onclick = async () => {
          if (!(await confirmar(t("Borrar"), t("¿Borrar a {n} de la lista?\nSi se ha ido de la congregación, mejor márcalo en «Datos › Situación».", { n: x.nombre }), { si: t("Borrar"), peligro: true }))) return;
          S.datos.hermanos.lista = S.datos.hermanos.lista.filter((y) => y !== x);
          S.guardar("hermanos");
          d.cerrar();
          refrescar();
        };
        zona.appendChild(b);
      }
    }
  };
  $$("[data-p]", cuerpo).forEach((b) => b.onclick = () => { pest = b.dataset.p; pintar(); });
  pintar();
  const pie = nuevo ? [{ texto: t("Cancelar") }, { texto: t("Añadir a la lista"), clase: "acento", accion: (dd) => {
    const n = L.capitalizar($(".nombre", cuerpo).value.trim());
    if (!n) { toast(t("Escribe el nombre.")); return; }
    if (L.buscarHermano(S.datos.hermanos, n)) { toast(t("Ya existe «{n}».", { n })); return; }
    x.nombre = n;
    S.datos.hermanos.lista.push(x);
    S.guardar("hermanos");
    dd.cerrar();
    refrescar();
    toast(t("{n} añadido.", { n }));
  } }] : [{ texto: t("Listo"), clase: "acento" }];
  const d = dialogo({ titulo: nuevo ? t("Nuevo hermano") : x.nombre, cuerpo, pie, alCerrar: () => { if (!nuevo) refrescar(); } });
}
function renombrar(h, nuevo) {
  const viejo = h.nombre;
  if (L.clave(viejo) !== L.clave(nuevo)) S.datos.hermanos.correcciones[viejo] = nuevo;
  h.nombre = nuevo;
  for (const p of S.todosLosProgramas()) for (const s of p.semanas) for (const [dic, k] of L.huecos(s, true)) if (dic[k] === viejo) dic[k] = nuevo;
  for (const x of S.datos.historial) for (const k of ["estudiante", "ayudante"]) if (x[k] === viejo) x[k] = nuevo;
  S.guardar("programas", "historial", "hermanos");
}

// ---------------------------------------------------------------- añadir varios (pegando una lista)
function anadirVarios() {
  const cuerpo = el(`<div>
    <p class="suave" style="margin:0 0 8px">${esc(t("Pega los nombres, uno por línea (sirve copiar la lista de la congregación). Luego elige qué son todos."))}</p>
    <textarea style="min-height:160px" placeholder="${esc(t("Ana López\nDaniel Ruiz\n…"))}"></textarea>
    <div class="rejilla" style="margin-top:10px">
      <label class="campo"><span>${esc(t("Son"))}</span><select class="sexo"><option value="H">${esc(t("Hermanos"))}</option><option value="M">${esc(t("Hermanas"))}</option></select></label>
      <label class="campo"><span>${esc(t("Privilegio"))}</span><select class="priv">
        <option value="anciano">${esc(t("Ancianos"))}</option><option value="siervo">${esc(t("Siervos ministeriales"))}</option>
        <option value="bautizado" selected>${esc(t("Publicadores bautizados"))}</option><option value="no_bautizado">${esc(t("Publicadores no bautizados"))}</option>
        <option value="estudiante">${esc(t("Estudiantes de la Biblia"))}</option></select></label></div></div>`);
  dialogo({ titulo: t("Añadir varios"), cuerpo, pie: [{ texto: t("Cancelar") }, { texto: t("Añadir"), clase: "acento", accion: (d) => {
    const sexo = $(".sexo", cuerpo).value, priv = $(".priv", cuerpo).value;
    if (sexo === "M" && ["anciano", "siervo"].includes(priv)) { toast(t("Las hermanas no pueden ser ancianos ni siervos.")); return; }
    let nuevos = 0, act = 0;
    for (let linea of $("textarea", cuerpo).value.split("\n")) {
      linea = linea.replace(/^\s*\d+[.)-]?\s*/, "").replace(/\s+/g, " ").trim();
      if (!linea || /\d{6,}/.test(linea)) continue;
      const m = linea.match(/^([^,]+),\s*(.+)$/);           // «APELLIDOS, Nombre»
      if (m) linea = `${m[2]} ${m[1]}`;
      const n = L.capitalizar(linea.split(" ").map((w) => (w === w.toUpperCase() && w.length > 1 ? w[0] + w.slice(1).toLowerCase() : w)).join(" "));
      let h = L.buscarHermano(S.datos.hermanos, n);
      if (h) act++;
      else { h = L.nuevoHermano(n, { sexo }); S.datos.hermanos.lista.push(h); nuevos++; }
      h.sexo = sexo;
      h.situacion = "";
      L.cambiarPrivilegio(h, priv);
      if (sexo === "H") { h.lectura = true; h.discurso = true; }
    }
    S.guardar("hermanos");
    d.cerrar();
    refrescar();
    toast(t("{a} añadidos y {b} actualizados.", { a: nuevos, b: act }));
  } }] });
}

// ---------------------------------------------------------------- varios a la vez
function barraSeleccion(repintar) {
  const hs = [...estado.sel];
  const visibles = filtrados();
  const b = el(`<div class="barra-sel">
    <div class="cuenta"><b>${hs.length}</b> ${esc(t("seleccionados"))}
      <button class="btn enlace peq" data-a="todos">${esc(visibles.every((h) => estado.sel.has(h)) && visibles.length ? t("Quitar todos") : t("Elegir todos"))}</button></div>
    <div class="acciones">
      <button class="btn peq" data-a="priv" ${hs.length ? "" : "disabled"}>${esc(t("Privilegio"))}</button>
      <button class="btn peq" data-a="mas" ${hs.length ? "" : "disabled"}>${esc(t("Más cambios"))}</button>
      <button class="btn peq peligro" data-a="borrar" ${hs.length ? "" : "disabled"}>${ico("papelera")}<span>${esc(t("Borrar"))}</span></button>
    </div></div>`);
  $("[data-a=todos]", b).onclick = () => {
    const todos = visibles.every((h) => estado.sel.has(h));
    visibles.forEach((h) => (todos ? estado.sel.delete(h) : estado.sel.add(h)));
    repintar();
  };
  $("[data-a=priv]", b).onclick = () => cambiarVarios(hs, "priv", repintar);
  $("[data-a=mas]", b).onclick = () => cambiarVarios(hs, "mas", repintar);
  $("[data-a=borrar]", b).onclick = async () => {
    const nombres = hs.slice(0, 6).map((h) => h.nombre).join(", ") + (hs.length > 6 ? "…" : "");
    if (!(await confirmar(t("Borrar"), t("¿Borrar a {n} hermanos de la lista?\n{l}\n\nSi se han ido de la congregación, mejor márcalos en «Más cambios › Situación».", { n: hs.length, l: nombres }), { si: t("Borrar"), peligro: true }))) return;
    S.datos.hermanos.lista = S.datos.hermanos.lista.filter((h) => !estado.sel.has(h));
    S.guardar("hermanos");
    estado.sel.clear();
    estado.eligiendo = false;
    refrescar();
    toast(t("Borrados {n} hermanos.", { n: hs.length }));
  };
  return b;
}
function cambiarVarios(hs, que, repintar) {
  const cuerpo = el(`<div></div>`);
  const aplicar = (fn, texto) => {
    let saltados = 0;
    for (const h of hs) if (fn(h) === false) saltados++;
    S.guardar("hermanos");
    d.cerrar();
    estado.sel.clear();
    estado.eligiendo = false;
    refrescar();
    toast(texto + (saltados ? " " + t("({n} hermanas no pueden ser ancianos ni siervos.)", { n: saltados }) : ""));
  };
  const grupo = (titulo, opciones) => {
    const g = el(`<div style="margin-bottom:12px"><div style="font-weight:600;margin-bottom:6px">${esc(titulo)}</div><div class="pildoras"></div></div>`);
    for (const [txt, fn] of opciones) {
      const b = el(`<button class="pildora">${esc(txt)}</button>`);
      b.onclick = () => aplicar(fn, t("Cambiados {n} hermanos.", { n: hs.length }));
      $(".pildoras", g).appendChild(b);
    }
    cuerpo.appendChild(g);
  };
  const priv = (p) => (h) => {
    if (["anciano", "siervo"].includes(p) && h.sexo !== "H") return false;
    L.cambiarPrivilegio(h, p);
  };
  if (que === "priv") {
    grupo(t("Privilegio"), [[t("Ancianos"), priv("anciano")], [t("Siervos ministeriales"), priv("siervo")],
      [t("Publicadores bautizados"), priv("bautizado")], [t("Publicadores no bautizados"), priv("no_bautizado")],
      [t("Estudiantes de la Biblia"), priv("estudiante")]]);
  } else {
    grupo(t("Son"), [[t("Hermanos"), (h) => { h.sexo = "H"; }], [t("Hermanas"), (h) => {
      h.sexo = "M";
      if (["anciano", "siervo"].includes(h.privilegio)) L.cambiarPrivilegio(h, "bautizado");
    }]]);
    grupo(t("Asignaciones"), [[t("Disponible"), (h) => { h.activo = true; }], [t("De momento no"), (h) => { h.activo = false; }]]);
    grupo(t("Sala"), [[t("Ambas salas"), (h) => { h.solo_auxiliar = false; }], [t("Solo sala auxiliar"), (h) => { h.solo_auxiliar = true; }]]);
    grupo(t("Situación"), [[t("En la congregación"), (h) => { h.situacion = ""; }], [t("Se ha ido"), (h) => { h.situacion = "se_fue"; }],
      [t("Censurado"), (h) => { h.situacion = "censurado"; }], [t("Sacado"), (h) => { h.situacion = "sacado"; }]]);
  }
  const d = dialogo({ titulo: t("{n} seleccionados", { n: hs.length }), cuerpo });
}
