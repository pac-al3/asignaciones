// Deshacer en Territorios: antes de cada cambio se guarda cómo estaba todo (lista, historial, mapas),
// así cualquier equivocación (entregar al que no era, borrar algo, cambiar un número…) tiene vuelta atrás.
import * as S from "../datos/store.js";
const pila = [];
/** Apunta cómo está todo antes de un cambio. `que`: lo que se va a hacer, para el botón («Deshacer: entregar el 30»). */
export function antes(que) {
    pila.push({ que, foto: JSON.stringify(S.datos.territorios) });
    if (pila.length > 40)
        pila.shift();
}
/** Igual, con la foto ya tomada (cuando hay que mirar antes si el cambio se puede hacer). */
export function antesFoto(que, foto) {
    pila.push({ que, foto });
    if (pila.length > 40)
        pila.shift();
}
export const hay = () => pila.length > 0;
export const ultimo = () => (pila.length ? pila[pila.length - 1].que : "");
/** Vuelve a como estaba antes del último cambio. Devuelve lo que se ha deshecho (o ""). */
export function deshacer() {
    const p = pila.pop();
    if (!p)
        return "";
    S.datos.territorios = JSON.parse(p.foto);
    S.guardar("territorios");
    return p.que;
}
