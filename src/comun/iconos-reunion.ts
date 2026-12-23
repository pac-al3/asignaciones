// Los iconos de las secciones de la reunión de entre semana, como en la Guía de actividades (1.0.162): gema, espiga y
// oveja, y las notas de las canciones. Son trazos en un cuadro de 48 × 48, los mismos para la pantalla y para los PDF.
export type IconoReunion = "tesoros" | "maestros" | "vida" | "cancion";
export const ICONOS_REUNION: Record<IconoReunion, { nombre: string; color: string; trazo: string }> = {
  tesoros: { nombre: "Tesoros de la Biblia", color: "#2e6b78",
    trazo: "M16.1 10.6H31.9L37.6 19.8L23.9 37.3L10.3 19.8ZM10.3 19.8H37.6M16.1 10.6L18.8 19.8L23.9 10.6L29.1 19.8L31.9 10.6M18.8 19.8L23.9 37.3L29.1 19.8" },
  maestros: { nombre: "Seamos mejores maestros", color: "#b8881c",
    trazo: "M23.9 9.6V14.6M21.2 11V13M26.6 11V13M23.9 36.9V40"
      + "M16.8 13.4C19 15 22.6 16.4 22.6 19.4V21.6C20.4 20.2 16.8 18.8 16.8 15.8ZM31 13.4C28.8 15 25.2 16.4 25.2 19.4V21.6C27.4 20.2 31 18.8 31 15.8Z"
      + "M16.8 21.1C19 22.7 22.6 24.1 22.6 27.1V29.3C20.4 27.9 16.8 26.5 16.8 23.5ZM31 21.1C28.8 22.7 25.2 24.1 25.2 27.1V29.3C27.4 27.9 31 26.5 31 23.5Z"
      + "M16.8 28.8C19 30.4 22.6 31.8 22.6 34.8V36.8C19 36 16.8 33.4 16.8 30.4ZM31 28.8C28.8 30.4 25.2 31.8 25.2 34.8V36.8C28.8 36 31 33.4 31 30.4ZM22.6 36.8H25.2" },
  vida: { nombre: "Nuestra vida cristiana", color: "#8b2824",
    trazo: "M9.8 26.1V22.8C9.8 19.4 12 17.3 15 17.3H24.1L29.2 12.8C30.8 11.5 32.8 11.6 34.3 12.9L37 15.6C38.2 17 37 18.8 35.2 18.8H33.1L31.3 27.2L29.3 29.6L30 37.3H27.4L25.3 30.2L23.3 37.3H21.1L22 30.2"
      + "M25.3 30.2H17.7L13.4 32.2L12.1 37.3H9.8V30.3L12.6 27.4V24.3L9.8 26.1M14.3 32L16.1 37.3H18.5L17 30.6M30 15.8C28.9 17 28.9 18.2 30.2 19.4" },
  cancion: { nombre: "Canción", color: "#222222",
    trazo: "M21.4 32.5C21.4 35.2 19.2 37.4 16.5 37.4C13.8 37.4 11.6 35.2 11.6 32.5C11.6 29.8 13.8 27.6 16.5 27.6C19.2 27.6 21.4 29.8 21.4 32.5V12.3L36.2 9.5V29.8"
      + "C36.2 32.5 34 34.7 31.3 34.7C28.6 34.7 26.4 32.5 26.4 29.8C26.4 27.1 28.6 24.9 31.3 24.9C34 24.9 36.2 27.1 36.2 29.8M21.4 18.5L36.2 15.7" },
};
/** El trozo del cuadro que se ve: las notas van sin fondo, así que se recortan más. */
export const marcoIcono = (k: IconoReunion) => (k === "cancion" ? { x: 9, y: 8.5, lado: 30 } : { x: 6, y: 6.7, lado: 36 });
/** Para la pantalla. Las secciones, en blanco sobre su color; las notas, del color del texto. */
export function iconoReunion(k: IconoReunion, color = "") {
  const m = marcoIcono(k), nota = k === "cancion";
  return `<svg class="ico-reu ${nota ? "nota" : ""}" viewBox="${m.x} ${m.y} ${m.lado} ${m.lado}" fill="none" stroke="${nota ? color || "currentColor" : "#fff"}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${
    nota || !color ? "" : ` style="background:${color}"`}><path d="${ICONOS_REUNION[k].trazo}"/></svg>`;
}
/** Para los PDF: (x, y) es la esquina de abajo a la izquierda y «lado», lo que mide. Colores de pdf-lib. */
export function dibujarIcono(pagina: any, k: IconoReunion, x: number, y: number, lado: number, color: unknown, blanco: unknown) {
  const m = marcoIcono(k), nota = k === "cancion", esc = lado / m.lado;
  if (!nota) pagina.drawRectangle({ x, y, width: lado, height: lado, color });
  pagina.drawSvgPath(ICONOS_REUNION[k].trazo, { x: x - m.x * esc, y: y + lado + m.y * esc, scale: esc,
    borderColor: nota ? color : blanco, borderWidth: 2.1, borderLineCap: 1 });
}
