#!/usr/bin/env python3
"""Pone al día src/comun/canciones-lista.ts con el cancionero de jw.org: número, nombre y texto bíblico, en castellano y
valenciano. Ejecútalo antes de publicar por si han salido canciones nuevas:  python3 herramientas/canciones.py
Solo guarda el nombre y la cita; la letra y la música no se copian."""
import io, json, os, pathlib, re, sqlite3, tempfile, urllib.request, zipfile

RAIZ = pathlib.Path(__file__).resolve().parent.parent
SALIDA = RAIZ / "src/comun/canciones-lista.ts"
API = "https://b.jw-cdn.org/apis/pub-media/GETPUBMEDIALINKS?output=json&pub=sjj&fileformat=JWPUB&langwritten={0}&txtCMSLang={0}"
LIBROS = {
    "es": "Génesis|Éxodo|Levítico|Números|Deuteronomio|Josué|Jueces|Rut|1 Samuel|2 Samuel|1 Reyes|2 Reyes|1 Crónicas|2 Crónicas|Esdras|Nehemías|Ester|Job|Salmo|Proverbios|Eclesiastés|El Cantar de los Cantares|Isaías|Jeremías|Lamentaciones|Ezequiel|Daniel|Oseas|Joel|Amós|Abdías|Jonás|Miqueas|Nahúm|Habacuc|Sofonías|Ageo|Zacarías|Malaquías|Mateo|Marcos|Lucas|Juan|Hechos|Romanos|1 Corintios|2 Corintios|Gálatas|Efesios|Filipenses|Colosenses|1 Tesalonicenses|2 Tesalonicenses|1 Timoteo|2 Timoteo|Tito|Filemón|Hebreos|Santiago|1 Pedro|2 Pedro|1 Juan|2 Juan|3 Juan|Judas|Apocalipsis",
    "va": "Gènesi|Èxode|Levític|Nombres|Deuteronomi|Josué|Jutges|Rut|1 Samuel|2 Samuel|1 Reis|2 Reis|1 Cròniques|2 Cròniques|Esdres|Nehemies|Ester|Job|Salm|Proverbis|Eclesiastés|Càntic dels Càntics|Isaïes|Jeremies|Lamentacions|Ezequiel|Daniel|Osees|Joel|Amós|Abdies|Jonàs|Miquees|Nahum|Habacuc|Sofonies|Ageu|Zacaries|Malaquies|Mateu|Marc|Lluc|Joan|Fets|Romans|1 Corintis|2 Corintis|Gàlates|Efesis|Filipencs|Colossencs|1 Tessalonicencs|2 Tessalonicencs|1 Timoteu|2 Timoteu|Titus|Filemó|Hebreus|Jaume|1 Pere|2 Pere|1 Joan|2 Joan|3 Joan|Judes|Apocalipsi",
}
LIBROS = {k: v.split("|") for k, v in LIBROS.items()}
# En la Biblia valenciana el título de estos salmos cuenta como versículo 1 (o 1 y 2), y el cancionero usa esa numeración.
DOS = {51, 52, 54, 60}
UNO = {3, 4, 5, 6, 7, 8, 9, 12, 13, 18, 19, 20, 21, 22, 30, 31, 34, 36, 38, 39, 40, 41, 42, 44, 45, 46, 47, 48, 49, 53, 55, 56, 57,
       58, 59, 61, 62, 63, 64, 65, 67, 68, 69, 70, 75, 76, 77, 80, 81, 83, 84, 85, 88, 89, 92, 102, 108, 140, 142}
ENTEROS = {(91, 16)}      # salmos sin título citados de principio a fin


def bajar(url):
    with urllib.request.urlopen(url, timeout=120) as r:
        return r.read()


def leer(lengua):
    """{número: (nombre, [citas «libro:capítulo:versículo-libro:capítulo:versículo»])}"""
    info = json.loads(bajar(API.format(lengua)))
    datos = bajar(info["files"][lengua]["JWPUB"][0]["file"]["url"])
    dentro = zipfile.ZipFile(io.BytesIO(zipfile.ZipFile(io.BytesIO(datos)).read("contents")))
    base = next(n for n in dentro.namelist() if n.endswith(".db"))
    fd, ruta = tempfile.mkstemp(suffix=".db")
    try:
        with os.fdopen(fd, "wb") as f:
            f.write(dentro.read(base))
        c = sqlite3.connect(ruta)
        filas = c.execute("""select d.ChapterNumber, d.Title, h.Link from Document d
            left join BibleCitation b on b.DocumentId = d.DocumentId and b.BlockNumber = 1
            left join Hyperlink h on h.HyperlinkId = b.HyperlinkId
            where d.ChapterNumber is not null and d.ContextTitle is not null order by d.ChapterNumber, b.ElementNumber""").fetchall()
        c.close()
    finally:
        os.unlink(ruta)
    res = {}
    for n, nombre, enlace in filas:
        res.setdefault(n, (re.sub(r"\s+", " ", nombre).strip(), []))
        if enlace:
            res[n][1].append(enlace.rsplit("/", 1)[-1])
    return res


def cita(enlaces, idioma):
    """«Mateo 28:19, 20», «Apocalipsis 11:15; 12:10», «Salmo 23»…"""
    texto, antes = "", None
    for e in enlaces:
        (l, c, v), (l2, c2, v2) = (tuple(map(int, x.split(":"))) for x in e.split("-"))
        if (l, c) != (l2, c2):
            raise SystemExit(f"cita que no sé escribir: {e}")
        if v == 0 or (l == 19 and v == 1 and (c, v2) in ENTEROS):
            tramo, vs = str(c), ""
        else:
            suma = (2 if c in DOS else 1 if c in UNO else 0) if idioma == "va" and l == 19 else 0
            v, v2 = v + suma, v2 + suma
            vs = str(v) if v == v2 else f"{v}, {v2}" if v2 == v + 1 else f"{v}-{v2}"
            tramo = f"{c}:{vs}"
        if antes == (l, c) and vs:
            texto += f", {vs}"
        elif antes and antes[0] == l:
            texto += f"; {tramo}"
        else:
            texto += ("; " if texto else "") + f"{LIBROS[idioma][l - 1]} {tramo}"
        antes = (l, c)
    return texto


def main():
    es, va = leer("S"), leer("VLC")
    if len(es) < 164 or sorted(es) != list(range(1, len(es) + 1)):
        raise SystemExit(f"la lista no está completa ({len(es)} canciones): no la cambio")
    lineas = []
    for n in sorted(es):
        ne, ce = es[n]
        nv, cv = va.get(n, ("", []))
        lineas.append("  " + json.dumps([ne, cita(ce, "es"), nv, cita(cv, "va")], ensure_ascii=False) + ",")
    SALIDA.write_text("// Hecho con herramientas/canciones.py a partir de jw.org: no lo cambies a mano.\n"
                      "// La canción n está en la posición n - 1: [nombre, texto bíblico, nombre en valenciano, texto en valenciano].\n"
                      "export const LISTA: ReadonlyArray<readonly [string, string, string, string]> = [\n" + "\n".join(lineas) + "\n];\n", encoding="utf-8")
    print(len(es), "canciones")


if __name__ == "__main__":
    main()
