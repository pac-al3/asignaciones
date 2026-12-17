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
                finally:
                    await navegador.close()
        finally:
            servidor.shutdown()
            hilo.join()
    print("Navegador, PDF, OCR, PIN y caché comprobados.")


if __name__ == "__main__":
    asyncio.run(asyncio.wait_for(comprobar(), timeout=120))
