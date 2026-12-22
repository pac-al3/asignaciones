"""Comprueba la actualización entre dos versiones reales de Atril en el mismo origen."""

import http.server
import io
import pathlib
import subprocess
import tempfile
import threading
import zipfile

from playwright.async_api import expect


RAIZ = pathlib.Path(__file__).resolve().parents[1]
REVISION_ANTERIOR = RAIZ / "pruebas" / "revision-pwa-anterior.txt"
RECURSOS = ("index.html", "sw.js", "manifest.webmanifest", "novedades.json", "css", "fuentes",
            "iconos", "js", "plantillas", "vendor")


async def actualizacion_pwa(navegador, abrir_pagina):
    revision = REVISION_ANTERIOR.read_text(encoding="utf-8").strip()
    archivo = subprocess.check_output(
        ["git", "archive", "--format=zip", revision, "--", *RECURSOS], cwd=RAIZ,
    )
    with tempfile.TemporaryDirectory(prefix="atril-pwa-anterior-") as temporal:
        with zipfile.ZipFile(io.BytesIO(archivo)) as version:
            version.extractall(temporal)

        raiz_publicada = pathlib.Path(temporal)

        def publicar_actual():
            nonlocal raiz_publicada
            raiz_publicada = RAIZ

        class ServidorVersion(http.server.SimpleHTTPRequestHandler):
            def __init__(self, *args, **kwargs):
                super().__init__(*args, directory=raiz_publicada, **kwargs)

            def log_message(self, formato, *args):
                pass

            def end_headers(self):
                self.send_header("Cache-Control", "no-store")
                super().end_headers()

        with http.server.ThreadingHTTPServer(("127.0.0.1", 0), ServidorVersion) as servidor:
            hilo = threading.Thread(target=servidor.serve_forever, daemon=True)
            hilo.start()
            web = f"http://127.0.0.1:{servidor.server_port}/"
            try:
                ctx, pg, errores = await abrir_pagina(navegador, web=web, aislada=True)
                try:
                    await comprobar_actualizacion(pg, ctx, errores, publicar_actual)
                finally:
                    await ctx.close()
            finally:
                servidor.shutdown()
                hilo.join()


async def comprobar_actualizacion(pg, ctx, errores, publicar):
    await pg.wait_for_function("!!navigator.serviceWorker.controller")
    # La siguiente visita empieza con la versión anterior ya instalada y en control.
    await pg.reload()
    await pg.wait_for_function("!!navigator.serviceWorker.controller")
    anterior = await pg.evaluate("async () => (await import('./js/config.js')).VERSION")
    nueva = (RAIZ / "js" / "config.js").read_text(encoding="utf-8").split('export const VERSION = "')[1].split('"')[0]
    assert anterior != nueva, anterior
    servicios = await pg.evaluate("""async () => {
        const S = await import('./js/store.js');
        const L = await import('./js/logica.js');
        const { a, m } = L.partes(L.masDias(L.hoyIso(), 35));
        const mier = L.miercolesServicios(a, m)[0];
        S.datos.servicios[mier] = { acomodador: [S.datos.hermanos.lista[0].nombre] };
        S.datos.cfg.serv_lista = S.datos.cfg.serv_ver = [`${a}-${m}`];
        S.guardar('cfg', 'servicios');
        S.guardarYa();
        return S.datos.servicios;
    }""")
    await pg.locator("[data-pag=servicios]:visible").first.click()
    await expect(pg.locator(".barra [data-a=rellenar]")).to_be_visible()
    assert f"asignaciones-{anterior}" in await pg.evaluate("caches.keys()")

    publicar()
    await pg.evaluate("async () => (await navigator.serviceWorker.getRegistration()).update()")
    actualizar = pg.get_by_role("button", name="Actualizar ahora", exact=True)
    await expect(actualizar).to_be_visible(timeout=20000)
    inicio = await pg.evaluate("performance.timeOrigin")
    await actualizar.click()
    await pg.wait_for_function("inicio => performance.timeOrigin !== inicio", arg=inicio, timeout=10000)
    await expect(pg.locator(".lateral [data-a=rellenar]")).to_be_visible()
    assert await pg.evaluate("async () => (await import('./js/config.js')).VERSION") == nueva
    caches_activas = await pg.evaluate("caches.keys()")
    assert f"asignaciones-{nueva}" in caches_activas and f"asignaciones-{anterior}" not in caches_activas

    await ctx.set_offline(True)
    await pg.reload()
    await expect(pg.locator(".lateral [data-a=rellenar]")).to_be_visible()
    assert await pg.evaluate("async () => (await import('./js/store.js')).datos.servicios") == servicios
    assert not errores, errores
    print(f"  ✓ PWA {anterior} → {nueva}: actualiza, conserva el reparto y abre Servicios sin conexión")
