// 1.0.180 Lo que ve cada uno en «Más» y en el tutorial: solo lo que le sirve para lo que hace.
//  · quien espera el permiso: lo de su dispositivo (cómo se ve, copia, PIN, avisos, descargar la app)
//  · quien lleva una tarea: además, En línea, su tutorial y, si hace la reunión o las hojitas, sus plantillas
//  · el responsable, quien lo lleva todo y quien usa Atril por su cuenta: todo
import * as N from "../datos/nube.js";
import * as S from "../datos/store.js";
import { acceso, llevo } from "../hermanos/permisos-hermanos.js";
export function enMas() {
    const espera = N.esperando(), todo = !espera && acceso().todo;
    return {
        enlinea: !espera,
        /** El nombre, los días y lo demás que es de toda la congregación. */
        ajustesCongregacion: todo,
        hojitas: todo || (!espera && llevo("reunion", "hojitas")),
        logo: todo || (!espera && llevo("reunion")),
        plantillas: todo,
        // la copia lleva las fichas enteras (1.0.164); esperando aún no hay ninguna: solo va lo de este dispositivo
        copia: todo || espera,
        papelera: todo || (!espera && S.papelera().length > 0),
        tutorial: !espera,
    };
}
/** ¿Le toca ese paso del tutorial? `para`: «responsable», «todo» (lleva las fichas enteras) o las tareas que lo usan. */
export function leToca(p, veo) {
    if (N.esperando())
        return false;
    const pag = p.pagina.split("/")[0];
    if (pag !== "enlinea" && !veo(pag))
        return false;
    if (!p.para)
        return true;
    if (p.para === "responsable")
        return N.soyResponsable() !== false;
    return acceso().todo || llevo(...p.para.split(" "));
}
