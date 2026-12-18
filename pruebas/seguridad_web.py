"""Comprueba la política del navegador y los recursos locales de Atril."""
import asyncio
import functools
import http.server
import pathlib
import threading

from playwright.async_api import async_playwright


class ServidorPruebas(http.server.SimpleHTTPRequestHandler):
    def log_message(self, formato, *args):
        pass


async def preparar_datos_ficticios(pagina):
    await pagina.evaluate("""async () => {
      const S = await import('./js/store.js');
      S.datos.hermanos.lista = [{ nombre: 'Persona Inventada' }];
      S.guardar('hermanos'); S.guardarYa();
      localStorage.setItem('asig.papelera', 'dato ficticio');
      const A = await import('./js/avisos.js');
      await A.copiaSemanal(true);
      const M = await import('./js/mapas.js');
      await M.guardarLocal('mapa-ficticio', new Blob(['mapa ficticio']));
      await (await caches.open('atril-avisos')).put('avisos.json', new Response('{}'));
      if (!(await A.copiasAutomaticas()).length || !(await M.nombres()).length)
        throw Error('No se han preparado los datos ficticios');
    }""")


async def comprobar_borrado(pagina):
    resultado = await pagina.evaluate("""async () => {
      const A = await import('./js/avisos.js');
      const M = await import('./js/mapas.js');
      return { copias: (await A.copiasAutomaticas()).length, mapas: (await M.nombres()).length,
        avisos: await caches.has('atril-avisos'), papelera: localStorage.getItem('asig.papelera') };
    }""")
    if resultado != {"copias": 0, "mapas": 0, "avisos": False, "papelera": None}:
        raise AssertionError(f"Han quedado datos ficticios: {resultado}")


async def comprobar():
    raiz = pathlib.Path(__file__).resolve().parents[1]
    manejador = functools.partial(ServidorPruebas, directory=str(raiz))
    with http.server.ThreadingHTTPServer(("127.0.0.1", 0), manejador) as servidor:
        hilo = threading.Thread(target=servidor.serve_forever, daemon=True)
        hilo.start()
        try:
            async with async_playwright() as playwright:
                navegador = await playwright.chromium.launch()
                try:
                    pagina = await navegador.new_page()
                    errores = []
                    pagina.on("pageerror", lambda error: errores.append(str(error)))
                    await pagina.add_init_script("""window.violaciones = [];
                      document.addEventListener('securitypolicyviolation', e =>
                        window.violaciones.push(e.violatedDirective + ': ' + e.blockedURI));""")
                    await pagina.goto(f"http://127.0.0.1:{servidor.server_port}/")
                    await pagina.wait_for_function("document.querySelector('#pagina').children.length > 0")
                    await pagina.evaluate("""async () => {
                      const pdf = await import('./js/pdfs.js');
                      await pdf.pdflib();
                      const lib = await pdf.pdfjs();
                      const bytes = new Uint8Array(await (await fetch('./plantillas/S-89-S.pdf')).arrayBuffer());
                      const documento = await lib.getDocument({data: bytes}).promise;
                      if (!documento.numPages) throw Error('PDF sin páginas');
                      await documento.destroy();
                      const canvas = document.createElement('canvas');
                      canvas.width = 700; canvas.height = 120;
                      const ctx = canvas.getContext('2d');
                      ctx.fillStyle = 'white'; ctx.fillRect(0, 0, 700, 120);
                      ctx.fillStyle = 'black'; ctx.font = '48px Arial'; ctx.fillText('PRUEBA ATRIL', 20, 75);
                      const ocr = await import('./js/ocr.js');
                      if (!(await ocr.textoDeImagen(canvas)).includes('ATRIL')) throw Error('OCR falló');
                      const pin = await import('./js/pin-hash.js');
                      if (!await pin.comprobarPin('1234', await pin.crearVerificador('1234'))) throw Error('PIN falló');
                      await navigator.serviceWorker.ready;
                    }""")
                    violaciones = await pagina.evaluate("window.violaciones")
                    if errores or violaciones:
                        raise AssertionError(f"Errores: {errores}. Política: {violaciones}")
                    # El PIN olvidado debe eliminar también las copias, mapas y avisos.
                    await preparar_datos_ficticios(pagina)
                    await pagina.evaluate("""async () => {
                      const p = await import('./js/pin-hash.js');
                      localStorage.setItem('asig.pin', JSON.stringify(await p.crearVerificador('1234')));
                    }""")
                    await pagina.reload()
                    await pagina.locator('.bl-olvido').click()
                    async with pagina.expect_navigation(wait_until='load'):
                        await pagina.get_by_role('button', name='Borrar este dispositivo').click()
                    await pagina.wait_for_function("!localStorage.getItem('asig.pin')")
                    await comprobar_borrado(pagina)
                    # Cerrar sesión con borrado tiene la misma garantía.
                    await preparar_datos_ficticios(pagina)
                    await pagina.evaluate("""async () => {
                      // Chromium puede rechazar la cancelación de avisos periódicos.
                      let intentoCancelar = false;
                      navigator.serviceWorker.getRegistration = async () => ({
                        periodicSync: { unregister: async () => {
                          intentoCancelar = true;
                          throw new DOMException('Cancelación rechazada', 'UnknownError');
                        } }
                      });
                      localStorage.setItem('asig.notif', '1');
                      localStorage.setItem('asig.notif_dia', '2099-01-01');
                      try {
                        const N = await import('./js/nube.js');
                        await N.cerrarSesion({ borrarDatos: true });
                        if (!intentoCancelar || localStorage.getItem('asig.notif') ||
                            localStorage.getItem('asig.notif_dia'))
                          throw Error('No se desactivaron los avisos');
                      } finally {
                        delete navigator.serviceWorker.getRegistration;
                      }
                    }""")
                    await comprobar_borrado(pagina)
                finally:
                    await navegador.close()
        finally:
            servidor.shutdown()
            hilo.join()
    print("Navegador, PDF, OCR, PIN y caché comprobados.")


if __name__ == "__main__":
    asyncio.run(asyncio.wait_for(comprobar(), timeout=120))
