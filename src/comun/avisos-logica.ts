import { BLOQUEAN,COLUMNAS_SERVICIO,GRUPO_ROL,huecos,limitesServicio,nombresSemana,permiteServicio,usaMicros } from "./asignaciones.js";
import { cumplePerfil,fueraReunion,hayVaronParaDiscurso,puede,rolTxt,semanaDisponible } from "./hermanos-reglas.js";
import { esDiscursoCreencias } from "./modelo.js";
import { buscarHermano } from "./nombres.js";
import { nuncaCon,tareasSuaves } from "./reparto-reunion.js";
import { MESES,clave,deMes,diasEntre,masDias,partes } from "./texto-fechas.js";

// ---------------------------------------------------------------- avisos de una semana
const AV = {
  es: {
    servicio: "está en vídeo/sonido o plataforma esta semana",
    micros: "está en micrófonos esta semana y en esta parte se usan",
    noQuiere: "de momento no quiere asignaciones",
    fuera: "estará fuera esos días",
    algunas: (l: any) => `solo puede la ${l.map((x: any) => x + ".ª").join(" y la ")} semana del mes`,
    sobra: (n: any, max: any) => `es lo que suman las partes, y caben ${max} (sin canciones ni palabras de introducción)`,
    noMarcado: (r: any, aux: any) => `no tiene marcado «${r}»` + (aux ? " en la sala principal" : ""),
    repite: (r: any, f: any, c: any) => `ya tiene «${r}» el ${f} (${c})`,
    tambien: (r: any, f: any, c: any) => `también tiene «${r}» el ${f} (${c})`,
    parte: (f: any, c: any) => `también tiene parte el ${f} (${c})`,
    doble: (n: any, lista: any) => `tiene ${n} cosas esta semana: ${lista}`,
    otro: (n: any) => `; podría hacerla ${n}`,
    ademas: (r: any, p: any) => `tiene «${r}» y además está de ${p} esta semana`,
    deMicros: "micrófonos", deAcomodador: "acomodador", nadie: "; no quedaba nadie más libre",
    y: " y ", aux: " (sala auxiliar)",
    semAnt: "la semana anterior", semSig: "la semana siguiente",
    semanas: (n: any, antes: any) => `${n} semanas ${antes ? "antes" : "después"}`,
    fecha: (d: any) => `${d.d} de ${MESES[d.m - 1]}`,
  },
  va: {
    servicio: "està en vídeo/so o plataforma esta setmana",
    micros: "està en micròfons esta setmana i en esta part es fan servir",
    noQuiere: "de moment no vol assignacions",
    fuera: "estarà fora eixos dies",
    algunas: (l: any) => `només pot la ${l.map((x: any) => x + "a").join(" i la ")} setmana del mes`,
    sobra: (n: any, max: any) => `és el que sumen les parts, i caben ${max} (sense càntics ni paraules d'introducció)`,
    noMarcado: (r: any, aux: any) => `no té marcat «${r}»` + (aux ? " en la sala principal" : ""),
    repite: (r: any, f: any, c: any) => `ja té «${r}» el ${f} (${c})`,
    tambien: (r: any, f: any, c: any) => `també té «${r}» el ${f} (${c})`,
    parte: (f: any, c: any) => `també té part el ${f} (${c})`,
    doble: (n: any, lista: any) => `té ${n} coses esta setmana: ${lista}`,
    otro: (n: any) => `; podria fer-la ${n}`,
    ademas: (r: any, p: any) => `té «${r}» i a més està de ${p} esta setmana`,
    deMicros: "micròfons", deAcomodador: "acomodador", nadie: "; no quedava ningú més lliure",
    y: " i ", aux: " (sala auxiliar)",
    semAnt: "la setmana anterior", semSig: "la setmana següent",
    semanas: (n: any, antes: any) => `${n} setmanes ${antes ? "abans" : "després"}`,
    fecha: (d: any) => `${d.d} ${deMes(d.m, "va")}`,
  },
};
/** Minutos de las partes (Tesoros + Maestros + Vida cristiana + Estudio) en una reunión de 1 h 45 min. */
export const MINUTOS_PARTES = 84;
export function avisosSemana(s: any, uso: any, hs: any, { dias = 27, serv = {}, roles = null, idioma = "es", oracion_final_en_reunion = false }: { dias?: number; serv?: {}; roles?: any; idioma?: string; oracion_final_en_reunion?: boolean; } = {}) {
  const T = (AV as Record<string, any>)[idioma] || AV.es;
  const [nada, micros] = limitesServicio(serv);
  const res = [];
  const fecha = s.fecha;
  const estaSemana = new Map();
  const cuando = (f: any) => {
    const sem = Math.floor(Math.abs(diasEntre(fecha, f)) / 7);
    if (sem === 1) return f < fecha ? T.semAnt : T.semSig;
    return T.semanas(sem, f < fecha);
  };
  // 1.0.148: repetir solo se avisa si otro podía hacerla: libre esa semana y que lleve más tiempo sin
  // ella que quien la tiene. Así, en una congregación pequeña no salen avisos que no se pueden arreglar.
  const aqui = new Set(nombresSemana(s).map(clave)), suaves = tareasSuaves(serv);
  const cercania = (l: any, vale: (x: any) => boolean) => Math.min(9999, ...(l || []).filter((x: any) => x[0] !== fecha && vale(x[1])).map((x: any) => Math.abs(diasEntre(fecha, x[0]))));
  const deEstudiante = (g: any) => g === "estudiante" || g === "ayudante";
  const otroLibre = (dic: any, k: any, rol: any, sala: any, comp: any, cuanto: (kk: string) => number, minimo: number, pegadas: boolean = false): string => {
    const pareja = buscarHermano(hs, comp ? dic[comp] : rol === "demostracion" ? dic[k + "2"] : "");
    let mejor = "", dias = minimo;
    for (const h of hs.lista) {
      const kk = clave(h.nombre);
      if (aqui.has(kk) || suaves.has(kk) || !puede(h, rol, sala || "P") || fueraReunion(h, fecha) || !permiteServicio(serv, h.nombre, rol, dic)) continue;
      if (dic.perfil && !(comp && dic.perfil === "nombrados") && !cumplePerfil(h, dic.perfil)) continue;
      if (pareja && (h.sexo !== pareja.sexo || nuncaCon(h, pareja) || nuncaCon(pareja, h))) continue;
      if (!pegadas && cercania(roles ? roles[kk] : uso[kk], (r) => r !== "oracion") <= 7) continue;
      const d = cuanto(kk);
      if (d > dias) { mejor = h.nombre; dias = d; }
    }
    return mejor;
  };
  for (const [dic, k, rol, sala, comp] of huecos(s, true)) {
    if (oracion_final_en_reunion && dic === s && k === "oracion_inicial") continue;
    const n = (dic[k] || "").trim();
    if (!n) continue;
    const kk = clave(n);
    if (!estaSemana.has(kk)) estaSemana.set(kk, [n, []]);
    estaSemana.get(kk)[1].push([rol, sala]);
    if (rol !== "oracion") {
      if (nada.has(kk)) res.push(["servicio", n, T.servicio]);
      else if (micros.has(kk) && usaMicros(rol, dic)) res.push(["servicio", n, T.micros]);
    }
    const h = hs ? buscarHermano(hs, n) : null;
    if (h && fueraReunion(h, s.fecha)) res.push(["ficha", n, semanaDisponible(h, s.fecha) ? T.fuera : T.algunas(h.semanas_mes)]);
    // una hermana en un discurso de «Explique sus creencias» vale si no hay varones
    const sinVarones = !!h && h.sexo === "M" && rol === "discurso" && esDiscursoCreencias(dic) && !hayVaronParaDiscurso(hs.lista, sala || "P", fecha);
    if (h && !puede(h, rol, sala || "P") && !sinVarones) {
      if (h.activo === false) res.push(["ficha", n, T.noQuiere]);
      else res.push(["ficha", n, T.noMarcado(rolTxt(rol, idioma), sala === "P" && h.solo_auxiliar)]);
    }
    if (rol !== "oracion" && suaves.has(kk) && !(micros.has(kk) && usaMicros(rol, dic)) && !nada.has(kk)) {
      const otro = h ? otroLibre(dic, k, rol, sala, comp, (x) => cercania(roles ? roles[x] : uso[x], (r) => r !== "oracion"), 0, true) : "";
      res.push(["ademas", n, T.ademas(rolTxt(rol, idioma), suaves.get(kk) === "micros" ? T.deMicros : T.deAcomodador) + (otro ? T.otro(otro) : T.nadie)]);
    }
    let avisado = false;
    if (roles && rol !== "oracion") {
      const otras = ((roles[kk] || []).filter(([f]: any) => f !== s.fecha)).map(([f, r]: any) => [Math.abs(diasEntre(fecha, f)), f, r]);
      const misma = otras.filter((x: any) => x[2] === rol && x[0] <= dias).sort((a: any, b: any) => a[0] - b[0]);
      if (misma.length) {
        const otro = h ? otroLibre(dic, k, rol, sala, comp, (x) => cercania(roles[x], (r) => r === rol), misma[0][0], true) : "";
        if (otro || !h) res.push(["repite", n, T.repite(rolTxt(rol, idioma), T.fecha(partes(misma[0][1])), cuando(misma[0][1])) + (otro ? T.otro(otro) : "")]);
        avisado = true;
      } else {
        const junto = otras.filter((x: any) => x[0] <= 7 && x[2] !== "oracion").sort((a: any, b: any) => a[0] - b[0]);
        if (junto.length) {
          const otro = h ? otroLibre(dic, k, rol, sala, comp, (x) => cercania(roles[x], (r) => r === rol), 27) : "";
          if (otro || !h) res.push(["seguido", n, T.tambien(rolTxt(junto[0][2], idioma), T.fecha(partes(junto[0][1])), cuando(junto[0][1])) + (otro ? T.otro(otro) : "")]);
          avisado = true;
        }
      }
    }
    if (avisado || !["estudiante", "ayudante"].includes((GRUPO_ROL as Record<string, any>)[rol])) continue;
    const cerca = (uso[kk] || []).filter(([f, g]: any) => ["estudiante", "ayudante"].includes(g) && f !== s.fecha)
      .map(([f]: any) => [Math.abs(diasEntre(fecha, f)), f]).sort((a: any, b: any) => a[0] - b[0]);
    if (cerca.length && cerca[0][0] <= dias) {
      const otro = h ? otroLibre(dic, k, rol, sala, comp, (x) => cercania(uso[x], deEstudiante), cerca[0][0]) : "";
      if (otro || !h) res.push(["seguido", n, T.parte(T.fecha(partes(cerca[0][1])), cuando(cerca[0][1])) + (otro ? T.otro(otro) : "")]);
    }
  }
  // 1.0.82 las partes no caben en el tiempo de la reunión
  const mins = (l: any) => (l || []).reduce((a: any, x: any) => a + (Number(x && x.min) || 0), 0);
  const total = mins(s.tesoros) + mins(s.maestros) + mins(s.vida) + (Number(s.estudio && s.estudio.min) || 0);
  if (s.tesoros && s.tesoros.length && total > MINUTOS_PARTES) res.push(["tiempo", `${total} min`, T.sobra(total, MINUTOS_PARTES)]);
  for (const [n, rs] of estaSemana.values()) {
    if (rs.length > 1) {
      const nombres = rs.map(([r, sala]: any) => rolTxt(r, idioma) + (sala === "A" ? T.aux : ""));
      res.push(["doble", n, T.doble(rs.length, nombres.slice(0, -1).join(", ") + T.y + nombres.at(-1))]);
    }
  }
  const orden = { tiempo: 0, doble: 0, servicio: 1, ficha: 2, repite: 3, seguido: 4, ademas: 5 };
  const vistos = new Set();
  return res.filter((x) => { const k = x.join("|"); if (vistos.has(k)) return false; vistos.add(k); return true; })
    .sort((a, b) => (orden as Record<string, any>)[a[0]] - (orden as Record<string, any>)[b[0]]);
}

// estado de un hermano respecto a una semana (para los símbolos al elegir)
export function estadoPersona(nombre: any, s: any, roles: any, serv: {} = {}, { dic = null, k = null }: { dic?: any; k?: any; } = {}) {
  const kk = clave(nombre);
  const aqui = huecos(s, true).filter(([d, kx]) => clave(d[kx] || "") === kk && !(d === dic && kx === k)).map((x) => x[2]);
  const enServ = Object.keys(COLUMNAS_SERVICIO).filter((c) => ((serv as Record<string, any>)[c] || []).some((n: any) => clave(n) === kk));
  const todas = (roles[kk] || []).filter(([f]: any) => f !== s.fecha);
  const antes = todas.filter(([f]: any) => f < s.fecha);
  const despues = todas.filter(([f]: any) => f > s.fecha);
  const bloquea = enServ.some((c) => BLOQUEAN.includes(c));
  const cerca = todas.some(([f]: any) => Math.abs(diasEntre(s.fecha, f)) <= 14);
  const estado = aqui.length || bloquea ? "ocupado" : cerca ? "cerca" : "libre";
  const hace365 = masDias(s.fecha, -365);
  return { estado, aqui, enServ, ultima: antes.at(-1) || null, proxima: despues[0] || null,
    n12: antes.filter(([f]: any) => f >= hace365).length };
}
