// 1.0.81 Las partes de un hermano en el calendario del móvil (archivo .ics con aviso el día antes).
import * as S from "../datos/store.js";
import { t } from "../idiomas/i18n.js";
import { descargar, toast, esTactil } from "../comun/ui.js";
import { loQueMeToca } from "./yo.js";
const esc = (s) => String(s || "").replace(/\\/g, "\\\\").replace(/[;,]/g, (c) => "\\" + c).replace(/\n/g, "\\n");
const sinGuiones = (iso) => iso.replace(/-/g, "");
function diaSiguiente(iso) { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); }
export function ics(nombre) {
    const l = loQueMeToca(nombre, 26);
    const ahora = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
    const cong = S.datos.cfg.congregacion ? t("Congregación {c}", { c: S.datos.cfg.congregacion }) : "";
    // 1.0.165: la marca de cada cita depende solo de su día: al volver a pasarlas al calendario se ponen al día, sin repetirse
    const orden = (x) => l.filter((y) => y.fecha === x.fecha).indexOf(x);
    const ev = l.map((x) => [
        "BEGIN:VEVENT",
        `UID:atril-${sinGuiones(x.fecha)}-${orden(x)}-${encodeURIComponent(nombre).replace(/%/g, "")}@atril`,
        `DTSTAMP:${ahora}`,
        `DTSTART;VALUE=DATE:${sinGuiones(x.fecha)}`,
        `DTEND;VALUE=DATE:${sinGuiones(diaSiguiente(x.fecha))}`,
        `SUMMARY:${esc(x.que + (x.con ? " · " + t("con {n}", { n: x.con }) : ""))}`,
        `DESCRIPTION:${esc([x.detalle, cong, "Atril"].filter(Boolean).join("\n"))}`,
        "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(x.que)}`, "TRIGGER:-PT12H", "END:VALARM",
        "END:VEVENT"
    ].join("\r\n"));
    return { n: l.length, texto: ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Atril//ES", "CALSCALE:GREGORIAN", `X-WR-CALNAME:${esc("Atril · " + nombre)}`, ...ev, "END:VCALENDAR"].join("\r\n") + "\r\n" };
}
export async function alCalendario(nombre) {
    const { n, texto } = ics(nombre);
    if (!n) {
        toast(t("{n} no tiene nada en las próximas semanas.", { n: nombre }));
        return;
    }
    const archivo = `Atril - ${nombre}.ics`;
    const f = new File([texto], archivo, { type: "text/calendar" });
    if (esTactil() && navigator.canShare && navigator.canShare({ files: [f] })) {
        try {
            await navigator.share({ files: [f], title: archivo });
            return;
        }
        catch (e) {
            if (e?.name === "AbortError")
                return;
        }
    }
    descargar(texto, archivo, "text/calendar");
    toast(t("Ábrelo y se añaden {n} citas a tu calendario, con aviso el día antes.", { n }));
}
