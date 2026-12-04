"""Pruebas en el navegador (Playwright). Usa SOLO datos inventados (pruebas/datos.mjs).
Uso:  python3 pruebas/web_test.py            (todo)
      python3 pruebas/web_test.py tutorial   (una parte: tutorial, equilibrio, tareas, entrada, enlinea)
Para «entrada» y «enlinea» hace falta la imitación de Supabase: bash pruebas/nube/preparar.sh
Necesita: pip install playwright && playwright install chromium"""
import asyncio, json, os, socket, subprocess, sys, time
from playwright.async_api import async_playwright

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WEB = "http://localhost:8124/"
SUPABASE = "https://lgzifyeeexnqrwlcrjzz.supabase.co"
DATOS = subprocess.run(["node", os.path.join(RAIZ, "pruebas", "datos.mjs")], capture_output=True, text=True, check=True).stdout
ESPACIO_FALSO = "localStorage.setItem('asig.nube', JSON.stringify({cong:'00000000-0000-0000-0000-000000000000',codigo:'AAAA-AAAA-AAAA-AAAA-AAAA',yo:'Prueba'}))"
fallos = []
# una tesela de mapa de mentira (PNG gris de 1×1) para no depender de internet
TESELA = bytes.fromhex("89504e470d0a1a0a0000000d4948445200000001000000010806000000""1f15c4890000000d49444154789c63f8cfc0f01f0005000201a0ae5d6b0000000049454e44ae426082")


def comprobar(cond, texto):
    print(("  ✓ " if cond else "  ✗ ") + texto)
    if not cond:
        fallos.append(texto)


def servidor():
    with socket.socket() as s:
        if s.connect_ex(("localhost", 8124)) == 0:
            return None
    p = subprocess.Popen([sys.executable, "-m", "http.server", "8124"], cwd=RAIZ, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1)
    return p


def mock_listo():
    with socket.socket() as s:
        return s.connect_ex(("localhost", 8125)) == 0


async def ruta_mock(route):
    resp = await route.fetch(url=route.request.url.replace(SUPABASE, "http://localhost:8125"))
    await route.fulfill(response=resp)


async def pagina(b, ancho=1300, datos=True, espacio=True, perfil="todo", mock=False):
    ctx = await b.new_context(viewport={"width": ancho, "height": 900})
    if mock:
        await ctx.route(SUPABASE + "/**", ruta_mock)
    pg = await ctx.new_page()
    errores = []
    pg.on("pageerror", lambda e: errores.append(str(e)))
    await pg.goto(WEB + "index.html"); await pg.wait_for_timeout(400)
    if datos:
        await pg.evaluate("""async([t,p])=>{const S=await import('./js/store.js'); S.restaurar(JSON.parse(t));
          S.datos.cfg.tutorial_visto='9.9.9'; if(p){S.datos.cfg.perfil=p;} S.guardar(); S.guardarYa();}""", [DATOS, perfil])
    if espacio:
        await pg.evaluate(ESPACIO_FALSO)
    await pg.reload(); await pg.wait_for_timeout(1000)
    return ctx, pg, errores


async def tutorial(b):
    for ancho in (1300, 390):
        print(f"Tutorial completo ({ancho}px)")
        ctx, pg, err = await pagina(b, ancho, datos=False)
        await pg.locator(".perfil-op").first.click(); await pg.locator(".velo [data-a=listo]").click(); await pg.wait_for_timeout(800)
        await pg.locator(".tuto [data-a=sig]").click(); await pg.wait_for_timeout(600)
        await pg.locator(".tema-todo").click(); await pg.wait_for_timeout(1000)
        n = 0
        for n in range(120):
            if not await pg.locator(".guia").count():
                break
            await pg.locator(".guia [data-a=sig]").click(timeout=4000); await pg.wait_for_timeout(450)
        comprobar(n > 40, f"recorre {n} pasos hasta el final")
        comprobar(not err, "sin errores" + (f": {err[:2]}" if err else ""))
        await ctx.close()


async def equilibrio(b):
    print("Equilibrio")
    ctx, pg, err = await pagina(b)
    await pg.goto(WEB + "index.html#equilibrio"); await pg.wait_for_timeout(900)
    comprobar(await pg.locator(".equi-tabla select.nivel").count() > 5, "tabla por grupos")
    comprobar("siervos" in (await pg.inner_text(".prevision")).lower(), "«Lo que va a salir»")
    await pg.click(".equi-pers .filtro[data-f=siervo]"); await pg.wait_for_timeout(200)
    comprobar(await pg.locator(".equi-lista .equi-fila").count() == 6, "filtro de siervos (6)")
    await pg.select_option(".equi-fila select.nivel >> nth=0", "2"); await pg.wait_for_timeout(200)
    frec = await pg.evaluate("(async()=>{const S=await import('./js/store.js');return S.datos.hermanos.lista.filter(h=>h.frec).length})()")
    comprobar(frec == 1, "se guarda el ajuste de una persona")
    comprobar(not err, "sin errores")
    await ctx.close()


async def tareas(b):
    print("Elegir varias tareas")
    ctx, pg, err = await pagina(b, datos=False)
    comprobar(await pg.is_disabled(".velo [data-a=listo]"), "«Listo» desactivado sin elegir nada")
    await pg.locator(".perfil-op").nth(1).click(); await pg.locator(".perfil-op").nth(3).click()
    await pg.click(".velo [data-a=listo]"); await pg.wait_for_timeout(600)
    nav = await pg.evaluate("[...document.querySelectorAll('#nav [data-pag]')].map(b=>b.dataset.pag)")
    comprobar("reunion" in nav and "servicios" in nav and "hojitas" not in nav, f"reunión + servicios → {nav}")
    comprobar(not err, "sin errores")
    await ctx.close()


async def entrada_y_enlinea(b):
    if not mock_listo():
        print("Entrada y En línea: SALTADO (arranca antes: bash pruebas/nube/preparar.sh)")
        return
    print("Entrada con código y En línea (dos personas)")
    ctxa, A, ea = await pagina(b, datos=True, espacio=False, perfil="hojitas", mock=True)
    comprobar(await A.is_visible(".acceso [data-c=codigo]"), "sin espacio sale la pantalla de entrada")
    await A.click("[data-a=nueva]"); await A.fill("[data-c=acceso]", "MAL"); await A.fill("[data-c=cong]", "Ejemplo"); await A.fill("[data-c=yo]", "Persona A")
    await A.click("button[type=submit]"); await A.wait_for_timeout(500)
    comprobar("no es correcto" in await A.inner_text(".error-acceso"), "código de acceso malo: avisa")
    acceso = os.environ.get("ATRIL_ACCESO")
    if not acceso:
        print("  (para crear un espacio hace falta ATRIL_ACCESO=<código de acceso>; se salta el resto)")
        await ctxa.close(); return
    await A.fill("[data-c=acceso]", acceso); await A.click("button[type=submit]"); await A.wait_for_timeout(4000)
    codigo = (await A.inner_text(".velo .codigo-caja code")).strip()
    comprobar(len(codigo.replace("-", "")) == 20, "se crea el espacio y da el código")
    await A.keyboard.press("Escape")
    ctxb, B, eb = await pagina(b, datos=False, espacio=False, mock=True)
    await B.fill("[data-c=codigo]", "AAAA-BBBB-CCCC-DDDD-EEEE"); await B.fill("[data-c=yo]", "Persona B"); await B.click("button[type=submit]"); await B.wait_for_timeout(1500)
    comprobar("no existe" in await B.inner_text(".error-acceso"), "código inventado: avisa")
    await B.fill("[data-c=codigo]", codigo.lower()); await B.click("button[type=submit]"); await B.wait_for_timeout(4000)
    n = await B.evaluate("(async()=>{const S=await import('./js/store.js');return S.datos.hermanos.lista.length})()")
    comprobar(n == 50, f"la otra persona recibe los hermanos ({n})")
    k = await B.evaluate("(async()=>{const S=await import('./js/store.js');const k=Object.keys(S.datos.programas).sort()[0];S.datos.programas[k].semanas[0].presidente='Presidente Nuevo';S.guardar('programas');return k})()")
    await B.wait_for_timeout(3000)
    await A.evaluate("(async()=>{const N=await import('./js/nube.js');await N.ahora()})()"); await A.wait_for_timeout(800)
    p = await A.evaluate(f"(async()=>{{const S=await import('./js/store.js');return S.datos.programas['{k}'].semanas[0].presidente}})()")
    comprobar(p == "Presidente Nuevo", "el cambio de una le llega a la otra")
    comprobar(not (ea + eb), "sin errores" + (f": {(ea + eb)[:2]}" if ea + eb else ""))
    await ctxa.close(); await ctxb.close()


async def movil(b):
    print("Móvil sencillo (390px)")
    ctx, pg, err = await pagina(b, 390)
    await pg.goto(WEB + "index.html#hojitas"); await pg.wait_for_timeout(900)
    comprobar(await pg.is_visible(".barra .mas-movil"), "botón «⋯» arriba")
    comprobar(not await pg.is_visible(".barra [data-a=recordar]"), "Recordatorios dentro de «⋯»")
    comprobar(not await pg.locator(".banda-rec").count(), "sin banda verde fuera de Inicio")
    await pg.click(".barra .mas-movil"); await pg.wait_for_timeout(400)
    comprobar(await pg.locator(".mm-op").count() >= 2, "el menú «⋯» tiene opciones")
    await pg.locator(".mm-op").first.click(); await pg.wait_for_timeout(600)
    comprobar(await pg.locator(".velo").count() >= 1, "una opción del menú abre su ventana")
    await pg.goto(WEB + "index.html#reunion"); await pg.wait_for_timeout(900)
    comprobar(await pg.is_visible(".barra [data-a=rellenar]") and await pg.is_visible(".barra [data-a=pdf]"), "Reunión: Rellenar y PDF a la vista")
    comprobar(not err, "sin errores" + (f": {err[:2]}" if err else ""))
    await ctx.close()
    ctx, pg, err = await pagina(b, 1300)
    await pg.goto(WEB + "index.html#hojitas"); await pg.wait_for_timeout(900)
    comprobar(await pg.is_visible(".barra [data-a=recordar]") and not await pg.locator(".mas-movil").count(), "en el ordenador, todo igual")
    await ctx.close()


async def territorios(b):
    print("Territorios")
    ctx, pg, err = await pagina(b)
    await pg.evaluate("""async()=>{const S=await import('./js/store.js');const T=await import('./js/terr.js');const M=await import('./js/mapas.js');
      const D=T.vacio(); for(let n=1;n<=10;n++) T.territorio(D,n).ultima='2026-01-0'+(n%9+1);
      const hs=S.datos.hermanos.lista; T.entregar(D,4,hs[0].nombre,'2025-01-10'); T.entregar(D,5,'Congregación Vecina','2024-01-01');
      const c=document.createElement('canvas'); c.width=600; c.height=300; const x=c.getContext('2d'); x.fillStyle='#fff'; x.fillRect(0,0,600,300); x.strokeRect(10,10,180,280);
      const blob=await new Promise(ok=>c.toBlob(ok,'image/png')); await M.guardar('1,2,3-1.png',blob); D.mapas['1,2,3-1.png']=T.numerosDeArchivo('1,2,3-1.png');
      S.datos.territorios=D; S.guardar('territorios'); S.guardarYa();}""")
    await pg.goto(WEB + "index.html#territorios"); await pg.wait_for_timeout(900)
    comprobar(await pg.locator(".terr-fila").count() == 10, "salen los 10 territorios")
    comprobar("Un territorio lleva más de 4 meses" in await pg.inner_text("#pagina .banda:not(.banda-rec)"), "avisa del que lleva mucho tiempo (no del de otra congregación)")
    await pg.click("[data-a=entregar]"); await pg.wait_for_timeout(400)
    nombre = await pg.evaluate("(async()=>{const S=await import('./js/store.js');return S.datos.hermanos.lista[1].nombre})()")
    await pg.fill(".velo [data-c=quien]", nombre); await pg.click(".velo .pie .btn.acento"); await pg.wait_for_timeout(500)
    n = await pg.evaluate("(async()=>{const S=await import('./js/store.js');return S.datos.territorios.registros.length})()")
    comprobar(n == 3, "entregar apunta la entrega")
    await pg.fill(".terr-busca", "4"); await pg.wait_for_timeout(200)
    await pg.click(".terr-fila .btn"); await pg.wait_for_timeout(300); await pg.click(".velo .pie .btn.acento"); await pg.wait_for_timeout(500)
    c = await pg.evaluate("(async()=>{const S=await import('./js/store.js');return S.datos.territorios.registros.find(r=>r.numero===4).completado})()")
    comprobar(bool(c), "«Devuelto» pone la fecha")
    await pg.fill(".terr-busca", "2"); await pg.wait_for_timeout(200)
    await pg.click(".terr-fila"); await pg.wait_for_timeout(700)
    comprobar(await pg.locator(".velo .terr-mapa img").count() == 1, "la ficha enseña el mapa")
    await pg.click(".velo .pie .btn >> nth=0"); await pg.wait_for_timeout(400)
    await pg.click(".opcion[data-v=recortar]"); await pg.wait_for_timeout(700)
    caja = await pg.locator(".rec-zona img").bounding_box()
    await pg.mouse.move(caja["x"] + 20, caja["y"] + 20); await pg.mouse.down()
    await pg.mouse.move(caja["x"] + caja["width"] / 3, caja["y"] + caja["height"] - 10, steps=5); await pg.mouse.up()
    await pg.click(".velo .pie .btn.acento"); await pg.wait_for_timeout(400)
    r = await pg.evaluate("(async()=>{const S=await import('./js/store.js');return S.datos.territorios.lista.find(x=>x.numero===2).recorte})()")
    comprobar(bool(r) and r["w"] < 0.5, "se guarda el recorte del mapa")
    # ocultar: no sale en la lista, sí en el S-13
    await pg.click(".terr-fila"); await pg.wait_for_timeout(500)
    await pg.click(".velo .pie .btn >> nth=0"); await pg.wait_for_timeout(400)
    await pg.click(".opcion[data-v=ocultar]"); await pg.wait_for_timeout(500)
    await pg.fill(".terr-busca", ""); await pg.wait_for_timeout(200)
    comprobar(await pg.locator(".terr-fila").count() == 9, "un territorio oculto ya no sale en la lista")
    # quitar el 1 y correr los siguientes
    await pg.locator(".terr-fila").first.click(); await pg.wait_for_timeout(500)
    await pg.click(".velo .pie .btn >> nth=0"); await pg.wait_for_timeout(400)
    await pg.click(".opcion[data-v=quitar]"); await pg.wait_for_timeout(400)
    await pg.click(".velo .pie .btn.acento"); await pg.wait_for_timeout(500)
    nums = await pg.evaluate("(async()=>{const S=await import('./js/store.js');return S.datos.territorios.lista.map(x=>x.numero)})()")
    comprobar(nums == list(range(1, 10)), f"quitar uno corre los siguientes ({nums})")
    # hacer el mapa en la app (las teselas del mapa, de mentira)
    for host in ("https://www.ign.es/**", "https://ovc.catastro.meh.es/**"):
        await ctx.route(host, lambda r: r.fulfill(status=200, body=TESELA, headers={"Content-Type": "image/png", "Access-Control-Allow-Origin": "*"}))
    await pg.evaluate("(async()=>{const E=await import('./js/editor-mapa.js'); E.editorMapa(5,{})})()"); await pg.wait_for_timeout(1500)
    caja = await pg.locator(".em-mapa").bounding_box()
    for fx, fy in [(.25, .3), (.75, .25), (.8, .7), (.3, .75)]:
        await pg.mouse.click(caja["x"] + caja["width"] * fx, caja["y"] + caja["height"] * fy); await pg.wait_for_timeout(120)
    comprobar(await pg.locator(".em-qr canvas").count() == 1, "el QR se ve en el editor")
    await pg.click("[data-a=fincas]"); await pg.wait_for_timeout(300)
    await pg.click(".velo .pie .btn.acento"); await pg.wait_for_timeout(2500)
    comprobar(await pg.locator(".em-previa img").count() == 1, "sale la tarjeta del mapa")
    await pg.click(".velo .pie .btn.acento"); await pg.wait_for_timeout(700)
    r = await pg.evaluate("(async()=>{const S=await import('./js/store.js');const T=await import('./js/terr.js');const D=S.datos.territorios;return [T.mapaDe(D,5).startsWith('territorio-5'), D.lista.find(x=>x.numero===5).zona.length, !!D.lista.find(x=>x.numero===5).punto]})()")
    comprobar(r == [True, 4, True], f"la tarjeta pasa a ser su mapa, con su zona y su punto ({r})")
    await pg.click("[data-a=opciones]"); await pg.wait_for_timeout(400)
    comprobar("S-13 del Drive" in await pg.inner_text(".velo"), "Opciones: apartado del S-13 del Drive")
    await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
    await pg.fill(".terr-busca", ""); await pg.click("[data-a=s13]"); await pg.wait_for_timeout(300); await pg.click(".velo .pie .btn.acento"); await pg.wait_for_timeout(3500)
    comprobar(await pg.locator(".vista-pdf canvas").count() >= 1, "sale el S-13 en PDF")
    comprobar(not err, "sin errores" + (f": {err[:2]}" if err else ""))
    await ctx.close()
    ctx, pg, err = await pagina(b, 390)
    await pg.goto(WEB + "index.html#territorios"); await pg.wait_for_timeout(800)
    comprobar(await pg.is_visible(".pantalla-inicio"), "móvil: pantalla de inicio de Territorios")
    await pg.goto(WEB + "index.html#mas"); await pg.wait_for_timeout(600)
    comprobar(await pg.locator("[data-op=mapa]").count() == 1, "móvil: Territorios en «Más»")
    comprobar(not err, "sin errores en el móvil" + (f": {err[:2]}" if err else ""))
    await ctx.close()


async def drive(b):
    print("S-13 del Drive (Google de imitación)")
    ctx = await b.new_context(viewport={"width": 1300, "height": 900})
    cfgjs = open(os.path.join(RAIZ, "js", "config.js"), encoding="utf-8").read()
    cfgjs = cfgjs.replace('GOOGLE_CLIENT_ID = ""', 'GOOGLE_CLIENT_ID = "x.apps.googleusercontent.com"').replace('GOOGLE_API_KEY = ""', 'GOOGLE_API_KEY = "k"')
    await ctx.route("**/js/config.js", lambda r: r.fulfill(status=200, body=cfgjs, headers={"Content-Type": "text/javascript"}))
    await ctx.route("https://accounts.google.com/gsi/client", lambda r: r.fulfill(status=200, headers={"Content-Type": "text/javascript"},
        body="window.google={accounts:{oauth2:{initTokenClient:(o)=>{const c={callback:o.callback,requestAccessToken(){setTimeout(()=>c.callback({access_token:'tok',expires_in:3600}),10)}};return c}}}};"))
    docx = open(os.path.join(RAIZ, "pruebas", "s13-ejemplo.docx"), "rb").read()
    subidas = []
    async def api(route):
        if route.request.method == "PATCH":
            subidas.append(route.request.post_data_buffer)
            await route.fulfill(status=200, body="{}", headers={"Content-Type": "application/json", "Access-Control-Allow-Origin": "*"})
        else:
            await route.fulfill(status=200, body=subidas[-1] if subidas else docx, headers={"Content-Type": "application/octet-stream", "Access-Control-Allow-Origin": "*"})
    await ctx.route("https://www.googleapis.com/**", api)
    pg = await ctx.new_page(); err = []
    pg.on("pageerror", lambda e: err.append(str(e)))
    await pg.goto(WEB + "index.html"); await pg.wait_for_timeout(400)
    await pg.evaluate("""async([t])=>{const S=await import('./js/store.js');const T=await import('./js/terr.js'); S.restaurar(JSON.parse(t)); S.datos.cfg.tutorial_visto='9.9.9'; S.datos.cfg.perfil='todo';
      const D=T.vacio(); T.territorio(D,3); T.entregar(D,3,'Persona Uno','2026-08-03'); S.datos.territorios=D; S.datos.cfg.terr_drive={id:'abc',nombre:'S-13.docx'}; S.guardar(); S.guardarYa();}""", [DATOS])
    await pg.evaluate(ESPACIO_FALSO); await pg.reload(); await pg.wait_for_timeout(1000)
    await pg.goto(WEB + "index.html#territorios"); await pg.wait_for_timeout(800)
    await pg.click(".terr-fila .btn"); await pg.wait_for_timeout(300); await pg.click(".velo .pie .btn.acento"); await pg.wait_for_timeout(1500)
    await pg.click(".terr-fila .btn"); await pg.wait_for_timeout(300)
    await pg.fill(".velo [data-c=quien]", "Persona Dos"); await pg.click(".velo .pie .btn.acento"); await pg.wait_for_timeout(1500)
    leido = await pg.evaluate("""async(b)=>{const T=await import('./js/terr.js'); const r=await T.leerS13Docx(new Uint8Array(b)); return r.registros.map(x=>[x.hermano,x.completado?1:0])}""", list(subidas[-1]) if subidas else [])
    comprobar(len(subidas) == 2, f"se sube el S-13 al Drive al devolver y al entregar ({len(subidas)})")
    comprobar(leido == [["Persona Uno", 1], ["Persona Dos", 0]], f"en el Word queda la devolución y la entrega nueva ({leido})")
    cola = await pg.evaluate("JSON.parse(localStorage.getItem('asig.drive.cola')||'[]').length")
    comprobar(cola == 0, "no queda nada pendiente")
    comprobar(not err, "sin errores" + (f": {err[:2]}" if err else ""))
    await ctx.close()


async def main(que):
    srv = servidor()
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            for nombre, fn in [("tutorial", tutorial), ("equilibrio", equilibrio), ("tareas", tareas), ("movil", movil), ("territorios", territorios), ("drive", drive), ("enlinea", entrada_y_enlinea)]:
                if not que or nombre in que or (nombre == "enlinea" and "entrada" in que):
                    await fn(b)
            await b.close()
    finally:
        if srv:
            srv.terminate()
    print("\n" + ("TODO BIEN" if not fallos else f"FALLAN {len(fallos)}: " + "; ".join(fallos)))
    sys.exit(1 if fallos else 0)


asyncio.run(main(sys.argv[1:]))
