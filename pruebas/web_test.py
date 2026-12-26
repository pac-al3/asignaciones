"""Pruebas en el navegador (Playwright). Usa SOLO datos inventados (pruebas/datos.mjs).
Uso:  python3 pruebas/web_test.py                        (todo)
      python3 pruebas/web_test.py flujos_servicios pwa   (Servicios, Preparar y actualización)
      python3 pruebas/web_test.py --grupo navegador-1    (un grupo de pruebas/grupos.json)
Para «entrada» y «enlinea» hace falta la imitación de Supabase: bash pruebas/nube/preparar.sh
Necesita: pip install playwright && playwright install chromium"""
import io
import asyncio, json, os, socket, subprocess, sys, time, tempfile
from playwright.async_api import Error, async_playwright, expect
from actualizacion_web import actualizacion_pwa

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
    try:
        resp = await route.fetch(url=route.request.url.replace(SUPABASE, "http://localhost:8125"))
        await route.fulfill(response=resp)
    except Error as e:
        # la prueba ya ha terminado y se cierra el navegador con una petición a medias: no es un fallo de Atril
        if "has been disposed" not in str(e) and "has been closed" not in str(e):
            raise


async def pagina(b, ancho=1300, datos=True, espacio=True, perfil="todo", mock=False, modo="avanzado", web=WEB, aislada=False, notificaciones=False, preguntar=False):
    ctx = await b.new_context(viewport={"width": ancho, "height": 900})
    if not preguntar:                           # 1.0.198: la pregunta de las notificaciones, solo en su prueba
        await ctx.add_init_script("try { localStorage.setItem('asig.notif_preg', '1'); } catch {}")
    if notificaciones:
        await ctx.grant_permissions(["notifications"], origin=web.rstrip("/"))
        # Chromium sin interfaz informa «denied» en Notification.permission aun
        # con el permiso concedido. Igualamos ambas APIs y simulamos la entrega
        # al sistema operativo, conservando el permiso real del contexto.
        await ctx.add_init_script("""
          window.avisosDePrueba = [];
          Object.defineProperty(Notification, 'permission', { configurable: true, get: () => 'granted' });
          ServiceWorkerRegistration.prototype.showNotification = async function(titulo) {
            window.avisosDePrueba.push(titulo);
          };
        """)
    if mock:
        await ctx.route(SUPABASE + "/**", ruta_mock)
    # El espacio ficticio no existe en Supabase: no debe conectarse al servidor real,
    # que podría expulsar esa sesión y recargar la página durante la prueba.
    if aislada or (espacio and not mock):
        await ctx.route(SUPABASE + "/**", lambda ruta: ruta.abort())
    pg = await ctx.new_page()
    errores = []
    pg.on("pageerror", lambda e: errores.append(str(e)))
    await pg.goto(web + "index.html"); await pg.wait_for_timeout(400)
    if datos:
        await pg.evaluate("""async([t,p])=>{const S=await import('./js/store.js'); S.restaurar(JSON.parse(t));
          S.datos.cfg.tutorial_visto='9.9.9'; if(p){S.datos.cfg.perfil=p;} S.guardar(); S.guardarYa();}""", [DATOS, perfil])
    if espacio:
        await pg.evaluate(ESPACIO_FALSO)
    if modo:
        await pg.evaluate(f"localStorage.setItem('asig.modo', '{modo}')")
    await pg.reload(); await pg.wait_for_timeout(1000)
    return ctx, pg, errores


def correo_nuevo(quien):
    return f"{quien}-{os.urandom(4).hex()}@prueba.es"


async def a_iniciar_sesion(P):
    """1.0.174: sin sesión se empieza por la portada; «Iniciar sesión» lleva al correo y la contraseña."""
    if await P.is_visible(".portada [data-e=entrar]"):
        await P.click(".portada [data-e=entrar]")


async def aceptar(P, zona=".legal-casillas"):
    """1.0.195: las casillas de privacidad y condiciones de quien crea su cuenta."""
    for c in await P.locator(zona + " input").all():
        await c.check()


async def crear_cuenta(P, codigo, yo, correo=None, clave="clave-de-prueba"):
    """En la pantalla de entrada: «Crear cuenta» con el código de la congregación. Devuelve el correo."""
    correo = correo or correo_nuevo(yo.split()[-1].lower())
    if await P.is_visible(".portada [data-e=cuenta]"):
        await P.click(".portada [data-e=cuenta]")
    await P.fill("[data-c=yo]", yo); await P.fill("[data-c=correo]", correo); await P.fill("[data-c=clave]", clave)
    if codigo:
        if await P.is_visible(".acceso [data-a=codigo]"):
            await P.click(".acceso [data-a=codigo]")
        await P.fill("[data-c=codigo]", codigo)
    await aceptar(P)
    await P.click("button[type=submit]")
    return correo


async def tutorial(b):
    for ancho in (1300, 390):
        print(f"Tutorial completo ({ancho}px)")
        ctx, pg, err = await pagina(b, ancho, datos=False, modo=None)
        await pg.click(".bv [data-a=todo]"); await pg.click(".bv [data-a=sig]"); await pg.click(".bv [data-a=sig]"); await pg.click(".bv [data-a=entrar]")   # 1.0.167: la bienvenida
        await pg.goto(WEB + "index.html#mas"); await pg.wait_for_timeout(700)
        await pg.locator("[data-op=libro]").first.click(); await pg.wait_for_timeout(400)
        await pg.locator(".tema-todo").click(); await pg.wait_for_timeout(1000)
        n = 0
        for n in range(120):
            if not await pg.locator(".guia").count():
                break
            await pg.locator(".guia [data-a=sig]").click(timeout=4000); await pg.wait_for_timeout(450)
        comprobar(n > 40, f"recorre {n} pasos hasta el final")
        comprobar(not err, "sin errores" + (f": {err[:2]}" if err else ""))
        await ctx.close()


async def bienvenida(b):
    print("1.0.167 La bienvenida de quien es nuevo")
    cfg = "(async()=>{const S=await import('./js/store.js');const c=S.datos.cfg;return [c.idioma,c.perfiles,c.tutorial_visto,localStorage.getItem('asig.modo')]})()"
    for ancho in (1300, 820, 390):
        # sin cuenta: la portada, y desde ella los formularios (con lo escrito a salvo al cambiar de idioma)
        ctx, pg, err = await pagina(b, ancho, datos=False, espacio=False, modo=None, aislada=True)
        comprobar(await pg.locator(".entrada.portada .ent-op").count() == 2, f"{ancho}px: quien es nuevo ve la portada")
        # 1.0.170: la muestra pasa sola, se puede parar y elegir escena
        una = await pg.inner_text(".muestra .mu-pie p"); await pg.wait_for_timeout(5800); dos = await pg.inner_text(".muestra .mu-pie p")
        comprobar(una != dos, f"{ancho}px: la muestra pasa sola ({una} → {dos})")
        await pg.click(".muestra [data-a=pausa]"); await pg.wait_for_timeout(5800)
        comprobar(await pg.inner_text(".muestra .mu-pie p") == dos, f"{ancho}px: y se puede parar")
        await pg.click(".muestra [data-m='3']"); comprobar("Mis horas" in await pg.inner_text(".mu-escena"), f"{ancho}px: y elegir qué se ve")
        await pg.click("[data-i=va]")
        comprobar("Com vols començar?" in await pg.inner_text(".ent-inicio"), f"{ancho}px: se elige el idioma antes de entrar")
        await pg.click("[data-e=nueva]")
        await pg.fill("[data-c=cong]", "Ejemplo"); await pg.click("[data-i=es]")
        comprobar(await pg.input_value("[data-c=cong]") == "Ejemplo" and "Crea tu congregación" in await pg.inner_text(".acceso"), f"{ancho}px: al cambiar de idioma no se pierde lo escrito")
        await pg.fill("[data-c=cong]", "")
        lee = "[...document.querySelectorAll('.cong-elige button')].map(b=>b.dataset.n)"; es = await pg.evaluate(lee); await pg.click("[data-z=idioma] [data-v=va]"); va = await pg.evaluate(lee)
        comprobar(len(es) > 1 and len(va) > 1 and not set(es) & set(va), f"{ancho}px: salen solo las congregaciones del idioma elegido ({len(es)} y {len(va)})")
        await pg.locator(".cong-elige button").first.click()
        comprobar(await pg.input_value("[data-c=cong]") == va[0] and await pg.locator(".cong-elige button").count() == 0, f"{ancho}px: y al tocar una se pone su nombre")
        await pg.click("[data-a=volver]"); await pg.click("[data-e=cuenta]")
        comprobar(await pg.is_visible(".acceso [data-c=yo]"), f"{ancho}px: «Mi congregación ya usa Atril» lleva a crear la cuenta")
        await pg.click("[data-a=portada]"); await pg.click("[data-e=entrar]")
        comprobar(await pg.is_visible(".acceso [data-c=clave]") and not await pg.is_visible(".acceso [data-c=yo]"), f"{ancho}px: y se puede iniciar sesión")
        comprobar(await pg.evaluate("document.documentElement.scrollWidth <= innerWidth"), f"{ancho}px: la entrada no se sale por los lados")
        # ya dentro: dos preguntas y lo básico
        await pg.evaluate(ESPACIO_FALSO); await pg.reload(); await pg.wait_for_timeout(1000)
        comprobar(await pg.locator(".bv").count() == 1 and await pg.locator(".velo").count() == 0, f"{ancho}px: una sola pantalla, sin ventanas encima")
        comprobar(await pg.is_disabled(".bv [data-a=sig]"), f"{ancho}px: hay que marcar algo para seguir")
        await pg.click(".bv [data-t=reunion]"); await pg.click(".bv [data-t=servicios]"); await pg.click(".bv [data-a=sig]")
        await pg.click(".bv [data-modo=sencillo]"); await pg.click(".bv [data-a=sig]"); await pg.click(".bv [data-a=basico]")
        await pg.wait_for_selector(".guia.lista")
        comprobar("Sin añadir" not in await pg.locator(".sem-reuniones, .ag-carta[data-reunion]").first.inner_text(), f"{ancho}px: lo básico se ve con el ejemplo")
        n = 0
        while await pg.locator(".guia").count() and n < 20:
            n += 1; await pg.click(".guia [data-a=sig]"); await pg.wait_for_timeout(600)
        comprobar(n == 5, f"{ancho}px: lo básico son 5 pasos, solo de lo suyo ({n})")
        c = await pg.evaluate(cfg)
        comprobar(c[0] == "es" and c[1] == ["reunion", "servicios"] and c[2] and c[3] == "sencillo", f"{ancho}px: se guarda lo elegido ({c})")
        await pg.reload(); await pg.wait_for_timeout(1000)
        comprobar(await pg.locator(".bv, .guia, .velo").count() == 0, f"{ancho}px: no vuelve a salir")
        # otra vez desde el tutorial: al cerrarla no cambia nada
        await pg.goto(WEB + "index.html#mas"); await pg.wait_for_timeout(600)
        await pg.locator("[data-op=libro]").first.click(); await pg.click(".tema-bienvenida"); await pg.click(".bv [data-t=ppoc]"); await pg.click(".bv [data-a=cerrar]")
        comprobar(await pg.evaluate(cfg) == c, f"{ancho}px: se puede volver a ver sin cambiar nada")
        # 1.0.174: sin sesión sale siempre la portada, también donde ya se usaba, y sin el nombre de la congregación de antes
        await pg.evaluate("(async()=>{const S=await import('./js/store.js');S.datos.cfg.congregacion='Congregación Anterior';S.guardar('cfg');S.guardarYa()})()")
        await pg.evaluate("localStorage.removeItem('asig.nube')"); await pg.reload(); await pg.wait_for_timeout(800)
        comprobar(await pg.is_visible(".entrada.portada [data-e=entrar]"), f"{ancho}px: sin sesión, quien ya lo usaba también empieza por la portada")
        await pg.click("[data-e=nueva]")
        comprobar(await pg.input_value("[data-c=cong]") == "" and "Anterior" not in await pg.inner_text("body"), f"{ancho}px: al crear una congregación no sale el nombre de la anterior")
        await pg.click("[data-a=volver]"); await pg.click("[data-e=entrar]")
        comprobar(await pg.is_visible(".acceso [data-c=clave]"), f"{ancho}px: y con un toque se inicia sesión")
        comprobar(not err, "sin errores" + (f": {err[:2]}" if err else ""))
        await ctx.close()


async def seccion_ficha(pg, clave):
    """1.0.148: abre una sección de la ficha (en el móvil, antes hay que volver a la lista)."""
    if await pg.locator(".velo .fi-volver").is_visible():
        await pg.click(".velo .fi-volver")
    await pg.click(f".velo .fi [data-p={clave}]"); await pg.wait_for_timeout(200)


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
    # 1.0.73: los presidentes (miércoles: solo ancianos; sábado: ancianos y siervos)
    filas = await pg.locator(".equi-grupos tbody th").all_inner_texts()
    comprobar("Presidente (miércoles)" in filas and "Presidente (sábado)" in filas, "en «Equilibrio» salen los presidentes")
    fila_mi = pg.locator(".equi-grupos tbody tr", has_text="Presidente (miércoles)")
    # 1.0.100: de serie solo los ancianos, pero los siervos y los demás también se pueden cambiar («No hace» o sí)
    vals = await fila_mi.locator("select").evaluate_all("e=>e.map(x=>x.value)")
    comprobar(vals == ["1", "no", "no"], f"presidente del miércoles: de serie solo los ancianos; siervos y demás, «No hace» ({vals})")
    await fila_mi.locator("select >> nth=1").select_option("1"); await pg.wait_for_timeout(200)
    pres = await pg.evaluate("(async()=>{const S=await import('./js/store.js');const L=await import('./js/logica.js');return S.datos.hermanos.lista.filter(h=>h.privilegio==='siervo'&&L.puede(h,'presidente')).length})()")
    comprobar(pres > 0, f"al elegirlo, los siervos también presiden entre semana ({pres})")
    await fila_mi.locator("select >> nth=1").select_option("no"); await pg.wait_for_timeout(200)
    fila_sa = pg.locator(".equi-grupos tbody tr", has_text="Presidente (sábado)")
    # 1.0.99: «Los demás» sale en «No hace» (y se puede cambiar)
    vals = await fila_sa.locator("select").evaluate_all("e=>e.map(x=>x.value)")
    comprobar(len(vals) == 3 and vals[2] == "no" and "no" not in vals[:2], "presidente del sábado: ancianos y siervos (los demás, «No hace»)")
    # 1.0.99: un grupo en «No hace» deja de poder hacerlo
    fila_ac = pg.locator(".equi-grupos tbody tr", has_text="Acomodador")
    await fila_ac.locator("select").nth(0).select_option("no"); await pg.wait_for_timeout(200)
    anc = await pg.evaluate("(async()=>{const S=await import('./js/store.js');const L=await import('./js/logica.js');return S.datos.hermanos.lista.filter(h=>h.privilegio==='anciano').some(h=>L.puedePuesto(h,'acomodador'))})()")
    comprobar(not anc, "ancianos en «No hace» de acomodador: ya no salen")
    await fila_ac.locator("select").nth(0).select_option("1"); await pg.wait_for_timeout(200)
    # Servicios: «Rellenar» no pone al presidente del sábado; se elige aparte, solo ancianos o siervos
    await pg.goto(WEB + "index.html#servicios"); await pg.wait_for_timeout(900)
    await pg.evaluate("""async()=>{const S=await import('./js/store.js');S.datos.cfg.serv_ver=['2027-1'];S.datos.cfg.serv_lista=['2027-1'];S.guardar('cfg');S.guardarYa()}""")
    await pg.reload(); await pg.wait_for_timeout(900)
    await abrir_lateral(pg)
    await pg.locator(".lateral [data-a=rellenar]:visible").first.click(); await pg.wait_for_timeout(300)
    if await pg.locator(".opcion[data-v=todo]").count(): await pg.click(".opcion[data-v=todo]")
    await pg.wait_for_timeout(2500)
    vacios = await pg.locator(".tabla-serv .n.presi.vacia").count()
    comprobar(vacios >= 4, f"tras «Rellenar», el presidente del sábado queda sin poner ({vacios})")
    comprobar("PRESIDENTE" in (await pg.inner_text(".tabla-serv .n.presi >> nth=0")).upper(), "y dice «Presidente»")
    await pg.locator(".tabla-serv .n.presi").first.click(); await pg.wait_for_timeout(400)
    titulo = await pg.inner_text(".velo .cab h2")
    privs = await pg.evaluate("""async()=>{const S=await import('./js/store.js');const ns=[...document.querySelectorAll('.velo .res .persona .t')].map(x=>x.textContent);
      return ns.map(n=>(S.datos.hermanos.lista.find(h=>h.nombre===n)||{}).privilegio)}""")
    comprobar("Presidente" in titulo and privs and all(p in ("anciano", "siervo") for p in privs) and "siervo" in privs, f"al tocarlo, solo ancianos y siervos ({len(privs)})")
    await pg.locator(".velo .es-boton, .velo .persona").first.click(); await pg.wait_for_timeout(500)
    comprobar(await pg.locator(".tabla-serv .n.presi:not(.vacia)").count() == 1, "se pone el presidente elegido")
    comprobar(not err, "sin errores")
    await ctx.close()


async def elegir_tareas(pg, *cuales):
    """En la bienvenida: marca lo que prepara y entra."""
    for k in cuales:
        await pg.click(f".bv [data-t={k}]")
    await pg.click(".bv [data-a=sig]"); await pg.click(".bv [data-a=sig]"); await pg.click(".bv [data-a=entrar]"); await pg.wait_for_timeout(600)


async def tareas(b):
    print("Elegir varias tareas")
    ctx, pg, err = await pagina(b, datos=False)
    await elegir_tareas(pg, "reunion", "servicios")                                                      # 1.0.167: en la bienvenida
    nav = await pg.evaluate("[...document.querySelectorAll('#nav [data-pag]')].map(b=>b.dataset.pag)")
    comprobar("reunion" in nav and "servicios" in nav and "hojitas" not in nav, f"reunión + servicios → {nav}")
    grupos = await pg.evaluate("[...document.querySelectorAll('#nav .nav-grupo')].map(g=>g.textContent)")
    comprobar(grupos == ["Preparar", "Congregación", "Personal"], f"menú de la izquierda por grupos → {grupos}")
    comprobar((await pg.evaluate("document.querySelector('.cabecera').getBoundingClientRect().width")) < 320, "en el ordenador el menú está a la izquierda")
    # y después se cambia en «Qué hago en la app»
    await pg.evaluate("(async()=>{const A=await import('./js/app.js');A.elegirPerfil()})()"); await pg.wait_for_timeout(400)
    await pg.locator(".perfil-op").nth(1).click(); await pg.locator(".perfil-op").nth(3).click()
    comprobar(await pg.is_disabled(".velo [data-a=listo]"), "«Listo» desactivado sin elegir nada")
    await pg.locator(".perfil-op").nth(2).click(); await pg.click(".velo [data-a=listo]"); await pg.wait_for_timeout(600)
    nav = await pg.evaluate("[...document.querySelectorAll('#nav [data-pag]')].map(b=>b.dataset.pag)")
    comprobar("hojitas" in nav and "servicios" not in nav, f"solo hojitas → {nav}")
    comprobar(not err, "sin errores")
    await ctx.close()
    # 1.0.111 discursos y predicación pública son tareas aparte; Coordinación y Estadísticas, las últimas encima de «Más»
    menu = "[...document.querySelectorAll('#nav [data-pag]')].map(b=>b.dataset.pag)"
    for elegir, sale, no_sale in [(["discursos"], ["discursos"], ["reunion", "ppoc", "coordinacion"]),
                                  (["reunion", "discursos"], ["reunion", "discursos", "coordinacion", "servicios"], ["ppoc", "hojitas"]),
                                  (["ppoc"], ["ppoc", "hermanos"], ["discursos", "reunion"])]:
        for ancho in (1300, 390):
            ctx, pg, err = await pagina(b, datos=False, ancho=ancho)
            await elegir_tareas(pg, *elegir)
            nav = await pg.evaluate(menu)
            if ancho == 1300:
                comprobar(all(k in nav for k in sale) and not any(k in nav for k in no_sale), f"{' + '.join(elegir)} → {nav}")
            else:
                pest = await pg.evaluate("[...document.querySelectorAll('#pestanas [data-pag]')].map(b=>b.dataset.pag)")
                comprobar(sale[0] in pest or (sale[0] in ("reunion", "hojitas", "servicios") and pest[0] == "inicio"), f"móvil, {' + '.join(elegir)}: su apartado está abajo → {pest}")
            comprobar(not err, "sin errores")
            await ctx.close()
    ctx, pg, err = await pagina(b, perfil="todo")
    nav = await pg.evaluate(menu)
    comprobar(nav[-4:] == ["coordinacion", "estadisticas", "mas", "mishoras"], f"Coordinación y Estadísticas, justo encima de «Más», y «Mis horas» abajo del todo → {nav}")
    await pg.goto(WEB + "index.html#mas"); await pg.wait_for_timeout(400)
    comprobar(not err, "sin errores")
    await ctx.close()


async def entrada_y_enlinea(b):
    if not mock_listo():
        print("Entrada y En línea: SALTADO (arranca antes: bash pruebas/nube/preparar.sh)")
        return
    print("Entrada con código y En línea (dos personas)")
    ctxa, A, ea = await pagina(b, datos=True, espacio=False, perfil="hojitas", mock=True)
    comprobar(await A.is_visible(".entrada.portada"), "sin espacio sale la portada, también con datos en el dispositivo")
    # 1.0.93: sin código de acceso ni aprobación: cuenta + congregación y entra ya como responsable
    await A.click("[data-e=nueva]")
    comprobar(not await A.locator("[data-c=acceso]").count(), "ya no pide código de acceso")
    num_a = str(int.from_bytes(os.urandom(3), "big"))
    await A.fill("[data-c=num]", num_a); await A.fill("[data-c=cong]", "Ejemplo"); await A.fill("[data-c=yo]", "Persona A")
    await A.fill("[data-c=correo]", correo_nuevo("a")); await A.fill("[data-c=clave]", "clave-de-prueba"); await aceptar(A)
    await A.click("button[type=submit]"); await A.wait_for_timeout(4000)
    codigo = (await A.inner_text(".velo .codigo-caja code")).strip()
    n = await A.evaluate("(async()=>{const S=await import('./js/store.js');return S.datos.hermanos.lista.length})()")
    comprobar(n == 0, f"la congregación nueva empieza de cero ({n})")
    # 1.0.191: sale en la lista de Atril, solo con nombre, municipio e idioma, y se puede quitar
    r = await A.evaluate("""(async()=>{const N=await import('./js/nube.js');const l=await N.buscarEnDirectorio(),si=await N.enDirectorio();await N.ponerEnDirectorio(false);const no=await N.enDirectorio();await N.ponerEnDirectorio(true);
      return {campos:[...new Set(l.flatMap(Object.keys))].sort().join(),esta:l.some(c=>c.nombre==='Ejemplo'),si,no}})()""")
    comprobar(r == {"campos": "idioma,lugar,nombre,pais", "esta": True, "si": True, "no": False}, f"la nueva sale en la lista de Atril y se puede quitar ({r})")
    # 1.0.97: otra persona intenta crear la misma congregación (mismo número): no se crea otra
    ctxr, R, er = await pagina(b, datos=False, espacio=False, mock=True)
    await R.click("[data-e=nueva]")
    await R.fill("[data-c=num]", "0" + num_a); await R.fill("[data-c=cong]", "Ejemplo bis"); await R.fill("[data-c=yo]", "Persona R")
    cr = correo_nuevo("r"); await R.fill("[data-c=correo]", cr); await R.fill("[data-c=clave]", "clave-de-prueba"); await aceptar(R)
    await R.click("button[type=submit]"); await R.wait_for_timeout(3500)
    comprobar(await R.is_visible(".acceso-espera") and "ya está en Atril" in await R.inner_text(".acceso-espera"), "misma congregación (mismo número): avisa de que ya está en Atril")
    comprobar(cr in await R.inner_text(".acceso-espera"), "y deja su cuenta hecha para que el responsable le acepte")
    comprobar(not await R.evaluate("(async()=>{const N=await import('./js/nube.js');return N.activo()})()"), "y no crea otra congregación")
    await ctxr.close()
    # (1.0.96) los datos de prueba se ponen ya dentro de la congregación nueva
    await A.evaluate("async(t)=>{const S=await import('./js/store.js');S.restaurar(JSON.parse(t))}", DATOS); await A.wait_for_timeout(3000)
    comprobar(len(codigo.replace("-", "")) == 20, "crea su congregación al momento y le da el código")
    comprobar(await A.evaluate("(async()=>{const N=await import('./js/nube.js');return N.soyResponsable()})()"), "y es el responsable")
    await A.keyboard.press("Escape")
    ctxb, B, eb = await pagina(b, datos=False, espacio=False, mock=True)
    correo_b = await crear_cuenta(B, "AAAA-BBBB-CCCC-DDDD-EEEE", "Persona B"); await B.wait_for_timeout(1500)
    comprobar("no existe" in await B.inner_text(".error-acceso"), "código inventado: avisa")
    await B.fill("[data-c=codigo]", codigo.lower()); await B.click("button[type=submit]"); await B.wait_for_timeout(4000)
    # desde 1.0.58 entra esperando: el responsable le da permiso
    await A.evaluate("(async()=>{const N=await import('./js/nube.js');await N.ahora();const m=N.info().miembros.find(x=>!x.admin);await N.ponerPermisos(m.usuario,'todo',false)})()")
    await B.evaluate("(async()=>{const N=await import('./js/nube.js');await N.ahora()})()"); await B.wait_for_timeout(3000)
    n = await B.evaluate("(async()=>{const S=await import('./js/store.js');return S.datos.hermanos.lista.length})()")
    comprobar(n == 50, f"la otra persona recibe los hermanos ({n})")
    k = await B.evaluate("(async()=>{const S=await import('./js/store.js');const k=Object.keys(S.datos.programas).sort()[0];S.datos.programas[k].semanas[0].presidente='Presidente Nuevo';S.guardar('programas');return k})()")
    await B.wait_for_timeout(3000)
    await A.evaluate("(async()=>{const N=await import('./js/nube.js');await N.ahora()})()"); await A.wait_for_timeout(800)
    p = await A.evaluate(f"(async()=>{{const S=await import('./js/store.js');return S.datos.programas['{k}'].semanas[0].presidente}})()")
    comprobar(p == "Presidente Nuevo", "el cambio de una le llega a la otra")
    comprobar(not (ea + eb), "sin errores" + (f": {(ea + eb)[:2]}" if ea + eb else ""))
    await ctxa.close(); await ctxb.close()


async def trozos(b):
    if not mock_listo():
        print("Datos por tarea: SALTADO (arranca antes: bash pruebas/nube/preparar.sh)")
        return
    print("1.0.173 A cada dispositivo, solo los datos de su tarea")
    def nube(js):
        return "(async()=>{const S=await import('./js/store.js'),N=await import('./js/nube.js');" + js + "})()"
    ahora = nube("await N.ahora();await new Promise(f=>setTimeout(f,700));await N.ahora();return N.info().estado")
    # llamar al servidor directamente, sin la app
    directo = """const C=await import('./js/config.js'),cong=N.info().conf.cong;const k=Object.keys(localStorage).find(k=>{try{return JSON.parse(localStorage[k]).access_token}catch{return false}});
      const cab={apikey:C.NUBE_CLAVE,authorization:'Bearer '+JSON.parse(localStorage[k]).access_token,'content-type':'application/json'};
      const pide=(m,p,b)=>fetch(C.NUBE_URL+'/rest/v1/'+p,{method:m,headers:cab,body:b&&JSON.stringify(b)});
      const claves=async(t)=>(await (await pide('GET',t+'?select=clave&cong=eq.'+cong)).json()).map(x=>x.clave).sort();"""
    fichas = nube("return S.datos.hermanos.lista.map(({id,...h})=>h).sort((a,b)=>a.nombre<b.nombre?-1:1)")
    ajustes = nube("const c={...S.datos.cfg};for(const k of ['perfil','perfiles','limpio'])delete c[k];return c")
    guardado = "Object.entries(localStorage).filter(([k])=>k.startsWith('asig.')&&!k.includes('sesion')).map(([k,v])=>k+v).join()"
    ctxa, A, ea = await pagina(b, datos=True, espacio=False, perfil="todo", mock=True)
    # al principio, como en un servidor o un dispositivo del responsable sin poner al día: los datos van enteros
    frenar = lambda r: r.fulfill(status=400, content_type="application/json", headers={"access-control-allow-origin": "*"}, body='{"message":"todavía no"}')
    await ctxa.route("**/rpc/separar_datos", frenar)
    await A.evaluate(nube("""const l=S.datos.hermanos.lista;l[0].notas='NOTA-PRIVADA';l[0].telefono='600111222';l[1].situacion='se_fue';l[1].notas='NOTA-DOS';l[2].no_con=[l[3].nombre];l[2].servicios={audio:true};
      S.datos.cfg.discursos={lista:[{n:1,t:'Tema'}],oradores:[{nombre:'Orador Ejemplo',cong:'Otra'}],dados:[]};S.datos.cfg.terr_salon='SALON';S.datos.historial.push({fecha:'2026-01-07',parte:'Lectura',estudiante:l[2].nombre});S.guardar();S.guardarYa()"""))
    codigo = await A.evaluate(nube("return await N.crear({congregacion:'Ejemplo',yo:'Persona A',acceso:'prueba-acceso'})"))
    await A.reload(); await A.wait_for_timeout(2000)
    antes, cfg = await A.evaluate(fichas), await A.evaluate(ajustes)
    ctxb, B, eb = await pagina(b, datos=False, espacio=False, mock=True)
    ctxc, C, ec = await pagina(b, 390, datos=False, espacio=False, mock=True)
    for P, yo in ((B, "Persona B"), (C, "Persona C")):
        await P.evaluate(nube(f"await N.unirse({{codigo:'{codigo}',yo:'{yo}'}})"))
    dar = lambda yo, perfil: A.evaluate(nube(f"await N.ahora();const m=N.info().miembros.find(x=>x.nombre==='{yo}');await N.ponerPermisos(m.usuario,'{perfil}',false)"))
    await dar("Persona B", "todo"); await dar("Persona C", "territorios")
    for P in (B, C):
        await P.reload(); await P.wait_for_timeout(1800); await P.evaluate(ahora)
    n = await A.evaluate(nube(directo + "return await claves('docs')"))
    comprobar("hermanos" in n and "cfg" in n, "antes de separarlos, los datos van enteros y todo sigue como siempre")
    comprobar(await B.evaluate(fichas) == antes, "quien lo lleva todo tiene las fichas enteras")
    comprobar(await C.evaluate(nube("return S.datos.historial.length")) == 0, "a quien solo lleva territorios no le queda lo de las reuniones de antes")
    # B cambia algo sin conexión, justo antes de separarlos
    sin_red = lambda r: r.abort()
    await ctxb.route(SUPABASE + "/**", sin_red)
    await B.evaluate(nube("S.datos.hermanos.lista.find(h=>h.notas==='NOTA-PRIVADA').notas='NOTA-DE-B';S.datos.cfg.dia_reunion=1;S.guardar();S.guardarYa()")); await B.wait_for_timeout(2000)
    await ctxa.unroute("**/rpc/separar_datos", frenar)
    await A.evaluate(ahora); await A.wait_for_timeout(500)
    docs, tr = await A.evaluate(nube(directo + "return [await claves('docs'),await claves('trozos')]"))
    comprobar("hermanos" not in docs and "cfg" not in docs and len(tr) == 13, f"el dispositivo del responsable los separa ({len(tr)} trozos)")
    fa, ca = await A.evaluate(fichas), await A.evaluate(ajustes)
    dif = [(k, x.get(k), y.get(k)) for x, y in zip(antes, fa) for k in {*x, *y} if x.get(k) != y.get(k)] + [k for k in {*ca, *cfg} if ca.get(k) != cfg.get(k)]
    comprobar(not dif and len(fa) == len(antes), f"sin cambiar nada de lo suyo ({dif[:3]})")
    await ctxb.unroute(SUPABASE + "/**", sin_red); await B.evaluate(ahora); await B.evaluate(ahora); await A.evaluate(ahora)
    for x in antes:
        if x.get("notas") == "NOTA-PRIVADA":
            x["notas"] = "NOTA-DE-B"
    cfg["dia_reunion"] = 1
    comprobar(await A.evaluate(fichas) == antes and await B.evaluate(fichas) == antes, "lo que otro tenía por subir no se pierde, y los dos acaban igual")
    ca, cb = await A.evaluate(ajustes), await B.evaluate(ajustes)
    comprobar(ca == cfg and cb.get("discursos") == cfg["discursos"] and cb["dia_reunion"] == 1, "los ajustes, tampoco")
    # solo territorios
    comprobar(await C.evaluate(ahora) == "al-dia", "quien solo lleva territorios sigue al día")
    txt = await C.evaluate(guardado)
    malas = [x for x in ("NOTA-", "se_fue", "no_con", "Orador Ejemplo", antes[1]["nombre"] if antes[1].get("situacion") else "NOTA-") if x in txt]
    fuera = next(x["nombre"] for x in antes if x.get("situacion"))
    comprobar(not malas and fuera not in await C.evaluate(nube("return S.datos.hermanos.lista.map(h=>h.nombre)")), f"en su dispositivo no quedan notas, situaciones ni lo de otras tareas ({malas})")
    comprobar("600111222" in txt and "SALON" in txt, "pero sí los teléfonos y lo de los territorios")
    claves = await C.evaluate(nube(directo + "return [await claves('trozos'),await claves('docs')]"))
    comprobar(claves[0] == ["cfg:disc", "cfg:gen", "cfg:ppoc", "cfg:serv", "cfg:terr", "her:base", "her:cuando", "her:tel"] and "historial" not in claves[1], f"el servidor tampoco se los da pidiéndolos directamente ({claves[0]})")
    intento = await C.evaluate(nube(directo + """const r={};for(const k of ['her:base','her:priv','her:partes','cfg:gen','cfg:serv','her:tel'])
      r[k]=await (await pide('POST','rpc/guardar_trozo',{p_cong:cong,p_clave:k,p_datos:'x',p_version:0})).json();
      r.sep=(await pide('POST','rpc/separar_datos',{p_cong:cong,p_trozos:[],p_hermanos:1,p_cfg:1})).ok;r.borra=(await pide('DELETE','trozos?cong=eq.'+cong)).ok;return r"""))
    comprobar(all("sin permiso" in str(intento[k]) for k in ("her:base", "her:priv", "her:partes", "cfg:gen", "cfg:serv")) and str(intento["her:tel"]) == "-1" and not intento["sep"] and not intento["borra"],
              f"ni le deja cambiar lo que no es suyo ({intento})")
    # cambia un teléfono (suyo) y un nombre (no)
    quien = await C.evaluate(nube("const h=S.datos.hermanos.lista.find(h=>h.telefono==='600111222');const n=h.nombre;h.telefono='600999888';h.nombre='Nombre Prohibido';S.guardar('hermanos');return n"))
    await C.wait_for_timeout(2500); await A.evaluate(ahora)
    r = await A.evaluate(nube(f"const h=S.datos.hermanos.lista.find(h=>h.nombre==='{quien}');return [h?.telefono,h?.notas]"))
    comprobar(r == ["600999888", "NOTA-DE-B"], f"el teléfono que cambia llega; el nombre, no ({r})")
    comprobar(quien in await C.evaluate(nube("return S.datos.hermanos.lista.map(h=>h.nombre)")), "y en el suyo vuelve a estar bien")
    # los ajustes de la congregación, a la vista pero sin poder tocarlos
    await C.goto(WEB + "index.html#mas/ajustes"); await C.wait_for_timeout(900)
    if await C.locator("[data-k=dia_reunion]").count():
        comprobar(await C.is_disabled("[data-k=dia_reunion]"), "los ajustes de la congregación no los cambia")
    # ahora lleva la reunión en vez de los territorios
    await dar("Persona C", "reunion"); await C.evaluate(ahora); await C.wait_for_timeout(1500); await C.evaluate(ahora)
    txt = await C.evaluate(guardado)
    comprobar("600999888" not in txt and "SALON" not in txt and "NOTA-" not in txt, "al cambiarle de tarea, se quitan los teléfonos y los territorios")
    llega = ["no_con" in txt, "Orador Ejemplo" in txt, await C.evaluate(nube("return S.datos.historial.length")) == await A.evaluate(nube("return S.datos.historial.length"))]
    comprobar(all(llega), f"y le llega lo de la reunión ({llega})")
    # añadir, eliminar y apuntar que alguien ya no está
    await A.evaluate(nube("""const l=S.datos.hermanos.lista,L=await import('./js/logica.js');l.push(L.nuevoHermano('Nuevo Ejemplo',{sexo:'H',notas:'NOTA-N'}));l.splice(l.findIndex(h=>h.nombre===%r),1);
      l.find(h=>h.no_con?.length).situacion='se_fue';S.guardar('hermanos')""" % quien)); await A.wait_for_timeout(2500)
    await B.evaluate(ahora); await C.evaluate(ahora)
    la, lb, lc = await A.evaluate(fichas), await B.evaluate(fichas), await C.evaluate(fichas)
    comprobar(la == lb and any(x["nombre"] == "Nuevo Ejemplo" and x["notas"] == "NOTA-N" for x in lb) and not any(x["nombre"] == quien for x in lb), "altas, bajas y situaciones llegan igual a quien lo lleva todo")
    comprobar(sorted(x["nombre"] for x in lc) == sorted(x["nombre"] for x in la if not x.get("situacion")), "y a los demás, solo quien está en la congregación")
    # cambiar el código: los trozos también se vuelven a cifrar
    nuevo = await A.evaluate(nube("return await N.cambiarCodigo()")); await A.wait_for_timeout(500)
    await C.evaluate(nube(f"await N.ahora();await N.ponerCodigoNuevo('{nuevo}')"))
    await A.evaluate(nube("S.datos.hermanos.lista.find(h=>h.nombre==='Nuevo Ejemplo').nombre='Nuevo Cambiado';S.guardar('hermanos')")); await A.wait_for_timeout(2500)
    comprobar(await C.evaluate(ahora) == "al-dia" and "Nuevo Cambiado" in await C.evaluate(nube("return S.datos.hermanos.lista.map(h=>h.nombre)")), "con el código nuevo todo sigue llegando")
    # nada va y viene: después de estar al día no se sube nada
    v = nube(directo + "return (await (await pide('GET','trozos?select=clave,version&cong=eq.'+cong)).json()).map(x=>x.clave+x.version).sort().join()")
    uno = await A.evaluate(v)
    for P in (A, C, A, C):
        await P.evaluate(ahora)
    comprobar(uno == await A.evaluate(v), "y al estar al día no se vuelve a subir nada")
    comprobar(not (ea + eb + ec), "sin errores" + (f": {(ea + eb + ec)[:2]}" if ea + eb + ec else ""))
    for c in (ctxa, ctxb, ctxc):
        await c.close()


async def permisos(b):
    if not mock_listo():
        print("Permisos en línea: SALTADO (arranca antes: bash pruebas/nube/preparar.sh)")
        return
    print("Permisos en línea (responsable + quien pide entrar)")
    ctxa, A, ea = await pagina(b, datos=True, espacio=False, perfil="todo", mock=True)
    codigo = await A.evaluate("(async()=>{const N=await import('./js/nube.js');return await N.crear({congregacion:'Ejemplo',yo:'Persona A',acceso:'prueba-acceso'})})()")
    await A.reload(); await A.wait_for_timeout(2500)
    ctxb, B, eb = await pagina(b, datos=False, espacio=False, mock=True)
    # B entra como antes (con el código, sin cuenta): así se prueba también escribir el código nuevo a mano
    await B.evaluate(f"(async()=>{{const N=await import('./js/nube.js');await N.unirse({{codigo:'{codigo}',yo:'Persona B'}})}})()")
    await B.reload(); await B.wait_for_timeout(3000)
    comprobar(await B.is_visible(".esperando"), "quien entra con el código se queda esperando")
    n = await B.evaluate("(async()=>{const S=await import('./js/store.js');return S.datos.hermanos.lista.length})()")
    comprobar(n == 0, f"esperando no recibe nada ({n})")
    nav = await B.evaluate("[...document.querySelectorAll('#nav [data-pag]')].map(b=>b.dataset.pag)")
    comprobar(nav == ["inicio", "mas", "mishoras"], f"esperando solo ve «Inicio», «Más» y «Mis horas» ({nav})")
    # 1.0.171: dice qué va a hacer, pero es una petición: ni pidiéndolo todo, ni llamando directamente al servidor, entra ni se da permisos
    await B.click(".esperando [data-a=pedir]"); await B.locator(".velo .perfil-op").first.click(); await B.click(".velo [data-a=listo]"); await B.wait_for_timeout(1500)
    comprobar("Has pedido" in await B.inner_text(".esperando"), "elige lo que va a hacer y queda como petición")
    trampa = await B.evaluate("""(async()=>{const N=await import('./js/nube.js');await N.ahora();const c=N.info().conf,x=await N.conexionHoras();
      const C=await import('./js/config.js');
      const k=Object.keys(localStorage).find(k=>{try{return JSON.parse(localStorage[k]).access_token}catch{return false}});
      const cab={apikey:C.NUBE_CLAVE,authorization:'Bearer '+JSON.parse(localStorage[k]).access_token,'content-type':'application/json'};
      const u=JSON.parse(localStorage[k]).user.id,r=(m,p,b)=>fetch(C.NUBE_URL+'/rest/v1/'+p,{method:m,headers:cab,body:b&&JSON.stringify(b)});
      const permiso=await r('POST','rpc/poner_permisos',{p_cong:c.cong,p_usuario:u,p_perfil:'todo',p_admin:true});
      const resp=await r('POST','rpc/hacer_admin',{p_cong:c.cong,p_usuario:u,p_si:true});
      const raro=await r('POST','rpc/pedir_tareas',{p_cong:c.cong,p_pide:'admin'});
      const docs=await (await r('GET','docs?select=clave&cong=eq.'+c.cong)).json();
      await N.ahora();return {permiso:permiso.ok,resp:resp.ok,raro:raro.ok,docs:docs.length,perfil:N.info().conf.perfil,admin:N.info().conf.admin,horas:!!x}})()""")
    comprobar(trampa == {"permiso": False, "resp": False, "raro": False, "docs": 0, "perfil": "pendiente", "admin": False, "horas": False}, f"el servidor no le deja darse permisos ni ver nada ({trampa})")
    await A.goto(A.url.split("#")[0] + "#enlinea"); await A.evaluate("(async()=>{const N=await import('./js/nube.js');await N.ahora()})()"); await A.wait_for_timeout(800)
    comprobar(await A.is_visible(".miembros-espera [data-a=dar]"), "el responsable ve a quien espera")
    comprobar("Pide: " in await A.inner_text(".miembros-espera"), "y qué pide")
    await A.click(".miembros-espera [data-a=dar]"); await A.wait_for_timeout(300)
    marcadas = await A.locator(".velo .permisos [data-t]:checked").evaluate_all("e=>e.map(x=>x.dataset.t)")
    comprobar(len(marcadas) == 7 and "admin" not in marcadas, f"sale marcado lo que pide, nunca «Responsable» ({marcadas})")
    for k in marcadas:
        await A.uncheck(f".velo .permisos [data-t={k}]")
    await A.check(".velo .permisos [data-t=servicios]"); await A.click(".velo .pie .acento"); await A.wait_for_timeout(1200)
    await B.evaluate("(async()=>{const N=await import('./js/nube.js');await N.ahora()})()"); await B.wait_for_timeout(3000)
    n = await B.evaluate("(async()=>{const S=await import('./js/store.js');return S.datos.hermanos.lista.length})()")
    comprobar(n == 50, f"al darle permiso recibe los datos ({n})")
    # 1.0.167: al darle permiso le sale la bienvenida, sin preguntarle qué hace (lo decide el responsable)
    comprobar(await B.locator(".bv").count() == 1 and await B.locator(".bv [data-t]").count() == 0 and await B.is_visible(".bv [data-a=sig]"), "y le sale la bienvenida, sin volver a preguntarle qué hace")
    await B.click(".bv [data-a=sig]"); await B.click(".bv [data-a=entrar]"); await B.wait_for_timeout(400)
    nav = await B.evaluate("[...document.querySelectorAll('#nav [data-pag]')].map(b=>b.dataset.pag)")
    comprobar("servicios" in nav and "hojitas" not in nav and "territorios" not in nav, f"solo ve lo que le dejan ({nav})")
    k = await B.evaluate("(async()=>{const S=await import('./js/store.js');const k=Object.keys(S.datos.programas).sort()[0];S.datos.programas[k].semanas[0].presidente='Cambio Prohibido';S.guardar('programas');return k})()")
    await B.wait_for_timeout(2500)
    await A.evaluate("(async()=>{const N=await import('./js/nube.js');await N.ahora()})()"); await A.wait_for_timeout(800)
    p = await A.evaluate(f"(async()=>{{const S=await import('./js/store.js');return S.datos.programas['{k}'].semanas[0].presidente}})()")
    comprobar(p != "Cambio Prohibido", "lo que no le dejan cambiar no llega a los demás")
    est = await B.evaluate("(async()=>{const N=await import('./js/nube.js');return N.info().estado})()")
    comprobar(est == "al-dia", f"y no se queda con error ({est})")
    pb = await B.evaluate(f"(async()=>{{const S=await import('./js/store.js');return S.datos.programas['{k}'].semanas[0].presidente}})()")
    comprobar(pb == p, "y en su dispositivo vuelve a lo de la congregación")
    # 1.0.171: ya dentro pide otra tarea: no cambia nada hasta que el responsable la acepta; si la deja como estaba, se le dice
    pedir = "(async()=>{const N=await import('./js/nube.js');await N.pedirTareas(['servicios','territorios']);const A=await import('./js/app.js');return [N.miPeticion(),A.misTareas()]})()"
    ahora = "(async()=>{const N=await import('./js/nube.js');await N.ahora()})()"
    r = await B.evaluate(pedir)
    comprobar(r == ["servicios+territorios", ["servicios"]], f"pedir más no da más ({r})")
    await A.evaluate(ahora); await A.wait_for_timeout(800)
    comprobar("Piden hacer otra cosa" in await A.inner_text(".miembros"), "el responsable ve que pide otra cosa")
    await A.click(".piden [data-a=dejar]"); await A.wait_for_timeout(1200)
    comprobar(await A.locator(".piden").count() == 0, "la deja como está y se quita de la lista")
    await B.evaluate(ahora); await B.wait_for_timeout(800)
    r = await B.evaluate("(async()=>{const N=await import('./js/nube.js');return [N.miPeticion(),N.info().conf.perfil]})()")
    comprobar(r == ["", "servicios"], f"y sigue como estaba ({r})")
    await B.evaluate(pedir); await A.evaluate(ahora); await A.wait_for_timeout(800)
    await A.click(".piden [data-a=ver]"); await A.wait_for_timeout(300); await A.click(".velo .pie .acento"); await A.wait_for_timeout(1200)
    await B.evaluate(ahora); await B.wait_for_timeout(800)
    r = await B.evaluate("(async()=>{const N=await import('./js/nube.js');return [N.miPeticion(),N.info().conf.perfil]})()")
    comprobar(r == ["", "servicios+territorios"], f"al aceptarla, ya puede ({r})")
    await A.evaluate("(async()=>{const N=await import('./js/nube.js');const m=N.info().miembros.find(x=>!x.admin);await N.ponerPermisos(m.usuario,'servicios',false)})()")
    await B.evaluate(ahora); await B.wait_for_timeout(500)
    # mapas de territorios: A añade uno; B (solo servicios) no lo recibe; con territorios, sí
    await A.evaluate("""(async()=>{const S=await import('./js/store.js');const M=await import('./js/mapas.js');
      const c=document.createElement('canvas');c.width=40;c.height=30;const b=await new Promise(o=>c.toBlob(o,'image/png'));
      S.datos.territorios.mapas['7,8-1.png']=[7,8];S.guardar('territorios');await M.guardar('7,8-1.png',b)})()""")
    await A.wait_for_timeout(2500)
    await B.evaluate("(async()=>{const N=await import('./js/nube.js');await N.ahora();await N.sincronizarMapas()})()"); await B.wait_for_timeout(1500)
    tiene = "(async()=>{const M=await import('./js/mapas.js');return (await M.nombres()).includes('7,8-1.png')})()"
    comprobar(not await B.evaluate(tiene), "sin permiso de territorios no recibe los mapas")
    await A.evaluate("(async()=>{const N=await import('./js/nube.js');const m=N.info().miembros.find(x=>!x.admin);await N.ponerPermisos(m.usuario,'servicios+territorios',false)})()")
    await B.evaluate("(async()=>{const N=await import('./js/nube.js');await N.ahora();await N.sincronizarMapas()})()"); await B.wait_for_timeout(2500)
    await B.evaluate("(async()=>{const N=await import('./js/nube.js');await N.sincronizarMapas()})()"); await B.wait_for_timeout(1000)
    comprobar(await B.evaluate(tiene), "con permiso de territorios le llegan los mapas")
    # 1.0.95: los mapas se suben ligeros, los pesados de antes se cambian y los que ya no se usan se borran
    lig = await A.evaluate("""(async()=>{const N=await import('./js/nube.js');const M=await import('./js/mapas.js');
      const c=document.createElement('canvas');c.width=3200;c.height=1800;const g=c.getContext('2d');
      const d=g.createImageData(3200,1800);for(let i=0;i<d.data.length;i+=4){const x=(i/4)%3200;d.data[i]=200+(x%7)*5;d.data[i+1]=180+((i*7919)%40);d.data[i+2]=150+((i*104729)%60);d.data[i+3]=255}g.putImageData(d,0,0)
      const b=await new Promise(o=>c.toBlob(o,'image/png'));const l=await N.aligerar(b);const im=await M.imagen(l);
      return {antes:b.size,despues:l.size,tipo:l.type,ancho:im.naturalWidth}})()""")
    comprobar(lig["despues"] < lig["antes"] / 3 and lig["ancho"] <= 2000 and lig["tipo"] in ("image/webp", "image/jpeg"), f"el mapa se sube ligero ({lig})")
    psql = ["psql", "-h", "/tmp/atril-pg", "-p", "5499", "-U", "postgres", "-tAc"]
    subprocess.run(psql + ["update public.mapas set meta = 'viejo', actualizado = now() - interval '10 days'"], check=True)
    antes = subprocess.run(psql + ["select count(*) from public.mapas"], capture_output=True, text=True).stdout.strip()
    await A.evaluate("(async()=>{localStorage.removeItem('asig.nube.mapas.lig');const N=await import('./js/nube.js');await N.ahora();await N.sincronizarMapas()})()"); await A.wait_for_timeout(1500)
    m = subprocess.run(psql + ["select count(*), count(*) filter (where meta <> 'viejo') from public.mapas"], capture_output=True, text=True).stdout.strip()
    comprobar(antes == "1" and m == "1|1", f"el mapa pesado de antes se vuelve a subir ligero ({antes} → {m})")
    await A.evaluate("(async()=>{const S=await import('./js/store.js');delete S.datos.territorios.mapas['7,8-1.png'];S.guardar('territorios')})()"); await A.wait_for_timeout(2500)
    subprocess.run(psql + ["update public.mapas set actualizado = now() - interval '10 days'"], check=True)
    await A.evaluate("(async()=>{const N=await import('./js/nube.js');await N.ahora();await N.sincronizarMapas()})()"); await A.wait_for_timeout(1500)
    m = subprocess.run(psql + ["select count(*) from public.mapas"], capture_output=True, text=True).stdout.strip()
    comprobar(m == "0", f"la imagen que ya no se usa se borra de En línea ({m})")
    # cambiar el código: el antiguo deja de valer; B escribe el nuevo y sigue como estaba
    nuevo = await A.evaluate("(async()=>{const N=await import('./js/nube.js');return await N.cambiarCodigo()})()")
    mal = await A.evaluate("(async()=>{const N=await import('./js/nube.js');try{await N.crear({congregacion:'Otra',yo:'X'});return 'creada'}catch(e){return e.message}})()")
    comprobar("correo" in mal, f"sin cuenta (ni código de acceso), el servidor no deja crear otra congregación ({mal})")
    await A.reload(); await A.wait_for_timeout(2500)
    comprobar(nuevo and nuevo != codigo, "el responsable cambia el código")
    await B.evaluate("(async()=>{const N=await import('./js/nube.js');await N.ahora()})()"); await B.wait_for_timeout(800)
    await B.goto(B.url.split("#")[0] + "#inicio"); await B.wait_for_timeout(800)
    comprobar(await B.is_visible(".acceso-nuevo"), "quien tiene el código antiguo tiene que escribir el nuevo")
    await B.fill(".acceso-nuevo [data-c=codigo]", codigo); await B.click(".acceso-nuevo button[type=submit]"); await B.wait_for_timeout(1500)
    comprobar(await B.is_visible(".acceso-nuevo .error-acceso"), "el código antiguo ya no vale")
    await B.fill(".acceso-nuevo [data-c=codigo]", nuevo); await B.click(".acceso-nuevo button[type=submit]"); await B.wait_for_timeout(3000)
    comprobar(not await B.evaluate("(async()=>{const N=await import('./js/nube.js');return N.codigoCambiado()})()"), "con el nuevo sigue")
    await A.evaluate("(async()=>{const S=await import('./js/store.js');S.datos.hermanos.lista[0].fuera=[['2099-01-01','2099-01-02']];S.guardar('hermanos')})()")
    await A.wait_for_timeout(2500)
    await B.evaluate("(async()=>{const N=await import('./js/nube.js');await N.ahora()})()"); await B.wait_for_timeout(2000)
    nota = await B.evaluate("(async()=>{const S=await import('./js/store.js');return S.datos.hermanos.lista[0].fuera})()")
    comprobar(nota == [["2099-01-01", "2099-01-02"]], f"y los cambios le siguen llegando ({nota})")
    ctxc, Cp, ec = await pagina(b, datos=False, espacio=False, mock=True)
    await crear_cuenta(Cp, codigo, "Persona C"); await Cp.wait_for_timeout(2500)
    comprobar(await Cp.is_visible(".error-acceso"), "con el código antiguo ya no se puede entrar")
    await ctxc.close()
    # 1.0.91: con los botones de la pantalla (antes «Quitar» no hacía nada y la lista dejaba de ponerse al día)
    await A.goto(A.url.split("#")[0] + "#enlinea"); await A.wait_for_timeout(1500)
    await A.click(".miembros [data-a=perm]"); await A.wait_for_timeout(300)
    for k in ("servicios", "territorios"):
        await A.uncheck(f".velo .permisos [data-t={k}]")
    await A.check(".velo .permisos [data-t=hojitas]"); await A.click(".velo .pie .acento"); await A.wait_for_timeout(1500)
    comprobar("hojitas" in (await A.inner_text(".miembros")).lower(), "quitar permisos: la lista lo dice")
    await A.click(".miembros [data-a=perm]"); await A.wait_for_timeout(300)
    for k in ("reunion", "hojitas", "servicios", "territorios", "discursos", "ppoc", "horas"):
        await A.check(f".velo .permisos [data-t={k}]")
    await A.click(".velo .pie .acento"); await A.wait_for_timeout(1500)
    comprobar("Todo" in await A.inner_text(".miembros"), "volver a ponerlos: la lista se pone al día")
    await B.evaluate("(async()=>{const N=await import('./js/nube.js');await N.ahora()})()"); await B.wait_for_timeout(1500)
    pb = await B.evaluate("(async()=>{const N=await import('./js/nube.js');return N.info().conf.perfil})()")
    comprobar(pb == "todo", f"y a él le llegan ({pb})")
    await A.click(".miembros [data-a=quitar]"); await A.wait_for_timeout(300)
    comprobar(await A.locator(".velo").count() == 1, "«Quitar» pregunta")
    await A.click(".velo .pie .peligro"); await A.wait_for_timeout(1500)
    comprobar(len(await A.evaluate("(async()=>{const N=await import('./js/nube.js');return N.info().miembros})()")) == 1, "el responsable puede quitar a alguien")
    comprobar("Persona B" not in await A.inner_text(".miembros"), "y desaparece de la lista")
    comprobar(not (ea + eb), "sin errores" + (f": {(ea + eb)[:2]}" if ea + eb else ""))
    await ctxa.close(); await ctxb.close()


async def desde_cero(b):
    if not mock_listo():
        print("Congregación desde cero: SALTADO (arranca antes: bash pruebas/nube/preparar.sh)")
        return
    print("Congregación nueva desde cero, volver a la última y eliminar la cuenta (1.0.94)")
    nube = "(async()=>{const N=await import('./js/nube.js');%s})()"
    cuantos = "(async()=>{const S=await import('./js/store.js');return [S.datos.hermanos.lista.length,Object.keys(S.datos.programas).length,S.datos.territorios.lista.length]})()"
    # A (responsable con datos) y B, que entra en la congregación de A con su cuenta
    ctxa, A, ea = await pagina(b, datos=True, espacio=False, perfil="todo", mock=True)
    ca = correo_nuevo("a")
    codigo = await A.evaluate(nube % f"return await N.crearCuentaYCongregacion({{correo:'{ca}',contrasena:'clave-de-a-1',congregacion:'Primera',yo:'Persona A'}})")
    ctxb, B, eb = await pagina(b, datos=False, espacio=False, mock=True)
    cb = correo_nuevo("b")
    await B.evaluate(nube % f"await N.crearCuenta({{correo:'{cb}',contrasena:'clave-de-b-1',yo:'Persona B',codigo:'{codigo}'}})")
    await A.evaluate(nube % "await N.ahora();const m=N.info().miembros.find(x=>!x.admin);await N.ponerPermisos(m.usuario,'todo',false);await N.entregarPendientes()")
    await B.evaluate(nube % "await N.ahora()"); await B.wait_for_timeout(2500)
    n = await B.evaluate(cuantos)
    comprobar(n[0] == 50, f"B tiene los datos de la primera congregación ({n})")
    # B cierra sesión (sin quitar los datos) y crea otra congregación: empieza de cero
    await B.evaluate(nube % "await N.cerrarSesion()")
    await B.reload(); await B.wait_for_timeout(1500)
    await B.click("[data-e=nueva]")
    await B.fill("[data-c=num]", str(int.from_bytes(os.urandom(3), "big"))); await B.fill("[data-c=cong]", "Segunda"); await B.fill("[data-c=yo]", "Persona B")
    await B.fill("[data-c=correo]", cb); await B.fill("[data-c=clave]", "clave-de-b-1"); await aceptar(B)
    await B.click("button[type=submit]"); await B.wait_for_timeout(4000)
    comprobar(await B.is_visible(".velo .codigo-caja code"), "crea la segunda congregación")
    n = await B.evaluate(cuantos)
    comprobar(n == [0, 0, 0], f"y empieza vacía, sin nada de la primera ({n})")
    resto = await B.evaluate("async()=>{const S=await import('./js/store.js');const t=JSON.stringify(S.datos)+JSON.stringify({...localStorage});return [t.includes('Primera'),S.datos.cfg.congregacion,S.datos.territorios.lista.length+S.datos.historial.length]}")
    comprobar(resto == [False, "Segunda", 0], f"ni el nombre ni los territorios de la primera quedan guardados ({resto})")
    await B.wait_for_timeout(2500)
    # en otro dispositivo, con su cuenta, entra en la última (la segunda), no en la primera
    ctxc, C, ec = await pagina(b, datos=False, espacio=False, mock=True, modo=None)
    await a_iniciar_sesion(C); await C.fill("[data-c=correo]", cb); await C.fill("[data-c=clave]", "clave-de-b-1"); await C.click("button[type=submit]"); await C.wait_for_timeout(4000)
    nombre = await C.evaluate(nube % "return N.info().conf && N.info().conf.nombre")
    comprobar(nombre == "Segunda", f"al entrar con su cuenta va a la última congregación ({nombre})")
    n = await C.evaluate(cuantos)
    comprobar(n[0] == 0, f"y no recibe los hermanos de la primera ({n})")
    # 1.0.197: con una cuenta que ya había entrado, en un dispositivo nuevo va directo, con sus permisos
    comprobar(await C.locator(".bv, .guia, .velo").count() == 0 and await C.is_visible("#perfil-btn"), "1.0.197: entra directo, sin la bienvenida")
    c = await C.evaluate("(async()=>{const S=await import('./js/store.js');return [S.datos.cfg.perfil,localStorage.getItem('asig.modo')]})()")
    comprobar(c == ["todo", "normal"], f"con todos sus permisos ({c})")
    await C.reload(); await C.wait_for_timeout(1500)
    comprobar(await C.locator(".bv, .guia, .velo").count() == 0, "y al volver a abrir tampoco sale")
    await ctxc.close()
    # 1.0.198: si ese dispositivo puede avisar, solo se le pregunta por las notificaciones
    ctxd, D, ed = await pagina(b, 390, datos=False, espacio=False, mock=True, modo=None, notificaciones=True, preguntar=True)
    await a_iniciar_sesion(D); await D.fill("[data-c=correo]", cb); await D.fill("[data-c=clave]", "clave-de-b-1"); await D.click("button[type=submit]"); await D.wait_for_timeout(4000)
    comprobar(await D.locator(".velo .pregunta-avisos").count() == 1 and await D.locator(".velo").count() == 1 and await D.locator(".bv, .guia").count() == 0, "1.0.198: entra directo y solo le pregunta por las notificaciones")
    await ctxd.close()
    # eliminar la cuenta desde el perfil
    await B.keyboard.press("Escape")
    await B.evaluate("(async()=>{const S=await import('./js/store.js');S.datos.cfg.tutorial_visto='9.9.9';S.datos.cfg.perfil='todo';S.guardar('cfg');S.guardarYa()})()")
    await B.goto(B.url.split("#")[0] + "#inicio"); await B.reload(); await B.wait_for_timeout(2500)
    for _ in range(3):
        await B.keyboard.press("Escape"); await B.wait_for_timeout(200)
    await B.click("#perfil-btn"); await B.wait_for_timeout(300)
    await B.click(".pm-op.peligro:has-text('Eliminar mi cuenta')"); await B.wait_for_timeout(300)
    await B.click(".velo .pie .peligro"); await B.wait_for_timeout(300)
    comprobar(await B.locator(".velo").count() >= 1, "sin escribir BORRAR no se elimina")
    await B.fill(".velo [data-c=ok]", "borrar"); await B.click(".velo .pie .peligro"); await B.wait_for_timeout(4000)
    comprobar(await B.is_visible(".entrada.portada"), "al eliminar la cuenta vuelve a la pantalla de entrada")
    n = await B.evaluate(cuantos)
    comprobar(n == [0, 0, 0], f"y en el dispositivo no queda nada ({n})")
    await a_iniciar_sesion(B); await B.fill("[data-c=correo]", cb); await B.fill("[data-c=clave]", "clave-de-b-1"); await B.click("button[type=submit]"); await B.wait_for_timeout(2500)
    comprobar(await B.is_visible(".acceso"), "esa cuenta ya no entra en ninguna congregación")
    await A.evaluate(nube % "await N.ahora()"); await A.wait_for_timeout(500)
    m = await A.evaluate(nube % "return N.info().miembros.length")
    comprobar(m == 1, f"y en la primera congregación ya no está ({m})")
    comprobar(not (ea + eb), "sin errores" + (f": {(ea + eb)[:2]}" if ea + eb else ""))
    await ctxa.close(); await ctxb.close()


async def admin_y_permisos(b):
    if not mock_listo():
        print("Administración de Atril: SALTADO (arranca antes: bash pruebas/nube/preparar.sh)")
        return
    print("Permisos que se quedaban pegados y Administración de Atril (1.0.96)")
    nube = "(async()=>{const N=await import('./js/nube.js');%s})()"
    nav = "[...document.querySelectorAll('#nav [data-pag]')].map(b=>b.dataset.pag)"
    sin_tuto = "(async()=>{const S=await import('./js/store.js');S.datos.cfg.tutorial_visto='9.9.9';S.guardar('cfg');S.guardarYa()})()"
    # el creador de Atril ya tiene su cuenta (para que las congregaciones nuevas le dejen su nombre)
    ctxm, M, em = await pagina(b, datos=False, espacio=False, mock=True)
    await M.evaluate(nube % "return await N.crearCuentaYCongregacion({correo:'admin@atril.prueba',contrasena:'clave-admin-1',congregacion:'Central',yo:'Admin Atril'})")
    ctxa, A, ea = await pagina(b, datos=True, espacio=False, perfil="todo", mock=True)
    ca = correo_nuevo("a")
    codigo = await A.evaluate(nube % f"return await N.crearCuentaYCongregacion({{correo:'{ca}',contrasena:'clave-de-a-1',congregacion:'Primera',yo:'Persona A'}})")
    await A.evaluate("async(t)=>{const S=await import('./js/store.js');S.restaurar(JSON.parse(t))}", DATOS)
    ctxb, B, eb = await pagina(b, datos=False, espacio=False, mock=True)
    cb = correo_nuevo("b")
    await B.evaluate(nube % f"await N.crearCuenta({{correo:'{cb}',contrasena:'clave-de-b-1',yo:'Persona B',codigo:'{codigo}'}})")
    await B.evaluate(sin_tuto)
    uid = await A.evaluate(nube % "await N.ahora();return N.info().miembros.find(x=>!x.admin).usuario")
    async def poner(perfil, admin):
        await A.evaluate(nube % f"await N.ponerPermisos('{uid}','{perfil}',{str(admin).lower()})")
        await B.evaluate(nube % "await N.ahora()"); await B.wait_for_timeout(1500)
        return await B.evaluate(nav)
    v = await poner("todo", True)
    comprobar("reunion" in v and "servicios" in v, f"responsable con todo: lo ve todo ({v})")
    v = await poner("servicios", False)
    comprobar("servicios" in v and "hojitas" not in v and "finde" not in v, f"quitarle permisos: solo servicios ({v})")
    v = await poner("todo", True)
    comprobar("reunion" in v and "territorios" in v, f"volver a dárselos: lo ve todo otra vez ({v})")
    # 1.0.111 solo discursos, o discursos y reunión (el servidor los acepta y cada uno ve solo lo suyo)
    v = await poner("discursos", False)
    comprobar("discursos" in v and "reunion" not in v and "ppoc" not in v, f"solo discursos ({v})")
    v = await poner("reunion+discursos", False)
    comprobar("discursos" in v and "reunion" in v and "hojitas" not in v, f"discursos y reunión ({v})")
    v = await poner("ppoc", False)
    comprobar("ppoc" in v and "discursos" not in v, f"solo predicación pública ({v})")
    r = await A.evaluate(nube % f"try{{await N.ponerPermisos('{uid}','reunion+otra',false);return 'sí'}}catch(e){{return e.message}}")
    comprobar(r != "sí", f"el servidor no acepta permisos que no existen ({r})")
    v = await poner("servicios", False)
    # con solo un permiso, sale y crea su congregación: es responsable con todo y empieza vacía
    await B.evaluate(nube % "await N.cerrarSesion()"); await B.reload(); await B.wait_for_timeout(1500)
    await B.click("[data-e=nueva]")
    await B.fill("[data-c=num]", str(int.from_bytes(os.urandom(3), "big"))); await B.fill("[data-c=cong]", "Segunda"); await B.fill("[data-c=yo]", "Persona B")
    await B.fill("[data-c=correo]", cb); await B.fill("[data-c=clave]", "clave-de-b-1"); await aceptar(B)
    await B.click("button[type=submit]"); await B.wait_for_timeout(4000)
    await B.keyboard.press("Escape"); await B.wait_for_timeout(300)
    v = await B.evaluate(nav)
    comprobar("reunion" in v and "territorios" in v, f"en su congregación nueva es responsable con todo ({v})")
    pf = await B.evaluate(nube % "return [N.info().conf.perfil, N.soyResponsable()]")
    comprobar(pf == ["todo", True], f"y en línea también ({pf})")
    # administración de Atril
    comprobar(not await B.evaluate(nube % "return await N.soyAdminApp()"), "quien no está autorizado no es administrador de Atril")
    r = await B.evaluate(nube % "try{await N.adminResumen();return 'sí'}catch(e){return e.message}")
    comprobar("administrador" in r, f"y el servidor no le deja ver nada ({r})")
    await M.evaluate(sin_tuto); await M.goto(M.url.split("#")[0] + "#mas"); await M.reload(); await M.wait_for_timeout(2500)
    for _ in range(3):
        await M.keyboard.press("Escape"); await M.wait_for_timeout(200)
    comprobar(await M.is_visible("[data-op=candado]"), "el creador ve «Administración de Atril» en Más")
    await M.click("[data-op=candado]"); await M.wait_for_timeout(2500)
    txt = await M.inner_text(".admin-app")
    comprobar("Central" in txt and "Segunda" in txt, "ve las congregaciones (con su nombre las nuevas)")
    await M.click(".admin-cong:has-text('Segunda') summary"); await M.wait_for_timeout(300)
    comprobar(cb in await M.inner_text(".admin-cong:has-text('Segunda')"), "y quién está en cada una (su correo)")
    await M.fill(".admin-nuevo [data-c=correo]", ca); await M.click(".admin-nuevo button"); await M.wait_for_timeout(1500)
    comprobar(ca in await M.inner_text(".admin-app"), "autoriza a otro administrador")
    await A.evaluate(nube % "return 1"); await A.reload(); await A.wait_for_timeout(2000)
    comprobar(await A.evaluate(nube % "return await N.soyAdminApp()"), "y ese ya es administrador")
    r = await A.evaluate(nube % "try{await N.adminAutorizar('otro@prueba.es',true);return 'sí'}catch(e){return e.message}")
    comprobar("creador" in r, f"pero solo el creador autoriza a otros ({r})")
    await M.click(".admin-cong:has-text('Segunda') summary"); await M.wait_for_timeout(300)
    await M.click(".admin-cong:has-text('Segunda') [data-a=borrar]"); await M.wait_for_timeout(300)
    await M.fill(".velo [data-c=ok]", "BORRAR"); await M.click(".velo .pie .peligro"); await M.wait_for_timeout(2500)
    comprobar("Segunda" not in await M.inner_text(".admin-app"), "borra una congregación")
    r = await M.evaluate(nube % "const r=await N.adminResumen();return r.congregaciones.flatMap(c=>c.miembros.map(m=>m.correo)).concat(r.sueltas.map(x=>x.correo))")
    comprobar(cb in r, "y su cuenta sigue existiendo")
    err = ea + eb + em
    comprobar(not err, "sin errores" + (f": {err[:2]}" if err else ""))
    await ctxa.close(); await ctxb.close(); await ctxm.close()


async def abrir_lateral(pg):
    """1.0.135: enseña todas las opciones del apartado (en pantallas estrechas, abre su hoja)."""
    boton = pg.locator("[data-a=abrir-opciones]")
    if await boton.is_visible(): await boton.click(); await pg.wait_for_timeout(300)
    mas = pg.locator(".lat-mas:visible")
    if await mas.count() and await mas.first.get_attribute("open") is None: await mas.first.locator("summary").click(); await pg.wait_for_timeout(100)


async def laterales(b):
    print("El lateral, en todos los apartados de Preparar (1.0.135)")
    SEMBRAR = """(async()=>{const S=await import('./js/store.js');const L=await import('./js/logica.js');const T=await import('./js/terr.js');const X=await import('./js/discursos-datos.js');const P=await import('./js/ppoc-logica.js');
      const hoy=L.hoyIso(),hs=S.datos.hermanos.lista,D=S.datos.territorios;for(let i=1;i<=6;i++)T.territorio(D,i);T.entregar(D,3,hs[0].nombre,L.masDias(hoy,-10));
      const d=X.normalizar(null);d.lista=[{n:3,t:'Uno'}];d.oradores=[{id:'o',nombre:hs[0].nombre,cong:'',nums:[3]}];d.dados=[{id:'d1',f:L.masDias(hoy,20),n:3,o:hs[0].nombre}];S.datos.cfg.discursos=d;
      const p=P.normalizar(null);p.zonas=['Plaza'];p.turnos=[{id:'t',dia:1,ini:'10:00',fin:'12:00',zona:'Plaza',plazas:2,grupo:false}];hs.filter(h=>h.sexo==='H').slice(0,8).forEach(h=>{h.ppoc=['1m']});S.datos.cfg.ppoc=p;S.guardar();S.guardarYa()})()"""
    esperadas = {"hojitas": 5, "servicios": 9, "territorios": 10, "discursos": 6, "ppoc": 6}
    for ancho in (1300, 390):
        ctx, pg, err = await pagina(b, ancho)
        lat = "#pagina .lateral" if ancho > 1080 else ".velo .lateral"
        await pg.evaluate(SEMBRAR); await pg.reload(); await pg.wait_for_timeout(700)
        for pag, n in esperadas.items():
            await pg.goto(WEB + "index.html#" + pag); await pg.wait_for_timeout(600)
            await abrir_lateral(pg)
            k = await pg.locator(f"{lat} [data-a]").count()
            comprobar(k >= n and await pg.locator(f"{lat} .lat-ahora .btn").is_visible(), f"{ancho}px {pag}: «Ahora toca» y sus opciones ({k})")
            comprobar(await pg.evaluate("document.documentElement.scrollWidth<=innerWidth"), f"{ancho}px {pag}: cabe a lo ancho")
            if ancho <= 1080: await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
        # lo que se toca: en el ordenador, dentro del lateral; en el móvil, en su hoja
        for pag, que in (("servicios", ".tabla-serv .n:visible, .sm-quien button:visible"), ("territorios", ".terr-fila[data-n='3']"), ("discursos", ".disc-fila")):
            await pg.goto(WEB + "index.html#" + pag); await pg.wait_for_timeout(600)
            await pg.locator(que).first.click(); await pg.wait_for_timeout(400)
            comprobar(await pg.locator("#pagina .lateral .velo").count() == (1 if ancho > 1080 else 0) and await pg.locator(".velo").count() == 1, f"{ancho}px {pag}: lo que se toca se abre en su sitio")
            comprobar(ancho <= 1080 or await pg.locator("#pagina .sel-lat").count() == 1, f"{ancho}px {pag}: y queda marcado")
            await pg.click(".velo .cerrar"); await pg.wait_for_timeout(500)
            comprobar(await pg.locator(".velo, .sel-lat").count() == 0 and (ancho <= 1080 or await pg.locator(f"{lat} .lat-ahora").is_visible()), f"{ancho}px {pag}: al cerrarlo vuelven las opciones")
        if ancho > 1080:   # al cambiar de apartado o estrechar la ventana no se queda nada colgado
            await pg.goto(WEB + "index.html#territorios"); await pg.wait_for_timeout(500)
            await pg.click(".terr-fila[data-n='3']"); await pg.wait_for_timeout(300)
            await pg.set_viewport_size({"width": 1000, "height": 700}); await pg.wait_for_timeout(300)
            comprobar(await pg.locator(".velo .dialogo").is_visible() and not await pg.locator(".lat-ahora").is_visible(), "al estrechar la ventana, la ficha sigue a la vista")
            await pg.set_viewport_size({"width": 1300, "height": 900})
            await pg.goto(WEB + "index.html#hojitas"); await pg.wait_for_timeout(500)
            await pg.keyboard.press("Escape"); await pg.wait_for_timeout(200)
            comprobar(await pg.locator(".velo").count() == 0 and await pg.locator(".lat-ahora").is_visible(), "al cambiar de apartado, la ficha se va")
        comprobar(not err, "sin errores" + (f": {err[:2]}" if err else ""))
        await ctx.close()


async def reunion_finde(b):
    print("Reunión fin de semana (1.0.143)")
    # sin salir a internet: jw.org contesta sin temas (leerlos se prueba en finde.test.mjs)
    for ancho in (1300, 390):
        ctx, pg, err = await pagina(b, ancho)
        pedidos = []
        async def jw(ruta):
            pedidos.append(ruta.request.url)
            await ruta.fulfill(status=200, headers={"access-control-allow-origin": "*"}, content_type="application/json", body='{"files":{"S":{"MP3":[]}}}')
        await ctx.route("**/GETPUBMEDIALINKS*", jw)
        mier = await pg.evaluate("""(async()=>{const S=await import('./js/store.js');const L=await import('./js/logica.js');const X=await import('./js/discursos-datos.js');
          const h=L.hoyIso(),dia=(L.diaSemana(h)+7)%7;let mier=L.masDias(h,2-dia);if(L.diaFinde(mier,5)<h)mier=L.masDias(mier,7);
          const d=X.normalizar(null);d.lista=[{n:45,t:'Tema inventado'}];d.oradores=[{id:'o',nombre:'Orador Inventado',cong:'Norte',nums:[45]}];d.dados=[{id:'d1',f:L.diaFinde(mier,5),n:45,o:'Orador Inventado'}];
          S.datos.cfg.discursos=d;S.datos.cfg.dia_finde=5;S.datos.servicios={};S.guardar();S.guardarYa();return mier})()""")
        await pg.reload(); await pg.wait_for_timeout(700)
        await pg.goto(WEB + "index.html#reunion"); await pg.wait_for_timeout(600)
        comprobar("entre semana" in (await pg.inner_text("#pagina h1")).lower(), f"{ancho}px: la de siempre se llama «Reunión entre semana»")
        if ancho == 390:   # 1.0.186: se abre desde la agenda
            await pg.goto(WEB + "index.html#inicio"); await pg.wait_for_timeout(500)
            await pg.locator(f".ag-carta[data-reunion=finde][data-mier='{mier}'] .ag-cab").click()
        else: await pg.click("#nav [data-pag=finde]")
        await pg.wait_for_timeout(700)
        fila = lambda k: pg.locator(f"#pagina .prog-fila[data-sel={k}]")
        txt = await fila("discurso").inner_text()
        comprobar("Tema inventado" in txt and "Orador Inventado" in txt, f"{ancho}px: el orador y el bosquejo salen de Discursos")
        comprobar(len(pedidos) >= 1 and "pub=w&" in pedidos[0], f"{ancho}px: busca el tema en jw.org")
        if ancho > 390: await abrir_lateral(pg)      # 1.0.186: en el teléfono está a la vista
        await pg.locator("[data-a=rellenar]:visible").first.click(); await pg.wait_for_timeout(900)
        if await pg.locator(".velo").count(): await pg.keyboard.press("Escape"); await pg.wait_for_timeout(400)
        quien = {k: (await fila(k).locator(".pf-q").inner_text()).strip() for k in ("presidente", "conductor", "lector")}
        comprobar(len(set(quien.values())) == 3 and not any("Falta" in x for x in quien.values()), f"{ancho}px: rellena a tres hermanos distintos")
        enserv = await pg.evaluate("""async(m)=>{const B=await import('./js/servicios/servicios-base.js');return [B.nombres(m,'finde','oracion')[0],B.nombres(m,'semana','atalaya')[0]]}""", mier)
        comprobar(enserv == [quien["presidente"], quien["lector"]], f"{ancho}px: presidente y lector, los mismos en Servicios")
        await pg.locator(".abre-modo, #cab-titulo [data-a=abrir-modo]").first.click(); await pg.wait_for_selector(".mr-carta")
        comprobar(await pg.locator(".mr-item").count() == 5 and quien["presidente"] in await pg.inner_text(".mr-carta") and "Orador Inventado" in await pg.inner_text(".mr-despues"), f"{ancho}px: el Modo reunión del fin de semana (1.0.163)")
        await pg.click(".mr-horas"); await pg.fill(".mo-inicio", "11:00"); fin = await pg.inner_text(".mo-fin"); await pg.click(".velo .pie .acento"); await pg.wait_for_selector(".mr-hora")
        comprobar("12:45" in fin and not await pg.evaluate("import('./js/store.js').then(S=>!!S.datos.cfg.horas_partes)"), f"{ancho}px: con sus propias horas ({fin})")
        for _ in range(3): await pg.click(".mr-sig")
        txt = await pg.inner_text(".mr-carta"); comprobar(quien["conductor"] in txt and quien["lector"] in txt and "60 minutos" in txt, f"{ancho}px: La Atalaya, con conductor y lector")
        await pg.click(".mr-salir")
        await fila("cancion").click(); await pg.wait_for_timeout(400)
        await pg.fill(".finde-cancion:visible", "88"); await pg.wait_for_timeout(200)
        comprobar("88" in await fila("cancion").inner_text(), f"{ancho}px: la canción se guarda al escribirla")
        nombre88 = await pg.evaluate("import('./js/comun/canciones.js').then(C=>C.nombreYTexto('88','es'))")
        comprobar(nombre88 and nombre88 in await fila("cancion").inner_text() and nombre88 in await pg.locator(".cancion-nom:visible").inner_text(), f"{ancho}px: con su nombre y su texto bíblico (1.0.179)")
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(400)
        comprobar(await pg.evaluate("document.documentElement.scrollWidth<=innerWidth"), f"{ancho}px: cabe a lo ancho")
        await pg.goto(WEB + "index.html#mas/ajustes"); await pg.wait_for_timeout(600)
        sel = pg.locator("[data-k=conductor_atalaya]")
        otro = await sel.evaluate("(s,q)=>[...s.options].map(o=>o.value).find(v=>v&&v!==q)", quien["conductor"])
        await sel.select_option(otro); await pg.wait_for_timeout(300)
        # la semana siguiente ya sale puesto; esta conserva a quien se eligió
        await pg.goto(WEB + "index.html#finde"); await pg.wait_for_timeout(600)
        comprobar(quien["conductor"] in await fila("conductor").inner_text(), f"{ancho}px: el elegido a mano se queda")
        fijo = await pg.evaluate("""async(m)=>{const S=await import('./js/store.js');const F=await import('./js/comun/finde.js');const L=await import('./js/logica.js');return F.conductorAtalaya(S.datos.cfg,L.masDias(m,7))}""", mier)
        comprobar(fijo == otro, f"{ancho}px: el conductor de Ajustes sale las demás semanas")
        comprobar(not err, "sin errores" + (f": {err[:2]}" if err else ""))
        await ctx.close()


async def movil(b):
    print("Móvil sencillo (390px)")
    ctx, pg, err = await pagina(b, 390)
    await pg.goto(WEB + "index.html#hojitas"); await pg.wait_for_timeout(900)
    comprobar(await pg.is_visible("[data-a=abrir-opciones]") and not await pg.locator(".barra .mas-movil").count(), "Hojitas: un solo botón para las opciones")
    comprobar(not await pg.locator(".banda-rec").count(), "sin banda verde en el móvil")
    await pg.click("[data-a=abrir-opciones]"); await pg.wait_for_timeout(400)
    await pg.click(".velo .lateral [data-a=recordar]"); await pg.wait_for_timeout(600)
    comprobar(await pg.locator(".velo").count() >= 1 and not await pg.locator(".hoja-lateral").count(), "una opción de la hoja abre su ventana")
    await pg.goto(WEB + "index.html#reunion"); await pg.wait_for_timeout(900)
    await pg.click("[data-a=abrir-opciones]"); await pg.wait_for_timeout(400)
    comprobar(await pg.is_visible(".velo .lateral .lat-ahora .btn") and await pg.is_visible(".velo .lateral .lat-mas"), "Reunión: «¿Qué quieres hacer?» abre «Ahora toca» y lo demás")
    await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
    await pg.goto(WEB + "index.html#servicios"); await pg.reload(); await pg.wait_for_timeout(1200)
    # 1.0.172: con el programa hecho, su tira no estorba; se ve desde «¿Qué quieres hacer?»
    if await pg.locator(".serv-progs .serv-prog:visible").count(): await pg.locator(".serv-progs .serv-prog").first.click()
    else:
        await pg.click("[data-a=abrir-opciones]"); await pg.wait_for_timeout(300)
        if not await pg.locator(".velo [data-a=programas]").is_visible(): await pg.click(".velo .lat-mas summary")
        await pg.click(".velo [data-a=programas]"); await pg.locator(".prog-lista li").first.click()
    await pg.locator(".velo .vista-pdf canvas").first.wait_for(state="visible", timeout=20000)
    comprobar(await pg.locator(".velo .vista-pdf canvas").count() >= 1, "se ve en PDF")
    comprobar(await pg.locator(".velo input, .velo select").count() == 0, "solo para verlo (nada que editar)")
    await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
    if await pg.locator(".prog-lista").count() == 0: await pg.click(".serv-progs .btn.enlace"); await pg.wait_for_timeout(400)
    comprobar(await pg.locator(".velo .prog-lista li").count() >= 2, "«Ver todos»: la lista de meses con su estado")
    await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
    # 1.0.126: «Más» abre todos los apartados; el que está abierto sale abajo con su nombre; «atrás» cierra la ventana
    await pg.click("#pestanas [data-pag=mas]"); await pg.wait_for_timeout(500)
    comprobar(await pg.is_visible(".velo .ha-op[data-pag=discursos]") and await pg.is_visible(".velo .ha-op[data-pag=ppoc]"), "«Más» abre los apartados: Discursos y Predicación pública")
    await pg.click(".velo .ha-op[data-pag=ppoc]"); await pg.wait_for_timeout(900)
    comprobar("#ppoc" in pg.url and not await pg.locator(".velo").count(), "y lleva a Predicación pública")
    comprobar(await pg.evaluate("(()=>{const b=document.querySelector('#pestanas [data-pag=mas]');return b.classList.contains('activa') && document.querySelector('#cab-titulo b').textContent==='Predicación pública'})()"), "abajo se marca «Más» y arriba está el nombre")
    await pg.set_viewport_size({"width": 390, "height": 560})
    await pg.click("#pestanas [data-pag=mas]"); await pg.wait_for_timeout(300)
    await pg.click(".velo [data-a=barra]"); await pg.wait_for_timeout(500)
    arriba = await pg.evaluate("document.querySelector('.velo .dialogo .cerrar').getBoundingClientRect().top")
    comprobar(arriba >= 0, f"la × de una ventana larga se ve en pantalla ({arriba})")
    await pg.go_back(); await pg.wait_for_timeout(500)
    comprobar(not await pg.locator(".velo").count() and "#ppoc" in pg.url, "«atrás» cierra la ventana sin salir del apartado")
    await pg.evaluate("(async()=>{const A=await import('./js/app.js');A.elegirPestanas(['discursos','ppoc'])})()"); await pg.wait_for_timeout(400)
    pest = await pg.evaluate("[...document.querySelectorAll('#pestanas [data-pag]')].map(b=>b.dataset.pag)")
    comprobar(pest == ["inicio", "discursos", "ppoc", "mas"], f"se puede elegir la barra de abajo → {pest}")
    comprobar(await pg.evaluate("localStorage.getItem('asig.pestanas')===null && !!localStorage.getItem('asig.barra_movil')"), "y no toca la de la tableta")
    await pg.evaluate("localStorage.removeItem('asig.barra_movil')")
    comprobar(not err, "sin errores" + (f": {err[:2]}" if err else ""))
    await ctx.close()
    ctx, pg, err = await pagina(b, 1300)
    await pg.goto(WEB + "index.html#hojitas"); await pg.wait_for_timeout(900)
    comprobar(await pg.is_visible(".lateral [data-a=recordar]") and not await pg.is_visible(".lateral [data-a=hecho]"), "en el ordenador, Recordatorios a la vista y «Añadir programa» en «Más opciones»")
    await ctx.close()


# 1.0.172: en el móvil, la semana se elige en una sola lista y lo secundario va en líneas que se abren
async def poner_mes(pg, mes):
    movil = pg.locator(".nav-sem select")
    if await movil.count(): await movil.select_option(mes + "-0")
    else: await pg.locator("select.mes").select_option(mes)


async def abrir_mas(pg):
    x = pg.locator(".h-filtros:not([open]) > summary")
    if await x.count(): await x.click(); await pg.wait_for_timeout(200)


async def abrir_linea(pg, cual):
    """«Esta semana»: abre una de sus líneas; en el teléfono (1.0.186), la misma desde la agenda."""
    movil = pg.locator(f".ag-fila[data-a={ {'atencion': 'avisos'}.get(cual, cual) }]")
    if await pg.locator(".agenda").count(): await movil.click()
    else: await pg.click(f"[data-pl={cual}] summary")
    await pg.wait_for_timeout(300)


async def ver_semana(pg, mier, cual="entre"):
    """En el teléfono, abre la reunión de esa semana."""
    await pg.evaluate("async([m,c])=>{const M=await import('./js/reunion/semana-movil.js'),A=await import('./js/app.js');M.ponerReunion(m,c);A.refrescar()}", [mier, cual]); await pg.wait_for_timeout(300)

async def movil_y_tableta(b):
    print("Diseño propio del móvil y del iPad (1.0.166)")
    PAGS = ["inicio", "modo", "reunion", "finde", "discursos", "servicios", "hojitas", "ppoc", "territorios", "hermanos", "grupos", "horas", "eventos", "equilibrio", "coordinacion", "estadisticas", "mas", "mishoras"]
    for nom, ancho, alto in (("móvil pequeño", 360, 640), ("móvil tumbado", 844, 390), ("iPad mini de pie", 744, 1133), ("iPad de pie", 820, 1180), ("iPad tumbado", 1180, 820)):
        ctx, pg, err = await pagina(b, ancho)
        await pg.set_viewport_size({"width": ancho, "height": alto})
        movil, barra, mal = "móvil" in nom, "móvil" in nom or ancho <= 860, []   # 1.0.172: la tableta de pie, con la barra de abajo
        for p in PAGS:
            await pg.goto(WEB + "index.html#" + p); await pg.wait_for_timeout(250)
            r = await pg.evaluate("""()=>{const v=s=>{const e=document.querySelector(s);return !!e&&e.getClientRects().length>0};
              const n=document.querySelector('#nav .activa'),r=n&&n.getBoundingClientRect(),c=document.querySelector('#nav').getBoundingClientRect();
              return {sobra:document.documentElement.scrollWidth-innerWidth,abajo:v('#pestanas'),menu:v('#nav'),titulo:v('#cab-titulo')&&!!document.querySelector('#cab-titulo').textContent.trim(),pocas:document.querySelectorAll('#pestanas [data-pag]').length,
                activo:!n||(r.top>=c.top-1&&r.bottom<=c.bottom+1)}}""")
            if r["sobra"] > 0: mal.append(f"{p}: se sale {r['sobra']}px")
            if r["abajo"] != barra or r["menu"] == barra: mal.append(f"{p}: menú equivocado")
            if movil and r["pocas"] > 4: mal.append(f"{p}: demasiados botones abajo")
            if movil and not r["titulo"]: mal.append(f"{p}: sin nombre arriba")
            if not barra and not r["activo"]: mal.append(f"{p}: su botón no se ve en el menú")
        comprobar(not mal, f"{nom}: los {len(PAGS)} apartados caben, con su menú" + (f" → {mal}" if mal else ""))
        await pg.goto(WEB + "index.html#servicios"); await pg.wait_for_timeout(400)
        comprobar(await pg.locator("[data-a=abrir-opciones]:visible").count() == (ancho <= 1080), f"{nom}: un solo botón con todo lo que se puede hacer (o el lateral)")
        if not barra: comprobar(await pg.locator("#nav [data-pag=servicios] .nav-largo").is_visible(), f"{nom}: el menú, con sus nombres")
        if movil:
            comprobar(await pg.locator(".sm-semana:visible").count() == 1, f"{nom}: Servicios, los de una sola reunión")
            fecha = await pg.locator(".nav-sem b").inner_text()
            await pg.click(".pie-semanas button:last-child"); await pg.wait_for_timeout(300)
            comprobar(await pg.locator(".nav-sem b").inner_text() != fecha and await pg.locator(".sm-semana:visible").count() == 1, f"{nom}: y abajo se pasa a la siguiente")
            otra = await pg.locator(".nav-sem b").inner_text()
            await pg.click(".pest-reunion [data-p=hojitas]"); await pg.wait_for_timeout(300)
            comprobar("#hojitas" in pg.url and await pg.locator(".nav-sem b").inner_text() == otra, f"{nom}: Hojitas, de esa misma reunión")
            await pg.click("#cab-titulo [data-a=atras]"); await pg.wait_for_timeout(300)
            comprobar("#inicio" in pg.url and await pg.locator(".ag-carta[data-reunion]").count() >= 6 and await pg.locator(".ag-dias button").count() == 7, f"{nom}: la flecha vuelve a la agenda")
            await pg.goto(WEB + "index.html#estadisticas"); await pg.wait_for_timeout(400)
            antes = await pg.locator(".est-tabla .est-fila").count()
            await pg.click(".est-todos"); await pg.wait_for_timeout(200)
            comprobar(antes == 12 and await pg.locator(".est-tabla .est-fila").count() > 12, f"{nom}: Estadísticas, los primeros y «Ver los…»")
            # deslizar el programa pasa de semana (y desde el borde, no: es el gesto de «atrás»)
            await pg.goto(WEB + "index.html#reunion"); await pg.wait_for_timeout(400)
            await pg.locator(".nav-sem select").select_option(index=0); await pg.wait_for_timeout(300)
            desliza = """(x0)=>{const p=document.querySelector('.prog-semana'),ev=(n,x)=>{const t=new Touch({identifier:1,target:p,clientX:x,clientY:300});
              p.dispatchEvent(new TouchEvent(n,{bubbles:true,touches:n==='touchend'?[]:[t],changedTouches:[t]}))};ev('touchstart',x0);ev('touchend',x0-150)}"""
            cual = "document.querySelector('.nav-sem select').selectedIndex"
            await pg.evaluate(desliza, 250); await pg.wait_for_timeout(300)
            i = await pg.evaluate(cual)
            await pg.evaluate(desliza, ancho - 5); await pg.wait_for_timeout(300)
            comprobar(i == 1 and await pg.evaluate(cual) == 1, f"{nom}: se pasa de semana deslizando (semana {i + 1})")
        comprobar(not err, "sin errores" + (f": {err[:2]}" if err else ""))
        await ctx.close()
    # en el ordenador, el menú de siempre: un solo nombre en cada botón
    ctx, pg, err = await pagina(b, 1300)
    nombres = await pg.evaluate("[...document.querySelectorAll('#nav [data-pag]')].map(x=>[...x.querySelectorAll('.nav-largo,.nav-corto')].filter(y=>y.getClientRects().length).map(y=>y.className).join())")
    comprobar(nombres and all(x == "nav-largo" for x in nombres), f"ordenador: un solo nombre en cada botón del menú → {set(nombres)}")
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
    comprobar("Un territorio lleva más de 4 meses" in await pg.inner_text("#pagina .tb-aviso"), "avisa del que lleva mucho tiempo (no del de otra congregación)")
    await pg.click("[data-a=entregar]"); await pg.wait_for_timeout(400)
    nombre = await pg.evaluate("(async()=>{const S=await import('./js/store.js');return S.datos.hermanos.lista[1].nombre})()")
    await pg.fill(".velo [data-c=quien]", nombre); await pg.click(".velo .pie .btn.acento"); await pg.wait_for_timeout(500)
    n = await pg.evaluate("(async()=>{const S=await import('./js/store.js');return S.datos.territorios.registros.length})()")
    comprobar(n == 3, "entregar apunta la entrega")
    aviso = await pg.input_value(".velo .terr-aviso-grupo textarea")
    comprobar(aviso.startswith(nombre + "\n") and aviso.endswith("\nEntregado"), "al entregar sale el aviso para el grupo")
    comprobar("wa.me/?text=" in (await pg.get_attribute(".velo .terr-aviso-grupo [data-a=wa]", "href")), "el aviso abre WhatsApp para elegir el grupo")
    await pg.click(".velo .pie .btn.acento"); await pg.wait_for_timeout(300)
    await pg.fill(".terr-busca", "4"); await pg.wait_for_timeout(200)
    await pg.click(".terr-fila .btn"); await pg.wait_for_timeout(300)
    await pg.check(".velo input[value=renovado]"); await pg.click(".velo .pie .btn.acento"); await pg.wait_for_timeout(500)
    r = await pg.evaluate("(async()=>{const S=await import('./js/store.js');return S.datos.territorios.registros.filter(r=>r.numero===4).map(r=>!!r.completado)})()")
    comprobar(r == [True, False], "«Renovado» cierra y vuelve a apuntárselo")
    comprobar((await pg.input_value(".velo .terr-aviso-grupo textarea")).endswith("\nRenovado"), "aviso de renovado")
    await pg.click(".velo .pie .btn.acento"); await pg.wait_for_timeout(300)
    await pg.click(".terr-fila .btn"); await pg.wait_for_timeout(300); await pg.uncheck(".velo [data-c=grupo]"); await pg.click(".velo .pie .btn.acento"); await pg.wait_for_timeout(500)
    c = await pg.evaluate("(async()=>{const S=await import('./js/store.js');return S.datos.territorios.registros.filter(r=>r.numero===4).every(r=>r.completado)})()")
    comprobar(c, "«Devuelto» pone la fecha")
    comprobar(await pg.locator(".velo .terr-aviso-grupo").count() == 0, "sin la casilla no sale el aviso")
    await pg.evaluate("(async()=>{const S=await import('./js/store.js');S.datos.cfg.terr_aviso_grupo=true;S.guardar('cfg')})()")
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
    # cómo es: sin etiquetas libres; el tamaño se elige entre opciones fijas y ordena la lista
    comprobar(await pg.locator(".terr-etiq-nueva, .terr-etiq-filtro").count() == 0, "ya no hay etiquetas libres")
    await pg.locator(".terr-fila").nth(2).click(); await pg.wait_for_timeout(500)
    await pg.locator(".terr-como .como-fila").first.locator("button").nth(2).click(); await pg.wait_for_timeout(300)
    await pg.keyboard.press("Escape"); await pg.wait_for_timeout(400)
    await pg.select_option(".terr-orden", "grandes"); await pg.wait_for_timeout(300)
    primero = await pg.inner_text(".terr-fila .terr-num >> nth=0")
    tercero = await pg.evaluate("(async()=>{const S=await import('./js/store.js');return S.datos.territorios.lista.filter(x=>!x.oculto)[2].numero})()")
    comprobar(int(primero) == tercero, f"«Grandes primero» pone arriba el que es grande ({primero})")
    await pg.select_option(".terr-orden", ""); await pg.wait_for_timeout(200)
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
    # deshacer lo último (la tarjeta del mapa) y volver a dejarlo
    antes_ = await pg.evaluate("(async()=>{const S=await import('./js/store.js');const T=await import('./js/terr.js');return T.mapaDe(S.datos.territorios,5)})()")
    await pg.click(".barra [data-a=deshacer]"); await pg.wait_for_timeout(500)
    despues_ = await pg.evaluate("(async()=>{const S=await import('./js/store.js');const T=await import('./js/terr.js');return T.mapaDe(S.datos.territorios,5)})()")
    comprobar(antes_.startswith("territorio-5") and not despues_.startswith("territorio-5"), "«Deshacer» vuelve a como estaba")
    # 1.0.140: actualizar con el S-13 del Drive, revisando antes de guardar
    word = await pg.evaluate("""(async()=>{const S=await import('./js/store.js');const T=await import('./js/terr.js');const W=await import('./js/s13word.js');const L=await import('./js/logica.js');
      const D=S.datos.territorios, hoy=L.hoyIso(), anio=T.anioServicio(hoy), copia=JSON.parse(JSON.stringify(D));
      T.entregar(D,7,'Persona Corregida',L.masDias(hoy,-2)); T.entregar(D,8,'Persona Solo Atril',hoy); S.guardar('territorios');
      T.entregar(copia,7,'Persona Corregida',hoy); T.entregar(copia,9,'Persona del Drive',hoy);
      return [...W.generarS13Word(T.filasS13(copia,anio),anio,{fechaTxt:T.fechaS13})]})()""")
    regs = "(async()=>{const S=await import('./js/store.js');return S.datos.territorios.registros.map(r=>[r.numero,r.hermano,r.asignado].join('|')).sort()})()"
    r0 = await pg.evaluate(regs)
    await pg.click("[data-a=s13]"); await pg.wait_for_timeout(300)
    async with pg.expect_file_chooser() as fc: await pg.click(".velo [data-a=actualizar]")
    await (await fc.value).set_files(files=[{"name": "S-13.docx", "mimeType": "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "buffer": bytes(word)}])
    await pg.wait_for_selector(".s13-cambios")
    revisar = await pg.inner_text(".s13-cambios")
    comprobar("Persona del Drive" in revisar and "Corregido en el Drive" in revisar and "Persona Solo Atril" in revisar, "Actualizar el S-13: enseña lo nuevo, lo corregido y lo que solo está en Atril")
    comprobar(await pg.evaluate(regs) == r0, "y no guarda nada hasta que se acepta")
    await pg.click(".velo .pie .btn.acento"); await pg.wait_for_timeout(500)
    r1 = await pg.evaluate(regs)
    comprobar(len(r1) == len(r0) + 1 and sum("Persona Corregida" in x for x in r1) == 1 and any("Persona Solo Atril" in x for x in r1), "al guardar, lo corregido no sale dos veces y lo de Atril se queda")
    await pg.click(".barra [data-a=deshacer]"); await pg.wait_for_timeout(400)
    comprobar(await pg.evaluate(regs) == r0, "y se puede deshacer")
    # editar el S-13: una entrega nueva en una casilla vacía y luego borrarla
    await pg.click("[data-a=s13]"); await pg.wait_for_timeout(300)
    await pg.click(".velo .pie .btn >> nth=0"); await pg.wait_for_timeout(800)
    n0 = await pg.evaluate("(async()=>{const S=await import('./js/store.js');return S.datos.territorios.registros.length})()")
    casilla = pg.locator('.s13-tabla tr[data-n="6"] input[data-k=hermano]').first
    await casilla.fill("Persona Nueva"); await casilla.press("Tab"); await pg.wait_for_timeout(300)
    n1 = await pg.evaluate("(async()=>{const S=await import('./js/store.js');return S.datos.territorios.registros.filter(r=>r.hermano==='Persona Nueva').length})()")
    comprobar(n1 == 1, "Editar el S-13: escribir en una casilla vacía crea la entrega")
    await pg.keyboard.press("Escape"); await pg.wait_for_timeout(400)
    await pg.click(".barra [data-a=deshacer]"); await pg.wait_for_timeout(400)
    n2 = await pg.evaluate("(async()=>{const S=await import('./js/store.js');return S.datos.territorios.registros.length})()")
    comprobar(n2 == n0, "y «Deshacer» la quita")
    await pg.fill(".terr-busca", ""); await pg.click("[data-a=s13]"); await pg.wait_for_timeout(300)
    async with pg.expect_download() as dl: await pg.click(".velo .pie .btn >> nth=1")
    comprobar((await dl.value).suggested_filename.endswith(".docx"), "se descarga el S-13 en Word")
    await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
    await pg.click("[data-a=s13]"); await pg.wait_for_timeout(300); await pg.click(".velo .pie .btn.acento"); await pg.wait_for_timeout(3500)
    comprobar(await pg.locator(".vista-pdf canvas").count() >= 1, "sale el S-13 en PDF")
    comprobar(not err, "sin errores" + (f": {err[:2]}" if err else ""))
    await ctx.close()
    ctx, pg, err = await pagina(b, 390)
    await pg.goto(WEB + "index.html#territorios"); await pg.wait_for_timeout(800)
    comprobar(await pg.is_visible(".pantalla-inicio"), "móvil: pantalla de inicio de Territorios")
    async with pg.expect_file_chooser() as fc: await pg.click(".pantalla-inicio [data-a=csv]")
    await (await fc.value).set_files(files=[{"name": "territorios.csv", "mimeType": "text/csv",
      "buffer": "Nº;Zona;Notas\n1;Zona Inventada;\n2;Otra Zona;Portal 3\n3;Tercera;\n".encode("utf-8")}])
    await pg.wait_for_timeout(700)
    comprobar("3 territorios en el archivo" in await pg.inner_text(".velo"), "importar una lista en CSV: avisa de cuántos")
    await pg.click(".velo .pie .btn"); await pg.wait_for_timeout(400)
    comprobar(await pg.locator(".terr-fila").count() == 3, "importar una lista en CSV: salen los territorios")
    await pg.click("[data-a=deshacer]"); await pg.wait_for_timeout(500)
    comprobar(await pg.is_visible(".pantalla-inicio"), "importar una lista en CSV: se puede deshacer")
    await pg.goto(WEB + "index.html#mas"); await pg.wait_for_timeout(600)
    pest = await pg.evaluate("[...document.querySelectorAll('#pestanas [data-pag]')].map(b=>b.dataset.pag)")
    await pg.click("#pestanas [data-pag=mas]"); await pg.wait_for_timeout(300)
    comprobar(pest == ["inicio", "hermanos", "mas"] and await pg.locator(".ha-op[data-pag=territorios]").count() == 1, f"móvil: tres botones abajo y Territorios en «Más» → {pest}")
    comprobar(not err, "sin errores en el móvil" + (f": {err[:2]}" if err else ""))
    await ctx.close()


async def visita_e_inicio(b):
    print("Visita del superintendente e Inicio")
    ctx, pg, err = await pagina(b, 390)
    await pg.evaluate("""(async()=>{const S=await import('./js/store.js');const T=await import('./js/terr.js');const Sem=await import('./js/semanas.js');const L=await import('./js/logica.js');
      const D=T.vacio(); for(let n=1;n<=9;n++){const x=T.territorio(D,n); x.ultima='2026-0'+n+'-01'; const s=0.001*n; x.zona=[[39.47+n/100,-0.37],[39.47+n/100+s,-0.37],[39.47+n/100+s,-0.37+s],[39.47+n/100,-0.37+s]];}
      S.datos.territorios=D; Sem.anadirEvento('visita', L.masDias(L.hoyIso(), 10)); S.guardar(); S.guardarYa();})()""")
    await pg.goto(WEB + "index.html#inicio"); await pg.wait_for_timeout(900)
    comprobar(await pg.locator(".ag-carta[data-reunion]").count() >= 6, "la agenda: una tarjeta por reunión, en su día")
    comprobar("visita" in (await pg.locator(".ag-fila[data-paso=territorios]").first.inner_text()).lower(), "la agenda: pide apartar territorios para la visita")
    comprobar(await pg.locator("#pestanas .nav-n:not(.oculto)").count() > 0, "las pestañas avisan de que falta algo")
    await pg.evaluate("document.querySelector('.nav [data-pag=territorios]').click()"); await pg.wait_for_timeout(800)
    comprobar("territorios" in pg.url, "la pestaña lleva directo a la tarea")
    await pg.click(".banda-visita .btn"); await pg.wait_for_timeout(400)
    await pg.click(".velo .pie .btn.acento"); await pg.wait_for_timeout(600)
    r = await pg.evaluate("(async()=>{const S=await import('./js/store.js');return S.datos.territorios.registros.filter(r=>r.visita).map(r=>r.numero)})()")
    comprobar(len(r) == 2 and 1 in r, f"aparta dos, empezando por el que menos se hace ({r})")
    comprobar(await pg.locator(".tb-visita.tb-hecho").count() == 1 and "Apartados" in await pg.inner_text(".tb-visita"), "luego dice cuáles se apartaron")
    comprobar(not err, "sin errores" + (f": {err[:2]}" if err else ""))
    await ctx.close()


async def cuentas(b):
    if not mock_listo():
        print("Cuentas: SALTADO (arranca antes: bash pruebas/nube/preparar.sh)")
        return
    print("Cuentas (correo y contraseña; el responsable acepta por correo)")
    errores = []
    nube = "(async()=>{const N=await import('./js/nube.js');%s})()"
    sin_tuto = "(async()=>{const S=await import('./js/store.js');S.datos.cfg.tutorial_visto='9.9.9';S.guardar('cfg');S.guardarYa()})()"
    hermanos = "(async()=>{const S=await import('./js/store.js');return S.datos.hermanos.lista.length})()"
    # A crea la congregación con su cuenta
    ctxa, A, ea = await pagina(b, datos=True, espacio=False, perfil="todo", mock=True); errores += ea
    correo_a = correo_nuevo("a")
    codigo = await A.evaluate(nube % f"return await N.crearCuentaYCongregacion({{correo:'{correo_a}',contrasena:'clave-de-a-1',congregacion:'Ejemplo',yo:'Persona A',acceso:'prueba-acceso'}})")
    comprobar(len(codigo.replace("-", "")) == 20, "crear cuenta y congregación da el código")
    await A.evaluate(sin_tuto); await A.reload(); await A.wait_for_timeout(2000)
    # B crea su cuenta SIN código: queda esperando a que le acepten
    ctxb, B, eb = await pagina(b, datos=False, espacio=False, mock=True); errores += eb
    await B.evaluate(sin_tuto)
    correo_b = await crear_cuenta(B, "", "Persona B", clave="clave-de-b-1"); await B.wait_for_timeout(2500)
    comprobar(await B.is_visible(".acceso-espera") and correo_b in await B.inner_text(".acceso-espera"), "sin código: espera a que le acepten (y ve su correo)")
    await B.click(".acceso-espera button[type=submit]"); await B.wait_for_timeout(1500)
    comprobar("Todavía no" in await B.inner_text(".error-acceso"), "si aún no le han aceptado, lo dice")
    # A le acepta por su correo, solo para los servicios
    await A.goto(A.url.split("#")[0] + "#enlinea"); await A.wait_for_timeout(1500)
    await A.fill(".aceptar [data-c=correo]", correo_b)
    comprobar(await A.locator(".aceptar [data-t]:checked").count() == 0, "1.0.171: al aceptar por correo no sale nada marcado")
    for k in ["servicios", "discursos", "ppoc", "horas"]:
        await A.check(f".aceptar [data-t={k}]")
    await A.click(".aceptar [data-a=aceptar]"); await A.wait_for_timeout(2500)
    comprobar("ya está dentro" in await A.inner_text("#toasts, .toasts, body"), "el responsable le acepta por su correo")
    await B.click(".acceso-espera button[type=submit]"); await B.wait_for_timeout(4000)
    comprobar(not await B.is_visible(".acceso"), "y entra sin escribir ningún código")
    await B.evaluate(nube % "await N.ahora()"); await B.wait_for_timeout(2000)
    n = await B.evaluate(hermanos)
    comprobar(n == 50, f"y le llegan los datos de la congregación ({n})")
    nav = await B.evaluate("[...document.querySelectorAll('#nav [data-pag]')].map(b=>b.dataset.pag)")
    comprobar("servicios" in nav and "hojitas" not in nav and "territorios" not in nav, f"con lo que el responsable marcó ({nav})")
    nombres = await A.evaluate(nube % "await N.ahora();return N.info().miembros.map(m=>m.nombre)")
    comprobar("Persona B" in nombres, f"y el responsable le ve con su nombre ({nombres})")
    # quién es entre los hermanos: Inicio se lo pregunta y luego le dice lo que le toca
    await B.goto(B.url.split("#")[0] + "#inicio"); await B.wait_for_timeout(1200)
    comprobar(not await B.is_visible("[data-pl=yo]"), "1.0.87: Inicio ya no saca el recuadro «¿Quién eres?»")
    soy = await B.evaluate("(async()=>{const Y=await import('./js/yo.js');const S=await import('./js/store.js');const h=S.datos.hermanos.lista.find(h=>Y.loQueMeToca(h.nombre).length>=2);return h&&h.nombre})()")
    await B.click("#perfil-btn"); await B.wait_for_timeout(300)
    await B.locator(".perfil-menu .pm-op", has_text="Elegir mi nombre").click(); await B.wait_for_timeout(300)
    await B.fill(".velo [data-c=buscar]", soy); await B.wait_for_timeout(300)
    await B.locator(".velo .soy-op", has_text=soy).first.click(); await B.wait_for_timeout(2500)
    filas = await B.locator(".ini-yo-fila").count()
    comprobar(filas >= 2, f"y luego le dice lo que le toca ({soy}: {filas})")
    nombres = await A.evaluate(nube % "await N.ahora();return N.info().miembros.map(m=>m.nombre)")
    comprobar(soy in nombres, "y en la congregación sale con el nombre del hermano")
    await ctxb.close()
    # una cuenta sin nombre (de antes): al entrar se le pregunta una vez
    correo_n = correo_nuevo("n")
    ctxn, Nn, en_ = await pagina(b, datos=False, espacio=False, mock=True); errores += en_
    await Nn.evaluate(nube % f"await N.crearCuenta({{correo:'{correo_n}',contrasena:'clave-de-n-1',yo:''}})")
    await ctxn.close()
    ctxn, Nn, en_ = await pagina(b, datos=False, espacio=False, mock=True); errores += en_
    await Nn.evaluate(sin_tuto)
    await a_iniciar_sesion(Nn); await Nn.fill("[data-c=correo]", correo_n); await Nn.fill("[data-c=clave]", "clave-de-n-1"); await Nn.click("button[type=submit]"); await Nn.wait_for_timeout(2500)
    comprobar("llamas" in await Nn.inner_text(".acceso"), "si su cuenta no tiene nombre, se lo pregunta al entrar")
    await Nn.fill("[data-c=yo]", "Nombre"); await Nn.click("button[type=submit]"); await Nn.wait_for_timeout(500)
    comprobar("apellidos" in await Nn.inner_text(".error-acceso"), "y pide nombre y apellidos")
    await Nn.fill("[data-c=yo]", "Nombre Apellido"); await Nn.click("button[type=submit]"); await Nn.wait_for_timeout(2500)
    comprobar(await Nn.is_visible(".acceso-espera"), "y luego sigue (espera a que le acepten)")
    await ctxn.close()
    # al revés: primero le acepta y luego crea la cuenta (con su nombre como en la lista: ya sabe quién es)
    correo_h = correo_nuevo("h")
    await A.fill(".aceptar [data-c=correo]", correo_h); await A.check(".aceptar [data-t=reunion]"); await A.click(".aceptar [data-a=aceptar]"); await A.wait_for_timeout(2000)
    comprobar(correo_h in await A.inner_text(".invitados"), "aceptado antes de tener cuenta: sale en la lista")
    ctxh, H, eh = await pagina(b, datos=False, espacio=False, mock=True); errores += eh
    await H.evaluate(sin_tuto)
    nombre_h = await A.evaluate("(async()=>{const S=await import('./js/store.js');const h=S.datos.hermanos.lista.find(h=>h.nombre.split(' ').length==2);return h.nombre})()")
    escrito_h = nombre_h.lower().replace("á","a").replace("é","e").replace("í","i").replace("ó","o").replace("ú","u")
    await crear_cuenta(H, "", escrito_h, correo=correo_h); await H.wait_for_timeout(2500)
    await A.evaluate(nube % "await N.entregarPendientes()"); await A.wait_for_timeout(1000)
    await H.click(".acceso-espera button[type=submit]"); await H.wait_for_timeout(4000)
    comprobar(not await H.is_visible(".acceso"), "y al crear la cuenta entra")
    await H.evaluate(nube % "await N.ahora()"); await H.goto(H.url.split("#")[0] + "#inicio"); await H.wait_for_timeout(1500)
    comprobar(await H.is_visible("[data-pl=yo]"), f"con su nombre y apellidos ya sabe qué hermano es ({escrito_h})")
    comprobar(correo_h not in await A.inner_text(".invitados"), "y ya no sale como pendiente")
    await ctxh.close()
    correo_x = correo_nuevo("x")
    await A.fill(".aceptar [data-c=correo]", correo_x); await A.check(".aceptar [data-t=reunion]"); await A.click(".aceptar [data-a=aceptar]"); await A.wait_for_timeout(1500)
    await A.click(".invitados [data-a=quitar]"); await A.wait_for_timeout(1500)
    comprobar(correo_x not in await A.inner_text(".aceptar"), "se puede quitar a un aceptado que aún no entró")
    # B en otro dispositivo: solo correo y contraseña
    ctxc, C, ec = await pagina(b, datos=False, espacio=False, mock=True); errores += ec
    await C.evaluate(sin_tuto)
    await a_iniciar_sesion(C); await C.fill("[data-c=correo]", correo_b); await C.fill("[data-c=clave]", "mala-clave"); await C.click("button[type=submit]"); await C.wait_for_timeout(1500)
    comprobar("no son correctos" in await C.inner_text(".error-acceso"), "contraseña mal: avisa")
    await C.fill("[data-c=clave]", "clave-de-b-1"); await C.click("button[type=submit]"); await C.wait_for_timeout(4000)
    comprobar(not await C.is_visible(".acceso"), "con correo y contraseña entra en otro dispositivo")
    await C.evaluate(nube % "await N.ahora()"); await C.goto(C.url.split("#")[0] + "#inicio"); await C.wait_for_timeout(1500)
    comprobar(await C.locator(".ini-yo-fila").count() >= 2 and soy == await C.get_attribute("#perfil-btn", "title"), "y allí ya sabe quién es y lo que le toca")
    # su perfil arriba a la derecha: su nombre, su correo, cambiar de cuenta y cerrar sesión
    await C.click("#perfil-btn"); await C.wait_for_timeout(400)
    menu = await C.inner_text(".perfil-menu")
    comprobar(soy in menu and correo_b in menu and "Cerrar sesión" in menu and "Cambiar de cuenta" in menu, "el perfil de arriba dice quién es y deja cerrar sesión")
    await C.keyboard.press("Escape"); await C.wait_for_timeout(200)
    # cerrar sesión: vuelve a la pantalla de entrar
    await C.goto(C.url.split("#")[0] + "#enlinea"); await C.wait_for_timeout(1500)
    await C.click("#perfil-btn"); await C.click(".perfil-menu .pm-op.peligro"); await C.wait_for_timeout(300)
    await C.check(".velo [data-c=borrar]"); await C.click(".velo .pie .acento"); await C.wait_for_timeout(3000)
    comprobar(await C.is_visible(".entrada.portada"), "al cerrar sesión vuelve a la portada")
    n = await C.evaluate(hermanos)
    comprobar(n == 0, f"y si se pide, quita los datos del dispositivo ({n})")
    await ctxc.close()
    # B con la app abierta; el responsable cambia el código: a B le llega solo
    ctxd, D, ed = await pagina(b, datos=False, espacio=False, mock=True); errores += ed
    await D.evaluate(sin_tuto)
    await a_iniciar_sesion(D); await D.fill("[data-c=correo]", correo_b); await D.fill("[data-c=clave]", "clave-de-b-1"); await D.click("button[type=submit]"); await D.wait_for_timeout(3500)
    nuevo = await A.evaluate(nube % "await N.ahora();return await N.cambiarCodigo({})"); await A.wait_for_timeout(1500)
    await D.evaluate(nube % "await N.ahora()"); await D.wait_for_timeout(2500)
    est = await D.evaluate(nube % "return [N.codigoCambiado(), N.info().estado, N.info().conf.codigo]")
    comprobar(not est[0] and est[2] == nuevo, f"si cambia el código, a quien tiene cuenta le llega solo ({est[:2]})")
    await ctxd.close()
    ctxe, E, ee = await pagina(b, datos=False, espacio=False, mock=True); errores += ee
    await E.evaluate(sin_tuto)
    await a_iniciar_sesion(E); await E.fill("[data-c=correo]", correo_b); await E.fill("[data-c=clave]", "clave-de-b-1"); await E.click("button[type=submit]"); await E.wait_for_timeout(3500)
    comprobar(not await E.is_visible(".acceso"), "y en otro dispositivo entra sin pedir el código nuevo")
    await ctxe.close()
    # quien ya estaba dentro sin cuenta: crea su cuenta desde En línea y conserva todo
    ctxf, F, ef = await pagina(b, datos=False, espacio=False, mock=True); errores += ef
    await F.evaluate(sin_tuto)
    await F.evaluate(nube % f"await N.unirse({{codigo:'{nuevo}',yo:'Persona Efe'}})")
    await A.evaluate(nube % "await N.ahora();const m=N.info().miembros.find(x=>x.perfil==='pendiente');await N.ponerPermisos(m.usuario,'reunion',false)")
    await F.reload(); await F.wait_for_timeout(2000); await F.goto(F.url.split("#")[0] + "#enlinea"); await F.wait_for_timeout(1500)
    correo_f = correo_nuevo("f")
    await F.fill(".cuenta [data-c=correo]", correo_f); await F.fill(".cuenta [data-c=clave]", "clave-de-f-1"); await aceptar(F); await F.click(".cuenta [data-a=crear]"); await F.wait_for_timeout(3000)
    comprobar(await F.evaluate(nube % "return N.conCuenta()") and not await F.is_visible(".cuenta [data-a=crear]"), "desde En línea se crea la cuenta sin salir")
    id_f = await F.evaluate(nube % "return N.info().yoId")
    await ctxf.close()
    ctxg, G, eg = await pagina(b, datos=False, espacio=False, mock=True); errores += eg
    await G.evaluate(sin_tuto)
    await a_iniciar_sesion(G); await G.fill("[data-c=correo]", correo_f); await G.fill("[data-c=clave]", "clave-de-f-1"); await G.click("button[type=submit]"); await G.wait_for_timeout(3500)
    comprobar(not await G.is_visible(".acceso"), "y con esa cuenta entra en otro dispositivo")
    mismo = await G.evaluate(nube % "await N.ahora();return N.info().yoId")
    comprobar(mismo == id_f, "siendo la misma persona (mismos permisos)")
    await ctxg.close()
    # A (responsable) entra en otro dispositivo tras cambiar el código: también sin escribirlo
    ctxi, I, ei = await pagina(b, datos=False, espacio=False, mock=True); errores += ei
    await I.evaluate(sin_tuto)
    await a_iniciar_sesion(I); await I.fill("[data-c=correo]", correo_a); await I.fill("[data-c=clave]", "clave-de-a-1"); await I.click("button[type=submit]"); await I.wait_for_timeout(3500)
    comprobar(not await I.is_visible(".acceso"), "el responsable también entra en otro dispositivo")
    await ctxi.close()
    comprobar(not errores, "sin errores" + (f": {errores[:2]}" if errores else ""))
    await ctxa.close()


async def plano(b):
    print("Plano de la congregación (KML) y descargar los mapas")
    ctx, pg, err = await pagina(b)
    await pg.evaluate("""async()=>{const S=await import('./js/store.js');const T=await import('./js/terr.js');const M=await import('./js/mapas.js');
      const D=T.vacio(); for(let n=1;n<=6;n++) T.territorio(D,n).ultima='2026-0'+n+'-01';
      T.territorio(D,2).nombre='Calle Mayor';
      T.entregar(D,1,S.datos.hermanos.lista[0].nombre,'2026-11-20'); T.entregar(D,2,S.datos.hermanos.lista[1].nombre,'2026-01-10');
      const c=document.createElement('canvas'); c.width=900; c.height=500; const x=c.getContext('2d'); x.fillStyle='#fff'; x.fillRect(0,0,900,500);
      const blob=await new Promise(ok=>c.toBlob(ok,'image/png')); await M.guardar('1,2,3-1.png',blob); D.mapas['1,2,3-1.png']=[1,2,3];
      S.datos.territorios=D; S.guardar('territorios'); S.guardarYa();}""")
    await pg.goto(WEB + "index.html#territorios/plano"); await pg.wait_for_timeout(900)
    comprobar(await pg.locator(".pantalla-inicio").count() == 1, "sin zonas, el plano explica cómo añadir el archivo de Google Earth")
    # un archivo con solo el límite (lo que le pasó a Félix): lo dice claro y lo guarda como límite
    solo = "<kml><Placemark><name>LA TORRE</name><Polygon><outerBoundaryIs><LinearRing><coordinates>-0.41,39.46 -0.37,39.46 -0.37,39.48 -0.41,39.48 -0.41,39.46</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark></kml>"
    async with pg.expect_file_chooser() as fc:
        await pg.click(".pantalla-inicio [data-a=preparar]")
    await (await fc.value).set_files(files=[{"name": "LA TORRE.kml", "mimeType": "application/vnd.google-earth.kml+xml", "buffer": solo.encode()}])
    await pg.wait_for_timeout(700)
    texto = await pg.inner_text(".velo")
    comprobar("ya se ve el territorio de la congregación" in texto, "el KMZ con solo el contorno (como en Hourglass) ya vale")
    await pg.click(".velo .pie .btn.acento"); await pg.wait_for_timeout(1200)
    comprobar(await pg.locator(".plano-mapa .leaflet-interactive, .plano-mapa path").count() >= 1 and await pg.locator(".plano-nota").count() == 1, "sale el plano con el territorio de la congregación y explica lo de las zonas")
    comprobar(await pg.locator("[data-a=imprimir]").count() == 1, "ya se puede imprimir")
    # un KMZ (zip con doc.kml) con 5 territorios en forma de L, uno que no está y el límite
    kml = "<?xml version='1.0'?><kml xmlns='http://www.opengis.net/kml/2.2'><Document>"
    for n in range(1, 6):
        x0, y0 = -0.40 + n * 0.004, 39.47
        pts = [(x0, y0), (x0 + 0.003, y0), (x0 + 0.003, y0 + 0.001), (x0 + 0.001, y0 + 0.001), (x0 + 0.001, y0 + 0.004), (x0, y0 + 0.004), (x0, y0)]
        kml += f"<Placemark><name>Territorio {n}</name><Polygon><outerBoundaryIs><LinearRing><coordinates>{' '.join(f'{a},{c},0' for a, c in pts)}</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark>"
    kml += "<Placemark><name>99</name><Polygon><outerBoundaryIs><LinearRing><coordinates>-0.5,39.4 -0.49,39.4 -0.49,39.41</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark>"
    kml += "<Placemark><name>Límite La Torre</name><Polygon><outerBoundaryIs><LinearRing><coordinates>-0.41,39.46 -0.37,39.46 -0.37,39.48 -0.41,39.48 -0.41,39.46</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark></Document></kml>"
    import io, zipfile
    buf = io.BytesIO(); zf = zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED); zf.writestr("doc.kml", kml); zf.close()
    async with pg.expect_file_chooser() as fc:
        await pg.click("[data-a=kml]")
    await (await fc.value).set_files(files=[{"name": "territorios.kmz", "mimeType": "application/vnd.google-earth.kmz", "buffer": buf.getvalue()}])
    await pg.wait_for_timeout(700)
    texto = await pg.inner_text(".velo")
    comprobar("5 territorios puestos" in texto and "límite" in texto and "99" in texto, "lee el KMZ: 5 territorios, el límite y avisa del 99 que no está")
    await pg.click(".velo .pie .btn.acento"); await pg.wait_for_timeout(1200)
    comprobar(await pg.locator(".plano-num").count() == 5, "salen los 5 números en el plano")
    comprobar(await pg.locator(".plano-num-fuera").count() == 1 and await pg.locator(".plano-num-tarde").count() == 1, "colores: uno entregado y otro que lleva mucho")
    comprobar("06" in await pg.inner_text("#pagina"), "dice cuál no tiene zona (el 06)")
    # el número cae dentro de la L (no en el hueco de la esquina)
    dentro = await pg.evaluate("""async()=>{const S=await import('./js/store.js');const T=await import('./js/terr.js');
      return S.datos.territorios.lista.filter(x=>x.zona).every(x=>T.dentroDe(T.puntoEtiqueta(x.zona),x.zona))}""")
    comprobar(dentro, "el número de cada territorio queda dentro de su zona")
    await pg.locator(".plano-num span").first.click(); await pg.wait_for_timeout(600)
    comprobar(await pg.locator(".velo .terr-ficha").count() == 1, "tocar un número abre su ficha")
    await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
    # campaña: empezar, marcar uno hecho y ver cómo va
    await pg.click("[data-a=campana]"); await pg.wait_for_timeout(400)
    await pg.click(".velo .pie .btn.acento"); await pg.wait_for_timeout(1200)
    comprobar("0 de 6 territorios hechos" in await pg.inner_text(".plano-campana"), "campaña empezada: 0 de 6")
    await pg.locator(".plano-num span").first.click(); await pg.wait_for_timeout(500)
    await pg.click(".velo .pie .btn.acento"); await pg.wait_for_timeout(1200)
    comprobar("1 de 6 territorios hechos (17 %)" in await pg.inner_text(".plano-campana"), "tocar «Hecho» lo cuenta en la campaña")
    comprobar(await pg.locator(".plano-num-hecho").count() == 1 and await pg.locator(".plano-num-pendiente").count() == 4, "en el plano, azul el hecho y los demás pendientes")
    await pg.click("[data-m=estado]"); await pg.wait_for_timeout(1200)
    comprobar(await pg.locator(".plano-num-fuera").count() == 1, "«Cómo están» vuelve a los colores de siempre")
    await pg.click("[data-m=campana]"); await pg.wait_for_timeout(1200)
    await pg.click("[data-a=imprimir]"); await pg.wait_for_selector(".velo img", timeout=20000)
    comprobar(await pg.locator(".velo img").count() == 1, "«Imprimir» prepara la imagen del plano")
    await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
    # descargar todas las imágenes: una carpeta con cada territorio en orden
    await pg.goto(WEB + "index.html#territorios"); await pg.wait_for_timeout(700)
    await pg.click(".lateral [data-a=mapas]"); await pg.wait_for_timeout(500)
    async with pg.expect_download() as dl:
        await pg.click(".velo [data-a=bajar]")
    ruta = await (await dl.value).path()
    nombres = zipfile.ZipFile(ruta).namelist()
    comprobar(await pg.locator(".tb-campana").count() == 1, "en la lista se ve cómo va la campaña")
    comprobar([x.split("/", 1)[1] for x in nombres] == ["Territorio 01.png", "Territorio 02 - Calle Mayor.png", "Territorio 03.png"] and len({x.split("/")[0] for x in nombres}) == 1, f"descargar todas: carpeta con las imágenes en orden ({nombres})")
    await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
    await pg.goto(WEB + "index.html#territorios/plano"); await pg.wait_for_timeout(1200)
    await pg.click("[data-a=campana]"); await pg.wait_for_timeout(400)
    await pg.click(".opcion[data-v=terminar]"); await pg.wait_for_timeout(400)
    await pg.click(".velo .pie .btn.acento"); await pg.wait_for_timeout(1200)
    texto = await pg.inner_text(".velo")
    comprobar("1 de 6 territorios hechos" in texto and "Sin hacer: 02, 03, 04, 05, 06" in texto, "al terminar, sale el resumen con lo que faltó")
    await pg.click(".velo .pie .btn.acento"); await pg.wait_for_timeout(500)
    comprobar(await pg.locator(".plano-campana").count() == 0, "terminada, el plano vuelve a lo de siempre")
    # 1.0.72: los que no tienen zona salen por el QR de su mapa (y no hay satélite)
    await pg.evaluate("""async()=>{const S=await import('./js/store.js');const T=await import('./js/terr.js');const M=await import('./js/mapas.js');
      if(!window.qrcode) await new Promise(ok=>{const s=document.createElement('script');s.src='vendor/qrcode.js';s.onload=ok;document.head.appendChild(s)});
      const D=S.datos.territorios; D.lista.forEach(x=>{delete x.zona;delete x.punto}); D.mapas={};
      for (const n of [1,2]) {
        const c=document.createElement('canvas'); c.width=735; c.height=1160; const g=c.getContext('2d'); g.fillStyle='#e9e5dc'; g.fillRect(0,0,735,1160);
        const q=qrcode(0,'M'); q.addData(T.enlaceMaps([39.47+n*0.002,-0.39])); q.make(); const m=q.getModuleCount(), k=4;
        g.fillStyle='#fff'; g.fillRect(62,996-m*k-8,m*k+16,m*k+16); g.fillStyle='#000';
        for(let r=0;r<m;r++)for(let cc=0;cc<m;cc++) if(q.isDark(r,cc)) g.fillRect(70+cc*k,996-m*k+r*k,k,k);
        if(n===1){ g.beginPath(); [[200,200],[520,200],[520,420],[360,420],[360,700],[200,700]].forEach(([a,c],i)=>i?g.lineTo(a,c):g.moveTo(a,c)); g.closePath();
          g.fillStyle='rgba(229,94,86,0.52)'; g.fill(); g.lineWidth=2.5; g.strokeStyle='rgba(200,60,55,0.9)'; g.stroke(); }
        const b=await new Promise(ok=>c.toBlob(ok,'image/png')); await M.guardar('t'+n+'.png',b); D.mapas['t'+n+'.png']=[n];
      }
      S.guardar('territorios');}""")
    await pg.goto(WEB + "index.html#territorios/plano"); await pg.reload(); await pg.wait_for_timeout(5000)
    puntos = await pg.evaluate("(async()=>{const S=await import('./js/store.js');return S.datos.territorios.lista.filter(x=>x.punto).map(x=>[x.numero,x.punto])})()")
    comprobar(len(puntos) == 2 and abs(puntos[0][1][0] - 39.472) < 1e-5, f"lee el QR de cada mapa y guarda dónde está ({puntos})")
    comprobar(await pg.locator(".plano-pin").count() == 2, "los territorios sin zona salen como un círculo con su número")
    comprobar(await pg.locator(".plano-pin-fuera, .plano-pin-tarde").count() == 2, "con el color de si están asignados")
    # 1.0.73: se puede elegir el fondo (Calles o Satélite) y se recuerda
    comprobar(await pg.locator(".plano-fondo [data-fondo]").count() == 2 and await pg.locator(".plano-fondo [data-fondo=calles].activa").count() == 1, "el plano empieza en Calles y deja elegir Satélite")
    await pg.click(".plano-fondo [data-fondo=sat]"); await pg.wait_for_timeout(300)
    fondo = await pg.evaluate("(async()=>{const S=await import('./js/store.js');return S.datos.cfg.plano_fondo})()")
    comprobar(fondo == "sat" and await pg.locator(".plano-mapa.con-satelite").count() == 1, "«Satélite» cambia el fondo y se recuerda")
    await pg.click(".plano-fondo [data-fondo=calles]"); await pg.wait_for_timeout(300)
    # 1.0.73: la zona sale del dibujo de su mapa: se encaja en el plano y se guarda con su forma
    comprobar(await pg.locator("[data-a=zonas]").count() == 1, "propone sacar las zonas de los que salen como un círculo")
    await pg.click("[data-a=zonas]"); await pg.wait_for_selector(".zi-capa polygon.si", timeout=10000); await pg.wait_for_timeout(500)
    comprobar(await pg.locator(".zi-capa polygon").count() == 1, "encuentra el contorno rojo en el mapa del 01")
    await pg.click(".velo .pie .btn.acento"); await pg.wait_for_timeout(2500)
    zona = await pg.evaluate("""async()=>{const S=await import('./js/store.js');const T=await import('./js/terr.js');const x=T.territorio(S.datos.territorios,1);
      return x.zona ? {n:x.zona.length, c:T.centroDe(x.zona), p:x.punto, dentro:T.dentroDe(T.puntoEtiqueta(x.zona),x.zona)} : null}""")
    comprobar(zona and 5 <= zona["n"] <= 12 and zona["dentro"], f"guarda la zona con su forma de L ({zona})")
    comprobar(zona and abs(zona["c"][0] - zona["p"][0]) < 0.002 and abs(zona["c"][1] - zona["p"][1]) < 0.002, "y la pone en el sitio de su QR")
    await pg.wait_for_timeout(800)
    comprobar(await pg.locator(".plano-num").count() == 2 and await pg.locator(".plano-pin").count() == 1, "en el plano, el 01 ya se ve entero (con su forma) y el 02 sigue como círculo")
    comprobar("No sé dónde están" in await pg.inner_text("#pagina"), "dice cuáles no sabe dónde están")
    comprobar(not err, f"sin errores ({err})")
    await ctx.close()


async def plantillas(b):
    print("Plantillas propias (1.0.69)")
    ctx, P, _ = await pagina(b, ancho=1400)
    await P.set_viewport_size({"width": 1400, "height": 900})
    errores = []
    P.on("pageerror", lambda e: errores.append(str(e)))
    await P.evaluate("(async()=>{const S=await import('./js/store.js');S.datos.cfg.tutorial_visto='9.9.9';S.datos.servicios={};S.guardar('cfg');S.guardar('servicios');S.guardarYa()})()")
    await P.goto(WEB + "#servicios"); await P.reload(); await P.wait_for_timeout(800)
    comprobar(await P.locator(".aviso-plantilla").count() == 1, "congregación nueva: pregunta qué plantilla usa")
    await P.click(".aviso-plantilla [data-a=otra]"); await P.wait_for_timeout(300)
    await P.click(".velo .opcion[data-v=nueva]"); await P.wait_for_timeout(700)
    comprobar(await P.locator(".pl-hoja .pl-el.dato").count() > 10, "«Hacer una nueva» empieza con una sencilla")
    comprobar(await P.locator(".pl-hoja .pl-el.copia").count() > 50, "y se ven las demás filas en gris")
    # quitar un dato y volver a ponerlo tocando la hoja
    await P.locator(".pl-dato", has_text="Plataforma").click(); await P.wait_for_timeout(200)
    await P.click(".pl-sel [data-s=quitar]"); await P.wait_for_timeout(200)
    comprobar(not await P.locator(".pl-dato.puesto", has_text="Plataforma").count(), "se puede quitar un dato")
    await P.locator(".pl-dato", has_text="Plataforma").click()
    caja = await P.locator(".pl-hoja").bounding_box()
    await P.mouse.click(caja["x"] + caja["width"] * 0.8, caja["y"] + caja["height"] * 0.15); await P.wait_for_timeout(200)
    comprobar(await P.locator(".pl-dato.puesto", has_text="Plataforma").count() == 1, "y ponerlo otra vez tocando en la hoja")
    await P.click(".velo .pie .btn.acento"); await P.wait_for_timeout(400)
    if await P.locator(".velo .pie .btn.acento").count():
        await P.locator(".velo .pie .btn.acento").last.click(); await P.wait_for_timeout(400)
    comprobar(not await P.locator(".aviso-plantilla").count(), "ya no pregunta")
    pags = await P.evaluate("""async()=>{const P=await import('./js/plantillas.js');const SV=await import('./js/servicios.js');const PDF=await import('./js/pdfs.js');
      if(!P.propia('servicios'))return -1;const bytes=await SV.pdfServicios();const lib=await PDF.pdflib();return (await lib.PDFDocument.load(bytes)).getPageCount()}""")
    comprobar(pags >= 1, f"el PDF de los servicios sale con la plantilla nueva ({pags} hojas)")
    # subir la suya (una foto) para las hojitas: 4 por hoja, y la hojita sola para WhatsApp
    import base64, struct, zlib
    def png(w, h):
        fila = b"\x00" + b"\xff" * (w * 3)
        datos = zlib.compress(fila * h)
        c = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
        return b"\x89PNG\r\n\x1a\n" + c(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + c(b"IDAT", datos) + c(b"IEND", b"")
    ruta = os.path.join(tempfile.gettempdir(), "atril-hoja-prueba.png")
    open(ruta, "wb").write(png(620, 877))
    await P.goto(WEB + "#hojitas"); await P.wait_for_timeout(700)
    await P.evaluate("()=>import('./js/editor-plantilla.js').then(E=>{E.elegirPlantilla('hojitas')})"); await P.wait_for_timeout(300)
    async with P.expect_file_chooser() as fc:
        await P.click(".velo .opcion[data-v=subir]")
    await (await fc.value).set_files(ruta)
    await P.wait_for_selector(".pl-hoja img", timeout=8000)
    caja = await P.locator(".pl-hoja").bounding_box()
    for i, nom in enumerate(["Nombre", "Fecha", "Intervención"]):
        await P.locator(".pl-dato", has_text=nom).first.click()
        await P.mouse.click(caja["x"] + caja["width"] * 0.1, caja["y"] + caja["height"] * (0.08 + i * 0.06))
    await P.fill("[data-r=filas]", "2"); await P.dispatch_event("[data-r=filas]", "input")
    await P.fill("[data-r=cols]", "2"); await P.dispatch_event("[data-r=cols]", "input")
    await P.wait_for_timeout(200)
    comprobar(await P.locator(".pl-hoja .pl-el.copia").count() == 9, "2 filas y 2 columnas: las otras 3 hojitas salen solas")
    await P.click(".velo .pie .btn.acento"); await P.wait_for_timeout(400)
    if await P.locator(".velo .pie .btn.acento").count():
        await P.locator(".velo .pie .btn.acento").last.click(); await P.wait_for_timeout(400)
    r = await P.evaluate("""async()=>{const P=await import('./js/plantillas.js');const p=P.propia('hojitas');if(!p)return null;
      const bytes=await P.generar('hojitas',P.datosEjemplo('hojitas',p),p);const c=await P.recorteBloque(bytes,p);return {fondo:!!p.fondo,n:P.porHoja(p),w:c.width,h:c.height}}""")
    comprobar(r and r["fondo"] and r["n"] == 4, f"se guarda su hoja con 4 hojitas ({r})")
    comprobar(r and 0 < r["w"] < 1000, "y la hojita sola se recorta para mandarla")
    await P.goto(WEB + "#mas"); await P.wait_for_timeout(500)
    await P.click(".opcion[data-op=pdf]"); await P.wait_for_timeout(300)
    txt = await P.inner_text(".velo .pl-lista")
    comprobar("La vuestra" in txt, "«Más › Plantillas» dice cuál usa cada uno")
    comprobar(not errores, "sin errores" + (f": {errores[:2]}" if errores else ""))
    await ctx.close()


async def semana(b):
    print("Esta semana: «Alguien no puede», «Necesita atención» y buscador (1.0.76)")
    for ancho in (1300, 390):
        ctx, pg, err = await pagina(b, ancho)
        # 1.0.148: repetir solo se avisa si otro podía hacerla: preside siempre el mismo, con más ancianos libres
        await pg.evaluate("""async()=>{const S=await import('./js/store.js');const a=S.datos.hermanos.lista.find(h=>h.privilegio==='anciano').nombre;
          for(const p of S.todosLosProgramas())for(const s of p.semanas)s.presidente=a;S.guardar('programas');S.guardarYa();}""")
        await pg.goto(WEB + "index.html#inicio"); await pg.reload(); await pg.wait_for_timeout(900)
        comprobar(await pg.locator(".ini-atencion .at-fila, .ag-fila[data-a=avisos]").count() > 0, f"{ancho}px: salen los avisos para revisar")
        if ancho > 860:   # 1.0.177: un punto rojo, sin números, y los nombres del menú enteros
            r = await pg.evaluate("""()=>{const ns=[...document.querySelectorAll('.nav .nav-n:not(.oculto)')];
              const mal=[...document.querySelectorAll('.nav [data-pag]')].filter(b=>{const x=b.querySelector('.nav-largo'),n=b.querySelector('.nav-n');n.classList.remove('oculto');
                const r=x.scrollWidth>x.clientWidth+1&&getComputedStyle(x).overflow!=='visible'||n.getBoundingClientRect().right>b.getBoundingClientRect().right||x.getBoundingClientRect().right>n.getBoundingClientRect().left;return r}).map(b=>b.dataset.pag);
              return {n:ns.length,texto:ns.map(x=>x.textContent).join(''),mal,alto:document.querySelector('.nav [data-pag=reunion] .nav-largo').getClientRects().length}}""")
            comprobar(r["n"] > 0 and r["texto"] == "" and not r["mal"] and r["alto"] == 1, f"menú: punto rojo sin número y nombres enteros ({r})")
        mier = await pg.evaluate("(async()=>{const Sem=await import('./js/semanas.js');const L=await import('./js/logica.js');const m=Sem.miercolesDe(L.hoyIso());return L.partes(L.diaFinde(m,5)).d})()")
        # 1.0.181: en «Esta semana» la planificación solo se mira; se cambia en su apartado
        for cual, donde in (("finde", "#finde"), ("entre", "#reunion")):
            if ancho == 390:   # 1.0.186: en la agenda, la tarjeta abre su apartado
                fecha = await pg.locator(f".ag-dia:has([data-reunion={cual}])").first.get_attribute("data-f")
                await pg.locator(f"[data-reunion={cual}] [data-a=programa]").first.click(); await pg.wait_for_timeout(700)
                comprobar(donde in pg.url and str(int(fecha[-2:])) in (await pg.inner_text("#cab-titulo b")).split(), f"390px: la agenda lleva a esa reunión ({fecha})")
                await pg.goto(WEB + "index.html#inicio"); await pg.wait_for_timeout(500)
                continue
            comprobar(await pg.locator(f"[data-reunion={cual}] :is(button.sem-dato, [data-a=completar])").count() == 0, f"{ancho}px: {cual}, sin nada que cambiar ahí")
            await pg.click(f"[data-reunion={cual}] [data-a=ver-reunion]"); await pg.wait_for_timeout(400)
            comprobar("#inicio" in pg.url and await pg.locator(".ver-dialogo .cuerpo :is(button,input,select)").count() == 0, f"{ancho}px: {cual}, se lee sin salir")
            await pg.locator(".ver-dialogo .pie button").click(); await pg.wait_for_timeout(900)
            comprobar(donde in pg.url, f"{ancho}px: y quien la lleva va a su apartado ({pg.url})")
            if cual == "finde": comprobar(str(mier) in await pg.inner_text(".semana-nav .activa, .nav-sem small"), f"{ancho}px: 1.0.147 lleva a ese fin de semana")
            await pg.goto(WEB + "index.html#inicio"); await pg.reload(); await pg.wait_for_timeout(900)
        await pg.goto(WEB + "index.html#inicio"); await pg.reload(); await pg.wait_for_timeout(900)
        comprobar(not await pg.locator(".ini-atencion").is_visible(), f"{ancho}px: los avisos salen plegados")
        await abrir_linea(pg, "atencion")
        comprobar(await pg.locator(".ini-atencion").is_visible(), f"{ancho}px: y se abren con un toque")
        if ancho == 390: await pg.keyboard.press("Escape"); await pg.goto(WEB + "index.html#reunion"); await abrir_lateral(pg); await pg.click(".velo [data-a=no-puede]")
        else: await pg.click(".sem-np")
        await pg.wait_for_timeout(900)
        comprobar("#reunion" in pg.url, f"{ancho}px: «Alguien no puede» se hace en Reunión")
        lista, boton = (".sus-fila", ".sus-fila .no-puede") if ancho == 390 else (".anp-lista .es-boton", ".anp-lista .es-boton")
        n = await pg.locator(lista).count()
        comprobar(n > 3, f"{ancho}px: «Alguien no puede» lista a los de esa semana ({n})")
        quien = (await pg.locator(lista + " b").first.inner_text()).strip()
        await pg.locator(boton).first.click(); await pg.wait_for_timeout(300)
        comprobar(quien in await pg.inner_text(".velo .cab"), "y luego pregunta a quién pones")
        await pg.click(".velo .auto"); await pg.wait_for_timeout(500)
        cambios = await pg.evaluate("(async()=>{const S=await import('./js/store.js');return (S.datos.cfg.sustituciones||[]).map(x=>x.antes)})()")
        comprobar(quien in cambios, "«Que lo elija la app» lo cambia")
        if ancho > 500: await pg.keyboard.press("Control+k")
        else: await pg.goto(WEB + "index.html#inicio"); await pg.click("#buscar-btn")
        await pg.wait_for_timeout(300)
        comprobar(await pg.locator(".velo .buscador").count() == 1, "se abre el buscador")
        nombre = await pg.evaluate("(async()=>{const S=await import('./js/store.js');return S.datos.hermanos.lista[0].nombre})()")
        await pg.keyboard.type(nombre); await pg.wait_for_timeout(300)
        await pg.keyboard.press("Enter"); await pg.wait_for_timeout(300)
        comprobar(nombre in await pg.inner_text(".bus-det h3"), "escribes un nombre y salen sus partes")
        comprobar(not err, "sin errores" + (f": {err[:2]}" if err else ""))
        await ctx.close()


async def reunion_lateral(b):
    print("Reunión: programa en limpio y lateral (1.0.129)")
    J = lambda c: "(async()=>{const S=await import('./js/store.js');const L=await import('./js/logica.js');const p=S.todosLosProgramas().at(-1);const s=p.semanas[0];" + c + "})()"
    for ancho in (1300, 1000, 390):
        ctx, pg, err = await pagina(b, ancho)
        hoja = ancho <= 1080
        lat = ".velo .lateral" if hoja else ".reunion-dos .lateral"
        await pg.evaluate(J("s.maestros[0].titulo='Empiece conversaciones';for(const k of ['p','p2'])s.maestros[0][k]='';s.vida=[L.parte('Una',5),L.parte('Dos',10)];S.guardarPrograma(p);S.guardarYa();"))
        await pg.goto(WEB + "index.html#reunion"); await pg.wait_for_timeout(700)
        await poner_mes(pg, await pg.evaluate(J("return `${p.anio}-${p.mes}`"))); await pg.wait_for_timeout(300)
        fila = pg.locator('[data-sel="maestros:0"]')
        comprobar("Falta elegir" in await fila.inner_text(), f"{ancho}px: se ve lo que falta")
        if hoja: await pg.click("[data-a=abrir-opciones]"); await pg.wait_for_timeout(300)
        n = await pg.locator(f"{lat} .lat-op").count()
        comprobar(n >= 9, f"{ancho}px: todas las opciones en el lateral ({n})")
        if hoja: await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
        await fila.click(); await pg.wait_for_timeout(300)
        comprobar(await pg.locator(f"{lat} .lat-op").count() == 0 and await pg.locator(f"{lat} .lat-persona").count() > 0, f"{ancho}px: al tocar una parte, solo lo suyo")
        await pg.locator(f"{lat} .lat-persona").first.click(); await pg.wait_for_timeout(300)
        comprobar("Ayudante" in await pg.locator(f"{lat} .lat-sitio.activa").inner_text(), f"{ancho}px: pasa solo al ayudante")
        await pg.click(f"{lat} [data-a=ver-todos]"); await pg.wait_for_timeout(300)
        await pg.locator(".velo .persona").first.click(); await pg.wait_for_timeout(500)
        r = await pg.evaluate(J("return [s.maestros[0].p, s.maestros[0].p2]"))
        comprobar(r[0] and r[1] and r[0] != r[1] and r[0] in await fila.inner_text() and r[1] in await fila.inner_text(), f"{ancho}px: los dos nombres, puestos y a la vista")
        comprobar(await pg.locator(".velo").count() == 0, f"{ancho}px: la hoja se cierra al completar la parte")
        await pg.click('[data-sel="vida:0"]'); await pg.wait_for_timeout(300)
        if await pg.locator(f"{lat} .lat-parte:not([open])").count(): await pg.click(f"{lat} .lat-parte summary")   # 1.0.186: en el teléfono, plegado
        await pg.locator(f"{lat} .lat-campos input[type=text]").fill("Otro título"); await pg.wait_for_timeout(200)
        comprobar("Otro título" in await pg.locator('[data-sel="vida:0"]').inner_text(), f"{ancho}px: el título cambia mientras se escribe")
        await pg.click(f"{lat} [data-a=quitar-parte]"); await pg.wait_for_timeout(400)
        comprobar(await pg.evaluate(J("return s.vida.map(x=>x.titulo).join()")) == "Dos", f"{ancho}px: quitar esa parte")
        await pg.locator(".toast-deshacer").last.click(); await pg.wait_for_timeout(400)
        comprobar(await pg.evaluate(J("return s.vida.length")) == 2, f"{ancho}px: y deshacerlo")
        # con el visto bueno, primero pregunta
        await pg.evaluate(J("p.revision={estado:'aprobado',por:'Prueba',fecha:L.hoyIso()};S.guardarPrograma(p);(await import('./js/app.js')).refrescar();")); await pg.wait_for_timeout(300)
        await fila.click(); await pg.wait_for_timeout(300)
        comprobar("visto bueno" in await pg.inner_text(".velo .cab h2") and await pg.locator(".lat-persona:visible").count() == 0, f"{ancho}px: un mes aprobado pide confirmarlo")
        comprobar(not err, "sin errores" + (f": {err[:2]}" if err else ""))
        await ctx.close()


async def reunion_orden(b):
    print("Reunión: sustituciones por sala, botones en orden, horas del PDF y «Explique sus creencias» (1.0.178)")
    J = lambda c: "(async()=>{const S=await import('./js/store.js');const L=await import('./js/logica.js');" + c + "})()"
    cap = os.environ.get("ATRIL_CAPTURAS")
    for ancho in (1300, 390):
        tag = "pc" if ancho > 1080 else "movil"
        ctx, pg, err = await pagina(b, ancho)
        await ctx.route("https://b.jw-cdn.org/**", lambda r: r.fulfill(json={"files": {}}, headers={"access-control-allow-origin": "*"}))
        lat = "#pagina .lateral" if ancho > 1080 else ".velo .lateral"
        foto = lambda n: pg.screenshot(path=f"{cap}/{n}-{tag}.png") if cap else asyncio.sleep(0)
        # el mes que viene: todo por venir, con un discurso y una escenificación de «Explique sus creencias»
        mes = await pg.evaluate(J("""const p=S.todosLosProgramas().at(-1),s=p.semanas[0];s.maestros[0]=L.parte('Explique sus creencias',4,{tema:'Discurso. ijwbq artículo 44. Título: Uno'});
          s.maestros[1]=L.parte('Explique sus creencias',5,{tema:'Escenificación. Tema: Dos'});S.datos.cfg.hora_reunion='';S.guardarPrograma(p);S.guardar();S.guardarYa();return `${p.anio}-${p.mes}`"""))
        await pg.goto(WEB + "index.html#reunion"); await pg.wait_for_timeout(700); await poner_mes(pg, mes); await pg.wait_for_timeout(300)
        # discurso: un varón, sin ayudante, y las hermanas apagadas
        await pg.click('[data-sel="maestros:0"]'); await pg.wait_for_timeout(300)
        sexos = J("const l=[...document.querySelectorAll('.lateral .lat-persona:not(.solo-varones) b')].filter(x=>x.offsetWidth).map(x=>L.buscarHermano(S.datos.hermanos,x.textContent).sexo);return [...new Set(l)].join()")
        comprobar(await pg.evaluate(sexos) == "H" and "· Ayudante" not in await pg.inner_text(lat), f"{ancho}px: en el discurso solo salen varones, sin ayudante")
        comprobar(await pg.locator(f"{lat} [data-a=hermanas]").is_disabled(), f"{ancho}px: la opción de las hermanas se ve, apagada")
        await foto("creencias")
        await pg.click(f"{lat} [data-a=ver-todos]"); await pg.wait_for_timeout(300)
        comprobar(await pg.locator(".velo .dialogo:has(.leyenda) [data-a=hermanas]").is_disabled(), f"{ancho}px: y en la lista entera, también")
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
        await pg.evaluate(J("for(const h of S.datos.hermanos.lista)if(h.sexo==='H')h.activo=false;(await import('./js/app.js')).refrescar()")); await pg.wait_for_timeout(300)
        await pg.click(f"{lat} [data-a=hermanas]"); await pg.wait_for_timeout(300)
        await pg.locator(".velo .persona").first.click(); await pg.wait_for_timeout(400)
        comprobar(await pg.evaluate(J("return L.buscarHermano(S.datos.hermanos,S.todosLosProgramas().at(-1).semanas[0].maestros[0].p)?.sexo")) == "M", f"{ancho}px: sin varones, se enciende y se puede elegir")
        await pg.evaluate(J("for(const h of S.datos.hermanos.lista)h.activo=true;S.guardar();const s=S.todosLosProgramas().at(-1);s.semanas[0].maestros[0].p='';L.rellenar(s,[0],S.datos.hermanos,{});S.guardarPrograma(s);S.guardarYa()"))
        await pg.reload(); await pg.wait_for_timeout(700); await poner_mes(pg, mes); await pg.wait_for_timeout(300)
        # la escenificación, como siempre: estudiante y ayudante
        await pg.click('[data-sel="maestros:1"]'); await pg.wait_for_timeout(300)
        comprobar("Discurso" not in await pg.inner_text(f"{lat} .lat-cab") and "Ayudante" in await pg.inner_text(lat) and not await pg.locator(f"{lat} [data-a=hermanas]").count(), f"{ancho}px: la escenificación lleva ayudante")
        if ancho > 1080: await pg.click(f"{lat} .lat-cerrar")
        else: await pg.keyboard.press("Escape")
        await pg.wait_for_timeout(300)
        # 1.0.182 el compañero, el de la misma sala
        r = await pg.evaluate(J("const Y=await import('./js/aplicacion/yo.js'),p=S.todosLosProgramas().find(p=>p.semanas.some(s=>s.fecha>L.hoyIso())),s=p.semanas.find(s=>s.fecha>L.hoyIso()),m=s.maestros.find(x=>L.conAyudante(x)&&x.p&&x.p2&&x.a&&x.a2);const con=(n)=>Y.loQueMeToca(n,30).some(x=>x.con)?Y.loQueMeToca(n,30).filter(x=>x.con).map(x=>x.con):[];return !m||[[m.p,m.p2],[m.a,m.a2]].every(([x,y])=>con(x).includes(y)&&con(y).includes(x))"))
        comprobar(r, f"{ancho}px: en lo que me toca, el compañero de la misma sala")
        # los botones, en orden
        orden = ["rellenar", "no-puede", "pdf", "whatsapp"]
        await abrir_lateral(pg)
        ops = await pg.locator(f"{lat} [data-a]").evaluate_all("e=>e.map(x=>x.dataset.a)")
        comprobar([x for x in ops[1:] if x in orden] == [x for x in orden if x != ops[0]] and await pg.locator(f"{lat} .lat-mas .lat-grupo").count() == 3, f"{ancho}px: los botones, en orden y por grupos ({ops})")
        await foto("botones")
        # la hora, y en el PDF se pone o se quita sin tocar el programa
        await pg.locator(f"{lat} [data-a=horas-partes]").click(); await pg.fill(".hp-hora", "19:00")
        comprobar("20:4" in await pg.inner_text(".hp-fin"), f"{ancho}px: dice a qué hora termina")
        await pg.click(".velo .pie .acento"); await pg.wait_for_selector(".pf-hora")
        comprobar(await pg.locator(".pf-hora").first.inner_text() == "19:06–19:16", f"{ancho}px: las horas salen en el programa")
        con_horas = J("const R=await import('./js/reunion.js'),P=await import('./js/pdfs.js');return (await P.textoDePdf(await R.pdfPrograma(S.todosLosProgramas().at(-1)))).texto.includes('19:06')")
        await abrir_lateral(pg); await pg.locator(f"{lat} [data-a=pdf]").first.click(); await pg.wait_for_selector(".vista-pdf canvas")
        comprobar(not await pg.locator(".pdf-inicio").is_visible() and not await pg.evaluate(con_horas), f"{ancho}px: el PDF empieza sin horas")
        await pg.click(".pdf-horas input"); await pg.wait_for_timeout(300); await pg.wait_for_selector(".vista-pdf canvas")
        comprobar(await pg.input_value(".pdf-inicio input") == "19:00" and await pg.evaluate(con_horas), f"{ancho}px: la casilla las pone en el PDF")
        await foto("pdf-entre")
        await pg.click(".pdf-horas input"); await pg.wait_for_timeout(300); await pg.wait_for_selector(".vista-pdf canvas")
        await pg.click(".velo .cerrar"); await pg.wait_for_timeout(300)
        comprobar(not await pg.evaluate(con_horas) and await pg.locator(".pf-hora").first.is_visible(), f"{ancho}px: quitarlas del PDF no las quita del programa")
        await foto("programa")
        # sustituciones, en la semana que se estaba viendo y separadas por sala
        if ancho == 390: await abrir_lateral(pg); await pg.click(f"{lat} [data-a=no-puede]")
        else: await pg.click(".seg-hojitas [data-s=sustituciones]")
        await pg.wait_for_selector(".sus-sala")
        comprobar("reunion/sustituciones" in pg.url and [x.strip() for x in await pg.locator(".sus-sala > h3").all_inner_texts()] == ["Sala principal", "Sala auxiliar"], f"{ancho}px: sala principal y sala auxiliar")
        await foto("sustituciones")
        nombre = await pg.locator(".sus-sala.auxiliar .sus-fila b").last.inner_text()
        await pg.locator(".sus-sala.auxiliar .no-puede").last.click(); await pg.wait_for_timeout(300)
        await pg.click(".velo .auto"); await pg.wait_for_timeout(500)
        comprobar(nombre not in await pg.locator(".sus-sala.auxiliar").inner_text() and nombre in await pg.inner_text(".sus-hechos"), f"{ancho}px: se cambia y queda apuntado")
        comprobar(await pg.locator("[data-a=suplentes]").is_visible() and await pg.evaluate("document.documentElement.scrollWidth<=innerWidth"), f"{ancho}px: suplentes a mano, y cabe a lo ancho")
        # el PDF del fin de semana
        await pg.goto(WEB + "index.html#finde"); await pg.wait_for_timeout(600)
        await pg.evaluate(J("S.datos.cfg.hora_finde='11:00';const F=await import('./js/comun/finde.js'),h=L.partes(L.hoyIso());for(const x of L.miercolesDelMes(h.a,h.m))F.ponerFinde(S.datos.cfg,x,'cancion','2');S.guardar();(await import('./js/app.js')).refrescar()")); await pg.wait_for_timeout(300)
        comprobar(await pg.locator(".pf-hora").first.is_visible(), f"{ancho}px: fin de semana, con sus horas")
        await abrir_lateral(pg); await pg.locator(f"{lat} [data-a=pdf]").first.click(); await pg.wait_for_selector(".vista-pdf canvas")
        await pg.click(".pdf-horas input"); await pg.wait_for_timeout(300); await pg.wait_for_selector(".vista-pdf canvas")
        txt = await pg.evaluate(J("const F=await import('./js/reunion/finde.js'),P=await import('./js/pdfs.js');const h=L.partes(L.hoyIso());return (await P.textoDePdf(await F.crearPdfFinde(h.a,h.m))).texto"))
        comprobar("11:05" in txt and "Reunión fin de semana" in txt and "ESTUDIO DE LA ATALAYA" in txt and "Tu nombre es Jehová" in txt, f"{ancho}px: el PDF del fin de semana, con horas y el nombre de la canción")
        await foto("pdf-finde")
        await pg.click(".velo .cerrar"); await pg.wait_for_timeout(300)
        comprobar(not err, "sin errores" + (f": {err[:2]}" if err else ""))
        await ctx.close()


async def de_que_trata(b):
    print("Reunión: «De qué trata» cada parte (1.0.142)")
    J = lambda c: "(async()=>{const S=await import('./js/store.js');const p=S.todosLosProgramas().at(-1);const s=p.semanas[0];" + c + "})()"
    for ancho in (1300, 390):
        ctx, pg, err = await pagina(b, ancho)
        await pg.evaluate(J("for(const x of [...s.tesoros,...s.maestros,...s.vida]){delete x.info;delete x.tema};s.maestros[0].info='DE CASA EN CASA. Una idea <b>de prueba</b>.\\n• ¿Qué has aprendido? (lmd lección 1 punto 4).';S.guardarPrograma(p);S.guardarYa();"))
        await pg.goto(WEB + "index.html#reunion"); await pg.wait_for_timeout(700)
        await poner_mes(pg, await pg.evaluate(J("return `${p.anio}-${p.mes}`"))); await pg.wait_for_timeout(300)
        boton, info = pg.locator('[data-trata="maestros:0"]'), pg.locator("#trata-maestros-0")
        comprobar(await pg.locator("[data-trata^=tesoros], [data-trata^=vida]").count() == 0, f"{ancho}px: sin información de la Guía no hay botón")
        comprobar(not await info.is_visible(), f"{ancho}px: empieza cerrado")
        await boton.click(); await pg.wait_for_timeout(200)
        comprobar(await info.locator(".pf-chips span").all_inner_texts() == ["De casa en casa", "lmd lección 1 punto 4"] and "Una idea <b>de prueba</b>." in await info.inner_text(), f"{ancho}px: se abre con el lugar, la lección y el texto")
        comprobar(await pg.locator(".prog-fila.sel, .velo").count() == 0, f"{ancho}px: abrirlo no elige la parte")
        await pg.evaluate("import('./js/app.js').then(a=>a.refrescar())"); await pg.wait_for_timeout(300)
        comprobar(await info.is_visible() and await boton.get_attribute("aria-expanded") == "true", f"{ancho}px: sigue abierto al volver a pintar")
        comprobar(await pg.evaluate("document.documentElement.scrollWidth<=innerWidth"), f"{ancho}px: cabe en la pantalla")
        await boton.click()
        comprobar(not await info.is_visible(), f"{ancho}px: y se cierra")
        comprobar(not err, "sin errores" + (f": {err[:2]}" if err else ""))
        await ctx.close()


def guia_de_prueba():
    """Un PDF pequeño, inventado, con una semana como la de la Guía."""
    lineas = ["MARZO Y ABRIL DE 2031", "3-9 DE MARZO SALMOS 1, 2", "TESOROS DE LA BIBLIA", "1. Parte de prueba (10 mins.)", "2. Busquemos perlas escondidas (10 mins.)"]
    texto = "BT /F1 12 Tf 24 TL 60 780 Td " + " ".join("(" + x.replace("(", "\\(").replace(")", "\\)") + ") Tj T*" for x in lineas) + " ET"
    objetos = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
               "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
               f"<< /Length {len(texto)} >>\nstream\n{texto}\nendstream", "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"]
    pdf, sitios = "%PDF-1.4\n", []
    for n, x in enumerate(objetos, 1):
        sitios.append(len(pdf)); pdf += f"{n} 0 obj\n{x}\nendobj\n"
    tabla = len(pdf)
    pdf += "xref\n0 6\n0000000000 65535 f \n" + "".join(f"{x:010d} 00000 n \n" for x in sitios) + f"trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n{tabla}\n%%EOF"
    return pdf.encode("latin-1")


async def reunion_ahora(b):
    print("Reunión: «Ahora toca» y añadir el mes que falta (1.0.130)")
    J = lambda c: "(async()=>{const S=await import('./js/store.js');const L=await import('./js/logica.js');const Sem=await import('./js/semanas.js');" + c + "})()"
    for ancho in (1300, 390):
        ctx, pg, err = await pagina(b, ancho)
        pedidos = []
        async def guia(ruta):
            pedidos.append(ruta.request.url)
            await ruta.fulfill(json={"files": {k: {"PDF": [{"file": {"url": f"https://cfp2.jw-cdn.org/a/mwb_{k}.pdf"}}]} for k in ("S", "VLC")}}, headers={"access-control-allow-origin": "*"})
        await ctx.route("https://b.jw-cdn.org/**", guia)
        await ctx.route("https://cms-imgp.jw-cdn.org/**", lambda r: r.fulfill(content_type="image/svg+xml", body='<svg xmlns="http://www.w3.org/2000/svg" width="300" height="386"/>'))
        await ctx.route("https://cfp2.jw-cdn.org/**", lambda r: r.abort())
        # el mes de ahora, completo y sin meses detrás; el reloj, en el lunes de su primera semana
        dias = await pg.evaluate(J("""const h=S.datos.hermanos.lista[0].nombre;const [a,m]=L.mesDeSemana(Sem.miercolesDe(L.hoyIso()));S.datos.cfg.eventos=[];
          for(const [k,p] of Object.entries(S.datos.programas)){if(p.anio*12+p.mes>a*12+m)delete S.datos.programas[k];
            else for(const s of p.semanas){s.visita=false;for(const [d,c] of L.huecos(s,true))d[c]=d[c]||h;}}
          S.guardar('programas','cfg');S.guardarYa();const p=S.programa(a,m);const u=p.semanas.at(-1).fecha;
          return [L.masDias(p.semanas[0].fecha,-2),L.diaReunion(u,false,Number(S.datos.cfg.dia_reunion??2)),L.masDias(u,4)];"""))
        lat = ".velo .lateral" if ancho < 500 else ".reunion-dos .lateral"
        async def el_dia(dia):
            await pg.clock.set_fixed_time(dia + "T10:00:00")
            await pg.goto(WEB + "index.html#reunion"); await pg.reload(); await pg.wait_for_timeout(900)
            if ancho < 500: await pg.click("[data-a=abrir-opciones]"); await pg.wait_for_timeout(300)
        async def ahora():
            return await pg.locator(f"{lat} .lat-ahora .btn").get_attribute("data-a")
        await el_dia(dias[0])
        comprobar(await ahora() == "pdf", f"{ancho}px: mes completo → el PDF")
        await pg.evaluate(J("const p=S.todosLosProgramas().at(-1);p.semanas.at(-1).presidente='';S.guardar('programas');S.guardarYa();"))
        await el_dia(dias[0])
        comprobar(await ahora() == "ir-semana", f"{ancho}px: falta alguien en otra semana → ir a esa semana")
        await pg.click(f"{lat} [data-a=ir-semana]"); await pg.wait_for_timeout(500)
        if ancho < 500: await pg.click("[data-a=abrir-opciones]"); await pg.wait_for_timeout(300)
        comprobar(await pg.locator(".nav-sem [data-a=anadir-mes], .semana-nav button:last-child[aria-current=true]").count() == 1 and await ahora() == "rellenar" and "Falta 1 nombre" in await pg.inner_text(f"{lat} .lat-ahora"), f"{ancho}px: y allí, rellenar el que falta")
        await pg.evaluate(J("const p=S.todosLosProgramas().at(-1);p.semanas.at(-1).presidente=S.datos.hermanos.lista[0].nombre;S.guardar('programas');S.guardarYa();"))
        await el_dia(dias[1])
        comprobar(await ahora() == "modo-reunion", f"{ancho}px: el día de la reunión → el Modo reunión")
        if ancho < 500:   # 1.0.186: esa semana aún no tiene programa y se ofrece añadirlo; las opciones, desde la última que hay
            await pg.clock.set_fixed_time(dias[2] + "T10:00:00"); await pg.goto(WEB + "index.html#reunion"); await pg.reload(); await pg.wait_for_timeout(900)
            comprobar(await pg.locator(".pantalla-inicio [data-a=preparar], .pantalla-inicio .btn").first.is_visible(), "390px: sin programa, un botón para añadirlo")
            await ver_semana(pg, await pg.evaluate(J("return S.todosLosProgramas().at(-1).semanas.at(-1).fecha"))); await pg.click("[data-a=abrir-opciones]"); await pg.wait_for_timeout(300)
        else: await el_dia(dias[2])
        comprobar(await ahora() == "anadir-siguiente", f"{ancho}px: ya no quedan semanas → añadir el mes que falta")
        # todas las opciones siguen estando, sin repetir
        ops = await pg.locator(f"{lat} [data-a]").evaluate_all("e=>e.map(x=>x.dataset.a)")
        comprobar(len(ops) == len(set(ops)) and {"rellenar", "pdf", "whatsapp", "no-puede", "mover", "plantillas", "importar", "horas-partes", "diseno-pdf", "limpiar", "borrar-meses"} <= set(ops), f"{ancho}px: están todas, sin repetir ({len(ops)})")
        if ancho < 500: await pg.keyboard.press("Escape"); await pg.wait_for_timeout(400)
        await (pg.locator(".nav-sem select").select_option("mas") if ancho < 500 else pg.click(".meses-nav [data-a=anadir-mes]")); await pg.wait_for_timeout(600)
        comprobar(await pg.locator(".velo .pie .btn.acento").is_enabled() and await pg.locator(".velo .guia-jw[aria-pressed=true]").count() == 1, f"{ancho}px: «+» enseña las portadas con la que falta ya marcada")
        # 1.0.132 varias a la vez, y el idioma se recuerda
        await pg.locator(".velo .guia-jw[aria-pressed=false]").first.click()
        comprobar("2" in await pg.inner_text(".velo .pie .btn.acento"), f"{ancho}px: se pueden elegir varias")
        await pg.click(".velo [data-i=va]"); await pg.wait_for_timeout(500)
        comprobar("langwritten=VLC" in pedidos[-1] and "_VLC_" in await pg.locator(".velo .guia-jw img").first.get_attribute("src"), f"{ancho}px: en valenciano, portadas en valenciano")
        await pg.click(".velo .cerrar"); await pg.wait_for_timeout(400)
        await (pg.locator(".nav-sem select").select_option("mas") if ancho < 500 else pg.click(".meses-nav [data-a=anadir-mes]")); await pg.wait_for_timeout(500)
        comprobar(await pg.locator(".velo [data-i=va].activa").count() == 1, f"{ancho}px: recuerda el idioma elegido")
        await pg.click(".velo .pie .btn.acento"); await pg.wait_for_timeout(400)
        comprobar(await pg.locator(".velo .guias-bajar li").count() == 1 and await pg.locator(".velo .guias-bajar iframe").count() == 1, f"{ancho}px: descarga la Guía y pide el PDF")
        await pg.click(".velo .cerrar"); await pg.wait_for_timeout(400)
        # 1.0.133 con la función de Supabase entra sola, y el PDF se guarda si se marca la casilla
        await ctx.route(SUPABASE + "/functions/v1/guia-jw**", lambda r: r.fulfill(content_type="application/pdf", body=guia_de_prueba(), headers={"access-control-allow-origin": "*"}))
        antes = await pg.evaluate(J("return S.meses().length"))
        await (pg.locator(".nav-sem select").select_option("mas") if ancho < 500 else pg.click(".meses-nav [data-a=anadir-mes]")); await pg.wait_for_timeout(500)
        await pg.check(".velo [data-a=guardar-pdf]")
        async with pg.expect_download() as bajada: await pg.click(".velo .pie .btn.acento")
        nombre = (await bajada.value).suggested_filename; await pg.wait_for_timeout(500)
        comprobar(await pg.evaluate(J("const p=S.programa(2031,3);return S.meses().length+'|'+p.semanas[0].tesoros[0].titulo")) == f"{antes + 1}|Parte de prueba" and nombre == "mwb_VLC.pdf", f"{ancho}px: la Guía se añade sola y se guarda el PDF ({nombre})")
        await pg.evaluate(J("S.borrarPrograma(2031,3)")); await pg.reload(); await pg.wait_for_timeout(900)
        if await pg.locator(".velo").count(): await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
        await (pg.locator(".nav-sem select").select_option("mas") if ancho < 500 else pg.click(".meses-nav [data-a=anadir-mes]")); await pg.wait_for_timeout(500)
        comprobar(await pg.is_checked(".velo [data-a=guardar-pdf]"), f"{ancho}px: recuerda si se guarda el PDF")
        await pg.locator(".velo .guias-otras .btn", has_text="Mes vacío").click(); await pg.wait_for_timeout(400)
        n = await pg.evaluate(J("return S.meses().length"))
        await pg.click(".velo .pie .btn.acento"); await pg.wait_for_timeout(500)
        comprobar(await pg.evaluate(J("return S.meses().length")) == n + 1, f"{ancho}px: o crea ese mes vacío")
        comprobar(await pg.evaluate("document.documentElement.scrollWidth<=innerWidth"), f"{ancho}px: los meses caben")
        comprobar(not err, "sin errores" + (f": {err[:2]}" if err else ""))
        await ctx.close()


async def reunion_modo(b):
    print("Modo reunión, anuncios y lecciones (1.0.77)")
    for ancho in (1300, 390):
        ctx, pg, err = await pagina(b, ancho)
        await pg.goto(WEB + "index.html#reunion"); await pg.wait_for_timeout(900)
        # Inicio abre la semana de la próxima reunión. En domingo puede ser
        # distinta de la que Reunión muestra inicialmente.
        anio, mes, indice = await pg.evaluate("""async () => {
          const L = await import('./js/logica.js'), S = await import('./js/store.js');
          const Sem = await import('./js/reunion/semanas.js');
          const hoy = L.hoyIso(); let mier = Sem.miercolesDe(hoy);
          for (let i = 0; i < 4; i++, mier = L.masDias(mier, 7)) {
            if (!Sem.asamblea(mier) && L.diaFinde(mier, Number(S.datos.cfg.dia_finde ?? 5)) >= hoy) break;
          }
          const [a, m] = L.mesDeSemana(mier);
          return [a, m, S.programa(a, m).semanas.findIndex(s => s.fecha === mier)];
        }""")
        assert indice >= 0
        await poner_mes(pg, f"{anio}-{mes}")
        for _ in range(indice):
            await pg.click('.pie-semanas button:last-child' if ancho == 390 else '[data-a=sig]')
        await pg.click('[data-sel="semana"]'); await pg.wait_for_timeout(300)
        await pg.fill(".anuncios:visible", "Limpieza general el sábado"); await pg.wait_for_timeout(300)
        if ancho < 500: await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
        if ancho == 390: await pg.click("#cab-titulo [data-a=abrir-modo]")
        else:
            await pg.goto(WEB + "index.html#inicio"); await pg.wait_for_timeout(700)
            await pg.click("[data-pl=detalle] summary"); await pg.wait_for_timeout(200)
            await pg.click("[data-a=modo]")
        await pg.wait_for_timeout(400)
        comprobar(await pg.locator(".modo-r").count() == 1, f"{ancho}px: se abre el Modo reunión")
        n = await pg.locator(".mr-item").count()
        comprobar(n >= 12 or ancho < 500, f"con todas las partes en orden ({n})")
        fecha = await pg.evaluate("([a, m, i]) => import('./js/store.js').then(S => S.programa(a, m).semanas[i].fecha)", [anio, mes, indice])
        mal = await pg.evaluate("""async () => {
          const M = await import('./js/modo-reunion.js'), Sem = await import('./js/reunion/semanas.js');
          const items = M.agenda(Sem.semanaDe('%s')), mal = [], abajo = document.querySelector('.mr-despues');
          const botones = [...document.querySelectorAll('.mr-item')];
          for (let i = 0; i < items.length; i++) {
            document.querySelectorAll('.mr-item')[i].click();
            const txt = abajo.textContent, x = items[i + 1];
            if (!x) { if (getComputedStyle(abajo).display !== 'none') mal.push('última: ' + txt); continue; }
            if (!txt.startsWith('Siguiente') || !txt.includes(x.tit) || !txt.includes(x.cancion ? 'Luego' : x.quien || 'Sin asignar')) mal.push(i + ': ' + txt);
            if (x.cancion && !(txt.includes(items[i + 2].tit) && txt.includes(items[i + 2].quien || 'Sin asignar'))) mal.push(i + ': ' + txt);
          }
          document.querySelectorAll('.mr-item')[0].click();
          return [botones.length === items.length, mal];
        }""" % fecha)
        await pg.evaluate("document.querySelectorAll('.mr-item')[1].click()")
        txt = await pg.inner_text(".mr-despues")
        comprobar("Tesoros de la Biblia" in txt and await pg.locator(".mr-desp b").count() == 1, f"{ancho}px: tras la introducción anuncia Tesoros, la parte y quién la hace (1.0.163)")
        await pg.evaluate("[...document.querySelectorAll('.mr-item')].find(x=>x.textContent.includes('Lectura de la Biblia')).click()")
        comprobar(await pg.inner_text(".mr-carta h2") == "Lectura de la Biblia" and "Sl " in await pg.inner_text(".mr-sub"), f"{ancho}px: el texto de la lectura va debajo")
        if ancho < 500:
            await pg.click(".mr-ver-lista"); comprobar(await pg.locator(".mr-item").first.is_visible(), "el móvil enseña todas las partes")
            await pg.click(".mr-item >> nth=0"); comprobar(not await pg.locator(".mr-lista").is_visible() and await pg.inner_text(".mr-cuantas") == f"1 de {n}", "y al tocar una va a ella")
        else: await pg.click(".mr-item >> nth=0")
        comprobar(mal == [True, []], f"abajo sale lo siguiente y quién lo hace (1.0.153): {mal}")
        cap = os.environ.get("ATRIL_CAPTURAS")
        if cap:
            await pg.screenshot(path=os.path.join(cap, f"siguiente-{ancho}.png"))
            c = await pg.evaluate("import('./js/modo-reunion.js').then(M => import('./js/reunion/semanas.js').then(S => M.agenda(S.semanaDe('%s')).findIndex(x => x.cancion)))" % fecha)
            for _ in range(c - 1): await pg.click(".mr-sig")
            await pg.screenshot(path=os.path.join(cap, f"siguiente-cancion-{ancho}.png"))
            for _ in range(c - 1): await pg.click(".mr-ant")
        await pg.click(".mr-sig"); await pg.click(".mr-sig"); await pg.click(".mr-go"); await pg.wait_for_timeout(1200)
        comprobar(await pg.inner_text(".mr-reloj") != "10:00", "el reloj corre")
        await pg.click(".mr-an"); await pg.wait_for_timeout(200)
        comprobar("Limpieza general" in await pg.inner_text(".mr-panel"), "salen los anuncios")
        await pg.click(".mr-salir"); await pg.wait_for_timeout(200)
        h = await pg.evaluate("(async()=>{const S=await import('./js/store.js');const H=await import('./js/hermanos.js');const h=S.datos.hermanos.lista.find(x=>x.sexo==='M');H.apuntarLeccion(h);return h.nombre})()")
        await pg.wait_for_timeout(200); await pg.fill(".lc-n", "7"); await pg.click(".velo .pie .btn.acento"); await pg.wait_for_timeout(300)
        n = await pg.evaluate("(async()=>{const S=await import('./js/store.js');const H=await import('./js/hermanos.js');return H.siguienteLeccion(S.datos.hermanos.lista.find(x=>x.sexo==='M'))})()")
        comprobar(n == 8, f"se apunta la lección y toca la siguiente ({n})")
        comprobar(not err, "sin errores" + (f": {err[:2]}" if err else ""))
        await ctx.close()


async def revision(b):
    print("Revisión a fondo: ausencias, «atrás» del móvil y Modo reunión (1.0.165)")
    ctx, pg, err = await pagina(b, 390)
    r = await pg.evaluate("""async () => {
      const S = await import('./js/store.js'), L = await import('./js/logica.js'), V = await import('./js/servicios/servicios.js');
      const mier = L.masDias((await import('./js/reunion/semanas.js')).miercolesDe(L.hoyIso()), 70);
      const antes = V.candidatos(mier, 'semana', 'micros', 0), h = antes.find((x) => x.est === 'libre').h;
      h.fuera = [[L.masDias(mier, -3), L.masDias(mier, 5)]];
      const x = V.candidatos(mier, 'semana', 'micros', 0).find((y) => y.h === h);
      h.fuera = []; return [x.est, x.info.join()];
    }""")
    comprobar(r[0] == "ocupado" and "fuera" in r[1], "quien está fuera no sale entre los recomendados en Servicios")
    r = await pg.evaluate("""async () => {
      const S = await import('./js/store.js'), L = await import('./js/logica.js'), Sem = await import('./js/reunion/semanas.js');
      const Y = await import('./js/yo.js'), C = await import('./js/calendario.js'), hoy = L.hoyIso();
      const s = S.todosLosProgramas().flatMap((p) => p.semanas).find((x) => x.fecha > L.masDias(hoy, 7) && x.fecha < L.masDias(hoy, 40) && x.presidente && !Sem.sinReunion(x.fecha, 'entre'));
      const dia = L.diaReunion(s.fecha, !!s.visita, Number(S.datos.cfg.dia_reunion ?? 2)), hay = () => Y.loQueMeToca(s.presidente).some((x) => x.fecha === dia);
      const antes = hay(), marcas = (n) => [...C.ics(n).texto.matchAll(/UID:(\\S+)/g)].map((x) => x[1]), m = marcas(s.presidente);
      const eventos = S.datos.cfg.eventos; S.datos.cfg.eventos = [...(eventos || []), { id: 'x', tipo: 'cancelada', fecha: dia }];
      const luego = hay(), m2 = marcas(s.presidente); S.datos.cfg.eventos = eventos;
      return [antes, luego, new Set(m).size === m.length && m2.every((x) => m.includes(x))];
    }""")
    comprobar(r[0] and not r[1], "lo de una reunión cancelada no sale en «Lo que te toca»")
    comprobar(r[2], "cada cita del calendario conserva su marca aunque cambien las demás")
    await pg.goto(WEB + "index.html#servicios"); await pg.wait_for_timeout(500)
    # una ventana justo después de cerrar otra: «atrás» cierra la segunda y sigue en el apartado
    await pg.evaluate("""async () => { const U = await import('./js/ui.js');
      const a = U.dialogo({ titulo: 'Una', cuerpo: U.el('<p>1</p>') }); await new Promise((r) => setTimeout(r, 200));
      a.cerrar(null); U.dialogo({ titulo: 'Dos', cuerpo: U.el('<p>2</p>') }); }""")
    await pg.wait_for_timeout(500)
    await pg.evaluate("history.back()"); await pg.wait_for_timeout(500)
    comprobar(await pg.locator(".velo").count() == 0 and "#servicios" in pg.url, "«atrás» cierra la segunda ventana sin salir del apartado")
    await pg.goto(WEB + "index.html#inicio"); await pg.wait_for_timeout(600)
    await pg.evaluate("""async () => { const Sem = await import('./js/reunion/semanas.js'), S = await import('./js/store.js');
      const s = S.todosLosProgramas().flatMap((p) => p.semanas).find((x) => !x.asamblea);
      (await import('./js/reunion/modo-reunion.js')).abrirModoReunion(s.fecha); }""")
    await pg.wait_for_timeout(500)
    abierto = await pg.locator(".modo-r").count()
    await pg.evaluate("history.back()"); await pg.wait_for_timeout(500)
    comprobar(abierto == 1 and await pg.locator(".modo-r").count() == 0 and "#inicio" in pg.url, "«atrás» cierra el Modo reunión y sigue en «Esta semana»")
    comprobar(not err, f"sin errores ({err[:2]})")
    await ctx.close()


async def coordinacion(b):
    print("Coordinación, asistencia e intercambios (1.0.78)")
    for ancho in (1300, 390):
        ctx, pg, err = await pagina(b, ancho)
        await pg.goto(WEB + "index.html#coordinacion"); await pg.wait_for_timeout(800)
        comprobar(await pg.locator(".coord-rev").count() == 1 and await pg.locator(".cb-fila").count() == 4, f"{ancho}px: revisión y resumen por grupos")
        await pg.click(".coord-rev .btn.acento"); await pg.wait_for_timeout(400)
        await pg.goto(WEB + "index.html#inicio"); await pg.wait_for_timeout(800)
        await abrir_linea(pg, "atencion")
        at = await pg.inner_text(".ini-atencion")
        comprobar("visto bueno" in at, "«Necesita atención» avisa del visto bueno")
        await pg.goto(WEB + "index.html#coordinacion/anio"); await pg.wait_for_timeout(600)
        comprobar(await pg.locator(".coord-m").count() == 12, "el año: 12 meses")
        antes = await pg.evaluate("""(async()=>{const S=await import('./js/store.js');const L=await import('./js/logica.js');const p=S.todosLosProgramas().at(-1);const h=L.huecos(p.semanas[1],true).find(([d,k])=>(d[k]||'').trim());const a=h[0][h[1]];h[0][h[1]]='Nombre Nuevo';S.guardarPrograma(p);return a})()""")
        await pg.wait_for_timeout(1300)
        await pg.click(".coord-seg [data-p=cambios]"); await pg.wait_for_timeout(500)
        comprobar("Nombre Nuevo" in await pg.inner_text(".coord-cambios"), "el historial apunta el cambio")
        await pg.click(".cc-fila .btn"); await pg.wait_for_timeout(300); await pg.click(".velo .pie .btn.acento"); await pg.wait_for_timeout(500)
        v = await pg.evaluate("""(async()=>{const S=await import('./js/store.js');const L=await import('./js/logica.js');return L.huecos(S.todosLosProgramas().at(-1).semanas[1],true).map(([d,k])=>d[k]).join('|')})()""")
        comprobar(antes in v and "Nombre Nuevo" not in v, "«Deshacer» desde el historial")
        await pg.click(".coord-seg [data-p=asistencia]"); await pg.wait_for_timeout(500)
        await pg.click(".asis-nav [data-a=ant]"); await pg.wait_for_timeout(400)
        ins = pg.locator(".asis-fila input:not([disabled])")
        for i in range(await ins.count()): await ins.nth(i).fill("80"); await ins.nth(i).press("Tab")
        comprobar("80" in await pg.inner_text(".asis-prom") and await pg.locator(".asis-tabla tbody tr").count() == 12, "asistencia y tabla S-88")
        await pg.evaluate("(async()=>{const X=await import('./js/sustituciones.js');const Sem=await import('./js/semanas.js');const L=await import('./js/logica.js');X.alguienNoPuede(Sem.miercolesDe(L.hoyIso()))})()")
        await pg.wait_for_timeout(300); await pg.click(".velo .anp-lista .es-boton"); await pg.wait_for_timeout(300)
        await pg.click(".velo [data-a=cambio]"); await pg.wait_for_timeout(300)
        comprobar(await pg.locator(".velo .anp-lista .es-boton").count() > 0, "intercambio: hay con quién cambiar")
        comprobar(not err, "sin errores" + (f": {err[:2]}" if err else ""))
        await ctx.close()


async def superintendente(b):
    print("Coordinación: lo del superintendente de circuito (1.0.145)")
    for ancho in (1300, 390):
        ctx, pg, err = await pagina(b, ancho)
        await pg.goto(WEB + "index.html#coordinacion/superintendente"); await pg.wait_for_timeout(800)
        comprobar(await pg.locator(".cs-fila [data-a=ir]").count() == 2, f"{ancho}px: sin datos, lleva a Territorios y a Asistencia")
        await pg.evaluate("""(async()=>{const S=await import('./js/store.js');const T=await import('./js/terr.js');const L=await import('./js/logica.js');const Sem=await import('./js/semanas.js');
          const ini=T.anioServicio(L.hoyIso());const D=S.datos.territorios;
          for(let n=1;n<=25;n++)T.territorio(D,n);
          T.entregar(D,3,'Hermano Inventado',`${ini}-09-10`);T.devolver(D,3,`${ini}-10-20`);T.entregar(D,4,'Hermana Inventada',`${ini-1}-10-02`);T.devolver(D,4,`${ini-1}-12-02`);
          S.datos.cfg.asistencia={};let w=Sem.miercolesDe(`${ini-1}-09-08`);
          for(let i=0;i<50;i++,w=L.masDias(w,7))S.datos.cfg.asistencia[w]={entre:80,finde:100};
          S.guardar();S.guardarYa();})()""")
        await pg.reload(); await pg.wait_for_timeout(1000)
        anios = await pg.locator(".coord-super select option").evaluate_all("l=>l.map(x=>x.value)")
        await pg.select_option(".coord-super select", anios[1]); await pg.wait_for_timeout(400)
        comprobar("25 territorios · entregas: 1" in await pg.inner_text("[data-f=s13]"), "el S-13 del año elegido")
        comprobar("80 entre semana y 100" in await pg.inner_text("[data-f=asistencia]"), "la asistencia del año elegido")
        for sel, fin, firma in [("[data-f=s13] [data-a=pdf]", ".pdf", b"%PDF"), ("[data-f=s13] [data-a=word]", ".docx", b"PK"),
                                ("[data-f=asistencia] [data-a=pdf]", ".pdf", b"%PDF"), ("[data-f=asistencia] [data-a=excel]", ".csv", b"\xef\xbb\xbf")]:
            async with pg.expect_download() as d:
                await pg.click(sel)
            arch = await d.value
            with open(await arch.path(), "rb") as f:
                comprobar(arch.suggested_filename.endswith(f"{anios[1]}-{int(anios[1]) + 1}{fin}") and f.read().startswith(firma), f"se descarga {arch.suggested_filename}")
        comprobar(await pg.evaluate("document.documentElement.scrollWidth <= innerWidth"), "nada se sale de la pantalla")
        comprobar(await pg.evaluate("(()=>{const s=document.querySelector('.coord-seg').getBoundingClientRect(),a=document.querySelector('.coord-seg .activa').getBoundingClientRect();return a.left>=s.left-1&&a.right<=s.right+1})()"), "la pestaña elegida se ve entera")
        await pg.evaluate("(async()=>{const S=await import('./js/store.js');S.datos.cfg.perfil='reunion';S.datos.cfg.perfiles=['reunion'];S.guardar();S.guardarYa();})()")
        await pg.reload(); await pg.wait_for_timeout(1000)
        await pg.select_option(".coord-super select", anios[1]); await pg.wait_for_timeout(400)
        comprobar(await pg.locator("[data-f=s13] .btn").count() == 0 and await pg.locator("[data-f=asistencia] .btn").count() == 2, "sin territorios, el S-13 no se descarga")
        comprobar(not err, "sin errores" + (f": {err[:2]}" if err else ""))
        await ctx.close()


async def seguridad(b):
    print("Seguridad y datos: avisar del cambio, mes bloqueado, papelera, PIN, nombres y privilegios (1.0.80)")
    J = lambda c: "(async()=>{const S=await import('./js/store.js');const L=await import('./js/logica.js');const Sem=await import('./js/semanas.js');" + c + "})()"
    for ancho in (1300, 390):
        ctx, pg, err = await pagina(b, ancho)
        antes = await pg.evaluate(J("""const H=await import('./js/hojitas.js');const m=Sem.miercolesDe(L.hoyIso());const p=S.todosLosProgramas().find(x=>x.semanas.some(y=>y.fecha===m));
          const a=L.aAsignaciones(p).find(x=>x.fecha===m);H.marcarHojita(a);const v=a.ref.p[a.ref.k];a.ref.p[a.ref.k]='Nuevo Nombre';S.guardarPrograma(p);return v;"""))
        await pg.wait_for_timeout(1300)
        await pg.evaluate(J("""const m=L.masDias(Sem.miercolesDe(L.hoyIso()),7);const s=S.todosLosProgramas().flatMap(p=>p.semanas).find(x=>x.fecha===m);L.buscarHermano(S.datos.hermanos,s.presidente).privilegio='bautizado';
          S.datos.hermanos.lista.push(L.nuevoHermano('José García',{sexo:'H',privilegio:'bautizado'}),L.nuevoHermano('Jose Garcia',{sexo:'H',privilegio:'bautizado'}));S.guardar('hermanos')"""))
        await pg.goto(WEB + "index.html#inicio"); await pg.wait_for_timeout(1000)
        await abrir_linea(pg, "atencion")
        at = await pg.inner_text(".ini-atencion")
        comprobar(f"Avisa a {antes}" in at and "ya no le corresponde" in at and "repetido" in at, f"{ancho}px: avisos de cambio, privilegio y nombres repetidos")
        await pg.click(".ini-atencion .at-fila:has-text('repetido') .btn"); await pg.wait_for_timeout(300)
        await pg.click(".velo .np-par [data-a=a]"); await pg.wait_for_timeout(300); await pg.click(".velo .pie .btn.acento"); await pg.wait_for_timeout(500)
        comprobar(await pg.evaluate(J("return S.datos.hermanos.lista.filter(h=>L.clave(h.nombre)==='josegarcia').length")) == 1, "unir dos nombres")
        await pg.evaluate(J("""const m=Sem.miercolesDe(L.hoyIso());const p=S.todosLosProgramas().find(x=>x.semanas.some(y=>y.fecha===m));p.revision={estado:'aprobado',por:'Prueba',fecha:L.hoyIso()};S.guardar('programas');"""))
        await pg.goto(WEB + "index.html#reunion"); await pg.wait_for_timeout(900)
        comprobar(await pg.locator(".mes-bloqueado").count() == 1, "el mes con visto bueno está bloqueado")
        await pg.evaluate(J("const p=S.todosLosProgramas().at(-1);S.borrarPrograma(p.anio,p.mes);"))
        await pg.goto(WEB + "index.html#mas"); await pg.wait_for_timeout(600)
        await pg.click("[data-op=papelera]"); await pg.wait_for_timeout(300)
        n0 = await pg.evaluate(J("return S.todosLosProgramas().length"))
        await pg.click(".velo .at-fila:has-text('Programa') .btn"); await pg.wait_for_timeout(400)
        comprobar(await pg.evaluate(J("return S.todosLosProgramas().length")) == n0 + 1, "recuperar un mes de la papelera")
        await pg.keyboard.press("Escape")
        await pg.click("[data-op=candado]"); await pg.wait_for_timeout(300)
        await pg.fill(".velo .pin1", "1234"); await pg.fill(".velo .pin2", "1234"); await pg.click(".velo .pie .btn.acento")
        await pg.locator(".velo .pin1").wait_for(state="hidden", timeout=20000)
        assert await pg.evaluate("() => !!localStorage.getItem('asig.pin')")
        await pg.reload(); await pg.locator(".bloqueo .bl-pin").wait_for(state="visible", timeout=20000)
        comprobar(await pg.locator(".bloqueo").count() == 1, "pide el PIN al abrir")
        await pg.fill(".bl-pin", "1234"); await pg.click(".bl-entrar")
        await pg.locator(".bloqueo").wait_for(state="hidden", timeout=20000)
        comprobar(await pg.locator(".bloqueo").count() == 0, "con el PIN correcto entra")
        comprobar(not err, "sin errores" + (f": {err[:2]}" if err else ""))
        await ctx.close()


async def preparar(b):
    print("Avisos y preparación: preparar el mes, suplentes, calendario, avisos y copia automática (1.0.81)")
    J = lambda c: "(async()=>{const S=await import('./js/store.js');const L=await import('./js/logica.js');const Sem=await import('./js/semanas.js');" + c + "})()"
    for ancho in (1300, 390):
        ctx, pg, err = await pagina(b, ancho, notificaciones=True)
        r = await pg.evaluate(J("""const P=await import('./js/preparar.js');const {a,m}=L.partes(L.hoyIso());const p=S.programa(a,m);
          for(const se of p.semanas) for(const [d,k,rol] of L.huecos(se,true)) if(rol!=='presidente') d[k]='';
          p.revision=null;S.guardarPrograma(p);await P.prepararTodo(a,m);return [P.pasos(a,m).find(x=>x.k==='partes').hecho,(S.programa(a,m).revision||{}).estado]"""))
        comprobar(r == [True, "revisar"], f"{ancho}px: «Hacer lo que falta» pone las partes y pide la revisión")
        n = await pg.evaluate(J("""const X=await import('./js/sustituciones.js');const {a,m}=L.partes(L.hoyIso());return X.ponerSuplentes(S.programa(a,m))"""))
        comprobar(n > 0, "suplentes de reserva")
        ics = await pg.evaluate(J("""const C=await import('./js/calendario.js');const s=S.todosLosProgramas().flatMap(p=>p.semanas).find(y=>y.fecha>=L.hoyIso());return C.ics(s.presidente).texto"""))
        comprobar(ics.startswith("BEGIN:VCALENDAR") and "BEGIN:VEVENT" in ics, "archivo de calendario")
        await pg.goto(WEB + "index.html#mas"); await pg.wait_for_timeout(600)
        await pg.click("[data-op=campana]"); await pg.wait_for_timeout(300)
        await pg.click(".velo [data-a=activar]"); await pg.wait_for_timeout(1500)
        comprobar(await pg.evaluate("(async()=>((await navigator.permissions.query({name:'notifications'})).state === 'granted' && window.avisosDePrueba.length > 0))()"), "el permiso está concedido y se solicita el aviso")
        comprobar(await pg.evaluate("(async()=>!!(await (await caches.open('atril-avisos')).match('avisos.json')))()"), "avisos activados")
        await pg.wait_for_timeout(3000)
        await pg.click("[data-op=copia]"); await pg.wait_for_timeout(900)
        comprobar(await pg.locator(".velo .copia-auto .ca-fila").count() >= 1, "copia automática de la semana")
        comprobar(not err, "sin errores" + (f": {err[:2]}" if err else ""))
        await ctx.close()


async def pregunta_avisos(b):
    print("1.0.198 Al entrar se pregunta, una sola vez, si se quieren las notificaciones")
    cual = ".velo .pregunta-avisos"
    puestos = "[localStorage.getItem('asig.notif'), localStorage.getItem('asig.notif_preg')]"
    permiso = "Object.defineProperty(Notification,'permission',{configurable:true,get:()=>localStorage.getItem('permiso')||'default'});Notification.requestPermission=async()=>{const p=localStorage.getItem('dira')||'granted';localStorage.setItem('permiso',p);return p}"
    cap = os.environ.get("CAPTURAS")
    for ancho, nom in ((1300, "pc"), (820, "tableta"), (390, "movil")):
        # quien ya tiene Atril: al abrir, una vez
        ctx, pg, err = await pagina(b, ancho, notificaciones=True, preguntar=True)
        await ctx.add_init_script(permiso)
        await pg.evaluate("localStorage.removeItem('asig.notif_preg')"); await pg.reload(); await pg.wait_for_timeout(1500)
        comprobar(await pg.locator(cual).count() == 1 and await pg.locator(".velo").count() == 1, f"{ancho}px: a quien ya tiene Atril se le pregunta al abrir")
        if cap: await pg.screenshot(path=f"{cap}/{nom}.png")
        await pg.click(".velo .pie .btn:not(.acento)"); await pg.wait_for_timeout(300)
        comprobar(await pg.evaluate(puestos) == [None, "1"], f"{ancho}px: con «Ahora no» no se activa nada")
        await pg.reload(); await pg.wait_for_timeout(1500)
        comprobar(await pg.locator(".velo").count() == 0, f"{ancho}px: y no vuelve a preguntar")
        await pg.evaluate("location.hash='#mas'"); await pg.wait_for_timeout(500); await pg.click("[data-op=campana]"); await pg.wait_for_timeout(300)
        comprobar(await pg.is_visible(".velo [data-a=activar]"), f"{ancho}px: sigue en «Más» para activarlas")
        await pg.click(".velo [data-a=activar]"); await pg.wait_for_timeout(800)
        comprobar(await pg.locator(".velo").count() == 0 and (await pg.evaluate(puestos))[0] == "1", f"{ancho}px: y desde ahí se activan")
        # con los avisos puestos, o con el navegador bloqueándolos, no se pregunta
        await pg.evaluate("localStorage.removeItem('asig.notif_preg')"); await pg.reload(); await pg.wait_for_timeout(1500)
        comprobar(await pg.locator(".velo").count() == 0, f"{ancho}px: con los avisos ya activados no pregunta")
        await pg.evaluate("localStorage.removeItem('asig.notif');localStorage.setItem('permiso','denied')"); await pg.reload(); await pg.wait_for_timeout(1500)
        comprobar(await pg.locator(".velo").count() == 0, f"{ancho}px: si el navegador las tiene bloqueadas, tampoco")
        # si en la pregunta del navegador dice que no, se explica y no quedan puestas
        await pg.evaluate("localStorage.setItem('permiso','default');localStorage.setItem('dira','denied')"); await pg.reload(); await pg.wait_for_timeout(1500)
        await pg.click(".velo .pie .acento"); await pg.wait_for_timeout(500)
        comprobar("Sin el permiso" in await pg.inner_text(".velo") and (await pg.evaluate(puestos))[0] is None, f"{ancho}px: sin el permiso del navegador, lo dice y no quedan activadas")
        comprobar(not err, "sin errores" + (f": {err[:2]}" if err else ""))
        await ctx.close()
        # quien es nuevo: después de la bienvenida
        ctx, pg, err = await pagina(b, ancho, datos=False, modo=None, notificaciones=True, preguntar=True)
        await ctx.add_init_script(permiso); await pg.reload(); await pg.wait_for_timeout(1000)
        comprobar(await pg.locator(cual).count() == 0, f"{ancho}px: durante la bienvenida aún no pregunta")
        await pg.click(".bv [data-a=todo]"); await pg.click(".bv [data-a=sig]"); await pg.click(".bv [data-a=sig]"); await pg.click(".bv [data-a=entrar]"); await pg.wait_for_timeout(700)
        await pg.click(cual + " >> xpath=ancestor::*[contains(@class,'velo')] >> .pie .acento"); await pg.wait_for_timeout(1500)
        comprobar(await pg.evaluate(puestos) == ["1", "1"] and "Avisos activados" in await pg.evaluate("window.avisosDePrueba"), f"{ancho}px: a quien es nuevo, al terminar la bienvenida, y con un toque quedan activadas")
        await pg.reload(); await pg.wait_for_timeout(1500)
        comprobar(await pg.locator(".velo, .bv, .guia").count() == 0, f"{ancho}px: y no vuelve a salir")
        comprobar(not err, "sin errores" + (f": {err[:2]}" if err else ""))
        await ctx.close()


async def aviso_version(b):
    print("Notificación de versión nueva, con Atril cerrada y sin repetirse (1.0.193)")
    for ancho in (1300, 390):
        ctx, pg, err = await pagina(b, ancho, notificaciones=True)
        pedidos = []

        async def funcion(ruta):
            pedidos.append((ruta.request.method, ruta.request.post_data_json if ruta.request.method == "POST" else None))
            await ruta.fulfill(json={"hecho": "Enviado", "clave": "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM"})
        await ctx.route(SUPABASE + "/functions/v1/version-nueva", funcion)
        # sin internet, el navegador no puede dar una dirección de avisos de verdad
        await pg.evaluate("""() => { const d = 'https://fcm.googleapis.com/fcm/send/prueba'; let s = null;
          PushManager.prototype.getSubscription = async () => s;
          PushManager.prototype.subscribe = async () => s = { endpoint: d, unsubscribe: async () => { s = null; return true; } }; }""")
        await pg.evaluate("location.hash='#mas'"); await pg.wait_for_timeout(500)
        await pg.click("[data-op=campana]"); await pg.click(".velo [data-a=activar]"); await pg.wait_for_timeout(1500)
        comprobar(pedidos == [("GET", None), ("POST", {"direccion": "https://fcm.googleapis.com/fcm/send/prueba"})], f"{ancho}px: al activar los avisos se apunta el dispositivo, solo con su dirección")
        sw = ctx.service_workers[0]
        await sw.evaluate("""() => { self.dichos = []; self.publicada = VERSION; const f = self.fetch;
          self.fetch = (u, o) => String(u).startsWith('js/config.js') ? Promise.resolve(new Response(`export const VERSION = "${self.publicada}";`)) : f(u, o);
          ServiceWorkerRegistration.prototype.showNotification = async (t, o) => { self.dichos.push([t, o.body]); }; }""")
        await sw.evaluate("avisarVersion(false)")
        comprobar(await sw.evaluate("self.dichos.length") == 0, f"{ancho}px: sin versión nueva no avisa")
        await sw.evaluate("async () => { self.publicada = '9.0.1'; await avisarVersion(false); await avisarVersion(false); }")
        comprobar(await sw.evaluate("self.dichos") == [["Hay una versión nueva de Atril", "Ábrela para tener la 9.0.1."]], f"{ancho}px: con versión nueva avisa una vez")
        llegado = await sw.evaluate("async () => { self.dichos = []; let p; const e = new Event('push'); e.waitUntil = (x) => { p = x; }; self.dispatchEvent(e); await p; return self.dichos; }")
        comprobar(len(llegado) == 1 and "9.0.1" in llegado[0][1], f"{ancho}px: el aviso del servidor se enseña siempre")
        await pg.click("[data-op=campana]"); await pg.wait_for_timeout(300)
        comprobar(await pg.is_checked(".velo [data-c=version]"), f"{ancho}px: se ve que está puesto")
        await pg.click(".velo [data-a=probar]"); await pg.wait_for_timeout(600)
        comprobar(pedidos[-1] == ("POST", {"direccion": "https://fcm.googleapis.com/fcm/send/prueba", "probar": True}), f"{ancho}px: el aviso de prueba sale del servidor, como el de verdad")
        llegado = await sw.evaluate("async () => { self.dichos = []; for (let i = 0; i < 2; i++) { let p; const e = new Event('push'); e.waitUntil = (x) => { p = x; }; self.dispatchEvent(e); await p; } return self.dichos.map((x) => x[0]); }")
        comprobar(llegado == ["Aviso de prueba", "Hay una versión nueva de Atril"], f"{ancho}px: se distingue el de prueba del de verdad ({llegado})")
        # 1.0.201 sin conexión, o si algo falla al prepararlo, el aviso sale igual; y queda apuntado cuándo llegó
        pasos = await sw.evaluate("""async () => { const llega = async () => { let p; const e = new Event('push'); e.waitUntil = (x) => { p = x; }; self.dispatchEvent(e); await p; };
          self.dichos = []; const f = self.fetch, m = CacheStorage.prototype.open; const t0 = Date.now();
          self.fetch = (u, o) => new Promise((_, mal) => o?.signal?.addEventListener('abort', () => mal(new Error('sin red')))); await llega(); const tarda = Date.now() - t0; self.fetch = f;
          CacheStorage.prototype.open = async () => { throw new Error('bloqueado'); }; await llega(); CacheStorage.prototype.open = m;
          return [self.dichos.map((x) => x[0]), tarda < 6000]; }""")
        comprobar(pasos == [["Hay una versión nueva de Atril"] * 2, True], f"{ancho}px: sin conexión o con un fallo, el aviso sale igual ({pasos})")
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
        if await pg.locator(".velo").count(): await pg.reload(); await pg.wait_for_timeout(900)
        await pg.click("[data-op=campana]"); await pg.wait_for_timeout(300)
        comprobar("Último aviso recibido" in await pg.inner_text(".velo [data-c=recibido]"), f"{ancho}px: se ve cuándo llegó el último")
        await pg.uncheck(".velo [data-c=version]"); await pg.wait_for_timeout(600)
        comprobar(pedidos[-1] == ("POST", {"direccion": "https://fcm.googleapis.com/fcm/send/prueba", "quitar": True}), f"{ancho}px: al quitarlo se borra del servidor")
        await sw.evaluate("async () => { self.dichos = []; self.publicada = '9.0.2'; await avisarVersion(false); }")
        comprobar(await sw.evaluate("self.dichos.length") == 0, f"{ancho}px: quitado, ya no avisa")
        comprobar(not err, "sin errores" + (f": {err[:2]}" if err else ""))
        await ctx.close()


async def flujos_servicios(b):
    print("Preparar y Servicios: completar, deshacer y cambiar los turnos")
    for ancho in (1300, 390):
        ctx, pg, errores = await pagina(b, ancho, aislada=True)
        try:
            miercoles = await pg.evaluate("""async () => {
                const S = await import('./js/store.js');
                const L = await import('./js/logica.js');
                const { mesAPreparar } = await import('./js/preparar.js');
                const [a, m] = mesAPreparar();
                const programa = L.programaVacio(a, m);
                programa.semanas[0].tesoros[0].titulo = 'Parte de prueba';
                S.guardarPrograma(programa);
                const hoy = L.hoyIso();
                const semanas = L.miercolesServicios(a, m).filter(f => L.diaFinde(f) >= hoy);
                const [sonido, video] = S.datos.hermanos.lista.map(h => h.nombre);
                S.datos.servicios = Object.fromEntries(semanas.map(f => [f, { audio: [sonido, video] }]));
                S.datos.servicios[semanas[0]].audio[1] = '';
                Object.assign(S.datos.cfg, {
                    puestos2: { acomodador: 0, micros: 0, audio: 2, plataforma: 0, atalaya: 0 },
                    serv_lista: [`${a}-${m}`], serv_ver: [`${a}-${m}`], serv_cada_reunion: false,
                });
                S.guardar('servicios', 'cfg');
                S.guardarYa();
                return semanas[0];
            }""")

            async def leer_servicios():
                return await pg.evaluate("""async () => (await import('./js/store.js')).datos.servicios""")

            def comprobar_hueco_completado(antes, despues):
                sonido, video = despues[miercoles]["audio"]
                assert sonido == antes[miercoles]["audio"][0] and video, despues[miercoles]["audio"]
                assert all(despues[f]["audio"] == sv["audio"] for f, sv in antes.items() if f != miercoles)

            antes = await leer_servicios()
            await pg.reload()
            paso = pg.locator(".prep-paso").filter(has_text="Los servicios")

            async def dice(texto):
                """En el teléfono, los pasos están en una hoja que se cierra al tocar un botón: se vuelve a abrir."""
                for _ in range(30 if ancho == 390 else 0):
                    if not await pg.locator(".velo").count(): await abrir_linea(pg, "preparar")
                    if texto in await paso.inner_text(): break
                    await pg.keyboard.press("Escape"); await pg.wait_for_timeout(500)
                await expect(paso).to_contain_text(texto, timeout=15000)
                if ancho == 390: await pg.keyboard.press("Escape"); await pg.wait_for_timeout(200)

            await dice("1 sin nadie")
            await abrir_linea(pg, "preparar")
            await paso.get_by_role("button", name="Rellenar", exact=True).click()
            await dice("Todos puestos")
            comprobar_hueco_completado(antes, await leer_servicios())
            await pg.locator(".toast").get_by_role("button", name="Deshacer", exact=True).click()
            await dice("1 sin nadie")
            assert await leer_servicios() == antes

            await pg.goto(WEB + "index.html#servicios")
            if ancho == 390: await ver_semana(pg, miercoles)
            await abrir_lateral(pg)
            await pg.locator(".lateral [data-a=rellenar]:visible").first.click()
            await pg.get_by_role("button", name="Solo los huecos", exact=False).click()
            if ancho == 390:   # está en «⋯»
                for _ in range(60):
                    if await leer_servicios() != antes: break
                    await pg.wait_for_timeout(250)
                await pg.wait_for_timeout(600); await abrir_lateral(pg)
            deshacer = pg.locator(".velo [data-a=deshacer]" if ancho == 390 else ".barra [data-a=deshacer]")
            await expect(deshacer).to_be_visible(timeout=15000)
            comprobar_hueco_completado(antes, await leer_servicios())
            await deshacer.click(); await pg.wait_for_timeout(500)
            assert await leer_servicios() == antes

            await pg.goto(WEB + "index.html#inicio")
            if ancho == 390: await abrir_linea(pg, "preparar")
            await pg.get_by_role("button", name="Hacer lo que falta", exact=True).click()
            await dice("Todos puestos")
            comprobar_hueco_completado(antes, await leer_servicios())
            await pg.locator(".toast").get_by_role("button", name="Deshacer", exact=True).click()
            await dice("1 sin nadie")
            assert await leer_servicios() == antes
            await pg.goto(WEB + "index.html#servicios")

            async def cambiar_turnos():
                await abrir_lateral(pg)
                await pg.locator(".lateral [data-a=cada]:visible").click()

            await cambiar_turnos()
            await expect(pg.locator(".toast").filter(has_text="Pulsa «Rellenar»")).to_be_visible()
            esperados = await pg.evaluate("""async mier => {
                const S = await import('./js/store.js');
                if (!S.datos.cfg.serv_cada_reunion) throw Error('No se activaron los turnos separados');
                const [primero, tercero, cuarto, otro] = S.datos.hermanos.lista.map(h => h.nombre);
                S.datos.cfg.puestos2.acomodador = 4;
                S.datos.servicios[mier].acomodador = [primero, '', tercero, cuarto];
                S.datos.servicios[mier].finde = { acomodador: [tercero, otro] };
                S.guardar('cfg', 'servicios');
                S.guardarYa();
                return [primero, otro, tercero, cuarto];
            }""", miercoles)
            await cambiar_turnos()
            await pg.get_by_role("button", name="Volver a los mismos", exact=True).click()
            await expect(pg.get_by_role("button", name="Volver a los mismos", exact=True)).to_have_count(0)
            guardado = await pg.evaluate("""async mier => {
                const S = await import('./js/store.js');
                return [S.datos.cfg.serv_cada_reunion, S.datos.servicios[mier].acomodador,
                    !!S.datos.servicios[mier].finde?.acomodador];
            }""", miercoles)
            assert guardado == [False, esperados, False], guardado
            assert not errores, errores
            print(f"  ✓ {ancho}px: Preparar y Servicios completan y deshacen; la migración conserva cuatro plazas")
        finally:
            await ctx.close()


async def oracion_final_reunion(b):
    print("Oración final configurable entre Servicios y el programa")
    for ancho in (1300, 390):
        ctx, pg, errores = await pagina(b, ancho, aislada=True)
        try:
            datos = await pg.evaluate("""async () => {
                const S = await import('./js/store.js'), L = await import('./js/logica.js');
                const p = S.todosLosProgramas().at(-1), s = p.semanas[0];
                const presidentes = S.datos.hermanos.lista.filter(h => L.puede(h, 'presidente', 'P'));
                if (presidentes.length < 2) throw Error('La prueba necesita dos presidentes ficticios');
                s.presidente = presidentes[0].nombre;
                s.oracion_inicial = 'Oración inicial antigua';
                s.oracion_final = '';
                const modoInicial = !!S.datos.cfg.oracion_final_en_reunion;
                S.datos.servicios[s.fecha] = {
                    oracion: ['Oración inicial antigua', 'Oración final guardada en Servicios'],
                    finde: { oracion: ['Presidente ficticio del fin de semana', 'Oración final ficticia del fin de semana'] }
                };
                S.guardarPrograma(p); S.guardar('cfg', 'servicios'); S.guardarYa();
                return { anio: p.anio, mes: p.mes, fecha: s.fecha, presidente: s.presidente,
                    otro: presidentes[1].nombre, modoInicial };
            }""")

            await pg.goto(WEB + "index.html#mas/ajustes"); await pg.wait_for_timeout(500)
            ajuste = pg.locator("[data-k=oracion_final_en_reunion]")
            assert datos["modoInicial"] is False
            await expect(ajuste).to_have_value("servicios")
            await pg.goto(WEB + "index.html#servicios"); await pg.wait_for_timeout(600)
            if ancho == 390: await ver_semana(pg, datos["fecha"])
            if ancho > 1080:
                inicial = pg.locator(".tabla-serv tbody tr.semana-ini td.nombre-c").filter(has_text="inicio").locator("button").first
            else:
                inicial = pg.locator(".serv-movil .sm-fila").filter(has_text="Oración").locator(".sm-quien button").first
            await expect(inicial).to_be_enabled()

            await pg.goto(WEB + "index.html#mas/ajustes"); await pg.wait_for_timeout(400)
            await pg.locator("[data-k=oracion_final_en_reunion]").select_option("reunion")
            estado = await pg.evaluate("""async ({fecha}) => {
                const S = await import('./js/store.js'), p = S.todosLosProgramas().at(-1);
                const s = p.semanas.find(x => x.fecha === fecha);
                return { modo: S.datos.cfg.oracion_final_en_reunion, inicial: s.oracion_inicial,
                    final: s.oracion_final, servicios: S.datos.servicios[fecha].oracion,
                    finde: S.datos.servicios[fecha].finde.oracion };
            }""", datos)
            assert estado["modo"] is True and estado["inicial"] == datos["presidente"], estado
            assert estado["final"] == "Oración final guardada en Servicios", estado
            assert estado["servicios"] == [datos["presidente"], estado["final"]], estado

            await pg.goto(WEB + "index.html#servicios"); await pg.wait_for_timeout(600)
            if ancho == 390: await ver_semana(pg, datos["fecha"])
            if ancho > 1080:
                inicial = pg.locator(".tabla-serv tbody tr.semana-ini td.nombre-c").filter(has_text="inicio").locator("button").first
            else:
                inicial = pg.locator(".serv-movil .sm-fila").filter(has_text="Oración").locator(".sm-quien button").first
            await expect(inicial).to_be_disabled()
            if ancho > 1080:
                finde = pg.locator(".tabla-serv tbody tr.fin-semana td.nombre-c button").last
            else:
                await ver_semana(pg, datos["fecha"], "finde")
                finde = pg.locator(".serv-movil .sm-fila").filter(has_text="Oración").locator(".sm-quien button").last
            await expect(finde).to_be_enabled()
            assert estado["finde"] == [
                "Presidente ficticio del fin de semana",
                "Oración final ficticia del fin de semana",
            ], estado

            await pg.goto(WEB + "index.html#reunion"); await pg.wait_for_timeout(700)
            await poner_mes(pg, f"{datos['anio']}-{datos['mes']}")
            await pg.wait_for_timeout(300)
            final = pg.locator('[data-sel="oracion-final"]')
            await expect(final).to_be_visible()
            filas = await pg.locator(".prog-semana .prog-fila:not(.pf-datos)").all_inner_texts()
            assert filas[-1].strip().startswith("Oración final"), filas
            await expect(final).to_contain_text(estado["final"])

            await pg.locator('[data-sel="presidente"]').click(); await pg.wait_for_timeout(300)
            lateral = ".reunion-dos .lateral" if ancho > 1080 else ".velo .lateral"
            elegido = await pg.locator(f"{lateral} .lat-persona").first.locator("b").inner_text()
            await pg.locator(f"{lateral} .lat-persona").first.click(); await pg.wait_for_timeout(400)
            presidente_actual = await pg.evaluate("""async fecha => {
                const S = await import('./js/store.js'), p = S.todosLosProgramas().at(-1);
                const s = p.semanas.find(x => x.fecha === fecha);
                return [s.presidente, s.oracion_inicial];
            }""", datos["fecha"])
            assert presidente_actual == [elegido, elegido], presidente_actual

            proxima = await pg.evaluate("""async () => {
                const S = await import('./js/store.js'), L = await import('./js/logica.js');
                const Sem = await import('./js/semanas.js');
                const candidatas = S.todosLosProgramas().flatMap(p => p.semanas.map(s => ({ p, s,
                    fecha: L.diaReunion(s.fecha, s.visita, Number(S.datos.cfg.dia_reunion ?? 2)) })))
                    .filter(x => x.fecha >= L.hoyIso() && !x.s.asamblea && !Sem.asamblea(x.s.fecha))
                    .sort((a, b) => a.fecha.localeCompare(b.fecha));
                const { p, s } = candidatas[0];
                if (!s) throw Error('La prueba necesita una semana futura');
                const presidente = S.datos.hermanos.lista.find(h => L.puede(h, 'presidente', 'P')).nombre;
                for (const [dic, k] of L.huecos(s, true)) if (k !== 'presidente') dic[k] = '';
                s.presidente = presidente;
                s.oracion_inicial = presidente;
                S.guardarPrograma(p); S.guardarYa();
                return { fecha: s.fecha, presidente };
            }""")
            en_sustituciones = await pg.evaluate("""async presidente => {
                const M = await import('./js/reunion/sustituciones.js');
                const cont = document.createElement('div');
                M.paginaSustituciones(cont);
                return [...cont.querySelectorAll('.sus-fila')]
                    .filter(f => f.querySelector('.esp b')?.textContent.trim() === presidente).length;
            }""", proxima["presidente"])
            assert en_sustituciones == 1, en_sustituciones
            await pg.evaluate("""async fecha => {
                const S = await import('./js/reunion/sustituciones.js');
                S.alguienNoPuede(fecha);
            }""", proxima["fecha"])
            await pg.wait_for_timeout(200)
            sustituciones = await pg.locator(".velo .anp-lista .es-boton").all_inner_texts()
            veces = sum(proxima["presidente"] in fila for fila in sustituciones)
            assert veces == 1, sustituciones

            migracion_tardia = await pg.evaluate("""async () => {
                const S = await import('./js/store.js'), L = await import('./js/logica.js');
                const R = await import('./js/reunion/reunion-lateral.js');
                const p = L.programaVacio(2099, 3, 'es'), s = p.semanas[0];
                s.presidente = 'Presidente ficticio'; s.oracion_inicial = ''; s.oracion_final = '';
                S.datos.cfg.oracion_final_en_reunion = true;
                S.datos.programas = {};
                S.datos.servicios = { [s.fecha]: { oracion: ['Inicio antiguo', 'Final guardada antes del programa'] } };
                S.guardar('cfg', 'servicios'); S.guardarPrograma(p);
                R.programaSemana({ p, s }, s.fecha, 'es');
                return [s.oracion_final, S.datos.servicios[s.fecha].oracion[1]];
            }""")
            assert migracion_tardia == [
                "Final guardada antes del programa",
                "Final guardada antes del programa",
            ], migracion_tardia
            cambios_oracion = await pg.evaluate("""async () => {
                const S = await import('./js/store.js'), L = await import('./js/logica.js');
                const M = await import('./js/reunion/sustituciones.js');
                const p = L.programaVacio(2099, 3, 'es'), [actual, otra] = p.semanas;
                actual.oracion_final = 'Hermano ficticio de la oración final';
                otra.presidente = 'Presidente ficticio de otra semana';
                otra.oracion_inicial = otra.presidente;
                otra.oracion_final = 'Otro hermano ficticio de oración final';
                S.datos.cfg.oracion_final_en_reunion = true;
                S.datos.programas = { '2099-03': p };
                S.datos.hermanos = { lista: [], correcciones: {}, dudosos: [] };
                const enReunion = M.posiblesCambios(actual, 'oracion', '', actual.oracion_final).map(x => x.k2);
                S.datos.cfg.oracion_final_en_reunion = false;
                const enServicios = M.posiblesCambios(actual, 'oracion', '', actual.oracion_final).map(x => x.k2);
                return { enReunion, enServicios };
            }""")
            assert "oracion_inicial" not in cambios_oracion["enReunion"], cambios_oracion
            assert "oracion_final" in cambios_oracion["enReunion"], cambios_oracion
            assert "oracion_inicial" in cambios_oracion["enServicios"], cambios_oracion
            assert not errores, errores
            print(f"  ✓ {ancho}px: valor predeterminado, migración, oración final al final y presidente sincronizado")
        finally:
            await ctx.close()


async def pwa(b):
    await actualizacion_pwa(b, pagina)


async def reparto(b):
    print("Reparto justo: ausencias, turnos, nuevos, semanas que puede y tiempo (1.0.82)")
    J = lambda c: "(async()=>{const S=await import('./js/store.js');const L=await import('./js/logica.js');const Sem=await import('./js/semanas.js');" + c + "})()"
    for ancho in (1300, 390):
        ctx, pg, err = await pagina(b, ancho)
        nom = await pg.evaluate(J("""const hs=S.datos.hermanos.lista;const a=hs[3],c=hs.find(h=>h.privilegio==='bautizado'&&h.sexo==='M');
          a.fuera=[[L.masDias(L.hoyIso(),7),L.masDias(L.hoyIso(),20)]];c.nuevo_desde=L.hoyIso();S.guardar('hermanos');return [a.nombre,c.nombre]"""))
        await pg.goto(WEB + "index.html#coordinacion/reparto"); await pg.wait_for_timeout(1200)
        comprobar(nom[0] in await pg.inner_text(".rep-aus"), f"{ancho}px: ausencia en el calendario")
        comprobar(await pg.locator(".rep-turnos .rep-fila").count() >= 3, "turnos")
        comprobar(nom[1] in await pg.inner_text(".rep-nuevos"), "nuevos y estudiantes")
        await pg.evaluate(J("""const m=Sem.miercolesDe(L.hoyIso());const p=S.todosLosProgramas().find(x=>x.semanas.some(y=>y.fecha===m));const s=p.semanas.find(y=>y.fecha===m);s.vida[0].min=30;S.guardarPrograma(p);"""))
        await pg.goto(WEB + "index.html#reunion"); await pg.wait_for_timeout(900)
        if ancho < 500:
            await ver_semana(pg, await pg.evaluate(J("return Sem.miercolesDe(L.hoyIso())"))); await pg.click(".av-linea")
        comprobar("caben 84" in await pg.inner_text(".revisa"), "aviso de tiempo")
        comprobar(not err, "sin errores" + (f": {err[:2]}" if err else ""))
        await ctx.close()


async def coordinar(b):
    print("Coordinación: repasar, Excel, informe, relevo, plantillas, cancelada, mover y buscar por parte (1.0.83)")
    J = lambda c: "(async()=>{const S=await import('./js/store.js');const L=await import('./js/logica.js');const Sem=await import('./js/semanas.js');" + c + "})()"
    for ancho in (1300, 390):
        ctx, pg, err = await pagina(b, ancho)
        await pg.goto(WEB + "index.html#coordinacion/mes"); await pg.wait_for_timeout(1000)
        comprobar(await pg.locator(".coord-relevo").count() == 1, f"{ancho}px: quién prepara cada cosa")
        await pg.click("[data-a=repaso]"); await pg.wait_for_timeout(400)
        comprobar(await pg.locator(".velo .rp-fila").count() > 10, "repasar en 1 minuto")
        while await pg.locator(".velo").count(): await pg.keyboard.press("Escape"); await pg.wait_for_timeout(200)
        await pg.click("[data-a=mas-coord]"); await pg.wait_for_timeout(300)                     # 1.0.86: dentro de «Más opciones»
        await pg.click(".velo [data-v=informe]"); await pg.wait_for_timeout(600)
        comprobar(await pg.locator(".velo .informe tbody tr").count() == 6, "informe para la visita")
        while await pg.locator(".velo").count(): await pg.keyboard.press("Escape"); await pg.wait_for_timeout(200)
        await pg.evaluate("(async()=>{const B=await import('./js/buscar.js');B.abrirBuscador('lectura')})()"); await pg.wait_for_timeout(500)
        comprobar(await pg.locator(".velo .bus-parte").count() >= 1, "buscar por parte")
        while await pg.locator(".velo").count(): await pg.keyboard.press("Escape"); await pg.wait_for_timeout(200)
        r = await pg.evaluate(J("""const Sm=await import('./js/semanas.js');const m=L.masDias(Sem.miercolesDe(L.hoyIso()),7);Sm.anadirEvento('cancelada',m);return !!Sm.sinReunion(m,'entre') && !Sm.sinReunion(m,'finde')"""))
        comprobar(r, "reunión cancelada solo entre semana")
        comprobar(not err, "sin errores" + (f": {err[:2]}" if err else ""))
        await ctx.close()


async def comodidad(b):
    print("Comodidad: oscuro automático, letra, nombres cortos, atajos y errores sin nombres (1.0.84)")
    J = lambda c: "(async()=>{const S=await import('./js/store.js');const L=await import('./js/logica.js');" + c + "})()"
    for ancho in (1300, 390):
        ctx, pg, err = await pagina(b, ancho)
        await pg.evaluate("(async()=>{const M=await import('./js/mas.js');M.elegirTema()})()"); await pg.wait_for_timeout(400)
        await pg.click(".velo [data-l=grande]"); await pg.wait_for_timeout(200)
        zoom = "document.documentElement.style.zoom"
        comprobar(await pg.evaluate(zoom) == ("1.04" if ancho == 390 else "1.12"), f"{ancho}px: letra grande")
        await pg.click(".velo [data-l=muy_pequena]"); await pg.wait_for_timeout(200)
        comprobar(await pg.evaluate(zoom) == ("0.76" if ancho == 390 else "0.8") and await pg.evaluate("document.documentElement.scrollWidth<=innerWidth"), f"{ancho}px: y muy pequeña (1.0.187)")
        await pg.click(".velo [data-l=normal]"); await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
        r = await pg.evaluate(J("const A=await import('./js/app.js');return A.sinNombres('x '+S.datos.hermanos.lista[0].nombre)"))
        comprobar("[nombre]" in r, "errores sin nombres")
        if ancho > 500:
            await pg.goto(WEB + "index.html#inicio"); await pg.wait_for_timeout(800)
            await pg.mouse.click(700, 10); await pg.keyboard.press("2"); await pg.wait_for_timeout(700)
            comprobar("#reunion" in pg.url, "atajo de teclado")
        comprobar(not err, "sin errores" + (f": {err[:2]}" if err else ""))
        await ctx.close()


async def modos(b):
    print("Modos: sencillo, normal y avanzado (1.0.85)")
    for ancho in (1300, 390):
        ctx, pg, err = await pagina(b, ancho)
        menu = ".nav [data-pag]" if ancho > 500 else ".pestanas [data-pag]"
        n_av = await pg.locator(menu).count()
        if ancho > 500:
            grupos = await pg.evaluate("""()=>Object.fromEntries(['discursos','ppoc'].map(k=>{
              let b=document.querySelector(`#nav [data-pag=${k}]`);while(b && !b.classList.contains('nav-grupo')) b=b.previousElementSibling;
              return [k,b?.textContent.trim()];}))""")
            comprobar(grupos == {'discursos': 'Preparar', 'ppoc': 'Preparar'}, "Discursos y Predicación pública en Preparar")
        else:
            await pg.click("#pestanas [data-pag=mas]"); await pg.wait_for_timeout(300)
            grupos = await pg.evaluate("""()=>Object.fromEntries(['discursos','ppoc'].map(k=>[k,document.querySelector(`.ha-op[data-pag=${k}]`)?.parentElement.previousElementSibling?.textContent.trim()]))""")
            comprobar(grupos == {'discursos': 'Preparar', 'ppoc': 'Preparar'}, f"Más muestra ambos apartados en Preparar ({grupos})")
            await pg.keyboard.press("Escape")
            await pg.goto(WEB + 'index.html#inicio')
        comprobar(await pg.evaluate("document.documentElement.dataset.modo") == "avanzado", f"{ancho}px: quien ya usaba Atril sigue en avanzado")
        await pg.evaluate("(async()=>{const A=await import('./js/app.js');A.elegirModo()})()"); await pg.wait_for_timeout(400)
        await pg.click(".velo [data-modo=sencillo]"); await pg.wait_for_timeout(600)
        comprobar(await pg.evaluate("document.documentElement.dataset.modo") == "sencillo", f"{ancho}px: cambia a sencillo")
        comprobar(await pg.evaluate("document.documentElement.dataset.letra") == "grande", f"{ancho}px: sencillo pone la letra grande")
        n_se = await pg.locator(menu).count()
        comprobar(n_se < n_av or (ancho < 500 and n_se == 3), f"{ancho}px: menú más corto en sencillo ({n_se} < {n_av})")
        await pg.goto(WEB + "index.html#inicio"); await pg.wait_for_timeout(900)
        if ancho < 500: comprobar(await pg.locator(".ag-carta[data-reunion]").count() >= 6, "móvil: la agenda, con cada reunión")
        else: comprobar(await pg.locator(".sem-reunion").count() == 2 and await pg.locator(".sem-pl[open]").count() == 0, f"{ancho}px: en «Esta semana», las dos reuniones y lo demás plegado")
        await pg.goto(WEB + "index.html#mas"); await pg.wait_for_timeout(700)
        if ancho < 500: await pg.click("#pestanas [data-pag=mas]"); await pg.wait_for_timeout(300)
        coord = pg.locator(".ha-op[data-pag=coordinacion]" if ancho < 500 else ".todos-apartados [data-op=grafica]")
        comprobar(await coord.count() == 1, f"{ancho}px: Coordinación sigue en «Más»")
        await coord.click(); await pg.wait_for_timeout(800)
        comprobar("#coordinacion" in pg.url, f"{ancho}px: se puede entrar en Coordinación")
        await pg.goto(WEB + "index.html#reunion"); await pg.wait_for_timeout(900)
        comprobar(await pg.locator("[data-a=abrir-opciones]" if ancho < 500 else ".reunion-dos .lateral").is_visible(), f"{ancho}px: las opciones de Reunión")
        await pg.evaluate("localStorage.setItem('asig.modo','normal')"); await pg.reload(); await pg.wait_for_timeout(900)
        if ancho > 500:   # 1.0.86 botones más sencillos en los apartados
            await pg.goto(WEB + "index.html#reunion"); await pg.wait_for_timeout(900)
            comprobar(await pg.locator(".meses-nav [data-a=anadir-mes]").is_visible() and await pg.locator(".lateral .lat-ahora .btn").is_visible(), "Reunión: añadir el mes, arriba; «Ahora toca», en el lateral")
            comprobar(await pg.locator(".banda").filter(has_text="recordatorios").count() == 0, "sin la banda verde fuera de Hojitas")
        if ancho > 500:
            comprobar(await pg.locator(".nav [data-pag=coordinacion]").count() == 0 and await pg.locator(".nav [data-pag=reunion]").count() == 1, "normal: Coordinación pasa a «Más»")
        comprobar(not err, "sin errores" + (f": {err[:2]}" if err else ""))
        await ctx.close()


async def bloques_y_estadisticas(b):
    print("Hermanos en bloques, etiquetas y Estadísticas (1.0.88)")
    for ancho in (1300, 390):
        ctx, pg, err = await pagina(b, ancho)
        await pg.goto(WEB + "index.html#hermanos"); await pg.wait_for_timeout(900)
        comprobar(await pg.locator(".h-tarj").count() == 50, f"{ancho}px: una tarjeta por hermano")
        await abrir_mas(pg)
        await pg.click(".h-grupo[data-f='g:Ancianos']"); await pg.wait_for_timeout(300)
        comprobar(await pg.locator(".h-tarj").count() == 10, "tocar «Ancianos» deja solo a los ancianos")
        await pg.click(".h-grupo[data-f=todos]"); await pg.wait_for_timeout(300)
        await pg.click(".h-etiquetas [data-e=padres]"); await pg.wait_for_timeout(300)
        comprobar(await pg.locator(".h-tarj").count() == 8, "la etiqueta «Padres y madres» filtra")
        await pg.locator(".h-tarj").first.click(); await pg.wait_for_timeout(300)
        await pg.locator(".etiquetas-bloque [data-etq=joven]").dispatch_event("click"); await pg.wait_for_timeout(200)
        await pg.locator("#capas .velo .cerrar").first.dispatch_event("click"); await pg.wait_for_timeout(300)
        j = await pg.evaluate("(async()=>{const S=await import('./js/store.js');return S.datos.hermanos.lista.filter(h=>(h.etiquetas||[]).includes('joven')).length})()")
        comprobar(j == 5, f"en la ficha se pone la etiqueta ({j})")
        await pg.goto(WEB + "index.html#estadisticas"); await pg.wait_for_timeout(900)
        comprobar(await pg.locator(".est-kpi").count() == 4, "Estadísticas: las cifras")
        if ancho == 390:      # 1.0.166: en el móvil salen los primeros y un botón para ver los demás
            comprobar(await pg.locator(".est-fila").count() == 12, "en el móvil, los 12 primeros")
            await pg.click(".est-todos"); await pg.wait_for_timeout(300)
        comprobar(await pg.locator(".est-fila:not(.cab)").count() == 50, "y una fila por hermano")
        await pg.click("[data-g=que] [data-v=estudiante]"); await pg.wait_for_timeout(300)
        comprobar(await pg.locator(".est-barra").count() >= 3, "solo de estudiante")
        comprobar(not err, f"sin errores ({err})")
        await ctx.close()


async def discursos(b):
    print("Discursos: bosquejos, oradores y qué conviene (1.0.90)")
    fx = os.environ.get("ATRIL_FX", os.path.join(tempfile.gettempdir(), "fx"))
    hay = os.path.exists(os.path.join(fx, "lista.docx"))
    for ancho in (1300, 390):
        ctx, pg, err = await pagina(b, ancho)
        await pg.goto(WEB + "index.html#discursos"); await pg.wait_for_timeout(800)
        comprobar(await pg.locator(".disc-vacio").count() == 1, f"{ancho}px: sin bosquejos sale cómo empezar")
        if ancho == 1300:
            comprobar(await pg.locator(".nav [data-pag=discursos]").count() == 1, "Discursos está en el menú")
        if hay:
            await pg.click(".disc-vacio [data-a=b]"); await pg.wait_for_timeout(300)
            async with pg.expect_file_chooser() as fc:
                await pg.locator(".velo .opcion, .velo button").filter(has_text="Desde archivos").first.click()
            ch = await fc.value
            await ch.set_files([os.path.join(fx, f) for f in ("lista.docx", "S-34_S_031.rtf", "032.brl", "s34.jwpub", "S-34_S_041.pdf")])
            await pg.wait_for_timeout(2500)
            n = await pg.locator(".disc-rfila").count()
            comprobar(n == 41, f"de docx, rtf, brl, jwpub y pdf salen los 41 bosquejos ({n})")
            await pg.locator(".velo .pie button").filter(has_text="Guardar").click(); await pg.wait_for_timeout(600)
            async with pg.expect_file_chooser() as fc:
                await pg.locator("[data-a=excel]").dispatch_event("click")
            ch = await fc.value
            await ch.set_files(os.path.join(fx, "congre.xlsx")); await pg.wait_for_timeout(800)
            await pg.locator(".velo .pie button").filter(has_text="Importar").click(); await pg.wait_for_timeout(600)
            d = await pg.evaluate("(async()=>{const S=await import('./js/store.js');return S.datos.cfg.discursos})()")
            comprobar(len(d["oradores"]) == 3 and len(d["dados"]) == 2, f"del Excel: 3 oradores y 2 fechas ({len(d['oradores'])}, {len(d['dados'])})")
            comprobar(next(x for x in d["lista"] if x["n"] == 31)["t"].startswith("TÍTULO INVENTADO"), "el título del rtf con acentos")
        else:
            print("  (sin archivos de prueba en", fx, "se salta la lectura de archivos)")
            await pg.evaluate("""(async()=>{const S=await import('./js/store.js'), L=await import('./js/logica.js');S.datos.cfg.discursos={lista:[1,2,3,4,5,12].map(n=>({n,t:'Tema '+n})),
              oradores:[{id:'a',nombre:'Orador Uno Prueba',cong:'',nums:[1,5,12]},{id:'b',nombre:'Orador Dos Prueba',cong:'',nums:[5]}],
              dados:[{id:'x',f:L.masDias(L.hoyIso(),-90),n:5,o:'Orador Dos Prueba'},{id:'y',f:L.masDias(L.hoyIso(),-700),n:12,o:'Orador Uno Prueba'}]};S.guardar('cfg');})()""")
        await pg.goto(WEB + "index.html#discursos/oradores"); await pg.wait_for_timeout(600)
        comprobar(await pg.locator(".disc-ofila").count() >= 2, "la lista de oradores")
        await pg.goto(WEB + "index.html#discursos/programa"); await pg.wait_for_timeout(600)
        await abrir_lateral(pg)
        await pg.locator(".lateral [data-a=programar]:visible").first.click(); await pg.wait_for_timeout(300)
        futura = await pg.evaluate("async()=>{const L=await import('./js/logica.js');return L.masDias(L.hoyIso(),7)}")
        await pg.locator(".disc-prog [data-c=f]").fill(futura)
        await pg.fill(".disc-prog [data-c=o]", "Orador Uno Prueba"); await pg.dispatch_event(".disc-prog [data-c=o]", "change"); await pg.wait_for_timeout(300)
        rec = await pg.locator(".disc-prog .disc-recs .disc-chip b").all_inner_texts()
        comprobar(len(rec) >= 2 and rec[-1] == "5", f"recomienda primero el que hace más que no se da; el 5, que se dio hace poco, al final ({rec})")
        await pg.fill(".disc-prog [data-c=n]", "5"); await pg.wait_for_timeout(300)
        av = await pg.locator(".disc-prog .disc-aviso.rojo").count()
        comprobar(av >= 1, "avisa si se dio hace menos de un año")
        comprobar(await pg.locator(".disc-otros .pildora").count() >= 1, "dice quién más lo tiene")
        await pg.locator(".disc-prog .disc-recs .disc-chip").first.click(); await pg.wait_for_timeout(200)
        await pg.locator(".velo .pie button").filter(has_text="Guardar").click(); await pg.wait_for_timeout(600)
        comprobar(await pg.locator(".disc-prox .disc-fila").count() == 1, "el discurso sale en Próximos")
        await pg.goto(WEB + "index.html#discursos/bosquejos"); await pg.wait_for_timeout(600)
        comprobar(await pg.locator(".disc-bfila:not(.cab)").count() >= 6, "la lista de bosquejos")
        comprobar(not err, f"sin errores ({err})")
        await ctx.close()


async def discursos_oradores(b):
    print("Discursos: oradores de la congregación, pegar nombres y borrar (1.0.92)")
    for ancho in (1300, 390):
        ctx, pg, err = await pagina(b, ancho)
        ev = lambda js: pg.evaluate("(async()=>{const S=await import('./js/store.js');" + js + "})()")
        await ev("S.datos.cfg.discursos={lista:[1,2,3].map(n=>({n,t:'Tema '+n})),oradores:[],dados:[]};S.guardar('cfg');")
        anc = await ev("return S.datos.hermanos.lista.find(h=>h.privilegio==='anciano').nombre")
        await pg.goto(WEB + "index.html#hermanos"); await pg.wait_for_timeout(700)
        await pg.locator(".h-tarj").filter(has_text=anc).first.click(); await pg.wait_for_timeout(300)
        await pg.locator(".velo [data-p=finde]").click(); await pg.wait_for_timeout(200)
        await pg.locator(".h-discursos .pildora").filter(has_text="También fuera").click(); await pg.wait_for_timeout(200)
        comprobar(await ev(f"return S.datos.hermanos.lista.find(h=>h.nombre==={json.dumps(anc)}).discursos") == "fuera", "en la ficha del anciano: «También fuera»")
        await pg.locator("#capas .velo .cerrar").first.dispatch_event("click"); await pg.wait_for_timeout(300)
        await pg.goto(WEB + "index.html#discursos/oradores"); await pg.wait_for_timeout(700)
        comprobar(await pg.locator(".disc-ofila").filter(has_text=anc).count() == 1, "y sale en Discursos › Oradores")
        # de tu congregación
        await pg.locator("[data-a=orador]").dispatch_event("click"); await pg.wait_for_timeout(300)
        await pg.locator(".velo button").filter(has_text="De tu congregación").first.click(); await pg.wait_for_timeout(300)
        n = await pg.locator(".disc-cfila").count()
        comprobar(n >= 2, f"lista de ancianos y siervos ({n})")
        await pg.locator(".disc-cfila").nth(1).locator("button[data-v=dentro]").click()
        await pg.locator(".velo .pie button").filter(has_text="Guardar").click(); await pg.wait_for_timeout(500)
        comprobar(await pg.locator(".cong[data-cong=''] .disc-ofila").count() >= 1, "salen en la tarjeta de tu congregación")
        # pegar nombres de otra congregación
        await pg.locator("[data-a=orador]").dispatch_event("click"); await pg.wait_for_timeout(300)
        await pg.locator(".velo button").filter(has_text="Pegar nombres").first.click(); await pg.wait_for_timeout(300)
        await pg.fill(".velo textarea", "Orador Pegado Uno: 1, 2\nOrador Pegado Dos")
        await pg.locator(".velo .pie button").filter(has_text="Siguiente").click(); await pg.wait_for_timeout(300)
        comprobar(await pg.locator(".disc-rfila").count() == 2, "salen los 2 nombres pegados")
        await pg.select_option(".velo [data-c=cong]", "otra"); await pg.fill(".velo [data-c=otra]", "Villa Prueba")
        await pg.locator(".velo .pie button").filter(has_text="Guardar").click(); await pg.wait_for_timeout(500)
        o = await ev("return S.datos.cfg.discursos.oradores.filter(o=>o.cong==='Villa Prueba').length")
        comprobar(o == 2, f"guardados como de otra congregación ({o})")
        # borrar todo y deshacer
        await pg.locator("[data-a=borrar]").dispatch_event("click"); await pg.wait_for_timeout(300)
        await pg.locator(".velo button").filter(has_text="Empezar de cero").first.click(); await pg.wait_for_timeout(300)
        await pg.locator(".velo .pie button").filter(has_text="Borrar").click(); await pg.wait_for_timeout(500)
        await pg.click(".disc-seg [data-p=programa]"); await pg.wait_for_timeout(300)   # 1.0.191: en «Congregaciones» siguen las de la lista
        comprobar(await pg.locator(".disc-vacio").count() == 1, "«Empezar de cero» deja Discursos vacío")
        await pg.locator(".toast button").filter(has_text="Deshacer").click(); await pg.wait_for_timeout(500)
        l = await ev("return S.datos.cfg.discursos.lista.length")
        comprobar(l == 3, f"y Deshacer lo devuelve ({l})")
        comprobar(not err, f"sin errores ({err})")
        await ctx.close()


async def discursos_congregaciones(b):
    print("Discursos por congregaciones (1.0.189)")
    for ancho, idioma in ((1300, "es"), (820, "va"), (390, "es"), (390, "va")):
        ctx, pg, err = await pagina(b, ancho)
        ev = lambda js: pg.evaluate("(async()=>{const S=await import('./js/store.js'),L=await import('./js/logica.js');" + js + "})()")
        await ctx.route("**/GETPUBMEDIALINKS*", lambda r: r.fulfill(status=200, headers={"access-control-allow-origin": "*"}, content_type="application/json", body="{}"))
        mier = await ev("""const h=L.hoyIso();let m=L.masDias(h,2-L.diaSemana(h));if(L.diaFinde(m,5)<h)m=L.masDias(m,7);S.datos.cfg.congregacion='Centro Prueba';S.datos.cfg.dia_finde=5;S.datos.cfg.idioma_cong='%s';
          S.datos.cfg.discursos={lista:[1,2,3].map(n=>({n,t:'Tema '+n})),congs:[{id:'n',nombre:'Norte',idioma:'es',lugar:'Villa',pais:''},{id:'v',nombre:'Alba',idioma:'va',lugar:'',pais:''}],
          oradores:[{id:'a',nombre:'Andrés Norte',cong:'Norte',nums:[1]},{id:'b',nombre:'Blas Alba',cong:'Alba',nums:[2]},{id:'c',nombre:'Ciro Sur',cong:'Sur',nums:[]}],
          dados:[{id:'x',f:L.masDias(h,-240),n:1,o:'Andrés Norte'}]};S.guardar('cfg');S.guardarYa();return m""" % idioma)
        await pg.goto(WEB + "index.html#discursos/oradores"); await pg.wait_for_timeout(700)
        tit = await pg.locator(".cong h2").all_inner_texts()
        comprobar(tit == ["Centro Prueba"] + (["Alba", "Sur", "Norte"] if idioma == "va" else ["Norte", "Sur", "Alba"]), f"{ancho}px {idioma}: la propia y luego las de su idioma ({tit})")
        await pg.click("[data-a=nueva-cong]"); await pg.locator(".velo button").filter(has_text="Elegir de la lista").first.click(); await pg.fill(".velo [data-c=nombre]", "Este"); await pg.locator(".velo .pie .acento").click(); await pg.wait_for_timeout(500)
        c = await ev("return S.datos.cfg.discursos.congs.find(c=>c.nombre==='Este')")
        comprobar(c and c["idioma"] == idioma, f"{ancho}px {idioma}: se añade una, con el idioma de aquí")
        await pg.locator("[data-cong=este] [data-a=anadir-a]").first.click(); await pg.wait_for_timeout(300)
        await pg.locator(".velo button").filter(has_text="Pegar nombres").first.click(); await pg.wait_for_timeout(300)
        await pg.fill(".velo textarea", "Dino Este: 3\nAndrés Norte"); await pg.locator(".velo .pie .acento").click(); await pg.wait_for_timeout(300)
        comprobar(await pg.locator(".velo [data-c=cong]").input_value() == "c:Este", f"{ancho}px: ya sale elegida su congregación")
        await pg.locator(".velo .pie .acento").click(); await pg.wait_for_timeout(500)
        o = await ev("return Object.fromEntries(S.datos.cfg.discursos.oradores.map(o=>[o.nombre,o.cong]))")
        comprobar(o.get("Dino Este") == "Este" and o["Andrés Norte"] == "Norte", f"{ancho}px: se añade el nuevo y no se cambia al que está en otra ({o})")
        comprobar(await pg.evaluate("document.documentElement.scrollWidth<=innerWidth"), f"{ancho}px: cabe a lo ancho")
        # poner el discurso desde la reunión del fin de semana
        await pg.evaluate("m=>import('./js/reunion/finde.js').then(F=>F.abrirFinde(m,'discurso'))", mier); await pg.wait_for_timeout(900)
        nombres = await pg.locator(".cong-elegir:visible b").all_inner_texts()
        comprobar("Blas Alba" in nombres and ("Andrés Norte" in nombres) == (idioma == "es"), f"{ancho}px {idioma}: salen los oradores que tocan ({nombres})")
        txt = await pg.locator(".cong-elegir:visible").filter(has_text="Blas Alba").inner_text()
        comprobar("Alba" in txt.split("\n")[1:] and "Aún no ha dado ninguno aquí" in txt, f"{ancho}px: con su congregación y cuánto lleva")
        await pg.locator("[data-a=ver-todos]:visible").click(); await pg.wait_for_timeout(500)
        await pg.fill(".disc-prog [data-c=o]", "norte"); await pg.wait_for_timeout(200)
        fila = pg.locator(".disc-prog .cong-elegir").filter(has_text="Andrés Norte")
        comprobar("hace 8 meses" in await fila.inner_text(), f"{ancho}px: al escribir se busca en todas y dice cuánto hace")
        await fila.click(); await pg.fill(".disc-prog [data-c=n]", "2"); await pg.locator(".velo .pie .acento").click(); await pg.wait_for_timeout(700)
        if await pg.locator(".velo.hoja, .velo").count(): await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
        txt = await pg.locator("#pagina .prog-fila[data-sel=discurso]").inner_text()
        comprobar("Andrés Norte" in txt and "Norte" in txt.replace("Andrés Norte", ""), f"{ancho}px: en la reunión queda quién es y de qué congregación")
        # alguien nuevo: pregunta de dónde es
        await pg.evaluate("import('./js/discursos.js').then(D=>D.programar({n:3}))"); await pg.wait_for_timeout(300)
        await pg.fill(".disc-prog [data-c=o]", "Eloy Nuevo"); await pg.wait_for_timeout(200)
        await pg.select_option(".disc-prog [data-c=cong]", "c:Norte"); await pg.locator(".velo .pie .acento").click(); await pg.wait_for_timeout(500)
        comprobar(await ev("return S.datos.cfg.discursos.oradores.find(o=>o.nombre==='Eloy Nuevo')?.cong") == "Norte", f"{ancho}px: el nuevo queda en su congregación")
        comprobar(not err, f"sin errores ({err})")
        await ctx.close()


async def pdf_hub(nav):
    """Un PDF inventado, con la forma de la lista de reuniones de JW Hub (lo imprime el navegador: GitHub no tiene reportlab)."""
    pg = await nav.new_page()
    await pg.set_content("".join(f"<p style='display:flex;justify-content:space-between'><b>{n}</b><span>Español</span></p><p>Lunes, 19:30</p><p>Domingo, 10:00</p><p>Calle Falsa, 1</p><p>46999 Villa</p>" for n in ("Aldea - Sur", "Aldea - Norte")))
    r = await pg.pdf(format="A4"); await pg.close()
    return r


async def mapa_congregaciones(b):
    print("Congregaciones desde JW Hub y su mapa (1.0.190)")
    texto = "Villa - Uno\\tEspañol\\nLunes, 19:30\\nSábado, 10:00\\nCalle Falsa, 1, bajo\\n46999 Villa\\nTeléfono: 600000000\\nVilla - Dos\\tEspañol\\nMartes, 19:30\\nDomingo, 10:00\\nCalle Falsa, 1\\n46999 Villa\\nLejos\\tEspañol\\nMartes, 19:30\\nDomingo, 10:00\\nCalle Perdida, 2\\n46998 Lejos"
    for ancho in (1300, 820, 390):
        ctx, pg, err = await pagina(b, ancho); pedidas = []
        await ctx.route("https://tile.openstreetmap.org/**", lambda r: r.fulfill(status=200, body=TESELA, headers={"Content-Type": "image/png"}))
        async def busca(r):
            pedidas.append(r.request.url)
            await r.fulfill(status=200, headers={"access-control-allow-origin": "*"}, content_type="application/json", body="[]" if "Perdida" in r.request.url else '[{"lat":"39.4%d","lon":"-0.4"}]' % (7 if "Falsa" in r.request.url else 3))
        await ctx.route("https://nominatim.openstreetmap.org/**", busca)
        await pg.evaluate("""async(t)=>{const S=await import('./js/store.js'),J=await import('./js/discursos/jw-hub.js'),X=await import('./js/discursos-datos.js');
          S.datos.cfg.congregacion='Villa - Uno';const D=X.vacio();D.sin_lista=true;for(const c of J.congregacionesDeHub(t))X.anadirCong(D,c);S.datos.cfg.discursos=D;S.guardar('cfg');S.guardarYa()}""", texto.replace("\\t", "\t").replace("\\n", "\n"))
        # la revisión de lo leído en el PDF: la casilla y el nombre, en la misma fila y sin salirse
        await pg.goto(WEB + "index.html#discursos/oradores"); await pg.wait_for_timeout(500)
        await pg.click("[data-a=nueva-cong]"); await pg.locator(".velo button").filter(has_text="Desde un PDF").first.click()
        async with pg.expect_file_chooser() as fc: await pg.locator(".velo button").filter(has_text="Elegir PDF").click()
        await (await fc.value).set_files({"name": "hub.pdf", "mimeType": "application/pdf", "buffer": await pdf_hub(b)}); await pg.locator(".cong-revisar .check").first.wait_for(timeout=15000)
        cajas = await pg.evaluate("[...document.querySelectorAll('.cong-revisar .check')].map(c=>[c.children[0].offsetWidth,c.children[1].offsetWidth,c.scrollWidth<=c.clientWidth])")
        comprobar(len(cajas) == 2 and all(a < 30 and t > 200 and ok for a, t, ok in cajas), f"{ancho}px: la lista del PDF se revisa bien ({cajas})")
        await pg.locator(".velo .pie .acento").click(); await pg.wait_for_timeout(400)
        comprobar(await pg.evaluate("import('./js/store.js').then(S=>S.datos.cfg.discursos.congs.some(c=>c.nombre==='Aldea - Sur'&&c.dir==='Calle Falsa, 1'))"), f"{ancho}px: y se añade")
        await pg.click("[data-a=mapa-cong]"); await expect(pg.locator(".cong-mapa [role=status]")).to_contain_text("Toca un punto", timeout=15000)
        comprobar(await pg.locator(".cong-lienzo .cong-pin").count() == 2, f"{ancho}px: un punto por salón")
        comprobar(await pg.locator(".cong-pin.mia").count() == 1, f"{ancho}px: la propia está puesta y se distingue")
        comprobar(not any("600000000" in u for u in pedidas) and sum("Falsa" in u for u in pedidas) == 1, f"{ancho}px: cada salón se busca una sola vez")
        await pg.locator(".cong-lienzo .cong-pin.mia").first.click(force=True); txt = await pg.locator(".cong-globo").inner_text()
        comprobar(("Villa - Uno" in txt and "Villa - Dos" in txt and "Lunes, 19:30" in txt) and "La tuya" in txt, f"{ancho}px: al tocarlo dice quién se reúne y cuándo ({txt!r})")
        comprobar(await pg.evaluate("document.documentElement.scrollWidth<=innerWidth"), f"{ancho}px: cabe a lo ancho")
        await pg.select_option(".cong-filtros select", "Lejos"); await pg.wait_for_timeout(200)
        comprobar(await pg.locator(".cong-pin").count() == 1, f"{ancho}px: se puede ver solo un municipio")
        await pg.select_option(".cong-filtros select", ""); await pg.click(".cong-filtros [data-i=va]"); await pg.wait_for_timeout(200)
        comprobar(await pg.locator(".cong-pin").count() == 0, f"{ancho}px: y solo un idioma")
        n = len(pedidas); await pg.click(".velo .cerrar"); await pg.click("[data-a=mapa-cong]"); await pg.wait_for_timeout(900)
        comprobar(len(pedidas) == n, f"{ancho}px: la segunda vez ya no busca nada")
        # las que Atril ya conoce salen solas, por municipio
        await pg.click(".velo .cerrar"); await pg.locator(".mun-lista").click(); await pg.wait_for_timeout(400)
        n = await pg.locator(".mun-fila").count(); await pg.click(".mun-cab [data-f=va]"); m = await pg.locator(".mun-fila").count()
        comprobar(n > 50 and 10 < m < 20 and await pg.locator(".mun h3").count() == 0, f"{ancho}px: las de alrededor ya están puestas, por idioma ({n} y {m})")
        comprobar(await pg.evaluate("document.documentElement.scrollWidth<=innerWidth"), f"{ancho}px: la lista cabe a lo ancho")
        # Ajustes: el responsable elige la congregación de la lista
        await pg.goto(WEB + "index.html#mas"); await pg.wait_for_timeout(400); await pg.click("[data-op=ajustes]"); await pg.wait_for_timeout(300)
        await pg.click("[data-k=congregacion]"); await pg.click(".velo [data-v=va]"); await pg.click(".velo .cong-elige [data-n='Sueca - Xúquer']"); await pg.locator(".velo .pie .acento").click(); await pg.wait_for_timeout(300)
        r = await pg.evaluate("import('./js/store.js').then(S=>[S.datos.cfg.congregacion,S.datos.cfg.idioma_cong])")
        comprobar(r == ["Sueca - Xúquer", "va"] and "Sueca - Xúquer" in await pg.inner_text(".aj-cong"), f"{ancho}px: en Ajustes se elige la congregación de la lista ({r})")
        # 1.0.194: el mapa, desde cualquier pestaña; y si no llega el fondo se prueba con otro y se dice
        await ctx.unroute("https://tile.openstreetmap.org/**"); await ctx.route("https://tile.openstreetmap.org/**", lambda r: r.abort())
        otros = []
        for u in ("https://www.ign.es/**", "https://server.arcgisonline.com/**"):
            await ctx.route(u, lambda r: (otros.append(r.request.url), asyncio.ensure_future(r.abort()))[1])
        await pg.goto(WEB + "index.html#discursos/programa"); await pg.wait_for_timeout(500)
        await pg.locator("[data-a=mapa]").first.dispatch_event("click"); await pg.wait_for_timeout(2500)
        comprobar(await pg.locator(".cong-pin").count() > 20 and len(otros) > 3 and await pg.locator(".cong-fondo").is_visible(), f"{ancho}px: se abre desde «Próximos» y, sin fondo, salen los puntos y lo dice ({len(otros)})")
        comprobar(not err, f"sin errores ({err})"); await ctx.close()


async def importar(b):
    print("Importar oradores y hermanos desde archivos (1.0.98)")
    fx = os.path.join(tempfile.gettempdir(), "atril-importar")
    os.makedirs(fx, exist_ok=True)
    cap = os.environ.get("ATRIL_CAPTURAS")
    # archivos inventados: un CSV de Excel (Windows-1252, «;»), y si hay openpyxl/reportlab, un .xlsx y un PDF
    with open(os.path.join(fx, "hermanos.csv"), "wb") as f:
        f.write("Lista de publicadores\r\nNombre;Apellidos;Sexo;Privilegio;Teléfono\r\nJuan;PEÑA PRUEBA;H;Anciano;600 11 22 33\r\n"
                "Lucía;Muñoz Prueba;M;Publicadora bautizada;\r\nTomás;Prueba Nueve;H;Siervo ministerial;\r\nIsabel;Prueba Diez;;No bautizada;\r\n".encode("cp1252"))
    try:
        import openpyxl
        wb = openpyxl.Workbook(); ws = wb.active; ws.title = "Centro"
        for fila in [["Oradores de la congregación (inventados)"], ["Nº", "Nombre", "Apellidos", "Teléfono", "Correo electrónico", "Bosquejos preparados"],
                     [1, "Andrés", "Prueba Uno", "600111222", "andres12@ejemplo.es", "3, 17, 40"], [2, "Bruno", "Prueba Dos", "611 22 33 44", "", "12"],
                     [3, "Ciro", "PRUEBA TRES", "", "", "5 - 8"]]:
            ws.append(fila)
        ws2 = wb.create_sheet("Otras")
        for fila in [["Orador", "Congregación", "Bosquejo 1", "Bosquejo 2"], ["Dario Prueba Cuatro", "Villa Prueba", 21, 22]]:
            ws2.append(fila)
        wb.save(os.path.join(fx, "oradores.xlsx"))
    except ImportError:
        pass
    try:
        from reportlab.pdfgen import canvas
        c = canvas.Canvas(os.path.join(fx, "lista.pdf"))
        y = 800
        for l in ["Congregación Prueba", "Ancianos", "Elías Prueba Once", "Fabio Prueba Doce", "Siervos ministeriales", "Gael Prueba Trece",
                  "Hermanas", "Helena Prueba Catorce", "Inés Prueba Quince", "Publicadores no bautizados", "Jaime Prueba Dieciséis"]:
            c.drawString(60, y, l); y -= 22
        c.save()
    except ImportError:
        pass
    for ancho in (1300, 390):
        sufijo = "pc" if ancho == 1300 else "movil"
        ctx, pg, err = await pagina(b, ancho)
        ev = lambda js: pg.evaluate("(async()=>{const S=await import('./js/store.js');" + js + "})()")
        foto = lambda nombre: pg.screenshot(path=os.path.join(cap, f"{nombre}-{sufijo}.png")) if cap else asyncio.sleep(0)
        # Discursos: oradores desde un Excel
        if os.path.exists(os.path.join(fx, "oradores.xlsx")):
            await ev("S.datos.cfg.discursos={lista:[],oradores:[],dados:[]};S.guardar('cfg');")
            await pg.goto(WEB + "index.html#discursos/oradores"); await pg.wait_for_timeout(700)
            await pg.locator("[data-a=orador]").dispatch_event("click"); await pg.wait_for_timeout(300)
            await foto("1-anadir-oradores")
            async with pg.expect_file_chooser() as fc:
                await pg.locator(".velo button").filter(has_text="Desde un archivo").first.click()
            await (await fc.value).set_files(os.path.join(fx, "oradores.xlsx")); await pg.wait_for_timeout(1200)
            n = await pg.locator(".disc-imp").count()
            comprobar(n == 4, f"{ancho}px: del Excel salen 4 oradores de 2 hojas ({n})")
            await foto("2-oradores-del-excel")
            await pg.locator(".velo .pie button").filter(has_text="Importar").click(); await pg.wait_for_timeout(600)
            d = await ev("return S.datos.cfg.discursos.oradores.map(o=>[o.nombre,o.cong,o.nums.join(',')])")
            comprobar(["Andrés Prueba Uno", "", "3,17,40"] in d and ["Ciro Prueba Tres", "", "5,8"] in d and ["Dario Prueba Cuatro", "Villa Prueba", "21,22"] in d,
                      f"nombre y apellidos juntos, sin teléfonos ni correos como bosquejos ({d})")
            await pg.wait_for_timeout(300)
            await foto("3-oradores-importados")
        # Hermanos: desde un CSV de Excel
        antes = await ev("return S.datos.hermanos.lista.length")
        await pg.goto(WEB + "index.html#hermanos"); await pg.wait_for_timeout(700)
        await pg.locator("[data-a=nuevo]").click(); await pg.wait_for_timeout(300)
        await foto("4-anadir-hermanos")
        async with pg.expect_file_chooser() as fc:
            await pg.locator(".velo button").filter(has_text="Desde un archivo").first.click()
        await (await fc.value).set_files(os.path.join(fx, "hermanos.csv")); await pg.wait_for_timeout(1000)
        n = await pg.locator(".imp-fila").count()
        comprobar(n == 4, f"{ancho}px: del CSV salen 4 personas ({n})")
        nombres = await pg.locator(".imp-fila [data-nom]").evaluate_all("l=>l.map(x=>x.value)")
        comprobar("Juan Peña Prueba" in nombres and "Lucía Muñoz Prueba" in nombres, f"las eñes y tildes del CSV de Excel se leen bien ({nombres})")
        await foto("5-hermanos-del-csv")
        await pg.locator(".velo .pie button").filter(has_text="Guardar").click(); await pg.wait_for_timeout(600)
        h = await ev("const h=S.datos.hermanos.lista.find(x=>x.nombre==='Juan Peña Prueba');const i=S.datos.hermanos.lista.find(x=>x.nombre==='Isabel Prueba Diez');return [S.datos.hermanos.lista.length,h&&h.privilegio,h&&h.telefono,i&&i.sexo,i&&i.privilegio]")
        comprobar(h == [antes + 4, "anciano", "600112233", "M", "no_bautizado"], f"guardados con su privilegio, sexo y teléfono ({h})")
        await pg.locator(".toast button").filter(has_text="Deshacer").click(); await pg.wait_for_timeout(500)
        comprobar(await ev("return S.datos.hermanos.lista.length") == antes, "y Deshacer los quita")
        # Hermanos: desde un PDF con apartados
        if os.path.exists(os.path.join(fx, "lista.pdf")):
            await pg.locator("[data-a=nuevo]").click(); await pg.wait_for_timeout(300)
            async with pg.expect_file_chooser() as fc:
                await pg.locator(".velo button").filter(has_text="Desde un archivo").first.click()
            await (await fc.value).set_files(os.path.join(fx, "lista.pdf")); await pg.wait_for_timeout(2500)
            privs = await pg.locator(".imp-fila [data-priv]").evaluate_all("l=>l.map(x=>x.value)")
            sexos = await pg.locator(".imp-fila [data-sexo]").evaluate_all("l=>l.map(x=>x.value)")
            comprobar(privs == ["anciano", "anciano", "siervo", "bautizado", "bautizado", "no_bautizado"] and sexos[3:5] == ["M", "M"],
                      f"del PDF: los apartados dan el privilegio y si son hermanas ({privs}, {sexos})")
            await foto("6-hermanos-del-pdf")
            await pg.locator(".velo .pie button").filter(has_text="Cancelar").click(); await pg.wait_for_timeout(300)
        comprobar(not err, f"sin errores ({err})")
async def diseno_servicios(b):
    """1.0.99: «Diseño de la tabla» de Servicios: cuántos, orden y nombre; igual en la tabla, al rellenar y en el PDF."""
    print("Diseño de la tabla de servicios")
    for ancho in (1300, 390):
        ctx, pg, err = await pagina(b, ancho)
        await pg.goto(WEB + "index.html#servicios"); await pg.wait_for_timeout(900)
        await abrir_lateral(pg)
        await pg.click(".lateral [data-a=diseno]:visible"); await pg.wait_for_timeout(300)
        for _ in range(2): await pg.click(".sd-fila[data-pu=acomodador] [data-a=mas]")
        await pg.click(".sd-fila[data-pu=micros] [data-a=sube]")
        await pg.fill(".sd-fila[data-pu=plataforma] input", "Escenario"); await pg.press(".sd-fila[data-pu=plataforma] input", "Tab")
        await pg.click(".dlg-serv-diseno .pie .acento"); await pg.wait_for_timeout(600)
        r = await pg.evaluate("""(async()=>{const S=await import('./js/store.js');const L=await import('./js/logica.js');
          const mier=L.miercolesServicios(2027,1)[0]; const n=L.rellenarServicios([mier],S.datos.servicios,()=>null,S.datos.hermanos,S.datos.cfg,()=>0.5);
          return {n:L.cuantos(S.datos.cfg).acomodador, orden:L.ordenPuestos(S.datos.cfg), ac:(S.datos.servicios[mier].acomodador||[]).filter(Boolean).length}})()""")
        comprobar(r["n"] == 4 and r["orden"][1] == "micros" and r["ac"] == 4, f"{ancho}px: 4 acomodadores y micros delante (al rellenar)")
        if ancho > 600:
            cab = await pg.eval_on_selector_all(".tabla-serv thead th", "e=>e.map(x=>x.textContent.trim())")
            comprobar("ESCENARIO" in cab and cab.index("MICROS") < cab.index("ACOMODADOR"), "la tabla sigue el diseño")
        else:
            k = await pg.eval_on_selector(".sm-semana .sm-fila[style*='93b6e0']", "e=>e.querySelectorAll('button').length")
            comprobar(k == 4, "en el móvil, 4 acomodadores")
        nb = await pg.evaluate("(async()=>{const m=await import('./js/servicios.js');return (await m.pdfServicios()).length})()")
        comprobar(nb > 1000, f"{ancho}px: PDF con el diseño")
        campos = await pg.evaluate("(async()=>{const P=await import('./js/plantillas.js');return P.TIPOS.servicios.campos.map(c=>c.k)})()")
        comprobar("acom4" in campos and "micro3" not in campos, "la plantilla propia tiene «Acomodador 4»")
        comprobar(not err, f"{ancho}px: sin errores ({err[:1]})")
        await ctx.close()


async def quitar_columnas(b):
    """1.0.136: en «Diseño de la tabla» se quita una columna y se vuelve a poner; los nombres no se pierden."""
    print("Quitar columnas de la tabla de servicios")
    cap = os.environ.get("ATRIL_CAPTURAS")
    for ancho in (1300, 390):
        nom = "pc" if ancho > 600 else "movil"
        ctx, pg, err = await pagina(b, ancho, aislada=True)
        await pg.add_init_script("Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>{window.copiado=t}}});navigator.share=undefined;")
        await pg.goto(WEB + "index.html#servicios"); await pg.wait_for_timeout(900)
        J = lambda q: "(async()=>{const S=await import('./js/store.js'),L=await import('./js/logica.js'),M=await import('./js/servicios.js');" + q + "})()"
        # con nombres puestos en todas las semanas que se ven
        await pg.evaluate(J("""const hoy=L.partes(L.hoyIso());const ms=[0,1].flatMap(k=>{const n=hoy.a*12+hoy.m-1+k;return L.miercolesServicios(Math.floor(n/12),n%12+1)});
          L.rellenarServicios(ms,S.datos.servicios,()=>null,S.datos.hermanos,S.datos.cfg,()=>0.5);S.guardar('servicios');S.guardarYa();"""))
        await pg.reload(); await pg.wait_for_timeout(900)
        antes = await pg.evaluate(J("return JSON.stringify(S.datos.servicios)"))
        columnas = lambda: pg.eval_on_selector_all(".tabla-serv thead" if ancho > 600 else ".sm-semana", "(e,m)=>[...e.find(x=>!x.querySelector('.sm-asam')).querySelectorAll(m)].map(x=>x.textContent.trim().toUpperCase())", "th" if ancho > 600 else ".sm-que")
        if cap: await pg.screenshot(path=f"{cap}/1-antes-{nom}.png")
        await abrir_lateral(pg)
        await pg.click(".lateral [data-a=diseno]:visible"); await pg.wait_for_timeout(300)
        for pu in ("oracion", "plataforma"): await pg.click(f".sd-fila[data-pu={pu}] [data-a=quitar]")
        if cap: await pg.wait_for_timeout(300); await pg.screenshot(path=f"{cap}/2-diseno-{nom}.png")
        await pg.click(".dlg-serv-diseno .pie .acento"); await pg.wait_for_timeout(600)
        v = await columnas()
        comprobar("ORACIÓN" not in v and "PLATAFORMA" not in v and "MICROS" in v, f"{ancho}px: las columnas quitadas no salen ({v})")
        aviso = await pg.locator(".serv-quitadas").inner_text()
        comprobar("Oración" in aviso and "Plataforma" in aviso, f"{ancho}px: se avisa de las columnas quitadas ({aviso!r})")
        if cap: await pg.screenshot(path=f"{cap}/3-despues-{nom}.png")
        comprobar(await pg.evaluate(J("return JSON.stringify(S.datos.servicios)")) == antes, f"{ancho}px: los nombres guardados no cambian")
        textos = await pg.evaluate(J("""const P=await import('./js/pdfs.js');const u=await M.pdfServicios();return (await P.textoDePdf(u)).texto.toUpperCase()"""))
        comprobar("MICROS" in textos and "PLATAFORMA" not in textos and "ORACIÓN" not in textos, f"{ancho}px: el PDF sale sin esas columnas")
        # 1.0.137: con plantilla propia tampoco sale (hecha en Atril: ni el título ni el hueco; con hoja de fondo: los nombres)
        pdfs = await pg.evaluate(J("""const P=await import('./js/plantillas.js'),PDF=await import('./js/pdfs.js');
          const copia=JSON.stringify(S.datos.servicios),res={};
          for(const sv of Object.values(S.datos.servicios)){sv.plataforma=['Zacarias Oculto'];sv.micros=['Benito Visible','Tomas Visible'];}
          const cv=document.createElement('canvas');cv.width=300;cv.height=424;const c2=cv.getContext('2d');c2.fillStyle='#fff';c2.fillRect(0,0,300,424);
          const hecha=P.nueva('servicios'),foto={...P.nueva('servicios'),fondo:cv.toDataURL('image/jpeg').split(',')[1]};
          for(const [k,p] of [['normal',null],['hecha',hecha],['foto',foto]]){
            if(p)P.guardarPlantilla('servicios',p);
            const guardada=JSON.stringify(P.plantilla('servicios')||null);
            const ver=async()=>{const u=await M.pdfServicios();const [im]=await PDF.renderizar(u.slice(0),900,[1]);return {texto:(await PDF.textoDePdf(u)).texto.toUpperCase(),img:im.toDataURL('image/png')}};
            const con=await ver();const q=S.datos.cfg.serv_ocultas;delete S.datos.cfg.serv_ocultas;const sin=await ver();S.datos.cfg.serv_ocultas=q;
            res[k]={con,sin,igual:JSON.stringify(P.plantilla('servicios')||null)===guardada};
          }
          delete S.datos.cfg.plantillas.servicios;S.guardar('cfg');S.datos.servicios=JSON.parse(copia);S.guardar('servicios');S.guardarYa();return res"""))
        for k, r in pdfs.items():
            x, y = r["con"]["texto"], r["sin"]["texto"]
            comprobar("OCULTO" in y and "PLATAFORMA" in y, f"{ancho}px: PDF ({k}) con todas las columnas, sale todo")
            comprobar("OCULTO" not in x and "BENITO" in x, f"{ancho}px: PDF ({k}): los nombres de la columna quitada no salen")
            comprobar("PLATAFORMA" not in x and "ORACIÓN" not in x and "MICROS" in x, f"{ancho}px: PDF ({k}): ni su título")
            comprobar(r["igual"], f"{ancho}px: PDF ({k}): la plantilla guardada no se toca")
            if cap:
                import base64
                for c in ("con", "sin"): open(f"{cap}/pdf-{k}-{'quitadas' if c == 'con' else 'todas'}.png", "wb").write(base64.b64decode(r[c]["img"].split(",")[1]))
        wa = await pg.evaluate(J("return M.textoMes()"))
        comprobar("Micrófonos" in wa and "Plataforma" not in wa and "Oración" not in wa, f"{ancho}px: el texto para WhatsApp, tampoco")
        # todas menos una: la última no se puede quitar, y el PDF sale igual
        await pg.click(".serv-quitadas button"); await pg.wait_for_timeout(300)
        for pu in ("acomodador", "micros", "audio"): await pg.click(f".sd-fila[data-pu={pu}] [data-a=quitar]")
        comprobar(await pg.locator(".sd-fila[data-pu=atalaya] [data-a=quitar]").is_disabled() and await pg.locator(".sd-fila[data-pu=atalaya] [data-a=menos]").is_disabled(), f"{ancho}px: la última columna no se puede quitar")
        comprobar(await pg.evaluate(J("return (await M.pdfServicios()).length")) > 1000, f"{ancho}px: PDF con una sola columna")
        for pu in ("oracion", "acomodador", "micros", "audio", "plataforma"): await pg.click(f".sd-fila[data-pu={pu}] [data-a=poner]")
        await pg.click(".dlg-serv-diseno .pie .acento"); await pg.wait_for_timeout(500)
        v = await columnas()
        comprobar("ORACIÓN" in v and "PLATAFORMA" in v and not await pg.locator(".serv-quitadas").count(), f"{ancho}px: al volver a ponerlas, todo como antes")
        comprobar(await pg.evaluate(J("return JSON.stringify(S.datos.servicios)")) == antes, f"{ancho}px: y con los mismos nombres")
        comprobar(await pg.evaluate("document.documentElement.scrollWidth<=innerWidth"), f"{ancho}px: la página no se desborda")
        comprobar(not err, f"{ancho}px: sin errores ({err[:1]})")
        await ctx.close()


async def cada_reunion(b):
    """1.0.100: «Cada reunión, otros hermanos», acomodadores con «Entrada»/«Auditorio» y sin «Cómo va el reparto»."""
    print("Cada reunión, otros hermanos y sitio de los acomodadores")
    cap = os.environ.get("ATRIL_CAPTURAS")
    for ancho in (1300, 390):
        ctx, pg, err = await pagina(b, ancho)
        await pg.goto(WEB + "index.html#servicios"); await pg.wait_for_timeout(900)
        await abrir_lateral(pg)
        textos = await pg.locator(".lateral:visible").last.inner_text()
        comprobar("Cómo va el reparto" not in textos and "Cada reunión, otros hermanos" in textos, f"{ancho}px: en «⋯» ya no está «Cómo va el reparto» y sí la opción nueva")
        await pg.click(".lateral [data-a=diseno]:visible"); await pg.wait_for_timeout(300)
        await pg.check(".sd-sitios input"); await pg.wait_for_timeout(200)
        chips = await pg.locator(".sd-chips button").all_inner_texts()
        comprobar(chips == ["1. Entrada", "2. Auditorio"], f"{ancho}px: 2 acomodadores, uno a la entrada y otro al auditorio ({chips})")
        await pg.click(".sd-fila[data-pu=acomodador] [data-a=mas]"); await pg.wait_for_timeout(200)
        chips = await pg.locator(".sd-chips button").all_inner_texts()
        comprobar(len(chips) == 3, f"{ancho}px: con 3 acomodadores se adapta ({chips})")
        await pg.click(".sd-fila[data-pu=acomodador] [data-a=menos]"); await pg.wait_for_timeout(200)
        await pg.check(".sd-cada input"); await pg.wait_for_timeout(400)
        if cap: await pg.screenshot(path=f"{cap}/1-diseno-{'pc' if ancho > 600 else 'movil'}.png")
        await pg.click(".dlg-serv-diseno .pie .acento"); await pg.wait_for_timeout(500)
        await abrir_lateral(pg)
        await pg.locator(".lateral [data-a=rellenar]:visible").first.click(); await pg.wait_for_timeout(400)
        if await pg.locator("text=Repartir todo de nuevo").count():
            await pg.click("text=Repartir todo de nuevo")
        await pg.wait_for_timeout(2500)
        r = await pg.evaluate("""(async()=>{const S=await import('./js/store.js');const L=await import('./js/logica.js');
          const hoy=L.hoyIso(); let ent=0, fin=0, rep=0, tot=0;
          const ms=Object.keys(S.datos.servicios).filter(m=>L.diaFinde(m,5)>=hoy).sort();
          ms.forEach((m,k)=>{const sv=S.datos.servicios[m]; if(sv.asamblea) return;
            const e=L.nombresServicio(sv,'entre'), f=L.nombresServicio(sv,'finde'); ent+=e.length; fin+=f.length;
            tot+=f.length; rep+=f.filter(n=>e.includes(n)).length;});
          return {ent, fin, rep, tot}})()""")
        comprobar(r["fin"] > 0 and r["ent"] > 0, f"{ancho}px: al rellenar, el miércoles y el sábado van aparte ({r})")
        comprobar(r["rep"] <= r["tot"] * 0.05, f"{ancho}px: el sábado casi nadie repite del miércoles ({r['rep']} de {r['tot']})")
        if ancho > 600:
            etq = await pg.locator(".tabla-serv td.nombre-c .n small", has_text="Entrada").count()
            comprobar(etq > 0, "en la tabla sale «Entrada» en pequeño")
            fin = await pg.locator(".tabla-serv tr.fin-semana td.nombre-c[style*='93b6e0']").count()
            comprobar(fin > 0, "los acomodadores del sábado en su propia fila")
            if cap:
                await pg.evaluate("document.querySelectorAll('.toast').forEach(e=>e.remove())")
                await pg.locator(".tabla-serv tr.semana-ini:not(.pasada)").first.scroll_into_view_if_needed()
                await pg.screenshot(path=f"{cap}/2-tabla-pc.png")
        else:
            etq = await pg.locator(".sm-semana .sm-etq", has_text="Entrada").count()
            comprobar(etq > 0, "en el móvil sale «Entrada» en pequeño")
        # al elegir a mano el acomodador del sábado, quien está el miércoles sale al final
        info = await pg.evaluate("""(async()=>{const S=await import('./js/store.js');const L=await import('./js/logica.js');
          const hoy=L.hoyIso(); const m=Object.keys(S.datos.servicios).filter(x=>L.diaFinde(x,5)>=hoy&&!S.datos.servicios[x].asamblea).sort()[0];
          return {m, e:L.nombresServicio(S.datos.servicios[m],'entre')}})()""")
        if ancho > 600:
            fila = pg.locator(".tabla-serv tr.fin-semana:not(.pasada)").nth(0)
            await fila.locator("td.nombre-c[style*='93b6e0'] button.n").first.click()
        else:
            await ver_semana(pg, info["m"], "finde")
            if cap:
                await pg.evaluate("document.querySelectorAll('.toast').forEach(e=>e.remove())")
                await pg.locator(".sm-fila[style*='93b6e0']").scroll_into_view_if_needed()
                await pg.screenshot(path=f"{cap}/2-tabla-movil.png")
            await pg.locator(".sm-fila[style*='93b6e0'] button").first.click()
        await pg.wait_for_timeout(400)
        await pg.eval_on_selector(".es-todos", "e=>e.open=true"); await pg.wait_for_timeout(200)
        txt = await pg.locator(".es-todos .res").inner_text()
        comprobar("Ya está en la reunión del" in txt, f"{ancho}px: al elegir, avisa de quien ya está en la reunión de al lado")
        recom = await pg.locator(".es-recom .es-boton b").all_inner_texts()
        comprobar(not any(n in info["e"] for n in recom), f"{ancho}px: no recomienda a los del miércoles ({recom})")
        if cap:
            await pg.evaluate("document.querySelectorAll('.toast').forEach(e=>e.remove())")
            await pg.locator(".es-todos .res .persona .s", has_text="Ya está en la reunión del").first.scroll_into_view_if_needed()
            await pg.screenshot(path=f"{cap}/3-elegir-{'pc' if ancho > 600 else 'movil'}.png")
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
        nb = await pg.evaluate("(async()=>{const m=await import('./js/servicios.js');return (await m.pdfServicios()).length})()")
        comprobar(nb > 1000, f"{ancho}px: PDF con cada reunión aparte")
        if cap and ancho > 600:
            import base64
            b64 = await pg.evaluate("(async()=>{const m=await import('./js/servicios.js');const u=await m.pdfServicios();let s='';for(const x of u)s+=String.fromCharCode(x);return btoa(s)})()")
            open(f"{cap}/servicios.pdf", "wb").write(base64.b64decode(b64))
        comprobar(not err, f"{ancho}px: sin errores ({err[:1]})")
        await ctx.close()


async def turnos_linea(b):
    """1.0.138: cada turno es una línea que se abre al tocarla; quitar se puede deshacer y las horas al revés no se guardan."""
    print("Turnos: cada turno en una línea")
    cap = os.environ.get("ATRIL_CAPTURAS")
    for ancho in (1300, 390):
        nom = "pc" if ancho > 600 else "movil"
        ctx, pg, err = await pagina(b, ancho, aislada=True)
        pg.set_default_timeout(6000)
        await pg.evaluate("""async()=>{const S=await import('./js/store.js');S.datos.cfg.grupos_campo={n:4,resp:{}};
          S.datos.cfg.ppoc={zonas:['Plaza Mayor','Mercado','Paseo de la Estación de Autobuses'],meses:{},turnos:[[1,'10:00','12:30',0,2],[1,'18:00','20:00',1,3],[3,'10:00','12:30',2,1],[5,'10:00','12:30',0,0]].map((x,i)=>({id:'t'+i,dia:x[0],ini:x[1],fin:x[2],zona:['Plaza Mayor','Mercado','Paseo de la Estación de Autobuses'][x[3]],plazas:x[4],grupo:x[0]===5}))};
          S.guardar('cfg');S.guardarYa();}""")
        await pg.goto(WEB + "index.html#ppoc/turnos"); await pg.reload(); await pg.wait_for_timeout(800)
        guardados = lambda: pg.evaluate("(async()=>{const S=await import('./js/store.js');return S.datos.cfg.ppoc.turnos})()")
        lineas = pg.locator(".ppoc-turno .ppoc-fila-linea")
        comprobar(await lineas.count() == 4 and await pg.locator(".ppoc-turno .ppoc-fila-edit").count() == 0, f"{ancho}px: 4 turnos, cerrados")
        if not await lineas.count(): await ctx.close(); continue
        txt = " ".join((await lineas.first.inner_text()).split())
        comprobar(all(x in txt for x in ("Martes", "10:00", "12:30", "Plaza Mayor", "2 hermanos")), f"{ancho}px: la línea dice día, horas, zona y cuántos ({txt!r})")
        comprobar("responsable del grupo" in await lineas.last.inner_text(), f"{ancho}px: y si va solo el responsable del grupo")
        cortes = "(xs)=>xs.filter(x=>x.scrollWidth>x.clientWidth+1||x.scrollHeight>x.clientHeight+1).length"
        comprobar(await pg.locator(".ppoc-turno .ppoc-fila-linea, .ppoc-turno .ppoc-fila-linea span").evaluate_all(cortes) == 0, f"{ancho}px: nada cortado")
        altos = await lineas.evaluate_all("(xs)=>xs.map(x=>Math.round(x.getBoundingClientRect().height))")
        comprobar(max(altos) <= 110, f"{ancho}px: cada línea es baja ({altos})")
        if cap: await pg.locator(".ppoc-turnos").scroll_into_view_if_needed(); await pg.screenshot(path=f"{cap}/1-lineas-{nom}.png", full_page=True)
        await lineas.first.click(); await pg.wait_for_timeout(200)
        t = pg.locator(".ppoc-turno").first
        comprobar(await pg.locator(".ppoc-turno .ppoc-fila-edit").count() == 1 and await lineas.first.get_attribute("aria-expanded") == "true", f"{ancho}px: al tocarla se abre")
        ancho_caja = await t.locator(".dia").evaluate("x=>x.getBoundingClientRect().width")
        comprobar(ancho_caja >= 120, f"{ancho}px: el día cabe ({ancho_caja:.0f}px)")
        # horas al revés: se avisa y no se guarda; al arreglarlo, sí
        await t.locator(".ini").fill("18:00"); await t.locator(".ini").dispatch_event("change"); await pg.wait_for_timeout(200)
        comprobar(await t.locator(".ppoc-error-hora").is_visible() and (await guardados())[0]["ini"] == "10:00", f"{ancho}px: si acaba antes de empezar, avisa y no lo guarda")
        if cap: await pg.screenshot(path=f"{cap}/2-abierto-aviso-{nom}.png", full_page=True)
        await t.locator(".fin").fill("18:00"); await t.locator(".fin").dispatch_event("change"); await pg.wait_for_timeout(200)
        comprobar(await t.locator(".ppoc-error-hora").is_visible() and (await guardados())[0]["fin"] == "12:30", f"{ancho}px: a la misma hora, tampoco")
        await t.locator(".fin").fill("19:30"); await t.locator(".fin").dispatch_event("change"); await pg.wait_for_timeout(200)
        g = (await guardados())[0]
        comprobar(not await t.locator(".ppoc-error-hora").is_visible() and (g["ini"], g["fin"]) == ("18:00", "19:30"), f"{ancho}px: bien puestas, se guardan las dos")
        comprobar("19:30" in await lineas.first.inner_text(), f"{ancho}px: y la línea cambia")
        # quitar y deshacer
        antes = await guardados()
        await t.locator(".quitar").click(); await pg.wait_for_timeout(300)
        comprobar(len(await guardados()) == 3, f"{ancho}px: se quita el turno")
        await pg.locator("#avisos .toast-deshacer").click(); await pg.wait_for_timeout(300)
        comprobar(await guardados() == antes, f"{ancho}px: y Deshacer lo devuelve igual")
        await pg.click(".ppoc-turnos [data-a=nuevo]"); await pg.wait_for_timeout(300)
        comprobar(await pg.locator(".ppoc-turno .ppoc-fila-edit").count() == 1 and len(await guardados()) == 5, f"{ancho}px: el turno nuevo sale abierto")
        comprobar(await pg.evaluate("document.documentElement.scrollWidth<=innerWidth"), f"{ancho}px: la página no se desborda")
        comprobar(not err, f"{ancho}px: sin errores ({err[:1]})")
        await ctx.close()


async def salidas_veces(b):
    """1.0.146: quién sale en cada salida y cuántas veces al mes, con la vista previa y los grupos en el mes."""
    print("Salidas: veces al mes")
    cap = os.environ.get("ATRIL_CAPTURAS")
    for ancho in (1300, 390):
        nom = "pc" if ancho > 600 else "movil"
        ctx, pg, err = await pagina(b, ancho, aislada=True)
        pg.set_default_timeout(6000)
        await pg.evaluate("""async()=>{const S=await import('./js/store.js');S.datos.cfg.grupos_campo={n:4,resp:{}};
          S.datos.cfg.ppoc={zonas:[],meses:{},turnos:[],salidasCongregacion:[{id:'s0',dia:2,hora:'10:00',lugar:'Salón del Reino'},{id:'s1',dia:5,hora:'10:00',lugar:'Salón del Reino',reglas:[{id:'a',quien:'todos',grupos:[],veces:1,cuando:1},{id:'b',quien:'grupos',grupos:[1,2],veces:2,cuando:0},{id:'c',quien:'grupos',grupos:[3,4],veces:1,cuando:'resto'}]}]};S.datos.cfg.ppoc_lugares=['Salón del Reino','Parque Norte'];
          S.guardar('cfg');S.guardarYa();}""")
        await pg.goto(WEB + "index.html#ppoc/salidas"); await pg.reload(); await pg.wait_for_timeout(800)
        # al mes que viene, para que todo esté por venir
        await pg.locator(".ppoc-mes button").last.click(); await pg.wait_for_timeout(300)
        reglas = lambda: pg.evaluate("(async()=>{const S=await import('./js/store.js');return S.datos.cfg.ppoc.salidasCongregacion[1].reglas||[]})()")
        filas = pg.locator(".ppoc-sem")
        textos = lambda: pg.locator(".ppoc-sem .quien").evaluate_all("(xs)=>xs.map(x=>x.textContent.replaceAll('\u00a0',' '))")
        async def abrir(n):
            if "abierta" not in (await filas.nth(n - 1).get_attribute("class")): await filas.nth(n - 1).locator(".ppoc-sem-linea").click(); await pg.wait_for_timeout(200)
        cuantos = await pg.evaluate("(async()=>{const X=await import('./js/predicacion/ppoc-logica.js');const L=await import('./js/logica.js');let [a,m,d]=L.hoyIso().split('-').map(Number);m+=d>20?2:1;if(m>12){m-=12;a++}return X.diasDelMes(a,m).filter(f=>L.diaSemana(f)===5).length})()")
        comprobar(await pg.locator(".ppoc-fila-edit").count() == 0, f"{ancho}px: con dos salidas, ninguna abierta")
        await pg.locator(".ppoc-salida-semanal .ppoc-fila-linea").nth(1).click()
        # lo configurado de antes se ve como semanas, y al mirarlo no cambia nada
        v = await textos()
        comprobar(len(v) == 5 and v[0] == "Toda la congregación" and v.count("Grupos 1 y 2") == 2 and "Sin elegir" not in v and "Hasta ahora Atril elegía" in await pg.locator(".ppoc-reglas").inner_text(), f"{ancho}px: lo de antes se ve por semanas ({v})")
        comprobar([r["cuando"] for r in await reglas()] == [1, 0, "resto"], f"{ancho}px: y sigue guardado igual")
        comprobar(not await pg.locator(".ppoc-datos").is_visible(), f"{ancho}px: el día, la hora y el lugar, recogidos")
        if cap: await pg.screenshot(path=f"{cap}/1-semanas-{nom}.png", full_page=True)
        # cambiar una: se quedan todas fijas
        await abrir(3); await filas.nth(2).locator("[data-q=grupos]").click(); await pg.wait_for_timeout(200)
        if await filas.nth(2).locator(".pildora.activa", has_text="Grupo 3").count() == 0: await filas.nth(2).locator(".pildora", has_text="Grupo 3").click(); await pg.wait_for_timeout(200)
        if await filas.nth(2).locator(".pildora.activa", has_text="Grupo 4").count(): await filas.nth(2).locator(".pildora", has_text="Grupo 4").click(); await pg.wait_for_timeout(200)
        for x in ("Grupo 1", "Grupo 2"):
            if await filas.nth(2).locator(".pildora.activa", has_text=x).count(): await filas.nth(2).locator(".pildora", has_text=x).click(); await pg.wait_for_timeout(200)
        await filas.nth(2).locator(".sem-lugar").select_option("Parque Norte"); await pg.wait_for_timeout(200)
        w = await textos(); g = await reglas()
        comprobar(w == v[:2] + ["Grupo 3"] + v[3:] and [r["cuando"] for r in g] == [1, 2, 3, 4, 5] and len({r["id"] for r in g}) == 5 and g[2]["lugar"] == "Parque Norte", f"{ancho}px: se cambia una y las demás se quedan como estaban ({w}, {g})")
        comprobar(await filas.nth(2).locator(".donde").inner_text() == "Parque Norte", f"{ancho}px: la semana dice su lugar")
        comprobar(await pg.evaluate("document.documentElement.scrollWidth<=innerWidth"), f"{ancho}px: la página no se desborda")
        if cap: await pg.screenshot(path=f"{cap}/2-una-abierta-{nom}.png", full_page=True)
        await abrir(5); await filas.nth(4).locator("[data-q=nada]").click(); await pg.wait_for_timeout(200)
        comprobar((await textos())[4] == "Sin elegir" and len(await reglas()) == 4, f"{ancho}px: una semana se puede dejar sin elegir")
        await filas.nth(4).locator("[data-q=turno]").click(); await pg.wait_for_timeout(200)
        v = w[:4] + ["Grupo 1"]; v = v[:cuantos]
        # rellenar: los grupos salen en el mes
        await pg.click('.ppoc-seg [data-p=mes]'); await pg.wait_for_timeout(500)
        if not await pg.locator("[data-a=rellenar]:visible").count(): await pg.locator("[data-a=abrir-opciones]:visible").click(); await pg.wait_for_timeout(300)
        await pg.locator("[data-a=rellenar]:visible").first.click()
        await pg.wait_for_timeout(400)
        comprobar([x.replace("\u00a0", " ") for x in await pg.locator(".ppoc-quienes").all_inner_texts()] == v, f"{ancho}px: en el mes sale lo mismo que en las semanas")
        comprobar("Parque Norte" in await pg.locator(".ppoc-sal", has=pg.locator(".ppoc-quienes")).nth(2).inner_text(), f"{ancho}px: y en su lugar")
        comprobar(await pg.locator(".ppoc-sal, .ppoc-sal span").evaluate_all("(xs)=>xs.filter(x=>x.scrollWidth>x.clientWidth+1&&getComputedStyle(x).display!=='inline').length") == 0, f"{ancho}px: nada cortado en el calendario")
        if cap: await pg.evaluate("document.querySelectorAll('.toast').forEach(e=>e.remove())")
        if cap: await pg.screenshot(path=f"{cap}/3-mes-{nom}.png", full_page=ancho > 600)
        # un día suelto
        await pg.locator(".ppoc-sal", has=pg.locator(".ppoc-quienes")).nth(1).click(); await pg.wait_for_timeout(300)
        await pg.locator(".velo .ppoc-elige-grupos .pildora", has_text="Grupo 4").click()
        if cap: await pg.screenshot(path=f"{cap}/4-un-dia-{nom}.png")
        await pg.locator(".velo .pie .btn.acento").click(); await pg.wait_for_timeout(300)
        comprobar("4" in (await pg.locator(".ppoc-quienes").all_inner_texts())[1], f"{ancho}px: se cambia un día suelto")
        # cambiar las reglas con el mes ya hecho: se ofrece ponerlo, y se puede deshacer
        await pg.click('.ppoc-seg [data-p=salidas]'); await pg.wait_for_timeout(500)
        if not await pg.locator(".poner-plan").count(): await pg.locator(".ppoc-salida-semanal .ppoc-fila-linea").nth(1).click(); await pg.wait_for_timeout(200)
        await pg.click(".poner-plan"); await pg.wait_for_timeout(300)
        comprobar(await pg.locator(".poner-plan").count() == 0, f"{ancho}px: «Ponerlo así» cambia el mes")
        await pg.locator("#avisos .toast-deshacer").last.click(); await pg.wait_for_timeout(300)
        comprobar(await pg.locator(".poner-plan").count() == 1, f"{ancho}px: y Deshacer lo devuelve")
        # el lugar de una semana, con el mes ya hecho: también se ofrece ponerlo
        await pg.click(".poner-plan"); await pg.wait_for_timeout(300)
        await abrir(1); await filas.first.locator(".sem-lugar").select_option("Parque Norte"); await pg.wait_for_timeout(300)
        comprobar(await pg.locator(".poner-plan").count() == 1, f"{ancho}px: cambiar el lugar de una semana se nota en el mes")
        await pg.click(".poner-plan"); await pg.wait_for_timeout(300)
        await filas.first.locator(".sem-lugar").select_option(""); await pg.wait_for_timeout(300); await pg.click(".poner-plan"); await pg.wait_for_timeout(300)
        z = await pg.evaluate("(async()=>{const S=await import('./js/store.js');return Object.values(S.datos.cfg.ppoc.meses).flatMap(m=>m.salidas).filter(s=>s.turno==='s1').map(s=>s.zona)})()")
        comprobar(z[0] == "Salón del Reino" and z[2] == "Parque Norte" and await pg.locator(".poner-plan").count() == 0, f"{ancho}px: y se puede volver al de siempre ({z})")
        nb = await pg.evaluate("""(async()=>{const S=await import('./js/store.js');const m=await import('./js/ppoc.js');const [a,n]=Object.keys(S.datos.cfg.ppoc.meses).filter(k=>S.datos.cfg.ppoc.meses[k].salidas.length)[0].split('-').map(Number);const u=await m.pdfPpoc(S.datos.cfg.ppoc,a,n);let s='';for(const x of u)s+=String.fromCharCode(x);return btoa(s)})()""")
        comprobar(len(nb) > 1000, f"{ancho}px: PDF")
        if cap and ancho > 600:
            import base64
            open(f"{cap}/mes.pdf", "wb").write(base64.b64decode(nb))
        comprobar(not err, f"{ancho}px: sin errores ({err[:1]})")
        await ctx.close()


async def salidas_reparto(b):
    """1.0.158: «Repartir el mes», los grupos de dos en dos (cambiando o fijas) y cambiar las parejas de un día."""
    print("Salidas: repartir el mes, de dos en dos")
    cap = os.environ.get("ATRIL_CAPTURAS")
    for ancho in (1300, 390):
        nom = "pc" if ancho > 600 else "movil"
        ctx, pg, err = await pagina(b, ancho, aislada=True)
        pg.set_default_timeout(6000)
        await pg.evaluate("""async()=>{const S=await import('./js/store.js');const R={};S.datos.hermanos.lista.filter(h=>h.sexo==='H'&&['anciano','siervo'].includes(h.privilegio)).slice(0,4).forEach((h,i)=>{R[i+1]=h.nombre;h.grupo_campo=i+1});
          S.datos.cfg.grupos_campo={n:4,resp:R};S.datos.cfg.ppoc_lugares=['Salón del Reino','Parque Norte'];
          S.datos.cfg.ppoc={zonas:[],meses:{},turnos:[],salidasCongregacion:[{id:'s1',dia:5,hora:'10:00',lugar:'Salón del Reino'}]};
          S.guardar('hermanos');S.guardar('cfg');S.guardarYa();}""")
        await pg.goto(WEB + "index.html#ppoc/salidas"); await pg.reload(); await pg.wait_for_timeout(800)
        await pg.locator(".ppoc-mes button").last.click(); await pg.wait_for_timeout(300)
        comprobar(await pg.locator(".ppoc-fila-edit").count() == 1 and await pg.locator(".ppoc-sem .nada").count() == 5, f"{ancho}px: si solo hay una salida, ya está abierta")
        filas = pg.locator(".ppoc-sem")
        limpia = lambda x: " ".join(x.split())
        semanas = lambda: pg.locator(".ppoc-sem .quien").all_inner_texts()
        donde = lambda n: filas.nth(n - 1).locator(".donde").inner_text()
        con = lambda n: filas.nth(n - 1).locator(".con").inner_text()
        if cap: await pg.screenshot(path=f"{cap}/r0-boton-{nom}.png", full_page=True)
        await pg.click(".usar-reparto"); await pg.wait_for_timeout(300)
        D = "Grupos de dos en dos"
        comprobar(await semanas() == ["Toda la congregación", D, "Cada grupo en su sitio", D, D] and await pg.locator(".usar-reparto").count() == 0, f"{ancho}px: un toque pone todo el mes")
        comprobar(limpia(await con(2)) == limpia(await con(4)) == "Grupos 1 y 2 · Grupos 3 y 4" and await donde(2) == "Salón del Reino", f"{ancho}px: las mismas parejas todo el mes ({await con(2)})")
        rueda = [limpia(x) for x in await pg.locator(".ppoc-rueda span").all_inner_texts()]
        comprobar(len(rueda) == 2 and rueda[0].endswith("Grupos 1 y 2 · Grupos 3 y 4") and rueda[1].endswith("Grupos 1 y 3 · Grupos 2 y 4"), f"{ancho}px: y las del mes que viene ({rueda})")
        comprobar(await pg.evaluate("document.documentElement.scrollWidth<=innerWidth"), f"{ancho}px: Salidas no se desborda")
        await pg.locator(".ppoc-reglas").scroll_into_view_if_needed()
        if cap: await pg.screenshot(path=f"{cap}/r1-reparto-{nom}.png", full_page=True)
        # parejas fijas, elegidas a mano: al cambiar uno, cambia el otro
        await filas.nth(1).locator(".ppoc-sem-linea").click(); await pg.wait_for_timeout(200)
        await pg.locator(".ppoc-sem.abierta .pildora", has_text="Siempre los mismos").click(); await pg.wait_for_timeout(200)
        await pg.locator(".ppoc-sem.abierta .ppoc-parejas select").nth(0).select_option("3"); await pg.wait_for_timeout(200)
        comprobar(await pg.locator(".ppoc-sem.abierta .ppoc-parejas select").nth(2).input_value() == "1", f"{ancho}px: si el 1 va con el 3, el 3 va con el 1")
        libre = await pg.locator(".ppoc-sem.abierta .ppoc-parejas select").nth(1).input_value()
        if libre == "0": await pg.locator(".ppoc-sem.abierta .ppoc-parejas select").nth(1).select_option("4"); await pg.wait_for_timeout(200)
        comprobar(await pg.evaluate("document.documentElement.scrollWidth<=innerWidth"), f"{ancho}px: elegir parejas no se desborda")
        if cap: await pg.screenshot(path=f"{cap}/r2-parejas-{nom}.png", full_page=True)
        comprobar(limpia(await con(2)) == limpia(await con(4)) == "Grupos 1 y 3 · Grupos 2 y 4" and await pg.locator(".ppoc-rueda").count() == 0, f"{ancho}px: esas parejas, en todas las semanas de dos en dos ({await con(4)})")
        # rellenar el mes y cambiar un solo día
        await pg.click(".ppoc-seg [data-p=mes]"); await pg.wait_for_timeout(400)
        if not await pg.locator("[data-a=rellenar]:visible").count(): await pg.locator("[data-a=abrir-opciones]:visible").click(); await pg.wait_for_timeout(300)
        await pg.locator("[data-a=rellenar]:visible").first.click(); await pg.wait_for_timeout(400)
        uno = pg.locator(".ppoc-sal", has_text="Grupos de dos en dos").first
        txt = " ".join((await uno.inner_text()).split())
        comprobar("Grupos 1 y 3 · Salón del Reino" in txt and "Sin encargado" not in txt, f"{ancho}px: cada pareja, con su lugar y su encargado ({txt})")
        comprobar(await pg.locator(".ppoc-sal, .ppoc-sal span").evaluate_all("(xs)=>xs.filter(x=>x.scrollWidth>x.clientWidth+1&&getComputedStyle(x).display!=='inline').length") == 0, f"{ancho}px: nada cortado en el mes")
        await pg.evaluate("document.querySelectorAll('.toast').forEach(e=>e.remove())")
        if cap: await pg.screenshot(path=f"{cap}/r3-mes-{nom}.png", full_page=True)
        wa = await pg.evaluate("""(async()=>{const S=await import('./js/store.js');const P=await import('./js/ppoc.js');const k=Object.keys(S.datos.cfg.ppoc.meses).find(k=>S.datos.cfg.ppoc.meses[k].salidas.length);const [a,m]=k.split('-').map(Number);return P.textoGrupo(S.datos.cfg.ppoc.meses[k],3,a,m)})()""")
        comprobar(" ".join(wa.split()).count("Grupos 1 y 3") == await pg.locator(".ppoc-sal", has_text="Grupos de dos en dos").count() >= 2 and "2 y 4" not in " ".join(wa.split()), f"{ancho}px: el WhatsApp del grupo 3 dice con quién va ({wa!r})")
        await uno.click(); await pg.wait_for_timeout(300)
        await pg.locator(".velo .ppoc-parejas select").nth(0).select_option("2"); await pg.wait_for_timeout(200)
        await pg.locator(".velo .ppoc-parejas select").nth(2).select_option("4"); await pg.wait_for_timeout(200)
        comprobar(await pg.locator(".velo .ppoc-sitio-ed").count() == 2, f"{ancho}px: al editar un día, un lugar y un encargado por pareja")
        if cap: await pg.screenshot(path=f"{cap}/r4-un-dia-{nom}.png")
        await pg.locator(".velo .pie .btn.acento").click(); await pg.wait_for_timeout(300)
        comprobar("Grupos 1 y 2" in " ".join((await uno.inner_text()).split()), f"{ancho}px: se cambia solo ese día")
        # el lugar, por decidir; se pone ese día y al volver a repartir no se pierde
        await pg.click(".ppoc-seg [data-p=salidas]"); await pg.wait_for_timeout(300)
        await pg.locator(".ppoc-sitios-grupo select[data-g=parejas]").select_option("?"); await pg.wait_for_timeout(300)
        comprobar(await pg.locator(".ppoc-sitios-grupo select").count() == 1 and await pg.locator(".ppoc-sitios-grupo select[data-g=parejas]").input_value() == "?" and "Lugar por decidir" in await donde(4), f"{ancho}px: se queda «Por decidir»")
        await filas.nth(2).locator(".ppoc-sem-linea").click(); await pg.wait_for_timeout(200)
        await pg.locator(".ppoc-sitios-grupo select[data-g='2']").select_option("?"); await pg.wait_for_timeout(300)
        comprobar(await donde(3) == "Salón del Reino · Lugar por decidir", f"{ancho}px: y el de un grupo solo")
        comprobar(await pg.evaluate("document.documentElement.scrollWidth<=innerWidth"), f"{ancho}px: los lugares no se desbordan")
        await pg.locator(".ppoc-sitios-grupo").scroll_into_view_if_needed()
        if cap: await pg.screenshot(path=f"{cap}/r5-lugares-{nom}.png")
        await pg.click(".poner-plan"); await pg.wait_for_timeout(400)
        await pg.click(".ppoc-seg [data-p=mes]"); await pg.wait_for_timeout(300)
        uno = pg.locator(".ppoc-sal", has_text="Grupos de dos en dos").first
        comprobar((await uno.inner_text()).count("Lugar por decidir") == 2, f"{ancho}px: en el mes, las parejas con el lugar por decidir")
        cada = pg.locator(".ppoc-sal", has_text="Cada grupo en su sitio").first
        comprobar((await cada.inner_text()).count("Lugar por decidir") == 1, f"{ancho}px: y el grupo 2 cuando va solo")
        wa = await pg.evaluate("""(async()=>{const S=await import('./js/store.js');const P=await import('./js/ppoc.js');const k=Object.keys(S.datos.cfg.ppoc.meses).find(k=>S.datos.cfg.ppoc.meses[k].salidas.length);const [a,m]=k.split('-').map(Number);return P.textoGrupo(S.datos.cfg.ppoc.meses[k],2,a,m)})()""")
        comprobar("Lugar por decidir" in wa, f"{ancho}px: el WhatsApp lo dice ({wa!r})")
        await pg.evaluate("document.querySelectorAll('.toast').forEach(e=>e.remove())")
        if cap:
            await pg.screenshot(path=f"{cap}/r6-por-decidir-{nom}.png", full_page=True)
            pdf = await pg.evaluate("""(async()=>{const S=await import('./js/store.js');const P=await import('./js/ppoc.js');const k=Object.keys(S.datos.cfg.ppoc.meses).find(k=>S.datos.cfg.ppoc.meses[k].salidas.length);const [a,m]=k.split('-').map(Number);return [...await P.pdfPpoc(S.datos.cfg.ppoc,a,m)]})()""")
            open(f"{cap}/mes.pdf", "wb").write(bytes(pdf))
        await uno.click(); await pg.wait_for_timeout(300)
        await pg.locator(".velo .s-lugar").first.fill("Parque Norte")
        await pg.locator(".velo .pie .btn.acento").click(); await pg.wait_for_timeout(300)
        txt = await uno.inner_text()
        comprobar("Parque Norte" in txt and txt.count("Lugar por decidir") == 1, f"{ancho}px: se pone el lugar de una pareja y la otra sigue por decidir")
        await pg.click(".ppoc-seg [data-p=salidas]"); await pg.wait_for_timeout(300)
        comprobar(await pg.locator(".poner-plan").count() == 0, f"{ancho}px: poner el lugar no cuenta como un cambio del reparto")
        comprobar(not err, f"{ancho}px: sin errores ({err[:1]})")
        await ctx.close()


async def salidas_extras(b):
    """1.0.149: extras de las salidas (apagados), cada grupo en su sitio, recuento y WhatsApp de un grupo."""
    print("Salidas: extras")
    cap = os.environ.get("ATRIL_CAPTURAS")
    for ancho in (1300, 390):
        nom = "pc" if ancho > 600 else "movil"
        ctx, pg, err = await pagina(b, ancho, aislada=True)
        pg.set_default_timeout(6000)
        await pg.evaluate("""async()=>{const S=await import('./js/store.js');const R={};S.datos.hermanos.lista.filter(h=>h.privilegio==='anciano').slice(0,3).forEach((h,i)=>{R[i+1]=h.nombre;h.grupo_campo=i+1});
          S.datos.cfg.grupos_campo={n:3,resp:R};S.datos.cfg.ppoc_lugares=['Salón del Reino','Parque Norte'];
          S.datos.cfg.ppoc={zonas:[],meses:{},turnos:[],salidasCongregacion:[{id:'s1',dia:5,hora:'10:00',lugar:'Salón del Reino',reglas:[{id:'a',quien:'grupos',grupos:[1],veces:1,cuando:'resto'}]}]};
          S.guardar('hermanos');S.guardar('cfg');S.guardarYa();}""")
        await pg.goto(WEB + "index.html#ppoc/salidas"); await pg.reload(); await pg.wait_for_timeout(800)
        extras = lambda: pg.evaluate("(async()=>(await import('./js/store.js')).datos.cfg.ppoc_extras||null)()")
        comprobar(await extras() is None and await pg.locator(".ppoc-extras input:checked").count() == 0, f"{ancho}px: los extras empiezan apagados")
        comprobar(not await pg.locator(".ppoc-extras").is_visible() and "Apagados" in await pg.locator("[data-pl=extras] summary").inner_text(), f"{ancho}px: y recogidos")
        await pg.click("[data-pl=extras] summary"); await pg.wait_for_timeout(200)
        await pg.locator(".ppoc-extras [data-x=encGrupo]").check(); await pg.wait_for_timeout(200)
        await pg.locator(".ppoc-extras [data-x=especiales]").check(); await pg.wait_for_timeout(200)
        comprobar(await extras() == {"encGrupo": True, "especiales": True}, f"{ancho}px: se activan y se guardan")
        await pg.locator(".ppoc-mes button").last.click(); await pg.wait_for_timeout(300)
        await pg.locator(".ppoc-sem-linea").first.click(); await pg.wait_for_timeout(200)
        await pg.locator(".ppoc-sem [data-q=cada]").click(); await pg.wait_for_timeout(300)
        await pg.locator(".ppoc-sitio-g select").nth(1).select_option(label="Parque Norte"); await pg.wait_for_timeout(200)
        comprobar((await pg.locator(".ppoc-sem .quien").all_inner_texts())[:2] == ["Cada grupo en su sitio", "Grupo 1"], f"{ancho}px: sale en su semana")
        comprobar(await pg.evaluate("document.documentElement.scrollWidth<=innerWidth"), f"{ancho}px: Salidas no se desborda")
        await pg.locator(".ppoc-sitios-grupo").scroll_into_view_if_needed()
        if cap: await pg.screenshot(path=f"{cap}/x1-salidas-{nom}.png", full_page=ancho > 600)
        await pg.locator(".ppoc-extras").scroll_into_view_if_needed()
        if cap: await pg.screenshot(path=f"{cap}/x2-extras-{nom}.png")
        await pg.click(".ppoc-seg [data-p=mes]"); await pg.wait_for_timeout(400)
        lateral = pg.locator("[data-a=abrir-opciones]:visible")
        if not await pg.locator("[data-a=rellenar]:visible").count(): await lateral.click(); await pg.wait_for_timeout(300)
        await pg.locator("[data-a=rellenar]:visible").first.click(); await pg.wait_for_timeout(400)
        resp = await pg.evaluate("(async()=>(await import('./js/store.js')).datos.cfg.grupos_campo.resp)()")
        primera = " ".join((await pg.locator(".ppoc-sal").first.inner_text()).split())
        comprobar("Grupo 2 · Parque Norte" in primera and all(x in primera for x in resp.values()), f"{ancho}px: cada grupo con su lugar y su responsable ({primera})")
        comprobar(resp["1"] in await pg.locator(".ppoc-sal").nth(1).inner_text(), f"{ancho}px: sale el grupo 1 y dirige su responsable")
        rec = " ".join((await pg.locator(".ppoc-recuento").inner_text()).split())
        comprobar("Grupo 2 1" in rec, f"{ancho}px: recuento por grupo ({rec})")
        comprobar(await pg.locator(".ppoc-sal, .ppoc-sal span").evaluate_all("(xs)=>xs.filter(x=>x.scrollWidth>x.clientWidth+1&&getComputedStyle(x).display!=='inline').length") == 0, f"{ancho}px: nada cortado en el mes")
        await pg.evaluate("document.querySelectorAll('.toast').forEach(e=>e.remove())")
        if cap: await pg.screenshot(path=f"{cap}/x3-mes-{nom}.png", full_page=ancho > 600)
        txt = await pg.evaluate("""(async()=>{const S=await import('./js/store.js');const P=await import('./js/ppoc.js');const k=Object.keys(S.datos.cfg.ppoc.meses).find(k=>S.datos.cfg.ppoc.meses[k].salidas.length);const [a,m]=k.split('-').map(Number);return P.textoGrupo(S.datos.cfg.ppoc.meses[k],2,a,m)})()""")
        comprobar("Parque Norte" in txt and txt.count("10:00") == 1 and resp["2"] in txt and resp["1"] not in txt, f"{ancho}px: el WhatsApp del grupo 2 lleva solo lo suyo ({txt!r})")
        # un día suelto
        await pg.locator(".ppoc-sal").first.click(); await pg.wait_for_timeout(300)
        comprobar(await pg.locator(".velo .ppoc-sitio-ed").count() == 3 and not await pg.locator(".velo .enc").is_visible(), f"{ancho}px: al editar, un lugar y un encargado por grupo")
        if cap: await pg.screenshot(path=f"{cap}/x4-un-dia-{nom}.png")
        await pg.locator(".velo .s-lugar").nth(2).fill("Plaza Sur"); await pg.locator(".velo .pie .btn.acento").click(); await pg.wait_for_timeout(300)
        comprobar("Plaza Sur" in await pg.locator(".ppoc-sal").first.inner_text(), f"{ancho}px: se guarda el cambio")
        await pg.locator(".ppoc-sal").first.click(); await pg.wait_for_timeout(300)
        await pg.locator(".velo .ppoc-elige-grupos .pildora", has_text="Toda la congregación").click(); await pg.wait_for_timeout(200)
        comprobar(await pg.locator(".velo .enc").is_visible() and await pg.locator(".velo .ppoc-sitio-ed").count() == 0, f"{ancho}px: y se puede volver a uno solo")
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
        # el menú del WhatsApp por grupo
        if ancho < 600: await lateral.click(); await pg.wait_for_timeout(300)
        if not await pg.locator("[data-a=wagrupo]:visible").count(): await pg.locator(".lat-mas:visible summary, summary.lat-mas:visible, .lat-mas:visible").first.click(); await pg.wait_for_timeout(200)
        await pg.locator("[data-a=wagrupo]:visible").click(); await pg.wait_for_timeout(300)
        comprobar(await pg.locator(".velo .opcion").count() == 3, f"{ancho}px: «WhatsApp de un grupo» pregunta cuál")
        comprobar(not err, f"{ancho}px: sin errores ({err[:1]})")
        await ctx.close()


async def salidas_linea(b):
    """1.0.138: las salidas de la congregación, en una línea como los turnos; quitar se deshace con su vínculo."""
    print("Salidas: cada salida de la congregación en una línea")
    cap = os.environ.get("ATRIL_CAPTURAS")
    for ancho in (1300, 390):
        nom = "pc" if ancho > 600 else "movil"
        ctx, pg, err = await pagina(b, ancho, aislada=True)
        pg.set_default_timeout(6000)
        await pg.evaluate("""async()=>{const S=await import('./js/store.js');
          S.datos.cfg.ppoc={zonas:['Plaza Mayor'],meses:{},turnos:[{id:'t0',dia:1,ini:'10:00',fin:'12:30',zona:'Plaza Mayor',plazas:2,salidaCongregacion:'s0'}],
            salidasCongregacion:[{id:'s0',dia:1,hora:'10:00',lugar:'Plaza Mayor'},{id:'s1',dia:3,hora:'18:00',lugar:'Salón del Reino de la calle de los Almendros'},{id:'s2',dia:5,hora:'09:30',lugar:''}]};
          S.guardar('cfg');S.guardarYa();}""")
        await pg.goto(WEB + "index.html#ppoc/salidas"); await pg.reload(); await pg.wait_for_timeout(800)
        guardado = lambda: pg.evaluate("(async()=>{const S=await import('./js/store.js');const p=S.datos.cfg.ppoc;return [p.salidasCongregacion,p.turnos]})()")
        lineas, abiertas = pg.locator(".ppoc-salida-semanal .ppoc-fila-linea"), pg.locator(".ppoc-fila-edit")
        comprobar(await lineas.count() == 3 and await abiertas.count() == 0, f"{ancho}px: 3 salidas, cerradas")
        if not await lineas.count(): await ctx.close(); continue
        txt = " ".join((await lineas.first.inner_text()).split())
        comprobar(all(x in txt for x in ("Martes", "10:00", "Plaza Mayor", "Con el turno de 10:00 a 12:30")), f"{ancho}px: la línea dice día, hora, lugar y su turno ({txt!r})")
        comprobar("Falta el lugar" in await lineas.last.inner_text(), f"{ancho}px: avisa si falta el lugar")
        cortes = "(xs)=>xs.filter(x=>x.scrollWidth>x.clientWidth+1||x.scrollHeight>x.clientHeight+1).length"
        comprobar(await pg.locator(".ppoc-salida-semanal .ppoc-fila-linea, .ppoc-salida-semanal .ppoc-fila-linea span").evaluate_all(cortes) == 0, f"{ancho}px: nada cortado")
        altos = await lineas.evaluate_all("(xs)=>xs.map(x=>Math.round(x.getBoundingClientRect().height))")
        comprobar(max(altos) <= 115, f"{ancho}px: cada línea es baja ({altos})")
        if cap: await pg.screenshot(path=f"{cap}/1-salidas-{nom}.png", full_page=True)
        await lineas.nth(1).click()
        s = pg.locator(".ppoc-salida-semanal").nth(1)
        comprobar(await abiertas.count() == 1 and await lineas.nth(1).get_attribute("aria-expanded") == "true", f"{ancho}px: al tocarla se abre")
        if cap: await pg.screenshot(path=f"{cap}/2-salida-abierta-{nom}.png", full_page=True)
        await s.locator(".ver-datos").click()
        await s.locator(".hora").fill("19:15"); await s.locator(".hora").dispatch_event("change")
        # escribir el lugar y tocar directamente otra línea: se guarda y se abre la otra
        comprobar(await s.locator(".lugar-sel option").all_inner_texts() == ["Elige el lugar", "Plaza Mayor", "Salón del Reino de la calle de los Almendros", "Otro lugar…"] and await pg.locator(".ppoc-zonas .pildora").count() == 2 and not await s.locator(".lugar").is_visible(), f"{ancho}px: la lista empieza con los lugares que ya se usan")
        await s.locator(".lugar-sel").select_option(label="Plaza Mayor")
        comprobar((await guardado())[0][1]["lugar"] == "Plaza Mayor" and "Plaza Mayor" in await lineas.nth(1).inner_text(), f"{ancho}px: al elegir una zona, se guarda")
        await s.locator(".lugar-sel").select_option(label="Otro lugar…")
        await s.locator(".lugar").fill("Parque Nuevo"); await lineas.first.click()
        g = (await guardado())[0][1]
        comprobar((g["hora"], g["lugar"]) == ("19:15", "Parque Nuevo") and "Parque Nuevo" in await lineas.nth(1).inner_text() and "19:15" in await lineas.nth(1).inner_text(), f"{ancho}px: los cambios se guardan y salen en la línea")
        comprobar(await lineas.first.get_attribute("aria-expanded") == "true" and await abiertas.count() == 1, f"{ancho}px: se abre la otra y se cierra esta")
        comprobar(await pg.locator(".ppoc-turnos").count() == 0 and await pg.locator(".ppoc-zonas").count() == 1, f"{ancho}px: en Salidas están sus lugares y no los turnos")
        await pg.click("[data-pl=lugares] summary"); await pg.wait_for_timeout(200)
        await pg.locator(".ppoc-zonas input").fill("Mercado"); await pg.locator(".ppoc-zonas .ppoc-nueva button").click(); await pg.wait_for_timeout(200)
        comprobar(await pg.locator(".ppoc-zonas input").is_visible() and "Mercado" in await pg.locator(".ppoc-salida-semanal .lugar-sel option").all_text_contents(), f"{ancho}px: un lugar añadido aquí ya se puede elegir")
        zonas = lambda: pg.evaluate("(async()=>{const S=await import('./js/store.js');return [S.datos.cfg.ppoc.zonas,S.datos.cfg.ppoc_lugares]})()")
        previo = await guardado()
        await pg.locator(".ppoc-zonas .zl .pildora").first.click(); await pg.locator(".velo .pie .btn").last.click(); await pg.wait_for_timeout(300)
        comprobar(await zonas() == [["Plaza Mayor"], ["Salón del Reino de la calle de los Almendros", "Mercado"]] and await guardado() == previo and "Plaza Mayor" in await lineas.first.inner_text(), f"{ancho}px: quitar un lugar no toca las zonas ni vacía salidas ni turnos")
        await pg.locator("#avisos .toast-deshacer").last.click(); await pg.wait_for_timeout(200)
        comprobar(await zonas() == [["Plaza Mayor"], ["Plaza Mayor", "Salón del Reino de la calle de los Almendros", "Mercado"]], f"{ancho}px: y se puede deshacer")
        await pg.locator(".ver-turno").click(); await pg.wait_for_timeout(200)
        comprobar(await pg.locator(".ppoc-turno.abierto").count() == 1 and "Con la salida de las 10:00" in await pg.locator(".ppoc-turno .ppoc-fila-linea").first.inner_text(), f"{ancho}px: «Ver el turno» lo abre, y su línea dice la salida")
        comprobar(await pg.locator(".ppoc-salidas").count() == 0 and await pg.locator(".ppoc-zonas").count() == 1, f"{ancho}px: en Turnos están las zonas y no las salidas")
        comprobar("Mercado" not in await pg.locator(".ppoc-turno .zona option").all_inner_texts() and await pg.locator(".ppoc-zonas .pildora").count() == 1, f"{ancho}px: y no sale en los turnos")
        await pg.locator(".ppoc-zonas input").fill("Estación"); await pg.locator(".ppoc-zonas .ppoc-nueva button").click(); await pg.wait_for_timeout(200)
        await pg.locator(".ppoc-turno .zona").select_option("Estación"); await pg.wait_for_timeout(200)
        g = await guardado()
        comprobar(g[1][0]["salidaCongregacion"] == "s0" and g[1][0]["zona"] == "Estación" and g[0][0]["lugar"] == "Plaza Mayor" and "Con la salida de las 10:00, en Plaza Mayor" in await pg.locator(".ppoc-turno .ppoc-fila-linea").first.inner_text(), f"{ancho}px: siguen unidos con lugares distintos")
        if cap: await pg.screenshot(path=f"{cap}/3-turnos-{nom}.png", full_page=True)
        seg = await pg.locator(".ppoc-seg").evaluate("x=>[x.children.length,x.scrollWidth-x.clientWidth]")
        comprobar(seg[0] == 6 and seg[1] <= 1, f"{ancho}px: los seis apartados caben ({seg})")
        await pg.click(".ppoc-seg [data-p=salidas]"); await pg.wait_for_timeout(200)
        await lineas.first.click(); await pg.wait_for_timeout(200)
        antes = await guardado()
        await pg.locator(".ppoc-salida-semanal .quitar").click(); await pg.wait_for_timeout(200)
        x = await guardado()
        comprobar(len(x[0]) == 2 and "salidaCongregacion" not in x[1][0], f"{ancho}px: se quita la salida y su vínculo")
        await pg.locator("#avisos .toast-deshacer").last.click(); await pg.wait_for_timeout(200)
        comprobar(await guardado() == antes, f"{ancho}px: Deshacer la devuelve, con su turno")
        # 1.0.152: la papelera de la línea; si ya está puesta en el mes, pregunta si se quita también de ahí
        await pg.evaluate("""async()=>{const S=await import('./js/store.js');const p=S.datos.cfg.ppoc;const f=new Date();f.setDate(f.getDate()+400);while(f.getDay()!==2)f.setDate(f.getDate()+1);
          const d=f.toISOString().slice(0,10);p.meses={'2020-01':{festivos:[],salidas:[{id:'vieja',turno:'s0',tipo:'salida_congregacion',f:'2020-01-07',ini:'10:00',fin:'',zona:'Plaza Mayor',plazas:0,grupo:false,enc:'',hs:[]}]},
            [d.slice(0,7)]:{festivos:[],salidas:[{id:'nueva',turno:'s0',tipo:'salida_congregacion',f:d,ini:'10:00',fin:'',zona:'Plaza Mayor',plazas:0,grupo:false,enc:'',hs:[]},
              {id:'carro',turno:'t0',f:d,ini:'10:00',fin:'12:30',zona:'Estación',plazas:2,grupo:false,salidaCongregacion:'s0',otroLugar:true,enc:'',hs:[]}]}};S.guardar('cfg');S.guardarYa();}""")
        await pg.goto(WEB + "index.html#ppoc/salidas"); await pg.reload(); await pg.wait_for_timeout(800)
        puestas = lambda: pg.evaluate("(async()=>{const S=await import('./js/store.js');return Object.keys(S.datos.cfg.ppoc.meses).sort().flatMap(k=>S.datos.cfg.ppoc.meses[k].salidas.map(s=>s.id)).sort()})()")
        papelera = pg.locator(".ppoc-salida-semanal .quitar-linea")
        comprobar(await papelera.count() == 3, f"{ancho}px: cada salida tiene su papelera")
        if cap: await pg.screenshot(path=f"{cap}/4-papeleras-{nom}.png", full_page=True)
        antes = await guardado()
        await papelera.first.click(); await pg.locator(".opcion[data-v=todo]").wait_for()
        if cap: await pg.wait_for_timeout(400); await pg.screenshot(path=f"{cap}/5-quitar-{nom}.png")
        await pg.locator(".velo .cerrar").last.click(); await pg.wait_for_timeout(200)
        comprobar(await guardado() == antes and len(await puestas()) == 3, f"{ancho}px: cerrar la pregunta no quita nada")
        await papelera.first.click(); await pg.locator(".opcion[data-v=todo]").click(); await pg.wait_for_timeout(300)
        comprobar(len((await guardado())[0]) == 2 and await puestas() == ["carro", "vieja"], f"{ancho}px: se quita también del mes; la pasada y el carrito se quedan ({await puestas()})")
        await pg.locator("#avisos .toast-deshacer").last.click(); await pg.wait_for_timeout(200)
        comprobar(await guardado() == antes and len(await puestas()) == 3, f"{ancho}px: Deshacer las devuelve")
        await papelera.first.click(); await pg.locator(".opcion[data-v=semanal]").click(); await pg.wait_for_timeout(300)
        comprobar(len((await guardado())[0]) == 2 and len(await puestas()) == 3, f"{ancho}px: o solo la semanal")
        await pg.locator("#avisos .toast-deshacer").last.click(); await pg.wait_for_timeout(200)
        # en el mes: la salida va dentro de la tarjeta del carrito y se quita desde el día
        dia = await pg.evaluate("(async()=>{const S=await import('./js/store.js');return Object.values(S.datos.cfg.ppoc.meses).flatMap(m=>m.salidas).find(s=>s.id==='nueva').f})()")
        await pg.click(".ppoc-seg [data-p=mes]"); await pg.wait_for_timeout(200)
        for _ in range(15):
            if await pg.locator(f'.ppoc-dia[data-f="{dia}"]').count(): break
            await pg.click(".ppoc-mes [data-a=sig]"); await pg.wait_for_timeout(100)
        await pg.locator(f'.ppoc-dia[data-f="{dia}"] .ppoc-fecha').click(); await pg.locator(".opcion[data-v=nueva]").wait_for()
        if cap: await pg.wait_for_timeout(400); await pg.screenshot(path=f"{cap}/6-dia-{nom}.png")
        await pg.locator(".opcion[data-v=nueva]").click(); await pg.wait_for_timeout(300)
        comprobar(await puestas() == ["carro", "vieja"], f"{ancho}px: desde el día se quita la salida y se queda el carrito")
        await pg.locator("#avisos .toast-deshacer").last.click(); await pg.wait_for_timeout(200)
        comprobar(len(await puestas()) == 3, f"{ancho}px: y se deshace")
        await pg.locator(f'.ppoc-dia[data-f="{dia}"] .ppoc-sal').click(); await pg.locator(".quitar-vinculada").click(); await pg.wait_for_timeout(300)
        comprobar(await puestas() == ["carro", "vieja"], f"{ancho}px: también desde la ficha del carrito")
        await pg.click(".ppoc-seg [data-p=salidas]"); await pg.wait_for_timeout(200)
        await pg.click("[data-a=nueva-salida]"); await pg.wait_for_timeout(200)
        comprobar(await abiertas.count() == 1 and await pg.locator(".ppoc-salida-semanal .lugar").input_value() == "", f"{ancho}px: la salida nueva sale abierta")
        comprobar(await pg.evaluate("document.documentElement.scrollWidth<=innerWidth"), f"{ancho}px: la página no se desborda")
        comprobar(not err, f"{ancho}px: sin errores ({err[:1]})")
        await ctx.close()


async def lugares_distintos(b):
    """1.0.139: salida y carrito unidos aunque se reúnan en sitios distintos: en el mes, el PDF y el texto salen los dos."""
    print("Predicación: salida y carrito unidos en sitios distintos")
    cap = os.environ.get("ATRIL_CAPTURAS")
    for ancho in (1300, 390):
        nom = "pc" if ancho > 600 else "movil"
        ctx, pg, err = await pagina(b, ancho, aislada=True)
        pg.set_default_timeout(6000)
        ns = await pg.evaluate("""async()=>{const S=await import('./js/store.js');const v=S.datos.hermanos.lista.filter(h=>h.sexo==='H'&&!h.situacion&&h.activo!==false&&h.privilegio!=='estudiante');
          for(const h of S.datos.hermanos.lista){h.ppoc=[];h.ppoc_dias_enc=[];} v.slice(0,3).forEach(h=>h.ppoc=['1m']); v[0].ppoc_dias_enc=['1m'];
          S.datos.cfg.ppoc={zonas:['Plaza Mayor'],meses:{},turnos:[{id:'t0',dia:1,ini:'10:00',fin:'12:30',zona:'Plaza Mayor',plazas:2}],salidasCongregacion:[{id:'s0',dia:1,hora:'10:00',lugar:'Salón del Reino'}]};
          S.guardar();S.guardarYa();return v.slice(0,3).map(h=>h.nombre)}""")
        await pg.goto(WEB + "index.html#ppoc/turnos"); await pg.reload(); await pg.wait_for_timeout(700)
        await pg.locator(".ppoc-turno .ppoc-fila-linea").click()
        await pg.locator(".ppoc-turno .salida").select_option(label="Martes 10:00 · Salón del Reino"); await pg.wait_for_timeout(200)
        comprobar("Con la salida de las 10:00, en Salón del Reino" in await pg.locator(".ppoc-turno .ppoc-fila-linea").inner_text(), f"{ancho}px: se pueden unir el mismo día en sitios distintos")
        await pg.click(".ppoc-seg [data-p=mes]"); await abrir_lateral(pg)
        await pg.locator(".lateral [data-a=rellenar]:visible").first.click(); await pg.wait_for_timeout(600)
        tarj = pg.locator(".ppoc-sal")
        txt = await tarj.first.inner_text()
        comprobar(await pg.locator(".ppoc-salida-congregacion").count() == 0 and "PLAZA MAYOR" in txt and "salida a las 10:00 · salón del reino" in txt.lower(), f"{ancho}px: una sola tarjeta con los dos sitios ({txt!r})")
        comprobar(await tarj.first.locator(".ppoc-enc").inner_text() == ns[0] and ns[0] in await tarj.first.locator(".ppoc-h").all_inner_texts() and await tarj.first.locator(".ppoc-h").count() == 2 and await pg.locator(".ppoc-avisos").count() == 0, f"{ancho}px: quien dirige la salida va también al carrito, sin aviso de repetido")
        await pg.evaluate("document.getElementById('avisos').innerHTML=''")
        if cap: await pg.screenshot(path=f"{cap}/4-mes-{nom}.png", full_page=True)
        pdf = await pg.evaluate("""async()=>{const M=await import('./js/ppoc.js');const PDF=await import('./js/pdfs.js');const S=await import('./js/store.js');
          const [a,m]=Object.keys(S.datos.cfg.ppoc.meses)[0].split('-').map(Number);return (await PDF.textoDePdf(await M.pdfPpoc(M.datos(),a,m))).texto}""")
        comprobar("PLAZA MAYOR" in pdf and "SALÓN DEL REINO" in pdf and ns[0].upper() in pdf, f"{ancho}px: en el PDF salen los dos sitios")
        # un día suelto: se separa y se vuelve a unir
        dia = pg.locator(".ppoc-dia").filter(has=pg.locator(".ppoc-sal")).first
        await tarj.first.click(); await pg.locator(".velo .salida-vinculada, .lateral .salida-vinculada").first.select_option(""); await pg.get_by_role("button", name="Guardar", exact=True).last.click(); await pg.wait_for_timeout(300)
        comprobar(await dia.locator(".ppoc-sal").count() == 2, f"{ancho}px: se puede separar solo ese día")
        await dia.locator(".ppoc-sal:not(.ppoc-salida-congregacion)").click(); await pg.locator(".salida-vinculada").first.select_option(label="10:00 · Salón del Reino"); await pg.get_by_role("button", name="Guardar", exact=True).last.click(); await pg.wait_for_timeout(300)
        comprobar(await dia.locator(".ppoc-sal").count() == 1, f"{ancho}px: y volver a unir")
        comprobar(not err, f"{ancho}px: sin errores ({err[:1]})")
        await ctx.close()


async def matrimonios(b):
    """1.0.138: «Casado con» en la ficha (en los dos), Deshacer, papelera, cambio de nombre y reparto del mes."""
    print("Matrimonios: ficha y predicación")
    cap = os.environ.get("ATRIL_CAPTURAS")
    for ancho in (1300, 390):
        nom = "pc" if ancho > 600 else "movil"
        ctx, pg, err = await pagina(b, ancho, aislada=True)
        pg.set_default_timeout(6000)
        J = lambda q: "(async()=>{const S=await import('./js/store.js'),L=await import('./js/logica.js'),X=await import('./js/ppoc-logica.js'),F=await import('./js/hermanos.js'),l=S.datos.hermanos.lista;" + q + "})()"
        el, ella, otra = await pg.evaluate(J("""const v=l.filter(h=>!h.situacion&&h.activo!==false&&h.privilegio!=='estudiante');const H=v.filter(h=>h.sexo==='H'),M=v.filter(h=>h.sexo==='M');
          v.forEach(h=>h.ppoc=[]);[...H.slice(0,3),...M.slice(0,3)].forEach(h=>h.ppoc=['1m']);M[3].ppoc=['3m'];H[4].ppoc=['3m'];
          S.datos.cfg.ppoc={zonas:['Plaza'],meses:{},turnos:[{id:'a',dia:1,ini:'10:00',fin:'12:00',zona:'Plaza',plazas:2},{id:'b',dia:3,ini:'10:00',fin:'12:00',zona:'Plaza',plazas:2}]};S.guardar();S.guardarYa();return [H[0].nombre,M[0].nombre,M[1].nombre]"""))
        await pg.reload(); await pg.wait_for_timeout(700)
        con = lambda n: pg.evaluate("async(n)=>{const S=await import('./js/store.js'),L=await import('./js/logica.js');const l=S.datos.hermanos.lista;return L.conyuge(l,l.find(h=>h.nombre===n))?.nombre||''}", n)
        abrir = lambda n: pg.evaluate("async(n)=>{const S=await import('./js/store.js'),F=await import('./js/hermanos.js');F.ficha(S.datos.hermanos.lista.find(h=>h.nombre===n))}", n)
        await pg.goto(WEB + "index.html#hermanos"); await pg.wait_for_timeout(500)
        await abrir(el); await seccion_ficha(pg, "quien")
        comprobar(await pg.locator(".velo .cy-con").count() == 1 and await pg.locator(".velo .cy-juntos").count() == 0, f"{ancho}px: «Casado con» en Datos")
        if not await pg.locator(".velo .cy-con").count(): await ctx.close(); continue
        await pg.select_option(".velo .cy-con", ella); await pg.wait_for_timeout(200)
        comprobar(await con(el) == ella and await con(ella) == el, f"{ancho}px: queda puesto en los dos")
        comprobar(await pg.locator(".velo .cy-juntos").is_checked(), f"{ancho}px: «Que salgan juntos», ya marcada")
        if cap: await pg.locator(".velo .cy-con").scroll_into_view_if_needed(); await pg.screenshot(path=f"{cap}/1-ficha-{nom}.png")
        await pg.select_option(".velo .cy-con", ""); await pg.wait_for_timeout(200)
        comprobar(not await con(el) and not await con(ella), f"{ancho}px: al quitarlo, se quita en los dos")
        await pg.locator("#avisos .toast-deshacer").last.click(); await pg.wait_for_timeout(200)
        comprobar(await con(el) == ella and await con(ella) == el, f"{ancho}px: Deshacer lo devuelve")
        await pg.locator(".velo .cy-juntos").uncheck(); await pg.locator(".velo .cerrar").first.click(); await pg.wait_for_timeout(300)
        await abrir(ella); await seccion_ficha(pg, "quien")
        comprobar(not await pg.locator(".velo .cy-juntos").is_checked(), f"{ancho}px: la casilla es la misma en la otra ficha")
        await pg.locator(".velo .cy-juntos").check()
        # cambiar el nombre: el vínculo sigue
        await seccion_ficha(pg, "contacto"); await pg.locator(".velo .zona input[type=text]").first.fill("Nombre Cambiado"); await pg.locator(".velo .zona input[type=text]").first.dispatch_event("change")
        comprobar(await con(el) == "Nombre Cambiado", f"{ancho}px: si cambia el nombre, sigue el vínculo")
        # eliminar y recuperar
        await seccion_ficha(pg, "quien"); await pg.click(".velo [data-a=borrar-hermano]"); await pg.wait_for_timeout(300)
        await pg.locator(".velo").last.locator(".pie .btn").last.click(); await pg.wait_for_timeout(400)
        solo = await pg.evaluate("async(n)=>{const S=await import('./js/store.js');const h=S.datos.hermanos.lista.find(x=>x.nombre===n);return 'conyuge' in h}", el)
        comprobar(not solo, f"{ancho}px: al eliminar a uno, se limpia en el otro")
        await pg.evaluate("async()=>{const S=await import('./js/store.js'),P=await import('./js/papelera.js');P.recuperar(S.papelera().at(-1))}")
        comprobar(await con(el) == "Nombre Cambiado" and await con("Nombre Cambiado") == el, f"{ancho}px: y al recuperarlo, vuelve")
        # el mes
        await pg.goto(WEB + "index.html#ppoc/mes"); await pg.wait_for_timeout(500); await abrir_lateral(pg)
        await pg.locator(".lateral [data-a=rellenar]:visible").first.click(); await pg.wait_for_timeout(700)
        r = await pg.evaluate(J("""const m=Object.values(S.datos.cfg.ppoc.meses)[0].salidas;const f=n=>l.find(h=>h.nombre===n);
          return {mezcla:m.filter(s=>s.plazas===2&&s.hs.length===2&&!X.puedenIrLosDos(l,f(s.hs[0]),f(s.hs[1]))).length,juntos:m.filter(s=>s.hs.includes('Nombre Cambiado')).map(s=>s.hs)}"""))
        comprobar(r["mezcla"] == 0 and r["juntos"] and all(el in x for x in r["juntos"]), f"{ancho}px: el matrimonio sale junto y nadie va mezclado ({r})")
        comprobar(await pg.locator(".ppoc-avisos .de-dos").count() > 0, f"{ancho}px: los huecos dicen el motivo")
        if cap: await pg.evaluate("document.getElementById('avisos').innerHTML=''"); await pg.screenshot(path=f"{cap}/2-mes-{nom}.png", full_page=True)
        # a mano se permite, con aviso
        await pg.locator(".ppoc-dia .ppoc-falta").first.click(); await pg.wait_for_timeout(300)
        quien = (await pg.locator(".velo .ppoc-hfila span").first.inner_text())
        distinto = await pg.evaluate("async(n)=>{const S=await import('./js/store.js');const l=S.datos.hermanos.lista,h=l.find(x=>x.nombre===n);return l.find(x=>x.sexo!==h.sexo&&!x.conyuge&&!x.situacion&&x.privilegio!=='estudiante').nombre}", quien)
        await pg.select_option(".velo .anadir", distinto); await pg.wait_for_timeout(200)
        comprobar(await pg.locator(".velo .ppoc-mixto").count() == 1, f"{ancho}px: a mano se puede, con un aviso")
        if cap: await pg.evaluate("document.getElementById('avisos').innerHTML=''"); await pg.locator(".velo .ppoc-mixto").scroll_into_view_if_needed(); await pg.screenshot(path=f"{cap}/3-a-mano-{nom}.png")
        await pg.locator(".velo .pie .btn.acento").click(); await pg.wait_for_timeout(300)
        comprobar(await pg.locator(".ppoc-avisos .de-dos", has_text=distinto).count() == 1, f"{ancho}px: y queda en «Para revisar»")
        comprobar(await pg.evaluate("document.documentElement.scrollWidth<=innerWidth"), f"{ancho}px: la página no se desborda")
        comprobar(not err, f"{ancho}px: sin errores ({err[:1]})")
        await ctx.close()


async def preferencias(b):
    """1.0.151: con quién le gustaría salir a cada uno: poner, quitar, Deshacer, conservar y rellenar el mes."""
    print("Predicación: preferencias")
    cap = os.environ.get("ATRIL_CAPTURAS")
    for ancho in (1300, 390):
        ctx, pg, err = await pagina(b, ancho, aislada=True)
        pg.set_default_timeout(6000)
        J = lambda q: "(async()=>{const S=await import('./js/store.js'),l=S.datos.hermanos.lista;" + q + "})()"
        uno, otro, ella = await pg.evaluate(J("""const v=l.filter(h=>!h.situacion&&h.activo!==false&&h.privilegio!=='estudiante').sort((a,b)=>a.nombre.localeCompare(b.nombre));const H=v.filter(h=>h.sexo==='H'),M=v.filter(h=>h.sexo==='M');
          v.forEach(h=>{h.ppoc=[];h.ppoc_dias_enc=[]});[...H.slice(0,6),...M.slice(0,2)].forEach(h=>h.ppoc=['1m']);
          S.datos.cfg.ppoc={zonas:['Plaza'],meses:{},turnos:[{id:'a',dia:1,ini:'10:00',fin:'12:00',zona:'Plaza',plazas:2}]};S.guardar();S.guardarYa();return [H[0].nombre,H[5].nombre,M[0].nombre]"""))
        await pg.goto(WEB + "index.html#ppoc/mes"); await pg.reload(); await pg.wait_for_timeout(700)
        await pg.click(".ppoc-seg [data-p=preferencias]"); await pg.wait_for_timeout(200)
        filas = pg.locator(".pref-fila")
        await pg.click("[data-a=guardar-pref]")
        comprobar(await filas.count() == 0 and "Aún no hay preferencias" in await pg.locator(".pref-lista").inner_text(), f"{ancho}px: empieza vacío y no guarda sin elegir")
        for quien in (uno, ella):
            await pg.select_option(".pref-nueva .quien", quien); await pg.select_option(".pref-nueva .con", otro)
            await pg.click("[data-a=guardar-pref]"); await pg.wait_for_timeout(200)
        comprobar(await filas.count() == 2 and "matrimonio" in await filas.filter(has_text=ella).inner_text() and "matrimonio" not in await filas.filter(has_text=uno).inner_text(), f"{ancho}px: se ponen, y avisa si en un turno de dos no podrá ser")
        if cap: await pg.screenshot(path=f"{cap}/preferencias-{ancho}.png")
        await filas.filter(has_text=ella).locator("button").click(); await pg.wait_for_timeout(200)
        comprobar(await filas.count() == 1, f"{ancho}px: se quita")
        await pg.locator("#avisos .toast-deshacer").last.click(); await pg.wait_for_timeout(200)
        await pg.evaluate(J("S.guardarYa()")); await pg.reload(); await pg.wait_for_timeout(600)
        comprobar(await filas.count() == 2, f"{ancho}px: Deshacer la devuelve y se conserva al recargar")
        comprobar(await pg.evaluate("document.documentElement.scrollWidth<=innerWidth"), f"{ancho}px: la página no se desborda")
        await pg.click(".ppoc-seg [data-p=mes]"); await abrir_lateral(pg)
        await pg.locator(".lateral [data-a=rellenar]:visible").first.click(); await pg.wait_for_timeout(600)
        suyas = await pg.evaluate("async(n)=>{const S=await import('./js/store.js');return Object.values(S.datos.cfg.ppoc.meses)[0].salidas.map(s=>s.hs).filter(x=>x.includes(n))}", uno)
        comprobar(suyas and all(otro in x for x in suyas), f"{ancho}px: al rellenar salen juntos ({suyas})")
        comprobar(not err, f"{ancho}px: sin errores ({err[:1]})")
        await ctx.close()


async def ppoc(b):
    print("Predicación pública: turnos, zonas, grupos, quién sale, rellenar el mes y PDF (1.0.101)")
    cap = os.environ.get("ATRIL_CAPTURAS")
    for ancho in (1300, 390):
        tag = "pc" if ancho == 1300 else "movil"
        ctx, pg, err = await pagina(b, ancho)
        if ancho == 390:
            await pg.set_viewport_size({"width": 390, "height": 844})
        await pg.goto(WEB + "index.html#ppoc"); await pg.wait_for_timeout(700)
        comprobar(await pg.locator(".ppoc-vacio").count() == 1, f"{ancho}px: sin turnos sale cómo empezar")
        if ancho == 1300:
            comprobar(await pg.locator(".nav [data-pag=ppoc]").count() == 1, "Predicación pública está en el menú")
        await abrir_lateral(pg)
        for accion in ("salida", "wa", "nuevo", "vaciar"):
            comprobar(await pg.locator(f".lateral [data-a={accion}]:visible").count() == 1,
                      f"{ancho}px: el lateral tiene {accion}")
        if ancho == 390: await pg.locator(".velo .cerrar").click(); await pg.wait_for_timeout(300)
        # los grupos (su apartado se prueba en «grupos»)
        await pg.evaluate("""(async()=>{const S=await import('./js/store.js');S.datos.cfg.grupos_campo={n:4,resp:{}};S.datos.hermanos.lista.filter(h=>!h.situacion).forEach((h,i)=>{h.grupo_campo=(i%4)+1;});S.guardar('hermanos','cfg');})()""")
        # turnos y zonas
        await pg.goto(WEB + "index.html#ppoc/turnos"); await pg.wait_for_timeout(500)
        for z in ("Plaza Mayor", "Mercado", "Estación"):
            await pg.fill(".ppoc-nueva input", z); await pg.click(".ppoc-nueva button"); await pg.wait_for_timeout(250)
        comprobar(await pg.locator(".ppoc-zonas .pildora").count() == 3, "3 zonas")
        for _ in range(5):
            await pg.click(".ppoc-turnos [data-a=nuevo]"); await pg.wait_for_timeout(250)
        await pg.evaluate("""(async()=>{const S=await import('./js/store.js');const P=S.datos.cfg.ppoc;
          const t=[[1,'10:00','12:30','Plaza Mayor',2],[1,'18:00','20:00','Mercado',3],[3,'10:00','12:30','Estación',2],[4,'10:00','12:30','Mercado',2],[5,'10:00','12:30','Plaza Mayor',0]];
          P.turnos.forEach((x,i)=>{[x.dia,x.ini,x.fin,x.zona,x.plazas]=t[i];x.grupo=t[i][0]===5;x.reunionEnZona=true;});
          P.notas='Los turnos son orientativos y pueden cambiar.';S.guardar('cfg');})()""")
        await pg.goto(WEB + "index.html#ppoc/mes"); await pg.goto(WEB + "index.html#ppoc/turnos"); await pg.wait_for_timeout(500)
        comprobar(await pg.locator(".ppoc-turno").count() == 5, "5 turnos")
        if cap:
            await pg.screenshot(path=f"{cap}/2-turnos-{tag}.png", full_page=ancho == 1300)
        # quién sale: todos los martes por la mañana; la mitad también los demás
        await pg.evaluate("""(async()=>{const S=await import('./js/store.js');S.datos.hermanos.lista.filter(h=>!h.situacion).forEach((h,i)=>{h.ppoc=i%2?['1m','1t','3m']:['1m','4m','1t'];});S.guardar('hermanos');})()""")
        await pg.goto(WEB + "index.html#ppoc/hermanos"); await pg.wait_for_timeout(500)
        n = await pg.locator(".ppoc-qfila").count()
        comprobar(n > 5, f"la lista de quién sale ({n})")
        if cap:
            await pg.screenshot(path=f"{cap}/3-quien-sale-{tag}.png")
        # rellenar
        await pg.evaluate("(()=>{})()")
        await pg.goto(WEB + "index.html#ppoc/mes"); await pg.wait_for_timeout(500)
        await abrir_lateral(pg)
        await pg.locator(".lateral [data-a=rellenar]:visible").first.click(); await pg.wait_for_timeout(700)
        P = await pg.evaluate("(async()=>{const S=await import('./js/store.js');return S.datos.cfg.ppoc})()")
        k = sorted(P["meses"].keys())[0]
        sal = P["meses"][k]["salidas"]
        comprobar(len(sal) >= 15, f"salidas del mes ({len(sal)})")
        comprobar(all(s["enc"] for s in sal if not s.get("grupo")), "todas las salidas con encargado")
        dias = {}
        for s in sal:
            for nn in [s["enc"], *s["hs"]]:
                if nn:
                    dias.setdefault(s["f"], []).append(nn)
        comprobar(all(len(v) == len(set(v)) for v in dias.values()), "nadie dos veces el mismo día")
        comprobar(all(s["n_grupo"] for s in sal if s.get("grupo")), "los sábados, el grupo al que le toca")
        comprobar(await pg.locator(".ppoc-sal").count() == len(sal), "se ven todas las salidas")
        if cap:
            await pg.evaluate("window.scrollTo(0,0); document.getElementById('avisos').innerHTML=''")
            await pg.screenshot(path=f"{cap}/1-programa-mes-{tag}.png", full_page=ancho == 1300)
        # editar una salida
        await pg.locator(".ppoc-sal").first.click(); await pg.wait_for_timeout(400)
        comprobar(await pg.locator(".velo .ppoc-editar").count() == 1, "se abre la salida")
        if cap:
            await pg.screenshot(path=f"{cap}/5-editar-salida-{tag}.png")
        await pg.locator(".velo .pie button").filter(has_text="Guardar").click(); await pg.wait_for_timeout(300)
        # PDF
        b64 = await pg.evaluate(f"""(async()=>{{const m=await import('./js/ppoc.js');const S=await import('./js/store.js');const u=await m.pdfPpoc(m.datos(),{int(k[:4])},{int(k[5:])});let s='';for(const x of u)s+=String.fromCharCode(x);return btoa(s)}})()""")
        comprobar(len(b64) > 1000, "el PDF del mes")
        if cap and ancho == 1300:
            import base64
            open(f"{cap}/ppoc.pdf", "wb").write(base64.b64decode(b64))
        # publicaciones de un carro: varias bandas y un idioma escrito a mano
        await pg.goto(WEB + "index.html#ppoc/publicaciones"); await pg.wait_for_timeout(500)
        await pg.click("[data-a=anadir-carro]")
        await pg.fill(".nombre-carro", "Carro de prueba")
        await pg.fill(".ppoc-carro-editor .cartel", "Cartel de prueba")
        primera = pg.locator(".ppoc-ed-banda").nth(0)
        await primera.locator("[data-a=anadir]").click()
        await primera.locator(".publicacion").fill("Libro de prueba")
        await primera.locator(".idioma").select_option("otro")
        await primera.locator(".otro-idioma input").fill("Inglés")
        segunda = pg.locator(".ppoc-ed-banda").nth(1)
        await segunda.locator("[data-a=anadir]").click()
        await segunda.locator(".publicacion").fill("Revista de prueba")
        await segunda.locator(".idioma").select_option("va")
        await pg.locator(".velo .pie button").filter(has_text="Guardar").click(); await pg.wait_for_timeout(300)
        comprobar(await pg.locator(".ppoc-carro").count() == 1, "se guarda el carro")
        await pg.reload(); await pg.wait_for_timeout(700)
        comprobar(await pg.locator(".ppoc-carro").count() == 1, "el carro se conserva al recargar")
        comprobar("Inglés" in await pg.locator(".ppoc-banda").nth(0).inner_text(), "se conserva el otro idioma en la primera banda")
        comprobar("Revista de prueba" in await pg.locator(".ppoc-banda").nth(1).inner_text(), "la segunda banda conserva su publicación")
        # ficha: grupo y días
        await pg.goto(WEB + "index.html#hermanos"); await pg.wait_for_timeout(500)
        comprobar(not err, f"{ancho}px: sin errores ({err[:1]})")
        await ctx.close()

async def salidas_congregacion(b):
    print("Salidas de la congregación con y sin carritos")
    for ancho in (1300, 390):
        ctx, pg, errores = await pagina(b, ancho, aislada=True)
        try:
            nombre = await pg.evaluate("""async()=>{const S=await import('./js/store.js');
              const h=S.datos.hermanos.lista.find(x=>x.sexo==='H' && !x.situacion && x.activo!==false && x.privilegio!=='estudiante');
              for(const x of S.datos.hermanos.lista){x.ppoc=[];x.ppoc_dias_enc=[];}
              h.ppoc=['1m'];h.ppoc_dias_enc=['1m','3m'];S.datos.cfg.ppoc={zonas:[],turnos:[],meses:{}};
              S.guardar('hermanos','cfg');S.guardarYa();return h.nombre;}""")
            await pg.goto(WEB + 'index.html#ppoc/turnos')
            await pg.locator('.ppoc-zonas input').fill('Plaza de prueba')
            await pg.locator('.ppoc-zonas .ppoc-nueva button').click()
            await pg.click('.ppoc-seg [data-p=salidas]')
            await pg.locator('[data-a=nueva-salida]').click()
            await pg.locator('.ppoc-salida-semanal .dia').select_option('1')
            await pg.locator('.ppoc-salida-semanal .lugar-sel').select_option(label='Otro lugar…')
            await pg.locator('.ppoc-salida-semanal .lugar').fill('Plaza de prueba')
            await pg.locator('.ppoc-salida-semanal .lugar').dispatch_event('change')
            await pg.locator('[data-a=nueva-salida]').click()
            segunda = pg.locator('.ppoc-salida-semanal.abierto')
            await segunda.locator('.lugar-sel').select_option(label='Otro lugar…')
            await segunda.locator('.lugar').fill('Salón de prueba')
            await segunda.locator('.lugar').dispatch_event('change')
            await pg.locator('.ppoc-salida-semanal.abierto .dia').select_option('3')
            await pg.click('.ppoc-seg [data-p=turnos]')
            await pg.locator('.ppoc-turnos [data-a=nuevo]').click()
            turno = pg.locator('.ppoc-turno').first
            await turno.locator('.salida').select_option(label='Martes 10:00 · Plaza de prueba')
            await expect(turno.locator('.reunion input')).to_be_disabled()
            await pg.goto(WEB + 'index.html#ppoc/hermanos')
            await pg.locator('.ppoc-dia-boton').filter(has_text='Jueves').click()
            fila = pg.locator('.ppoc-qfila').filter(has_text=nombre)
            await expect(fila.get_by_role('checkbox', name=f'Dirige: {nombre}, Jueves, a las 10:00')).to_be_checked()
            await expect(fila.get_by_role('checkbox', name=f'Participa: {nombre}, Jueves, a las 10:00')).to_have_count(0)
            await pg.goto(WEB + 'index.html#ppoc/mes')
            await abrir_lateral(pg)
            await pg.locator(".lateral [data-a=rellenar]:visible").first.click()
            await expect(pg.locator('.ppoc-salida-congregacion').first).to_be_visible()
            datos = await pg.evaluate("""async()=>{const S=await import('./js/store.js');const P=await import('./js/ppoc-logica.js');
              const D=S.datos.cfg.ppoc;const mes=Object.values(D.meses)[0];
              const salida=mes.salidas.find(x=>x.tipo==='salida_congregacion' && x.zona==='Plaza de prueba');
              const sola=mes.salidas.find(x=>x.tipo==='salida_congregacion' && x.zona==='Salón de prueba');
              const carro=mes.salidas.find(x=>x.f===salida.f && x.tipo!=='salida_congregacion');
              return {salida,sola,carro,vinculada:P.salidaVinculada(mes,carro)?.id};}""")
            assert datos['salida']['enc'] == nombre and datos['sola']['enc'] == nombre, datos
            assert datos['vinculada'] == datos['salida']['id'], datos
            dia = pg.locator('.ppoc-dia').filter(has_text='Plaza de prueba').first
            tarjeta = dia.locator('.ppoc-sal')
            assert await tarjeta.count() == 1, 'el carrito y la salida vinculada aparecen en un solo bloque'
            await expect(tarjeta.locator('.ppoc-enc')).to_have_text(nombre)
            await tarjeta.click()
            await pg.locator('.velo .salida-vinculada').select_option('')
            await pg.locator('.velo .pie').get_by_role('button', name='Guardar', exact=True).click()
            assert await dia.locator('.ppoc-sal').count() == 2, 'se puede desvincular solo ese día'
            await dia.locator('.ppoc-sal:not(.ppoc-salida-congregacion)').click()
            await pg.locator('.velo .salida-vinculada').select_option(label='10:00 · Plaza de prueba')
            await pg.locator('.velo .pie').get_by_role('button', name='Guardar', exact=True).click()
            await expect(dia.locator('.ppoc-sal')).to_have_count(1)
            await dia.locator('.ppoc-sal').click()
            await pg.get_by_role('button', name='Editar la salida de la congregación').click()
            await expect(pg.locator('.velo .enc')).to_have_value(nombre)
            await pg.locator('.velo .cerrar').click()
            pdf = await pg.evaluate("""async()=>{const M=await import('./js/ppoc.js');const PDF=await import('./js/pdfs.js');const P=M.datos();
              const [a,m]=Object.keys(P.meses)[0].split('-').map(Number);const bytes=await M.pdfPpoc(P,a,m);
              return {size:bytes.length,texto:(await PDF.textoDePdf(bytes)).texto};}""")
            assert pdf['size'] > 1000 and 'SALIDA DE LA CONGREGACIÓN' in pdf['texto'] and 'SALÓN DE PRUEBA' in pdf['texto'], pdf
            await pg.evaluate("""async()=>{const S=await import('./js/store.js');S.datos.cfg.ppoc.salidasCongregacion=[];S.guardar('cfg');S.guardarYa();}""")
            await pg.goto(WEB + 'index.html#ppoc/salidas')
            nueva = pg.locator('[data-a=nueva-salida]')
            abierta = pg.locator('.ppoc-salida-semanal.abierto')
            dias = lambda: pg.evaluate("(async()=>{const S=await import('./js/store.js');return S.datos.cfg.ppoc.salidasCongregacion.map(x=>x.dia)})()")
            await nueva.click()
            await expect(abierta.locator('.dia')).to_have_value('0')
            await nueva.click()
            await abierta.locator('.dia').select_option('2')
            await nueva.click()
            assert await dias() == [0, 2, 3]
            await abierta.locator('.dia').select_option('6')
            await abierta.locator('.hora').fill('19:45')
            await abierta.locator('.hora').dispatch_event('change')
            await nueva.click()
            assert await dias() == [0, 2, 6, 6]
            await expect(abierta.locator('.hora')).to_have_value('19:45')
            assert not errores, errores
            print(f"  ✓ {ancho}px: salida independiente, carrito vinculado, encargado en azul y PDF")
        finally:
            await ctx.close()


async def quien_sale_tabla(b):
    print("Predicación pública: tabla de disponibilidad")
    for ancho in (1300, 390):
        ctx, pg, errores = await pagina(b, ancho, aislada=True)
        try:
            nombres = await pg.evaluate("""async()=>{const S=await import('./js/store.js');
              const h=S.datos.hermanos.lista.find(x=>x.sexo==='H' && !x.situacion && x.activo!==false && x.privilegio!=='estudiante');
              const m=S.datos.hermanos.lista.find(x=>x.sexo==='M' && !x.situacion && x.activo!==false && x.privilegio!=='estudiante');
              h.ppoc=['1m']; h.ppoc_enc=true; delete h.ppoc_dias_enc; m.ppoc=[];
              S.datos.cfg.ppoc={zonas:[],turnos:[{id:'a',dia:1,ini:'10:00',fin:'12:00'},
                {id:'b',dia:1,ini:'18:00',fin:'20:00'}],meses:{}};
              S.guardar('hermanos','cfg');S.guardarYa();return [h.nombre,m.nombre];}""")
            await pg.goto(WEB + 'index.html#ppoc/hermanos')
            await expect(pg.locator('.ppoc-dia-boton')).to_have_count(2)
            fila_dia = pg.locator('.ppoc-qfila').filter(has_text=nombres[0])
            await expect(fila_dia.get_by_text('0 turnos y 0 salidas este mes')).to_be_visible()
            await expect(pg.locator('.ppoc-qfila').filter(has_text=nombres[1]).get_by_text('0 turnos este mes')).to_be_visible()
            await expect(fila_dia.get_by_role('checkbox', name=f'Participa: {nombres[0]}, Martes, de 10:00 a 12:00')).to_be_checked()
            await pg.locator('.ppoc-dia-boton').filter(has_text='de 18:00 a 20:00').click()
            await expect(fila_dia.get_by_role('checkbox', name=f'Dirige: {nombres[0]}, Martes, de 18:00 a 20:00')).not_to_be_checked()
            await pg.locator('[data-v=tabla]').click()
            fila = pg.locator('.ppoc-qfila').filter(has_text=nombres[0])
            await expect(pg.locator('.ppoc-qfila').filter(has_text=nombres[1]).get_by_text('0 turnos este mes')).to_be_visible()
            manana = fila.get_by_role('checkbox', name=f'Participa: {nombres[0]}, Martes, de 10:00 a 12:00')
            tarde = fila.get_by_role('checkbox', name=f'Participa: {nombres[0]}, Martes, de 18:00 a 20:00')
            dirigir_manana = fila.get_by_role('checkbox', name=f'Dirige: {nombres[0]}, Martes, de 10:00 a 12:00')
            dirigir_tarde = fila.get_by_role('checkbox', name=f'Dirige: {nombres[0]}, Martes, de 18:00 a 20:00')
            await expect(manana).to_be_checked()
            await expect(dirigir_manana).to_be_checked()
            await expect(dirigir_tarde).not_to_be_checked()
            await tarde.check()
            await expect(dirigir_tarde).not_to_be_checked()
            await dirigir_tarde.check()
            mujer = pg.locator('.ppoc-qfila').filter(has_text=nombres[1])
            await expect(mujer.get_by_role('checkbox', name=f'Participa: {nombres[1]}, Martes, de 10:00 a 12:00')).not_to_be_checked()
            await expect(mujer.get_by_role('checkbox', name='Dirige:', exact=False)).to_have_count(0)
            await pg.reload()
            await pg.locator('[data-v=tabla]').click()
            fila = pg.locator('.ppoc-qfila').filter(has_text=nombres[0])
            await expect(fila.get_by_role('checkbox', name=f'Participa: {nombres[0]}, Martes, de 18:00 a 20:00')).to_be_checked()
            await expect(fila.get_by_role('checkbox', name=f'Dirige: {nombres[0]}, Martes, de 18:00 a 20:00')).to_be_checked()
            estado = await pg.evaluate("""async n=>{const S=await import('./js/store.js');
              const P=await import('./js/ppoc-logica.js');const h=S.datos.hermanos.lista.find(x=>x.nombre===n);
              return [h.ppoc,h.ppoc_dias_enc,P.quiereEncargarse(h,1,'18:00')];}""", nombres[0])
            assert estado == [['1m','1t'], ['1m','1t'], True], estado
            await pg.locator('.ppoc-hfiltro input').fill(nombres[0])
            await expect(pg.locator('.ppoc-qfila')).to_have_count(1)
            await pg.locator('[data-v=dia]').click()
            await pg.locator('.ppoc-dia-boton').filter(has_text='de 10:00 a 12:00').click()
            await pg.get_by_role('button', name='Quitar participación', exact=True).click()
            await pg.locator('.velo').last.get_by_role('button', name='Sí', exact=True).click()
            await expect(pg.locator('.ppoc-qfila').get_by_role('checkbox', name=f'Participa: {nombres[0]}, Martes, de 10:00 a 12:00')).not_to_be_checked()
            await expect(pg.locator('.ppoc-qfila').get_by_role('checkbox', name=f'Dirige: {nombres[0]}, Martes, de 10:00 a 12:00')).to_be_checked()
            await pg.evaluate("""async()=>{const S=await import('./js/store.js');const p=S.datos.cfg.ppoc;
              p.salidasCongregacion=[{id:'c',dia:2,hora:'10:00',lugar:'Salón'},{id:'d',dia:1,hora:'10:00',lugar:'Salón'}];
              S.guardar('cfg');S.guardarYa();}""")
            await pg.reload()
            await pg.locator('.ppoc-dia-boton').filter(has_text='Miércoles').click()
            await expect(pg.locator('.ppoc-qfila').filter(has_text=nombres[1])).to_have_count(0)
            await expect(pg.locator('.ppoc-qfila').filter(has_text=nombres[0])).to_have_count(1)
            await pg.locator('.ppoc-dia-boton').filter(has_text='de 10:00 a 12:00').click()
            await expect(pg.locator('.ppoc-qfila').filter(has_text=nombres[1])).to_have_count(1)
            await pg.evaluate("""async()=>{const S=await import('./js/store.js');S.datos.cfg.ppoc.turnos=[];
              S.guardar('cfg');S.guardarYa();}""")
            await pg.reload()
            await pg.locator('[data-v=tabla]').click()
            await expect(pg.locator('.ppoc-qfila').filter(has_text=nombres[1])).to_have_count(0)
            assert not errores, errores
            print(f"  ✓ {ancho}px: conserva los días, cambia cada casilla y filtra por nombre")
        finally:
            await ctx.close()


async def grupos_congregacion(b):
    print("\n== 1.0.150 Grupos: cuántos hay, quién va en cada uno, responsable y auxiliar")
    cap = os.environ.get("ATRIL_CAPTURAS")
    leer = "(async()=>{const S=await import('./js/store.js');const l=S.datos.hermanos.lista.filter(h=>!h.situacion);return {g:S.datos.cfg.grupos_campo||{},de:Object.fromEntries(l.map(h=>[h.nombre,h.grupo_campo||0]))}})()"
    for ancho in (1300, 390):
        tag = "pc" if ancho == 1300 else "movil"
        ctx, pg, err = await pagina(b, ancho)
        async def foto(n):
            if cap:
                await pg.wait_for_timeout(150); await pg.screenshot(path=f"{cap}/{n}-{tag}.png")
        await pg.goto(WEB + "index.html#hermanos/grupos"); await pg.wait_for_timeout(700)
        comprobar(await pg.evaluate("location.hash") == "#grupos", f"{ancho}px: la dirección de antes lleva al apartado nuevo")
        if ancho == 1300:
            nav = await pg.evaluate("[...document.querySelectorAll('#nav [data-pag]')].map(b=>b.dataset.pag)")
            comprobar(nav[nav.index("hermanos") + 1] == "grupos", "Grupos está en el menú, debajo de Hermanos")
        await foto("1-empezar")
        await pg.click(".gr-empezar [data-n='4']"); await pg.wait_for_timeout(300)
        comprobar(await pg.locator(".gr").count() == 4, f"{ancho}px: 4 grupos")
        # la lista de los que faltan: se toca el número de cada uno
        await pg.click("[data-a=colocar]"); await pg.wait_for_timeout(300)
        total = await pg.locator(".gr-poner").count()
        for i in range(8):
            await pg.locator(".gr-poner").nth(i).locator(f"[data-n='{i % 4 + 1}']").click()
        comprobar(await pg.locator(".gr-poner.puesto").count() == 8 and await pg.locator(".gr-poner").count() == total, f"{ancho}px: 8 puestos sin que la lista se mueva")
        await foto("2-poner-a-cada-uno")
        await pg.locator(".dialogo .pie .btn").click(); await pg.wait_for_timeout(300)
        D = await pg.evaluate(leer)
        comprobar(sum(1 for v in D["de"].values() if v) == 8, f"{ancho}px: se han guardado")
        # añadir varios de una vez
        await pg.click(".gr[data-g='1'] [data-a=anadir]"); await pg.wait_for_timeout(300)
        comprobar(await pg.locator(".dialogo .pie .acento").is_disabled(), "sin marcar a nadie no se puede añadir")
        for i in range(3):
            await pg.locator(".gr-marcar input").nth(i).check()
        await foto("3-anadir-varios")
        await pg.locator(".dialogo .pie .acento").click(); await pg.wait_for_timeout(300)
        D = await pg.evaluate(leer)
        comprobar(sum(1 for v in D["de"].values() if v == 1) == 5, f"{ancho}px: 3 más en el grupo 1")
        await pg.locator(".toast-deshacer").last.click(); await pg.wait_for_timeout(300)
        D = await pg.evaluate(leer)
        comprobar(sum(1 for v in D["de"].values() if v == 1) == 2, "Deshacer los quita")
        # todos con grupo, y el responsable y el auxiliar
        await pg.evaluate("""(async()=>{const S=await import('./js/store.js');S.datos.hermanos.lista.filter(h=>!h.situacion).forEach((h,i)=>{h.grupo_campo=(i%4)+1;});S.guardar('hermanos');(await import('./js/app.js')).refrescar();})()""")
        await pg.wait_for_timeout(300)
        comprobar(await pg.locator(".gr-faltan.listo").count() == 1, "todos tienen su grupo")
        for g in (1, 2, 3):
            for k, cargo in enumerate(("resp", "aux")):
                await pg.click(f".gr[data-g='{g}'] [data-cargo={cargo}]"); await pg.wait_for_timeout(200)
                if g == 1 and not k: await foto("4-elegir-responsable")
                await pg.locator(".gr-elegir").nth(k).click(); await pg.wait_for_timeout(250)
        D = await pg.evaluate(leer)
        comprobar(len(D["g"]["resp"]) == 3 and len(D["g"]["aux"]) == 3 and all(D["g"]["resp"][k] != D["g"]["aux"][k] for k in "123"), f"{ancho}px: responsable y auxiliar guardados")
        await pg.evaluate("document.querySelectorAll('.toast').forEach(x=>x.remove())")
        await pg.evaluate("window.scrollTo(0,0)"); await foto("5-grupos")
        if cap:
            await pg.evaluate("document.documentElement.dataset.tema='oscuro'"); await foto("6-grupos-oscuro")
            await pg.evaluate("delete document.documentElement.dataset.tema")
        # cambiar a alguien de grupo tocando su nombre
        if ancho == 390:
            comprobar(await pg.locator(".gr-fila").count() == 0, "en el móvil la lista empieza cerrada")
            await pg.click(".gr[data-g='1'] .gr-ver"); await pg.wait_for_timeout(200)
        quien = await pg.locator(".gr[data-g='1'] .gr-fila span").first.inner_text()
        await pg.locator(".gr[data-g='1'] .gr-fila").first.click(); await pg.wait_for_timeout(250)
        await foto("7-cambiar-de-grupo")
        await pg.click(".dialogo [data-n='3']"); await pg.wait_for_timeout(250)
        comprobar((await pg.evaluate(leer))["de"][quien] == 3, f"{ancho}px: cambia al grupo 3")
        # quitar el último grupo pregunta y deja a los suyos sin grupo
        await pg.click("[data-a=menos]"); await pg.wait_for_timeout(250)
        await pg.locator(".dialogo .btn", has_text="Quitar").click(); await pg.wait_for_timeout(300)
        D = await pg.evaluate(leer)
        comprobar(D["g"]["n"] == 3 and max(D["de"].values()) == 3, "quitar un grupo deja a los suyos sin grupo")
        ancho_real = await pg.evaluate("document.documentElement.scrollWidth")
        comprobar(ancho_real <= ancho, f"{ancho}px: nada se sale de la pantalla ({ancho_real})")
        comprobar(not err, f"sin errores {err}")
        await ctx.close()


async def situaciones(b):
    print("\n== 1.0.192 Sin «Censurado» ni «Sacado», tampoco en lo ya guardado")
    cap = os.environ.get("ATRIL_CAPTURAS")
    for ancho in (1300, 820, 390):
        ctx, pg, err = await pagina(b, ancho, modo="avanzado")
        # como lo dejó una versión anterior: en la lista, en la papelera y en una copia automática
        n1, n2 = await pg.evaluate("""async()=>{const S=await import('./js/store.js'),A=await import('./js/datos/avisos.js');
          await A.copiaSemanal(true);S.guardarYa();const h=JSON.parse(localStorage['asig.hermanos']);const [a,b]=h.lista;a.situacion='censurado';b.situacion='sacado';
          localStorage['asig.hermanos']=JSON.stringify(h);const p=structuredClone(b);p.nombre='Persona Borrada';
          localStorage['asig.papelera']=JSON.stringify([{id:'x',ts:Date.now(),tipo:'hermano',titulo:p.nombre,datos:p}]);
          delete localStorage['asig.situaciones'];
          const bd=await new Promise(f=>{const r=indexedDB.open('atril-copias',1);r.onsuccess=()=>f(r.result)});
          await new Promise(f=>{const t=bd.transaction('copias','readwrite'),s=t.objectStore('copias');s.getAll().onsuccess=e=>{for(const x of e.target.result){const o=JSON.parse(x.txt);o.hermanos.lista[0].situacion='censurado';s.put({...x,txt:JSON.stringify(o)})}};t.oncomplete=f});
          bd.close();return [a.nombre,b.nombre]}""")
        await pg.reload(); await pg.wait_for_timeout(6500)
        r = await pg.evaluate("""async([a,b])=>{const S=await import('./js/store.js'),A=await import('./js/datos/avisos.js');const v=n=>{const h=S.datos.hermanos.lista.find(x=>x.nombre===n);return [h.situacion,h.activo]};
          return {a:v(a),b:v(b),guardado:/censurado|sacado/.test(Object.values(localStorage).join()),copias:(await A.copiasAutomaticas()).map(c=>/"(censurado|sacado)"/.test(c.txt))}}""", [n1, n2])
        comprobar(r["a"] == ["", False], f"{ancho}px: quien estaba censurado sigue, de momento sin asignaciones")
        comprobar(r["b"][0] == "se_fue", f"{ancho}px: quien estaba sacado queda como «Se ha ido»")
        comprobar(not r["guardado"] and r["copias"] and not any(r["copias"]), f"{ancho}px: no queda ni en el dispositivo, ni en la papelera, ni en las copias ({r})")
        # y no vuelve a salir para nada, aunque lo tenga todo marcado y ya estuviera entre los oradores
        sale = await pg.evaluate("""async n=>{const S=await import('./js/store.js'),L=await import('./js/logica.js'),C=await import('./js/discursos/congregaciones.js'),X=await import('./js/discursos/discursos-datos.js'),
            P=await import('./js/predicacion/ppoc-logica.js'),G=await import('./js/comun/grupos-logica.js'),T=await import('./js/territorios/territorios-base.js');
          const lista=S.datos.hermanos.lista,h=lista.find(x=>x.nombre===n),r=[];Object.assign(h,{sexo:'H',privilegio:'anciano',discursos:'fuera',grupo_campo:1,ppoc:['6m'],servicios:Object.fromEntries(L.CAPACIDADES.map(k=>[k,true])),puede:Object.fromEntries(L.PARTES.map(([k])=>[k,true]))});
          for(const [k] of L.PARTES)if(L.puede(h,k,'P')||L.puede(h,k,'A'))r.push(k);
          for(const k of L.CAPACIDADES)if(L.puedePuesto(h,k))r.push(k);
          for(const k of ['entre','finde'])if(L.puedePresidir(h,k))r.push('preside '+k);
          const D=X.normalizar({oradores:[{id:'o1',nombre:n,cong:'',nums:[1]}]});if(C.oradoresPara(D,'2027-01-10').some(x=>x.nombre===n))r.push('orador');
          if(X.sumarHermanos(X.normalizar({}),lista).oradores.some(x=>x.nombre===n))r.push('oradores');
          const cfg={grupos_campo:{n:1,resp:{1:n},aux:{}}};if(P.responsable(cfg,lista,1)===n||G.puedeLlevar(h)||G.conCargo(cfg,lista,'resp',1))r.push('grupo');
          if(T.opcionesHermanos().includes('"'+n+'"'))r.push('territorios');return r}""", n1)
        comprobar(sale == [], f"{ancho}px: no sale disponible para ninguna asignación ({sale})")
        await pg.goto(WEB + "index.html#hermanos"); await pg.wait_for_timeout(600)
        await pg.evaluate("async n=>{const S=await import('./js/store.js'),H=await import('./js/hermanos/hermanos.js');H.ficha(S.datos.hermanos.lista.find(x=>x.nombre===n))}", n2)
        await pg.wait_for_timeout(400); await seccion_ficha(pg, "quien")
        txt = await pg.inner_text(".velo .fi-sec")
        comprobar("Se ha ido" in txt and "Censurado" not in txt and "Sacado" not in txt, f"{ancho}px: en la ficha, solo «En la congregación» y «Se ha ido»")
        if cap:
            await pg.get_by_text("Situación", exact=True).scroll_into_view_if_needed(); await pg.screenshot(path=f"{cap}/situacion-{ancho}.png")
        await seccion_ficha(pg, "contacto")
        comprobar("Nada de salud" in await pg.inner_text(".velo .fi-sec"), f"{ancho}px: las notas recuerdan qué no poner")
        if cap:
            await pg.screenshot(path=f"{cap}/notas-{ancho}.png")
        comprobar(await pg.evaluate("document.documentElement.scrollWidth<=innerWidth") and not err, f"{ancho}px: nada se sale y sin errores {err[:2]}")
        if cap:
            await pg.goto(WEB + "index.html#mas"); await pg.reload(); await pg.wait_for_timeout(900)
            await pg.locator("[data-op=error]").first.click(); await pg.wait_for_timeout(500); await pg.screenshot(path=f"{cap}/aviso-{ancho}.png")
        await ctx.close()


async def legal(b):
    print("\n== 1.0.195 Privacidad y condiciones")
    cap = os.environ.get("ATRIL_CAPTURAS")
    for ancho in (1300, 820, 390):
        ctx, pg, err = await pagina(b, ancho, datos=False, espacio=False, aislada=True)
        ancho_ok = "document.documentElement.scrollWidth<=innerWidth"
        comprobar(await pg.locator(".portada .legal-enlaces button").count() == 2, f"{ancho}px: los dos enlaces, en la portada")
        if cap: await pg.screenshot(path=f"{cap}/portada-{ancho}.png")
        for k, titulo in (("privacidad", "Quién se encarga de tus datos"), ("condiciones", "2. Quién puede usarla")):
            await pg.click(f".portada [data-legal={k}]"); await pg.wait_for_timeout(300)
            txt = await pg.inner_text(".velo .legal")
            comprobar(titulo in txt and "atril.app.oficial@gmail.com" in txt and "[" not in txt, f"{ancho}px: se lee {k}, con el correo de Atril y sin huecos por rellenar")
            comprobar(await pg.evaluate(ancho_ok), f"{ancho}px: {k} cabe a lo ancho")
            if cap: await pg.screenshot(path=f"{cap}/{k}-{ancho}.png")
            await pg.click(".velo .pie .btn"); await pg.wait_for_timeout(200)
        for que, n in (("cuenta", 2), ("nueva", 3)):
            await pg.click(f".portada [data-e={que}]"); await pg.wait_for_timeout(300)
            v = await pg.evaluate("[...document.querySelectorAll('.legal-casillas input')].map(x=>x.checked)")
            comprobar(v == [False] * n, f"{ancho}px {que}: {n} casillas, sin marcar ({v})")
            if que == "nueva":
                await pg.fill("[data-c=num]", "123"); await pg.fill("[data-c=cong]", "Ejemplo")
            await pg.fill("[data-c=yo]", "Persona Prueba"); await pg.fill("[data-c=correo]", "prueba@prueba.es"); await pg.fill("[data-c=clave]", "clave-de-prueba")
            await pg.locator(".legal-casillas input").first.check()
            await pg.click("button[type=submit]"); await pg.wait_for_timeout(200)
            comprobar("casillas" in await pg.inner_text(".error-acceso"), f"{ancho}px {que}: sin marcarlas todas no se crea y lo dice")
            await pg.click(".legal-casillas [data-legal=privacidad]"); await pg.wait_for_timeout(200)
            await pg.click(".velo .pie .btn"); await pg.wait_for_timeout(200)
            comprobar(await pg.input_value("[data-c=yo]") == "Persona Prueba", f"{ancho}px {que}: leerlas no borra lo escrito")
            comprobar(await pg.evaluate(ancho_ok), f"{ancho}px {que}: cabe a lo ancho")
            if cap:
                await pg.locator(".legal-casillas").scroll_into_view_if_needed(); await pg.screenshot(path=f"{cap}/{que}-{ancho}.png")
            await pg.click(".acceso [data-a=portada], .acceso [data-a=volver]"); await pg.wait_for_timeout(200)
        await pg.evaluate("localStorage.setItem('asig.idioma','va')")
        r = await pg.evaluate("""(async()=>{const {TEXTOS:T}=await import('./js/aplicacion/textos-legales.js');const forma=l=>l.map(b=>Object.keys(b)[0]+(b.l?b.l.length:'')).join();
          return ['privacidad','condiciones'].map(k=>forma(T.es[k])===forma(T.va[k]))})()""")
        comprobar(r == [True, True], "los textos en castellano y valenciano tienen lo mismo")
        comprobar(not err, f"{ancho}px: sin errores {err[:2]}")
        await ctx.close()
        ctx, pg, err = await pagina(b, ancho, perfil="todo", aislada=True)
        await pg.goto(WEB + "index.html#mas"); await pg.wait_for_timeout(500)
        await pg.click("[data-op=escudo]"); await pg.wait_for_timeout(300)
        comprobar(await pg.is_visible(".velo .legal-texto h3") and not err, f"{ancho}px: también en «Más»")
        await ctx.close()


async def situaciones_linea(b):
    if not mock_listo():
        print("Situaciones en línea: SALTADO (arranca antes: bash pruebas/nube/preparar.sh)")
        return
    print("\n== 1.0.192 Lo que mande un dispositivo sin poner al día también se corrige")
    def nube(js):
        return "(async()=>{const S=await import('./js/store.js'),N=await import('./js/nube.js');" + js + "})()"
    ahora = nube("await N.ahora();await new Promise(f=>setTimeout(f,700));await N.ahora();return N.info().estado")
    ctxa, A, ea = await pagina(b, datos=True, espacio=False, perfil="todo", mock=True)
    # A hace de versión anterior: no quita las marcas, ni al abrir ni al subir
    async def vieja(ruta):
        r = await ruta.fetch(); t = await r.text()
        assert "export function quitarSituacionesViejas(lista) {" in t
        await ruta.fulfill(response=r, body=t.replace("export function quitarSituacionesViejas(lista) {", "export function quitarSituacionesViejas(lista) { return false;"))
    await ctxa.route("**/comun/hermanos-reglas.js", vieja)
    # sin el service worker, que serviría el archivo de verdad
    await ctxa.add_init_script("ServiceWorkerContainer.prototype.register=()=>new Promise(()=>{})")
    await A.evaluate("(async()=>{for(const r of await navigator.serviceWorker.getRegistrations())await r.unregister();for(const k of await caches.keys())await caches.delete(k)})()")
    await A.reload(); await A.wait_for_timeout(700)
    # las marcas ya están puestas cuando se crea el espacio y entra el otro
    marcar = "const [a,b]=S.datos.hermanos.lista;a.situacion='censurado';b.situacion='sacado';S.guardar('hermanos');S.guardarYa();return [a.nombre,b.nombre]"
    n1, n2 = await A.evaluate(nube("Object.assign(S.datos.hermanos.lista[0],{sexo:'H',privilegio:'anciano',telefono:'600111222',notas:'NOTA',activo:true,servicios:{microfonos:true}});" + marcar))
    codigo = await A.evaluate(nube("return await N.crear({congregacion:'Ejemplo',yo:'Persona A',acceso:'prueba-acceso'})"))
    await A.reload(); await A.wait_for_timeout(2000); await A.evaluate(ahora)
    leer = """async([a,b])=>{const S=await import('./js/store.js'),L=await import('./js/logica.js');const t=S.datos.hermanos.lista;
      const v=n=>{const l=t.filter(x=>x.nombre===n),h=l[0]||{};return [l.length,h.situacion,h.activo,h.telefono,h.notas,!!h.servicios?.microfonos,L.PARTES.some(([k])=>L.puede(h,k,'P'))||L.CAPACIDADES.some(k=>L.puedePuesto(h,k))||L.puedePresidir(h,'finde')]};
      return [v(a),v(b),t.length]}"""
    r = await A.evaluate(leer, [n1, n2])
    comprobar(r[0][1] == "censurado" and r[1][1] == "sacado", f"el dispositivo sin poner al día tiene las dos marcas ({r[0][1]}, {r[1][1]})")
    ctxb, B, eb = await pagina(b, datos=False, espacio=False, mock=True)
    await B.evaluate(nube(f"await N.unirse({{codigo:'{codigo}',yo:'Persona B'}})"))
    await A.evaluate(nube("await N.ahora();const m=N.info().miembros.find(x=>x.nombre==='Persona B');await N.ponerPermisos(m.usuario,'todo',false)"))
    await B.reload(); await B.wait_for_timeout(1800)
    for caso in ("al entrar uno nuevo", "si la vuelve a poner"):
        if caso != "al entrar uno nuevo":
            await A.evaluate(nube(marcar))
        for P in (A, B, B, A):
            await P.evaluate(ahora)
        ra, rb = await A.evaluate(leer, [n1, n2]), await B.evaluate(leer, [n1, n2])
        comprobar(ra == rb and ra[0][:3] == [1, "", False] and ra[1][:2] == [1, "se_fue"] and ra[2] == 50, f"{caso}: los dos dispositivos acaban igual y no falta nadie ({ra} · {rb})")
        comprobar(not ra[0][6] and not ra[1][6], f"{caso}: ninguno de los dos sale para asignaciones")
        comprobar(ra[0][3:6] == ["600111222", "NOTA", True], f"{caso}: conserva el teléfono, las notas y los servicios")
    comprobar(not (ea + eb), f"sin errores {(ea + eb)[:2]}")
    await ctxa.close(); await ctxb.close()


async def permisos_hermanos(b):
    print("\n== 1.0.164 Cada uno ve de los hermanos solo lo de su tarea")
    cap = os.environ.get("ATRIL_CAPTURAS")
    # secciones que se abren con cada permiso (con un hermano que es anciano)
    casos = {"ppoc": ["ppoc"], "servicios": ["cuando", "finde", "servicios"], "discursos": ["cuando", "finde"],
             "hojitas": ["cuando", "contacto", "estudiante"], "reunion": ["cuando", "entre", "finde", "estudiante"], "horas": [],
             "todo": ["quien", "cuando", "contacto", "entre", "finde", "estudiante", "servicios", "ppoc"]}
    for ancho in (1300, 820, 390):
        for perfil, secciones in casos.items():
            if ancho == 820 and perfil not in ("ppoc", "todo"):
                continue
            ctx, pg, err = await pagina(b, ancho, espacio=False, perfil=perfil, aislada=True)
            await pg.evaluate("""async(p)=>{const S=await import('./js/store.js');const l=S.datos.hermanos.lista;const h=l.find(x=>x.privilegio==='anciano');
              h.notas='Nota privada';h.telefono='600000000';h.ppoc=['1m'];l[l.length-1].situacion='se_fue';S.guardar('hermanos');S.guardarYa();
              localStorage.setItem('asig.nube',JSON.stringify({cong:'00000000-0000-0000-0000-000000000000',codigo:'AAAA-AAAA-AAAA-AAAA-AAAA',yo:'Prueba',admin:false,perfil:p}))}""", perfil)
            await pg.goto(WEB + "index.html#hermanos"); await pg.reload(); await pg.wait_for_timeout(900)
            nombre, fuera = await pg.evaluate("(async()=>{const S=await import('./js/store.js');const l=S.datos.hermanos.lista;return [l.find(x=>x.privilegio==='anciano').nombre,l.find(x=>x.situacion).nombre]})()")
            todo = perfil == "todo"
            n = await pg.evaluate("['[data-a=nuevo]','[data-a=elegir]'].map(s=>document.querySelectorAll(':is(#pagina,#cab-titulo) '+s).length)")
            comprobar((min(n) > 0) == todo and (max(n) > 0) == todo, f"{ancho}px {perfil}: añadir y cambiar a varios {'sí' if todo else 'no'} ({n})")
            comprobar(await pg.locator(".h-tarj").count() >= 45, f"{ancho}px {perfil}: ve la lista")
            if not todo:
                comprobar(await pg.locator(".h-tarj", has_text=fuera).count() == 0, f"{ancho}px {perfil}: quien ya no está no sale")
            if cap and perfil in ("ppoc", "todo"):
                await pg.screenshot(path=f"{cap}/1-lista-{perfil}-{ancho}.png")
            tarj = pg.locator(".h-tarj", has_text=nombre).first
            if not secciones:
                comprobar(await tarj.is_disabled(), f"{ancho}px {perfil}: la ficha no se abre")
            else:
                await tarj.click(); await pg.wait_for_timeout(300)
                l = await pg.evaluate("[...document.querySelectorAll('.velo .fi-it')].map(x=>x.dataset.p)")
                comprobar(l == secciones, f"{ancho}px {perfil}: secciones de la ficha ({l})")
                if cap:
                    await pg.screenshot(path=f"{cap}/2-ficha-{perfil}-{ancho}.png")
                if "contacto" in secciones:
                    await seccion_ficha(pg, "contacto")
                    vals = await pg.evaluate("[...document.querySelectorAll('.velo .zona input')].map(x=>x.value)")
                    comprobar("600000000" in vals and ("Nota privada" in vals) == todo, f"{ancho}px {perfil}: ve el teléfono y las notas {'también' if todo else 'no'}")
                if perfil == "servicios":                                     # 1.0.181: la ficha, solo para verla
                    foto = "async(n)=>{const S=await import('./js/store.js');return JSON.stringify(S.datos.hermanos.lista.find(x=>x.nombre===n))}"
                    antes = await pg.evaluate(foto, nombre)
                    for k in secciones:
                        await seccion_ficha(pg, k)
                        comprobar(await pg.evaluate("document.querySelector('.velo .zona').inert") and await pg.locator(".velo .fi-solo").is_visible(), f"{ancho}px servicios: {k}, solo para verlo")
                        await pg.locator(".velo .zona button, .velo .zona input").first.click(force=True)
                    comprobar(antes == await pg.evaluate(foto, nombre), f"{ancho}px servicios: tocar no cambia la ficha")
                    if cap: await pg.screenshot(path=f"{cap}/9-ficha-servicios-{ancho}.png")
                if perfil == "ppoc":
                    await seccion_ficha(pg, "ppoc")
                    txt = await pg.locator(".velo .dialogo").inner_text()
                    comprobar("Asignaciones" not in txt and "De momento no" not in txt and "partes" not in txt, f"{ancho}px ppoc: nada de asignaciones")
                    await pg.locator(".velo .f-mas").click(); await pg.locator(".velo .f-ok").click()
                    a = await pg.evaluate("async(n)=>{const S=await import('./js/store.js');return S.datos.hermanos.lista.find(x=>x.nombre===n).fuera?.length}", nombre)
                    comprobar(a == 1, f"{ancho}px ppoc: apunta cuándo estará fuera")
            # ni por la puerta de atrás: ficha nueva, grupos y copia de seguridad
            if await pg.locator(".velo .dialogo").count():
                await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
            if not todo:
                await pg.evaluate("(async()=>{const H=await import('./js/hermanos.js');H.ficha(null)})()"); await pg.wait_for_timeout(150)
                comprobar(await pg.locator(".velo").count() == 0, f"{ancho}px {perfil}: no puede crear fichas")
            await pg.evaluate("(async()=>{const S=await import('./js/store.js');S.datos.cfg.grupos_campo={n:2};S.datos.hermanos.lista.forEach((h,i)=>h.grupo_campo=i%2+1);S.guardar('cfg','hermanos')})()")
            await pg.goto(WEB + "index.html#grupos"); await pg.wait_for_timeout(500)
            comprobar(await pg.locator(".gr").count() == 2 and (await pg.locator(".gr [data-a=anadir]").count() > 0) == todo or perfil == "servicios" and await pg.locator(".gr").count() == 0, f"{ancho}px {perfil}: los grupos los ve{' y los cambia' if todo else ', sin cambiarlos'}")
            # su propia ficha: cuándo puede y qué días sale, lleve lo que lleve (desde su nombre)
            await pg.evaluate("(async()=>{const S=await import('./js/store.js');S.datos.cfg.soy=S.datos.hermanos.lista[5].nombre;S.guardar('cfg')})()")
            if ancho == 390: await pg.goto(WEB + "index.html#inicio"); await pg.wait_for_timeout(300)
            await pg.click("#perfil-btn"); await pg.locator(".pm-op", has_text="Mi disponibilidad").click(); await pg.wait_for_timeout(400)
            l = await pg.evaluate("[...document.querySelectorAll('.velo .fi-it')].map(x=>x.dataset.p)")
            comprobar({"cuando", "ppoc"} <= set(l) and set(l) <= set(secciones) | {"cuando", "ppoc"}, f"{ancho}px {perfil}: en la suya pone su disponibilidad ({l})")
            comprobar(await pg.locator(".velo .f-mas").is_visible(), f"{ancho}px {perfil}: y se abre directamente en «Cuándo puede»")
            if cap and perfil == "horas":
                await pg.screenshot(path=f"{cap}/4-mi-disponibilidad-{ancho}.png")
            await pg.locator(".velo .pie .btn").click(); await pg.wait_for_timeout(200)
            await pg.goto(WEB + "index.html#mas"); await pg.wait_for_timeout(400)
            comprobar((await pg.locator("[data-op=copia]").count() > 0) == todo, f"{ancho}px {perfil}: copia de seguridad {'sí' if todo else 'no'}")
            w = await pg.evaluate("document.documentElement.scrollWidth")
            comprobar(w <= ancho, f"{ancho}px {perfil}: nada se sale ({w})")
            comprobar(not err, f"{ancho}px {perfil}: sin errores {err[:2]}")
            await ctx.close()


async def territorio_salida(b):
    print("\n== 1.0.200 Territorio para cada salida")
    cap = os.environ.get("ATRIL_CAPTURAS")
    preparar = """async()=>{const S=await import('./js/store.js');const T=await import('./js/terr.js');const L=await import('./js/logica.js');
      const hoy=L.hoyIso(), D=T.vacio(), hs=S.datos.hermanos.lista, c=S.datos.cfg, meses={};
      [[3,.004,.001,400],[8,.02,.01,300],[14,.003,.004,275],[22,.006,-.003,240],[27,-.02,.02,500],[31,-.004,.006,120],[35,.01,.012,30]].forEach(([n,a,o,d])=>{
        const x=T.territorio(D,n), p=[39.47+a,-.376+o]; x.punto=p; x.ultima=L.masDias(hoy,-d); });
      [2,5,9,12].forEach((n,i)=>{ const f=L.masDias(hoy,n), k=f.slice(0,7); (meses[k]||={salidas:[],festivos:[]}).salidas.push(
        {id:'id'+i,turno:'sem',tipo:'salida_congregacion',f,ini:'10:00',fin:'',zona:i%2?'Plaza Mayor':'Salón del Reino',plazas:0,grupo:false,enc:hs[i].nombre,hs:[],grupos:i===2?[]:[i%3+1]}); });
      c.grupos_campo={n:3}; c.terr_salon=[39.47,-.376];
      c.ppoc={zonas:[],turnos:[],salidasCongregacion:[{id:'sem',dia:5,hora:'10:00',lugar:'Salón del Reino'}],juntos:false,notas:'',carritos:[],meses};
      S.datos.territorios=D; S.guardar('territorios','cfg'); S.guardarYa();}"""
    for ancho in (1300, 820, 390):
        ctx, pg, err = await pagina(b, ancho)
        await pg.evaluate(preparar)
        await pg.goto(WEB + "index.html#territorios"); await pg.reload(); await pg.wait_for_timeout(900)
        filas = pg.locator(".tb-salidas .ts-fila")
        comprobar(await filas.count() == 4, f"{ancho}px: en Territorios, una propuesta para cada salida")
        nums = [await filas.nth(i).locator(".terr-num").inner_text() for i in range(4)]
        comprobar(len(set(nums)) == 4, f"{ancho}px: ninguno se repite ({nums})")
        comprobar("Está cerca" in await filas.first.inner_text(), f"{ancho}px: dice por qué")
        comprobar("Plaza Mayor" in await pg.inner_text(".tb-salidas .tb-pie"), f"{ancho}px: avisa del lugar que no sabe dónde está")
        if cap:
            await pg.locator(".tb-salidas").scroll_into_view_if_needed(); await pg.screenshot(path=f"{cap}/territorios-{ancho}.png")
        await pg.click(".tb-salidas [data-a=lugares]"); await pg.wait_for_timeout(300)
        lugar = pg.locator(".ts-lugar", has_text="Plaza Mayor")
        await lugar.locator("select").select_option("*"); await lugar.locator("input").fill("no es un sitio")
        await pg.click(".velo .pie .btn.acento"); await pg.wait_for_timeout(200)
        comprobar(await lugar.count() == 1, f"{ancho}px: una ubicación que no se entiende no se guarda")
        await lugar.locator("select").select_option("27")
        if cap:
            await pg.wait_for_timeout(4500); await pg.screenshot(path=f"{cap}/lugares-{ancho}.png")
        await pg.click(".velo .pie .btn.acento"); await pg.wait_for_timeout(400)
        comprobar(await filas.nth(1).locator(".terr-num").inner_text() == "27", f"{ancho}px: al decir dónde está la plaza, propone el de al lado")
        n = await filas.first.locator(".terr-num").inner_text()
        await filas.first.locator(".ts-dar").click(); await pg.wait_for_timeout(300)
        quien = await pg.input_value(".velo [data-c=quien]")
        comprobar(bool(quien) and await pg.input_value(".velo [data-c=num]") == str(int(n)), f"{ancho}px: «Entregar» ya trae el territorio y el encargado")
        await pg.uncheck(".velo [data-c=grupo]"); await pg.click(".velo .pie .btn.acento"); await pg.wait_for_timeout(500)
        comprobar(await filas.first.get_attribute("class") == "ts-fila dado" and quien in await filas.first.inner_text(), f"{ancho}px: queda entregado para esa salida")
        await pg.evaluate("(async()=>{const S=await import('./js/store.js');S.guardarYa()})()")
        await pg.goto(WEB + "index.html#ppoc/mes"); await pg.reload(); await pg.wait_for_timeout(900)
        # el mes que se abre depende del día: se va al de la primera salida
        if not await pg.locator(".ppoc-terr").count():
            await pg.click("[data-a=ant]"); await pg.wait_for_timeout(400)
        comprobar(await pg.locator(".ppoc-terr").first.inner_text() == f"Territorio {int(n)}", f"{ancho}px: en el mes de Predicación pública sale el territorio de esa salida")
        comprobar(await pg.locator(".ppoc .tb-salidas").count() == 1, f"{ancho}px: y las propuestas, debajo del mes")
        comprobar(await pg.evaluate("document.documentElement.scrollWidth<=innerWidth"), f"{ancho}px: nada se sale de la pantalla")
        if cap:
            await pg.locator(".ppoc .tb-salidas").scroll_into_view_if_needed(); await pg.screenshot(path=f"{cap}/predicacion-{ancho}.png")
        comprobar(not err, f"{ancho}px: sin errores {err[:2]}")
        # quien lleva solo una de las dos cosas no ve nada nuevo
        for tarea, pag in (("ppoc", "ppoc/mes"), ("territorios", "territorios")):
            await pg.evaluate("async t=>{const S=await import('./js/store.js');S.datos.cfg.perfil=t;S.datos.cfg.perfiles=[t];S.guardar('cfg');S.guardarYa()}", tarea)
            await pg.goto(WEB + "index.html#" + pag); await pg.reload(); await pg.wait_for_timeout(700)
            comprobar(await pg.locator(".tb-salidas, .ppoc-terr").count() == 0, f"{ancho}px: solo con «{tarea}» no sale")
        await ctx.close()


async def ppoc_solo(b):
    print("\n== 1.0.181 Solo predicación pública: responsable que lo elige, y a cada uno lo que le toca")
    cap = os.environ.get("ATRIL_CAPTURAS")
    for ancho in (1300, 820, 390):
        # el responsable que en «Qué hago en la app» eligió solo la predicación pública
        ctx, pg, err = await pagina(b, ancho, espacio=False, perfil="ppoc", aislada=True)
        await pg.evaluate("""async()=>{const S=await import('./js/store.js');S.datos.cfg.grupos_campo={n:2};S.datos.cfg.perfil='ppoc';S.datos.cfg.perfiles=['ppoc'];
          S.datos.hermanos.lista.forEach((h,i)=>h.grupo_campo=i%2+1);S.guardar('cfg','hermanos');S.guardarYa();
          localStorage.setItem('asig.nube',JSON.stringify({cong:'00000000-0000-0000-0000-000000000000',codigo:'AAAA-AAAA-AAAA-AAAA-AAAA',yo:'Prueba',admin:true,perfil:'ppoc'}))}""")
        await pg.goto(WEB + "index.html#hermanos"); await pg.reload(); await pg.wait_for_timeout(900)
        await pg.locator(".h-tarj").first.click(); await pg.wait_for_timeout(300)
        l = await pg.evaluate("[...document.querySelectorAll('.velo .fi-it')].map(x=>x.dataset.p)")
        comprobar(l == ["ppoc"], f"{ancho}px responsable solo con ppoc: la ficha, solo de predicación ({l})")
        await pg.keyboard.press("Escape")
        await pg.goto(WEB + "index.html#grupos"); await pg.wait_for_timeout(500)
        comprobar(await pg.locator(".gr").count() == 2 and await pg.locator(".gr [data-a=anadir]").count() == 0, f"{ancho}px: los grupos, solo verlos")
        if cap:
            await pg.screenshot(path=f"{cap}/3-grupos-{ancho}.png")
        # al volver a «Todo», los puede cambiar
        await pg.evaluate("(()=>{const c=JSON.parse(localStorage['asig.nube']);c.perfil='todo';localStorage['asig.nube']=JSON.stringify(c)})()")
        await pg.reload(); await pg.wait_for_timeout(700)
        comprobar(await pg.locator(".gr [data-a=anadir]").count() > 0, f"{ancho}px: con «Todo», el responsable los cambia")
        comprobar(not err, f"{ancho}px: sin errores {err[:2]}")
        await ctx.close()
        # las hojitas y los territorios: la reunión entre semana, sin la de fin de semana
        ctx, pg, err = await pagina(b, ancho, espacio=False, perfil="hojitas", aislada=True)
        await pg.evaluate("""localStorage.setItem('asig.nube',JSON.stringify({cong:'00000000-0000-0000-0000-000000000000',codigo:'AAAA-AAAA-AAAA-AAAA-AAAA',yo:'Prueba',admin:false,perfil:'hojitas+territorios'}))""")
        await pg.goto(WEB + "index.html#inicio"); await pg.reload(); await pg.wait_for_timeout(900)
        v = await pg.evaluate("import('./js/app.js').then(A=>['reunion','hojitas','territorios','finde'].map(A.veo))")
        comprobar(v == [True, True, True, False], f"{ancho}px hojitas y territorios: ve reunión, hojitas y territorios, no el fin de semana ({v})")
        comprobar(await pg.locator("#nav [data-pag=finde], #pestanas [data-pag=finde], [data-cuadro=finde]").count() == 0, f"{ancho}px: el fin de semana no está en el menú")
        await pg.locator("[data-reunion=finde] :is([data-a=ver-reunion], [data-a=programa])").first.click(); await pg.wait_for_timeout(300)
        comprobar(await pg.locator(".ver-dialogo .ver-fila").count() >= 3 and await pg.locator(".ver-dialogo .cuerpo button").count() == 0, f"{ancho}px: en «Esta semana» la puede leer")
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(200)
        if cap:
            await pg.screenshot(path=f"{cap}/5-hojitas-{ancho}.png")
        await pg.goto(WEB + "index.html#reunion"); await pg.wait_for_timeout(500)
        comprobar(await pg.locator(".cambio-reunion, .pest-reunion [data-p=finde]").count() == 0, f"{ancho}px: ni el cambio de reunión")
        await pg.goto(WEB + "index.html#finde"); await pg.wait_for_timeout(500)
        comprobar(await pg.evaluate("document.body.dataset.pag") != "finde", f"{ancho}px: ni escribiendo la dirección")
        comprobar(not err, f"{ancho}px hojitas: sin errores {err[:2]}")
        await ctx.close()
        # cada tarea: lo que cambia y lo que solo ve
        tabla = {"reunion": (["reunion", "finde", "eventos", "equilibrio", "coordinacion", "estadisticas", "hermanos", "grupos"], ["servicios", "discursos"]), "hojitas": (["hojitas", "reunion", "hermanos", "grupos"], []),
                 "servicios": (["servicios", "equilibrio", "hermanos"], ["reunion"]), "discursos": (["discursos", "finde", "hermanos", "grupos"], ["eventos"]), "territorios": (["territorios"], []), "ppoc": (["ppoc", "hermanos", "grupos"], []), "horas": (["horas", "hermanos", "grupos"], [])}
        TODAS = ["reunion", "finde", "discursos", "servicios", "hojitas", "ppoc", "territorios", "horas", "eventos", "equilibrio", "coordinacion", "estadisticas", "hermanos", "grupos"]
        for perfil, (cambia, ve) in tabla.items():
            ctx, pg, err = await pagina(b, ancho, espacio=False, perfil=perfil, aislada=True)
            await pg.evaluate("p=>localStorage.setItem('asig.nube',JSON.stringify({cong:'00000000-0000-0000-0000-000000000000',codigo:'AAAA-AAAA-AAAA-AAAA-AAAA',yo:'Prueba',admin:false,perfil:p}))", perfil)
            await pg.goto(WEB + "index.html#inicio"); await pg.reload(); await pg.wait_for_timeout(900)
            r = await pg.evaluate("l=>import('./js/app.js').then(A=>[l.filter(A.cambio),l.filter(k=>A.veo(k)&&!A.cambio(k))])", TODAS)
            comprobar(sorted(r[0]) == sorted(cambia) and sorted(r[1]) == sorted(ve), f"{ancho}px {perfil}: cambia {r[0]} y solo ve {r[1]}")
            n = await pg.locator(".sem-reunion, .ag-carta[data-reunion]").count()
            comprobar(n >= 6 if ancho == 390 else n == 2, f"{ancho}px {perfil}: la reunión, en «Esta semana» ({n})")
            if perfil in ("territorios", "ppoc", "horas"):
                b1 = pg.locator(".sem-reunion [data-a], .ag-carta[data-reunion] [data-a]")
                comprobar(set(await b1.evaluate_all("l=>l.map(x=>x.dataset.a)")) <= {"ver-reunion", "programa"} and await pg.locator(".sem-reunion button.sem-dato, .sem-reunion .falta, .ag-carta .falta, .sem-np").count() == 0, f"{ancho}px {perfil}: sin nada que tocar")
                if cap and perfil == "territorios":
                    await pg.screenshot(path=f"{cap}/6-semana-territorios-{ancho}.png")
                await b1.first.click(); await pg.wait_for_timeout(300)
                comprobar(await pg.locator(".ver-dialogo .ver-fila").count() >= 3 and await pg.locator(".ver-dialogo .cuerpo :is(button,input,select)").count() == 0, f"{ancho}px {perfil}: la lee entera, sin botones")
                if cap and perfil == "territorios":
                    await pg.screenshot(path=f"{cap}/7-ver-reunion-{ancho}.png")
                await pg.keyboard.press("Escape")
            antes = await pg.evaluate("(async()=>{const S=await import('./js/store.js');return JSON.stringify([S.datos.programas,S.datos.servicios,S.datos.cfg.discursos,S.datos.cfg.eventos])})()")
            for k in ve:
                await pg.goto(WEB + "index.html#" + k); await pg.wait_for_timeout(400)
                comprobar(await pg.locator(".ver-carta .ver-lista").count() == 1 and await pg.locator("#pagina :is(input,select,textarea)").count() == 0, f"{ancho}px {perfil}: {k}, solo para verlo")
                for x in ("ant", "sig"):
                    if await pg.locator(f".ver-nav [data-a={x}]").count():
                        await pg.click(f".ver-nav [data-a={x}]")
                w = await pg.evaluate("document.documentElement.scrollWidth")
                comprobar(w <= ancho, f"{ancho}px {perfil}: {k} no se sale ({w})")
                if cap:
                    await pg.screenshot(path=f"{cap}/8-ver-{k}-{perfil}-{ancho}.png")
            comprobar(antes == await pg.evaluate("(async()=>{const S=await import('./js/store.js');return JSON.stringify([S.datos.programas,S.datos.servicios,S.datos.cfg.discursos,S.datos.cfg.eventos])})()"), f"{ancho}px {perfil}: verlo no cambia nada")
            comprobar(not err, f"{ancho}px {perfil}: sin errores {err[:2]}")
            await ctx.close()
        # quien entra con el nombre de un hermano ve lo suyo, lleve la tarea que lleve
        for perfil in ("ppoc", "hojitas", "servicios", "territorios", "horas"):
            ctx, pg, err = await pagina(b, ancho, espacio=False, perfil=perfil, aislada=True)
            r = await pg.evaluate("""async(p)=>{const S=await import('./js/store.js');const L=await import('./js/logica.js');
              const Sem=await import('./js/semanas.js');const l=S.datos.hermanos.lista;const h=l.find(x=>x.privilegio==='anciano');h.nombre='Pablo Pérez';
              const hoy=L.hoyIso(), sig=L.masDias(Sem.miercolesDe(hoy),7), f=L.masDias(hoy,6), f2=L.masDias(hoy,7), P={meses:{}};
              const s=Sem.semanaDe(sig); if(s) s.presidente='Pablo Pérez';
              for(const [d,x] of [[f,{id:'a',ini:'10:00',fin:'12:00',zona:'Mercado',hs:['Pablo Pérez']}],[f,{id:'b',ini:'18:00',fin:'20:00',zona:'Estación',enc:'Pablo Pérez',hs:[]}],
                [f2,{id:'c',ini:'10:30',tipo:'salida_congregacion',enc:'Pablo Pérez',hs:[]}],[f2,{id:'d',ini:'17:00',fin:'19:00',zona:'Parque',hs:['Otro']}]]){
                const m=P.meses[d.slice(0,7)]??={festivos:[],salidas:[]};m.salidas.push({f:d,...x});}
              S.datos.cfg.ppoc={...S.datos.cfg.ppoc,...P};S.datos.cfg.soy='';S.guardar('cfg','hermanos');S.guardarYa();
              localStorage.setItem('asig.nube',JSON.stringify({cong:'00000000-0000-0000-0000-000000000000',codigo:'AAAA-AAAA-AAAA-AAAA-AAAA',yo:'Pablo Pérez',admin:false,perfil:p}));
              const Y=await import('./js/aplicacion/yo.js');return {s:!!s,l:Y.loQueMeToca('Pablo Pérez').map(x=>x.que+'|'+x.detalle)}}""", perfil)
            q = r["l"]
            comprobar(sum(x.startswith("Predicación pública|") for x in q) == 2 and any(x.startswith("Dirigir la salida") for x in q) and not any("Parque" in x for x in q),
                      f"{ancho}px {perfil}: sus turnos de predicación, y solo los suyos ({q})")
            comprobar(not r["s"] or any(x.startswith("Presid") for x in q), f"{ancho}px {perfil}: y su parte de la reunión")
            await pg.goto(WEB + "index.html#inicio"); await pg.reload(); await pg.wait_for_timeout(900)
            caja = pg.locator(".plegable, details, .sem-mas > *, .ag-fila[data-a=yo]").filter(has_text="Lo que te toca").first
            comprobar(await caja.count() == 1, f"{ancho}px {perfil}: al entrar sale «Lo que te toca»")
            if await caja.count() and not await pg.locator(".ini-yo-fila").first.is_visible():
                await caja.get_by_text("Lo que te toca").first.click(); await pg.wait_for_timeout(300)
            comprobar(await pg.locator(".ini-yo-fila", has_text="Mercado").first.is_visible(), f"{ancho}px {perfil}: con sus turnos")
            if cap and perfil == "ppoc":
                await pg.locator(".ini-yo").first.scroll_into_view_if_needed()
                await pg.screenshot(path=f"{cap}/4-lo-que-te-toca-{ancho}.png")
            comprobar(not err, f"{ancho}px {perfil}: sin errores {err[:2]}")
            await ctx.close()


async def ficha_hermano(b):
    print("Ficha de hermanos: disponibilidad y eliminación")
    for ancho in (1300, 390):
        ctx, pg, errores = await pagina(b, ancho, aislada=True)
        try:
            nombre = await pg.evaluate("""async()=>{const S=await import('./js/store.js');
              const h=S.datos.hermanos.lista[0]; h.activo=true; h.fuera=[['2099-01-01','2099-01-04']];
              h.semanas_mes=[2,4]; h.solo_auxiliar=true; S.guardar('hermanos'); S.guardarYa(); return h.nombre;}""")
            await pg.goto(WEB + "index.html#hermanos")
            await pg.locator('.h-tarj').filter(has_text=nombre).first.click()
            ficha = pg.locator('.velo').last
            if ancho < 861:
                await expect(ficha.locator('.fi-sec')).to_be_hidden()          # en el móvil, primero la lista de secciones
            await seccion_ficha(pg, 'cuando')
            await expect(ficha.get_by_text('Estará fuera', exact=True)).to_be_visible()
            await expect(ficha.get_by_text('Qué semanas puede', exact=True)).to_be_visible()
            await ficha.locator('.zona').get_by_role('button', name='De momento no', exact=True).click()
            await expect(ficha.get_by_text('Estará fuera', exact=True)).to_have_count(0)
            await expect(ficha.get_by_text('Qué semanas puede', exact=True)).to_have_count(0)
            await expect(ficha.locator('.fi-estado')).to_have_text('De momento no')
            await ficha.locator('.zona').get_by_role('button', name='Disponible', exact=True).click()
            await expect(ficha.get_by_text('Estará fuera', exact=True)).to_be_visible()
            await expect(ficha.get_by_text('Qué semanas puede', exact=True)).to_be_visible()
            valores = await pg.evaluate("""async n=>{const S=await import('./js/store.js');
              const h=S.datos.hermanos.lista.find(x=>x.nombre===n); return [h.fuera,h.semanas_mes,h.solo_auxiliar];}""", nombre)
            assert valores == [[['2099-01-01', '2099-01-04']], [2, 4], True], valores
            # 1.0.148: cada sección con lo suyo; un anciano puede leer la Biblia y un siervo presidir entre semana, si se marca
            await seccion_ficha(pg, 'estudiante')
            lectura = ficha.locator('.fi-sw[data-k=lectura] input')
            await expect(lectura).not_to_be_checked()
            await lectura.check()
            assert await pg.evaluate("async n=>{const S=await import('./js/store.js'),L=await import('./js/logica.js');return L.marcado(S.datos.hermanos.lista.find(x=>x.nombre===n),'lectura')}", nombre)
            await seccion_ficha(pg, 'finde')
            await ficha.locator('.fi-sw[data-k=presidente_finde] input').uncheck()
            assert not await pg.evaluate("async n=>{const S=await import('./js/store.js'),L=await import('./js/logica.js');return L.puedePresidir(S.datos.hermanos.lista.find(x=>x.nombre===n),'finde')}", nombre)
            ancho_hoja = await ficha.locator('.dialogo').evaluate("e=>e.scrollWidth-e.clientWidth")
            assert ancho_hoja <= 1, f"la ficha se sale por el lado ({ancho_hoja}px)"
            for k in await ficha.locator('.fi-it').evaluate_all("bs=>bs.map(b=>b.dataset.p)"):      # 1.0.185: el título de cada sección, una sola vez
                await seccion_ficha(pg, k)
                titulo = await ficha.locator('.fi-tit').inner_text()
                await expect(ficha.locator('.fi-sec').get_by_text(titulo, exact=True)).to_have_count(1)
            await seccion_ficha(pg, 'quien')
            await expect(ficha.get_by_text('Situación', exact=True)).to_be_visible()
            historial = await pg.evaluate("async()=>JSON.stringify((await import('./js/store.js')).datos.historial)")
            await ficha.get_by_role('button', name='Eliminar de la lista', exact=True).click()
            confirmacion = pg.locator('.velo').last
            await expect(confirmacion.get_by_text('¿Eliminar a', exact=False)).to_be_visible()
            await confirmacion.get_by_role('button', name='Cancelar', exact=True).click()
            assert await pg.evaluate("async n=>(await import('./js/store.js')).datos.hermanos.lista.some(h=>h.nombre===n)", nombre)
            await ficha.get_by_role('button', name='Eliminar de la lista', exact=True).click()
            await pg.locator('.velo').last.get_by_role('button', name='Eliminar', exact=True).click()
            assert not await pg.evaluate("async n=>(await import('./js/store.js')).datos.hermanos.lista.some(h=>h.nombre===n)", nombre)
            assert await pg.evaluate("async()=>JSON.stringify((await import('./js/store.js')).datos.historial)") == historial
            await pg.goto(WEB + 'index.html#mas')
            await pg.locator('[data-op=papelera]').click()
            await pg.locator('.velo .at-fila').filter(has_text=nombre).get_by_role('button', name='Recuperar').click()
            recuperado = await pg.evaluate("""async n=>{const S=await import('./js/store.js');
              const h=S.datos.hermanos.lista.find(x=>x.nombre===n); return h && [h.fuera,h.semanas_mes,h.solo_auxiliar];}""", nombre)
            assert recuperado == valores, recuperado
            assert not errores, errores
            print(f"  ✓ {ancho}px: conserva los ajustes, confirma la eliminación y recupera la ficha")
        finally:
            await ctx.close()


async def copia_mapas(b):
    print("Copia de seguridad con imágenes de mapas")
    origen, pg, errores = await pagina(b)
    await pg.evaluate("""async()=>{const S=await import('./js/store.js');const M=await import('./js/mapas.js');
      S.datos.territorios.mapas['prueba.png']=[1]; S.guardar('territorios'); S.guardarYa();
      await M.guardarLocal('prueba.png',new Blob([new Uint8Array([1,2,3,4])],{type:'image/png'}));
      await M.guardarLocal('quitado.png',new Blob([new Uint8Array([9])],{type:'image/png'}));}""")
    await pg.goto(WEB + "index.html#mas"); await pg.wait_for_timeout(700)
    await pg.click('[data-op=copia]'); await pg.wait_for_timeout(300)
    async with pg.expect_download() as descarga:
        await pg.click('.velo [data-a=guardar]')
    archivo = await (await descarga.value).path()
    with open(archivo, encoding='utf-8') as f:
        copia = json.load(f)
    comprobar([m['nombre'] for m in copia.get('mapas_imagenes', [])] == ['prueba.png'], 'la copia contiene el mapa actual y omite el mapa quitado')

    destino, nuevo, errores_nuevos = await pagina(b)
    await nuevo.goto(WEB + "index.html#mas"); await nuevo.wait_for_timeout(700)
    await nuevo.click('[data-op=copia]'); await nuevo.wait_for_timeout(300)
    async with nuevo.expect_file_chooser() as selector:
        await nuevo.click('.velo [data-a=abrir]')
    await (await selector.value).set_files(archivo)
    await nuevo.get_by_role('button', name='Abrir la copia', exact=True).last.click()
    await nuevo.wait_for_timeout(700)
    imagen = await nuevo.evaluate("""async()=>{const M=await import('./js/mapas.js');const b=await M.leer('prueba.png');
      return b ? {tipo:b.type,bytes:[...new Uint8Array(await b.arrayBuffer())]} : null;}""")
    comprobar(imagen == {'tipo': 'image/png', 'bytes': [1, 2, 3, 4]}, 'la copia recupera el mapa en otro navegador')
    comprobar(not errores and not errores_nuevos, 'sin errores al guardar y recuperar')
    await origen.close(); await destino.close()


async def iconos_deshacer(b):
    print("Iconos de Deshacer")
    for ancho in (1300, 390):
        ctx, pg, errores = await pagina(b, ancho, aislada=True)
        try:
            await pg.evaluate("""async()=>{const U=await import('./js/ui.js');
              window.accionDeshecha=false;
              U.toast('Cambio de prueba', {accion:{texto:'Deshacer',fn:()=>window.accionDeshecha=true}});
              const barra=document.createElement('div'); barra.className='barra';
              barra.innerHTML=`<button class="btn" data-a="deshacer">${U.ico('deshacer')}<span>Deshacer</span></button><button class="btn">Otra opción</button><button class="btn">Otra más</button>`;
              document.body.appendChild(barra); U.compactarBarra(barra, barra);
            }""")
            aviso = pg.locator('.toast button.toast-deshacer')
            await expect(aviso.locator('svg')).to_be_visible()
            await aviso.click()
            assert await pg.evaluate('window.accionDeshecha')
            boton = pg.locator('.barra.compacta > [data-a=deshacer]').last
            await expect(boton).to_have_attribute('aria-label', 'Deshacer')
            assert not errores, errores
            print(f"  ✓ {ancho}px: flecha visible, acción y nombre accesible")
        finally:
            await ctx.close()


# Todas las pruebas del navegador, en orden. Al añadir una, ponla también en un grupo de pruebas/grupos.json
# (GitHub pasa los grupos a la vez); pruebas/grupos-navegador.test.mjs avisa si falta en alguno o está en dos.
async def horas(b):
    print("\n== 1.0.156 Mis horas (con los turnos de PPOC) y Horas de la congregación")
    cap = os.environ.get("ATRIL_CAPTURAS")
    mias = "(async()=>{const M=await import('./js/horas/mis-datos.js');return M.mias()})()"
    casa = "(async()=>{const S=await import('./js/store.js');return S.datos.horas})()"
    for ancho in (1300, 390):
        tag = "pc" if ancho == 1300 else "movil"
        ctx, pg, err = await pagina(b, ancho)
        async def foto(n, entera=False):
            if cap:
                await pg.evaluate("document.querySelectorAll('.toast').forEach(x=>x.style.display='none')")
                if entera:
                    await pg.set_viewport_size({"width": ancho, "height": min(2600, await pg.evaluate("document.documentElement.scrollHeight"))}); await pg.evaluate("window.scrollTo(0,0)")
                await pg.wait_for_timeout(200); await pg.screenshot(path=f"{cap}/{n}-{tag}.png")
                await pg.set_viewport_size({"width": ancho, "height": 900})
        # mitad de un mes cualquiera, para que siempre haya días pasados y por venir
        await pg.clock.set_fixed_time("2026-10-14T12:00:00")
        await pg.evaluate("""(async()=>{const S=await import('./js/store.js');const v=S.datos.hermanos.lista.filter(h=>!h.situacion);
          v.forEach((h,i)=>{h.grupo_campo=(i%4)+1;});S.datos.cfg.grupos_campo={n:4,resp:{},aux:{}};S.datos.cfg.soy=v[20].nombre;
          const s=(id,dia,ini,fin,zona,enc)=>({id,f:`2026-10-${dia}`,ini,fin,zona,enc,hs:[v[30].nombre],plazas:2});
          S.datos.cfg.ppoc={...(S.datos.cfg.ppoc||{}),meses:{'2026-10':{festivos:[],salidas:[s('p1','10','10:00','12:30','Plaza',v[20].nombre),s('p2','20','17:00','19:00','Mercado',v[20].nombre),s('p3','22','10:00','12:00','Plaza',v[3].nombre)]}}};
          S.guardar('hermanos','cfg');S.guardarYa();})()""")
        await pg.goto(WEB + "index.html#mishoras"); await pg.wait_for_timeout(700)
        if ancho == 1300:
            nav = await pg.evaluate("[...document.querySelectorAll('#nav [data-pag]')].map(b=>b.dataset.pag)")
            comprobar(nav[nav.index("horas") - 1] == "grupos" and nav[-2:] == ["mas", "mishoras"], f"los dos están en el menú, en su sitio ({nav})")
        # la primera vez: tres preguntas
        await foto("1-precursorado")
        await pg.click(".hr-casillas [data-v=aux30]"); await pg.click(".hr-q .dos [data-v=no]"); await pg.click("[data-a=seguir]"); await pg.wait_for_timeout(200)
        await pg.click("[data-dia='1']"); await pg.click("[data-dia='5']"); await pg.wait_for_timeout(100)
        await pg.locator(".hr-dia").nth(0).locator(".tres [data-v='1']").click()
        comprobar("4 h a la semana" in await pg.inner_text(".hr-suma"), "suma lo de los días fijos")
        await foto("2-dias-fijos")
        await pg.click("[data-a=seguir]"); await pg.wait_for_timeout(200)
        for etiqueta, veces in (("Días de PPAM", 2), ("Días de PPOC", 3)):
            for _ in range(veces):
                await pg.locator(".hr-cont", has_text=etiqueta).locator("[data-d='1']").click()
        comprobar("2 turnos" in await pg.inner_text(".hr-info"), "ya avisa de sus turnos de PPOC")
        await foto("3-ppam-ppoc")
        await pg.click("[data-a=seguir]"); await pg.wait_for_timeout(300)
        # el mes: los fijos y los turnos de PPOC, solos
        comprobar(await pg.locator(".hr-d i.ppoc").count() == 2, f"{ancho}px: sus dos turnos de PPOC están en el calendario (y no los de otro)")
        comprobar("17:00" in await pg.inner_text(".hr-d[data-f='2026-10-20']") and await pg.locator(".hr-d[data-f='2026-10-20'] i").count() == 1, "el turno ocupa el sitio del día fijo a esa hora")
        comprobar(await pg.locator(".hr-d[data-f='2026-10-17'] i.fija").count() == 1, "los sábados, el día fijo")
        comprobar("2 de 3 días" in await pg.inner_text(".hr-ppf[data-k=ppoc]"), "cuenta los días de PPOC")
        comprobar("30 h" in await pg.inner_text(".hr-msg"), "dice cuánto falta para la meta")
        comprobar(await pg.locator("[data-b=sin]").count() == 0, "lo de antes de empezar no se pide")
        # si cambian el programa de PPOC, cambia el calendario
        await pg.evaluate("(async()=>{const S=await import('./js/store.js');S.datos.cfg.ppoc.meses['2026-10'].salidas[2].enc=S.datos.cfg.soy;S.guardar('cfg');(await import('./js/app.js')).refrescar()})()"); await pg.wait_for_timeout(300)
        comprobar(await pg.locator(".hr-d[data-f='2026-10-22'] i.ppoc").count() == 1, "si le ponen en otro turno, entra solo")
        # un día suelto, apuntar tiempo y deshacer
        await pg.click(".hr-d[data-f='2026-10-15']"); await pg.wait_for_timeout(200)
        await pg.click(".hr-dlg .chips [data-v=ppam]")
        comprobar([x.split()[0] for x in await pg.locator(".hr-dlg .ppam button b").all_inner_texts()][:4] == ["T1", "T2", "T3", "T4"], "la PPAM tiene sus cuatro turnos")
        await pg.click(".hr-dlg .ppam [data-v='1']"); await foto("5-anadir"); await pg.click(".hr-dlg .pie .acento"); await pg.wait_for_timeout(300)
        comprobar(await pg.locator(".hr-d[data-f='2026-10-15'] i.t-ppam").count() == 1 and "12:00" in await pg.inner_text(".hr-d[data-f='2026-10-15']"), "añade una salida de PPAM en el T2")
        # copiar ese día y pegarlo en otros dos (uno, del mes que viene)
        await pg.click(".hr-d[data-f='2026-10-15']"); await pg.click("[data-a=copiar-dia]"); await pg.wait_for_timeout(300)
        comprobar(await pg.is_disabled("[data-a=pegar]"), "sin elegir días no se puede pegar")
        await pg.click(".hr-d[data-f='2026-10-29']"); await foto("5c-pegar")
        await pg.click(".hr-nav [data-m='1']"); await pg.wait_for_timeout(200); await pg.click(".hr-d[data-f='2026-11-05']"); await pg.click("[data-a=pegar]"); await pg.wait_for_timeout(300)
        d = await pg.evaluate(mias)
        comprobar(sorted((x["f"], x["ini"], x["fin"], x["tipo"]) for x in d["sueltas"])[1:] == [("2026-10-29", "12:00", "15:00", "ppam"), ("2026-11-05", "12:00", "15:00", "ppam")], "el día copiado se pega en los dos, a la misma hora")
        await pg.locator(".toast-deshacer").last.click(); await pg.wait_for_timeout(300)
        comprobar(len((await pg.evaluate(mias))["sueltas"]) == 1 and await pg.locator(".hr-pegar").count() == 0, "Deshacer quita lo pegado")
        await pg.click(".hr-nav [data-m='-1']"); await pg.wait_for_timeout(200)
        # el margen, a la vista
        await pg.click("[data-a=margen]"); await pg.click(".hr-dlg .cuatro [data-v='5']"); await foto("5b-margen"); await pg.click(".hr-dlg .pie .acento"); await pg.wait_for_timeout(300)
        comprobar("35 h" in await pg.inner_text(".hr-msg") and "+5 h" in await pg.inner_text("[data-a=margen]"), "el margen cuenta para lo que falta")
        # registrar con un toque
        await pg.click(".hr-reg [data-min='120']"); await pg.wait_for_timeout(300)
        comprobar((await pg.inner_text(".hr-gran b")).strip() == "2 h" and "2 h" in await pg.inner_text(".hr-reg p"), "con un toque se apunta lo de hoy")
        await pg.locator(".toast-deshacer").last.click(); await pg.wait_for_timeout(300)
        await pg.click("[data-a=tiempo]"); await pg.wait_for_timeout(200)
        await pg.click(".hr-dlg .cuatro [data-v='30']"); await pg.locator(".hr-dlg .hr-cont", has_text="Cursos").locator("[data-d='1']").click()
        await foto("6-registrar"); await pg.click(".hr-dlg .pie .acento"); await pg.wait_for_timeout(300)
        comprobar((await pg.inner_text(".hr-gran b")).strip() == "1,5 h", "apunta 1 h 30 min")
        await pg.locator(".toast-deshacer").last.click(); await pg.wait_for_timeout(300)
        comprobar((await pg.inner_text(".hr-gran b")).strip() == "0 h", "Deshacer lo quita")
        # escribir el tiempo
        await pg.fill(".hr-mano [data-c=h]", "2"); await pg.fill(".hr-mano [data-c=m]", "20"); await pg.click(".hr-mano button"); await pg.wait_for_timeout(300)
        comprobar("2 h 20 min" in await pg.inner_text(".hr-reg p"), "se puede escribir el tiempo que sea")
        await pg.locator(".toast-deshacer").last.click(); await pg.wait_for_timeout(300)
        # el cronómetro: sigue al cerrar la página, se pausa y se guarda al terminar
        await pg.click("[data-a=crono]"); await pg.wait_for_timeout(200)
        await pg.clock.set_fixed_time("2026-10-14T13:05:30"); await pg.reload(); await pg.wait_for_timeout(700)
        comprobar((await pg.inner_text(".hr-reloj b")).strip() == "1:05:30", "el cronómetro sigue contando con la página cerrada")
        await pg.evaluate("scrollTo(0,0)"); await foto("6b-cronometro"); await pg.click("[data-a=crono-pausa]"); await pg.wait_for_timeout(200)
        await pg.clock.set_fixed_time("2026-10-14T13:30:00"); await pg.reload(); await pg.wait_for_timeout(700)
        comprobar((await pg.inner_text(".hr-reloj b")).strip() == "1:05:30", "en pausa no cuenta")
        await pg.click("[data-a=crono-seguir]"); await pg.clock.set_fixed_time("2026-10-14T13:41:30"); await pg.click("[data-a=crono-fin]"); await pg.wait_for_timeout(300)
        comprobar("1 h 17 min" in await pg.inner_text(".hr-dlg h2"), "al terminar enseña el tiempo contado")
        await foto("6c-terminar"); await pg.click(".hr-dlg .pie .btn:not(.acento)"); await pg.wait_for_timeout(300)
        comprobar(await pg.locator("[data-a=crono-seguir]").count() == 1, "si no se guarda, no se pierde")
        await pg.click("[data-a=crono-fin]"); await pg.wait_for_timeout(200); await pg.click(".hr-dlg .pie .acento"); await pg.wait_for_timeout(300)
        comprobar([x["min"] for x in (await pg.evaluate(mias))["registros"]] == [77] and await pg.locator("[data-a=crono]").count() == 1, "al guardarlo se apunta y el cronómetro queda a cero")
        await pg.evaluate("(async()=>{const M=await import('./js/horas/mis-datos.js');M.mias().registros=[];M.guardarMias()})()")
        # días que ya pasaron sin apuntar
        await pg.evaluate("(async()=>{const M=await import('./js/horas/mis-datos.js');M.mias().empece='2026-10-01';M.guardarMias();(await import('./js/app.js')).refrescar()})()"); await pg.wait_for_timeout(300)
        comprobar("sin apuntar" in await pg.inner_text("[data-b=sin]"), "pregunta por los días sin apuntar")
        await pg.click("[data-b=sin] .btn"); await pg.wait_for_timeout(300)
        comprobar(await pg.locator("[data-b=sin]").count() == 0 and await pg.locator(".hr-d u").count() == 4, "«Sí, apuntar todos» los apunta")
        await foto("4-mis-horas", True)
        # quitar un turno de PPOC de mis horas y solo un día fijo
        await pg.click(".hr-d[data-f='2026-10-20']"); await pg.click(".hr-dlg .hr-fila"); await pg.wait_for_timeout(300)
        await pg.click(".opcion[data-v=no]"); await pg.wait_for_timeout(300)
        comprobar(await pg.locator(".hr-d[data-f='2026-10-20'] i.ppoc").count() == 0 and await pg.locator(".hr-d[data-f='2026-10-20'] i.fija").count() == 1, "un turno de PPOC se puede no contar")
        await pg.click(".hr-d[data-f='2026-10-17']"); await pg.click(".hr-dlg .hr-fila"); await pg.wait_for_timeout(300)
        await pg.click(".opcion[data-v=este]"); await pg.wait_for_timeout(300)
        comprobar(await pg.locator(".hr-d[data-f='2026-10-17'] i").count() == 0 and await pg.locator(".hr-d[data-f='2026-10-24'] i").count() == 1, "quita solo ese día")
        # el informe llega a Horas
        await pg.click(".hr-inf [data-a=enviar]"); await pg.wait_for_timeout(300)
        d = await pg.evaluate(mias); c = await pg.evaluate(casa)
        e = list(c["meses"]["2026-10"].values())[0]
        comprobar(d["enviados"]["2026-10"]["p"] and e["p"] and e["t"] == "aux30" and e["h"] == 8, f"el informe queda en Horas ({e})")
        await pg.reload(); await pg.wait_for_timeout(700)
        comprobar(len((await pg.evaluate(mias))["registros"]) == 4, "se guarda en el dispositivo")
        # la congregación
        await pg.goto(WEB + "index.html#horas"); await pg.wait_for_timeout(500)
        comprobar("Septiembre" in await pg.inner_text(".hr-nav"), "hasta el día 20, se recoge el mes anterior")
        await pg.click(".hr-nav [data-m='1']"); await pg.wait_for_timeout(300)
        comprobar((await pg.inner_text(".hr-gran b")).strip() == "1", "cuenta el informe que ha enviado")
        for i in range(6):
            await pg.locator(".hr-pers:not(.si) .hr-check").first.click(); await pg.wait_for_timeout(120)
        comprobar((await pg.inner_text(".hr-gran b")).strip() == "7", "con un toque se apunta que participó")
        await pg.locator(".hr-pers:not(.si) .hr-nom").first.click(); await pg.wait_for_timeout(200)
        await pg.click(".hr-dlg .tres [data-v=si]"); await pg.click(".hr-dlg [data-v=reg]"); await pg.locator(".hr-dlg .hr-cont", has_text="Horas").locator("input").fill("52")
        await foto("8-ficha"); await pg.click(".hr-dlg .pie .acento"); await pg.wait_for_timeout(300)
        comprobar("52 horas" in await pg.inner_text(".hr-tot [data-t=reg]") and "8 horas" in await pg.inner_text(".hr-tot [data-t=aux]"), "los totales van por separado")
        await pg.locator(".hr-hs input").first.fill("40"); await pg.keyboard.press("Tab"); await pg.wait_for_timeout(300)
        comprobar("40" in await pg.inner_text(".hr-tot"), "las horas se escriben en la misma lista")
        await foto("7-congregacion", True)
        await pg.click(".hr-filtros [data-v=prec]"); await pg.wait_for_timeout(200)
        comprobar(await pg.locator(".hr-pers").count() == 2, "«Precursores» deja solo a los precursores")
        ancho_real = await pg.evaluate("document.documentElement.scrollWidth")
        comprobar(ancho_real <= ancho, f"{ancho}px: nada se sale de la pantalla ({ancho_real})")
        if cap:
            await pg.evaluate("document.documentElement.dataset.tema='oscuro'"); await foto("9-congregacion-oscuro")
            await pg.goto(WEB + "index.html#mishoras"); await pg.wait_for_timeout(400); await pg.evaluate("document.documentElement.dataset.tema='oscuro'"); await foto("9-mis-horas-oscuro")
            comprobar(await pg.eval_on_selector(".hr-mano input", "e=>{const c=getComputedStyle(e);return c.color!==c.backgroundColor && c.backgroundColor==='rgb(255, 255, 255)'}"), "en oscuro se lee lo que se escribe")
        comprobar(not err, "sin errores" + (f": {err[:2]}" if err else ""))
        await ctx.close()


async def horas_linea(b):
    if not mock_listo():
        print("Horas en línea: SALTADO (arranca antes: bash pruebas/nube/preparar.sh)")
        return
    print("\n== 1.0.156 Horas en línea: cada uno lo suyo, y los informes solo a quien las lleva")
    nube = "(async()=>{const N=await import('./js/nube.js');%s})()"
    sinc = "(async()=>{const N=await import('./js/nube.js');await N.ahora();await (await import('./js/datos/nube-horas.js')).sincronizarHoras()})()"
    sin_tuto = "(async()=>{const S=await import('./js/store.js');S.datos.cfg.tutorial_visto='9.9.9';S.guardar('cfg');S.guardarYa()})()"
    casa = "(async()=>{const S=await import('./js/store.js');return S.datos.horas.meses})()"
    psql = ["psql", "-h", "/tmp/atril-pg", "-p", "5499", "-U", "postgres", "-tAc"]
    sql = lambda q: subprocess.run(psql + [q], capture_output=True, text=True).stdout.strip()
    errores = []
    ctxa, A, e = await pagina(b, espacio=False, mock=True); errores.append(e)
    nombres = await A.evaluate("(async()=>{const S=await import('./js/store.js');return S.datos.hermanos.lista.slice(20,23).map(h=>h.nombre)})()")
    codigo = await A.evaluate(nube % f"return await N.crearCuentaYCongregacion({{correo:'{correo_nuevo('a')}',contrasena:'clave-de-a-1',congregacion:'Horas',yo:'Persona A',acceso:'prueba-acceso'}})")
    await A.evaluate(sin_tuto); await A.reload(); await A.wait_for_timeout(2000)
    # B solo lleva los servicios; C, las horas
    P = []
    for i, perfil in ((0, "servicios"), (1, "horas")):
        ctx, X, e = await pagina(b, datos=False, espacio=False, mock=True); errores.append(e)
        await X.evaluate(sin_tuto)
        correo = await crear_cuenta(X, codigo, nombres[i], clave="clave-de-x-1"); await X.wait_for_timeout(3000)
        await A.evaluate(nube % f"await N.ahora();const m=N.info().miembros.find(x=>N.nombreDe(x.usuario)==='{nombres[i]}');await N.ponerPermisos(m.usuario,'{perfil}',false)")
        await X.evaluate(sinc); await X.wait_for_timeout(1500); await X.evaluate(sin_tuto); await X.reload(); await X.wait_for_timeout(2500)
        P.append((ctx, X, correo))
    (cb, B, correo_b), (cc, C, _) = P
    nav = "[...document.querySelectorAll('#nav [data-pag]')].map(b=>b.dataset.pag)"
    nb, nc = await B.evaluate(nav), await C.evaluate(nav)
    comprobar("mishoras" in nb and "horas" not in nb, f"quien no las lleva solo ve «Mis horas» ({nb})")
    comprobar("mishoras" in nc and "horas" in nc and "servicios" not in nc, f"el permiso de horas abre «Horas» ({nc})")
    # B apunta y envía; llega a C y a A, no a otro
    await B.evaluate("""(async()=>{const M=await import('./js/horas/mis-datos.js');M.cambiarMias({hecho:true,empece:'2026-11-01',desde:{'2026-11':{t:'aux15',h:15}},registros:[{id:'x',f:'2026-11-03',min:960,nota:'SECRETO'}],enviados:{'2026-11':{p:true,c:2,h:16,t:'aux15',ts:'2026-12-01T10:00:00.000Z'}}});
      await (await import('./js/datos/nube-horas.js')).sincronizarHoras()})()"""); await B.wait_for_timeout(500)
    for quien, X in (("quien lleva las horas", C), ("el responsable", A)):
        await X.evaluate(sinc); m = await X.evaluate(casa)
        comprobar([x["h"] for x in m.get("2026-11", {}).values()] == [16], f"el informe llega a {quien} ({m})")
    comprobar(await B.evaluate(casa) == {}, "y en el dispositivo de los demás no hay nada de la congregación")
    comprobar(sql("select count(*) from public.personales where datos like '%SECRETO%'") == "0" and sql("select count(*) from public.personales") != "0", "lo personal va cifrado")
    # el servidor no deja leer lo de otros ni escribir en «horas»
    ve = await B.evaluate(nube % "const x=await N.conexionHoras();const r=await x.c.from('reservados').select('clave').eq('cong',x.cong);const g=await x.c.rpc('guardar_reservado',{p_cong:x.cong,p_clave:'horas',p_datos:'x',p_version:0});const p=await x.c.from('personales').select('usuario');return [r.data.map(f=>f.clave.slice(0,4)),!!g.error,p.data.length]")
    comprobar(ve == [["inf:"], True, 1], f"el servidor solo le enseña lo suyo ({ve})")
    # C apunta a otro: llega a A sin pisar nada; los dos a la vez se juntan
    apuntar = "(async()=>{const S=await import('./js/store.js');const H=await import('./js/horas/horas-logica.js');H.apuntar(S.datos.horas,'%s','2026-11',{p:true});S.guardar('horas')})()"
    await C.evaluate(apuntar % "Otra Persona"); await A.evaluate(apuntar % "Alguien Más")
    await C.evaluate(sinc); await A.evaluate(sinc); await C.evaluate(sinc)
    ma, mc = await A.evaluate(casa), await C.evaluate(casa)
    comprobar(len(ma["2026-11"]) == 3 and ma == mc, f"lo de los dos se junta ({len(ma['2026-11'])})")
    # «Mis horas» sigue a la cuenta en otro dispositivo
    cd, D, e = await pagina(b, datos=False, espacio=False, mock=True); errores.append(e)
    await D.evaluate(sin_tuto)
    await D.evaluate(nube % f"await N.iniciarSesion({{correo:'{correo_b}',contrasena:'clave-de-x-1'}})"); await D.reload(); await D.wait_for_timeout(2500)
    await D.evaluate(sinc)
    d = await D.evaluate("(async()=>(await import('./js/horas/mis-datos.js')).mias())()")
    comprobar([r["min"] for r in d["registros"]] == [960], "en otro dispositivo, con su cuenta, están sus horas")
    # al cambiar el código de la congregación se vuelve a subir
    cong = await A.evaluate(nube % "return (await N.conexionHoras()).cong")
    await A.evaluate(nube % "await N.cambiarCodigo()"); await A.wait_for_timeout(500); await A.evaluate(sinc)
    comprobar(sql(f"select count(*) from public.reservados where clave='horas' and cong='{cong}'") == "1" and len((await A.evaluate(casa))["2026-11"]) == 3, "al cambiar el código no se pierde nada")
    # si a C le quitan el permiso, se borra de su dispositivo
    await A.evaluate(nube % f"const m=N.info().miembros.find(x=>N.nombreDe(x.usuario)==='{nombres[1]}');await N.ponerPermisos(m.usuario,'servicios',false)")
    # (con cuenta, el código nuevo le llega solo)
    await C.evaluate(sinc); await C.wait_for_timeout(1500); await C.reload(); await C.wait_for_timeout(2500); await C.evaluate(sinc)
    comprobar(await C.evaluate(casa) == {}, "sin el permiso, se borra de su dispositivo")
    # un servidor sin las tablas nuevas: se queda en el dispositivo y lo dice
    sql("alter table public.reservados rename to reservados_x; alter table public.personales rename to personales_x")
    try:
        await A.evaluate(sinc); await A.goto(A.url.split("#")[0] + "#horas"); await A.wait_for_timeout(500)
        comprobar(await A.locator("[data-b=servidor]").count() == 1 and len((await A.evaluate(casa))["2026-11"]) == 3, "si falta poner al día el servidor, lo dice y no pierde nada")
    finally:
        sql("alter table public.reservados_x rename to reservados; alter table public.personales_x rename to personales")
    errs = [x for l in errores for x in l]
    comprobar(not errs, "sin errores" + (f": {errs[:2]}" if errs else ""))
    for x in (ctxa, cb, cc, cd):
        await x.close()


async def iconos_reunion(b):
    print("Iconos de la Guía en la reunión de entre semana (1.0.162)")
    for ancho in (1300, 390):
        ctx, P, errores = await pagina(b, ancho=ancho)
        await P.goto(WEB + "#reunion"); await P.reload(); await P.wait_for_selector(".prog-sec .ico-reu")
        comprobar(await P.locator(".prog-sec > .ico-reu").count() == 3, f"{ancho}px: las tres secciones llevan su icono")
        comprobar(await P.evaluate("document.documentElement.scrollWidth<=innerWidth"), f"{ancho}px: nada se sale de la pantalla")
        await ctx.close()
    ctx, P, errores = await pagina(b, ancho=1400)
    P.on("pageerror", lambda e: errores.append(str(e)))
    # el PDF, en los dos idiomas y con la plantilla propia: los iconos son trazos, y sin ellos hay menos
    r = await P.evaluate("""async()=>{const S=await import('./js/store.js'),PDF=await import('./js/pdfs.js'),Pl=await import('./js/plantillas.js'),R=await import('./js/reunion.js');
      const [a,m]=S.meses()[0],p=S.programa(a,m),res={};
      const trazos=async(bytes)=>{const l=await PDF.pdfjs();const d=await l.getDocument({data:bytes}).promise;const o=await (await d.getPage(1)).getOperatorList();return o.fnArray.filter(x=>x===l.OPS.constructPath).length};
      for(const idioma of ['es','va'])res[idioma]=await trazos(await PDF.generarPrograma({...p,idioma},{porHoja:1}));
      const n=Pl.nueva('reunion'),sin={...n,els:n.els.filter(e=>e.que!=='icono')};
      res.iconos=n.els.filter(e=>e.que==='icono').length;
      res.propia=await trazos(await Pl.generar('reunion',R.datosPrograma(p),n));res.sin=await trazos(await Pl.generar('reunion',R.datosPrograma(p),sin));return res}""")
    comprobar(r["es"] > 6 and r["va"] > 6, f"el PDF sale con los iconos en castellano y en valenciano ({r['es']}, {r['va']})")
    comprobar(r["iconos"] == 6 and r["propia"] > r["sin"], "la plantilla nueva también los lleva")
    # en el editor se ponen tocando la hoja
    await P.evaluate("()=>{import('./js/plantillas.js').then(Pl=>import('./js/editor-plantilla.js').then(E=>{const n=Pl.nueva('reunion');n.els=n.els.filter(e=>e.que!=='icono');E.editor('reunion',n)}))}")
    await P.wait_for_selector(".pl-iconos"); await P.wait_for_timeout(300)
    await P.click(".pl-iconos [data-k=vida]")
    caja = await P.locator(".pl-hoja").bounding_box()
    await P.mouse.click(caja["x"] + caja["width"] * 0.9, caja["y"] + caja["height"] * 0.02); await P.wait_for_timeout(300)
    comprobar(await P.locator(".pl-el.icono:not(.copia) .ico-reu").count() == 1, "en vuestra plantilla se pone el icono tocando la hoja")
    comprobar(not errores, f"sin errores {errores}")
    await ctx.close()


async def horas_partes(b):
    print("Horas de cada parte e información en el Modo reunión (1.0.162)")
    for ancho in (1300, 390):
        ctx, P, errores = await pagina(b, ancho=ancho)
        await P.goto(WEB + "#reunion"); await P.reload(); await P.wait_for_selector(".prog-sec")
        comprobar(not await P.locator(".pf-hora").count(), f"{ancho}px: de entrada no salen")
        await P.evaluate("""async()=>{const S=await import('./js/store.js'),M=await import('./js/modo-reunion.js');const [a,m]=S.meses()[0],p=S.programa(a,m);
          p.semanas[0].maestros[0].info='DE CASA EN CASA. La persona no está en casa (lmd lección 9 punto 3).';S.guardarPrograma(p);M.abrirModoReunion(p.semanas[0].fecha)}""")
        await P.click(".mr-horas"); await P.fill(".mo-inicio", "19:00")
        comprobar("20:4" in await P.inner_text(".mo-fin"), f"{ancho}px: dice a qué hora termina")
        await P.click(".velo .pie .acento"); await P.wait_for_selector(".mr-hora")
        comprobar((await P.inner_text(".mr-hora")) == "De 19:00 a 19:05", f"{ancho}px: el Modo reunión pone las horas")
        for _ in range(5): await P.click(".mr-sig")
        comprobar(not await P.locator(".mr-info > div").is_visible(), f"{ancho}px: «De qué trata» empieza cerrado (1.0.163)")
        await P.click(".mr-info summary"); txt = await P.inner_text(".mr-info")
        comprobar("La persona no está en casa" in txt and "lmd lección 9 punto 3" in txt, f"{ancho}px: y de qué trata la parte")
        await P.click(".mr-horas"); await P.wait_for_timeout(150)
        comprobar(not await P.locator(".mr-hora").count(), f"{ancho}px: un toque las quita")
        await P.click(".mr-horas"); await P.wait_for_selector(".mr-hora")
        await P.click(".mr-salir"); await P.goto(WEB + "#inicio"); await P.goto(WEB + "#reunion"); await P.wait_for_selector(".prog-sec")
        await P.wait_for_selector(".pf-hora")          # 1.0.178 con la hora puesta, en el programa salen siempre
        comprobar(not await P.evaluate("import('./js/store.js').then(S=>!!S.datos.cfg.horas_partes)"), f"{ancho}px: 1.0.177 verlas ahí no las pone en el PDF")
        comprobar(await P.locator(".pf-hora").first.inner_text() == "19:06–19:16", f"{ancho}px: y salen en el programa")
        r = await P.evaluate("""async()=>{const R=await import('./js/reunion.js'),S=await import('./js/store.js'),PDF=await import('./js/pdfs.js');const [a,m]=S.meses()[0],p=S.programa(a,m);
          S.datos.cfg.horas_partes=true;const t=async(q)=>(await PDF.textoDePdf(await R.pdfPrograma(q))).texto.includes('19:06');const res=[await t(p),await t({...p,idioma:'va'})];
          S.datos.cfg.horas_partes=false;res.push(await t(p));return res}""")
        comprobar(r == [True, True, False], f"{ancho}px: en el PDF salen solo si están puestas {r}")
        comprobar(not errores, f"sin errores {errores}")
        await ctx.close()


async def en_hora(b):
    print("La reunión va en hora: aviso en directo, qué acortar y qué suele pasarse (1.0.199)")
    cap = os.environ.get("ATRIL_CAPTURAS")
    for ancho in (1300, 820, 390):
        ctx, P, errores = await pagina(b, ancho=ancho)
        # el día y la hora de la reunión: se busca la primera semana con programa y se pone el reloj a su hora
        fecha, mier = await P.evaluate("""async()=>{const S=await import('./js/store.js'),L=await import('./js/logica.js');const [a,m]=S.meses()[0],p=S.programa(a,m);
          const s=p.semanas.find(x=>x.estudio&&!x.visita);S.datos.cfg.hora_reunion='19:30';S.guardar();S.guardarYa();return [L.diaReunion(s.fecha,s.visita,Number(S.datos.cfg.dia_reunion??2)),s.fecha]}""")
        hora = lambda h: P.evaluate("([f,h])=>new Date(f+'T'+h).getTime()/1000", [fecha, h])
        await P.clock.install(time=await hora("19:33:00")); await P.goto(WEB + "#modo"); await P.reload(); await P.wait_for_selector(".mo-carta")
        await P.evaluate("m=>import('./js/modo-reunion.js').then(M=>M.abrirModoReunion(m))", mier); await P.wait_for_selector(".modo-r")
        comprobar(not await P.locator(".mr-va").is_visible(), f"{ancho}px: sin empezar no dice nada")
        await P.click(".mr-go"); txt = await P.inner_text(".mr-va")
        comprobar("Vais 3 minutos tarde" in txt and "Se puede acortar" in txt and "Estudio" in txt and "(3 min)" in txt, f"{ancho}px: empieza 3 minutos tarde y dice qué acortar ({txt!r})")
        await P.clock.fast_forward("05:00"); await P.click(".mr-sig"); await P.clock.fast_forward("01:00"); await P.click(".mr-sig")
        await P.clock.fast_forward("12:00"); await P.wait_for_timeout(100)
        comprobar("Vais 5 minutos tarde" in await P.inner_text(".mr-va"), f"{ancho}px: si una parte se pasa, se suma")
        if cap:
            await P.click(".mr-sig"); await P.screenshot(path=f"{cap}/en-directo-{ancho}.png"); await P.click(".mr-ant")
        comprobar(await P.inner_text(".mr-reloj") == "−2:00", f"{ancho}px: volver a una parte sigue por donde iba")
        comprobar(await P.evaluate("(m=>m.scrollWidth-m.clientWidth)(document.querySelector('.modo-r'))") <= 0, f"{ancho}px: cabe")
        # al salir y volver, sigue; y a la hora prevista, en hora
        await P.click(".mr-salir"); await P.evaluate("m=>import('./js/modo-reunion.js').then(M=>M.abrirModoReunion(m))", mier); await P.wait_for_selector(".modo-r")
        comprobar("Vais 5 minutos tarde" in await P.inner_text(".mr-va"), f"{ancho}px: al volver a entrar sigue contando")
        n = await P.locator(".mr-item").count()
        durar = [int(x.rstrip("′")) for x in await P.locator(".mr-item .mr-min").all_text_contents()]
        await P.click(".mr-sig")
        for j in range(3, n - 1):                       # cada parte, su tiempo; el Estudio, 3 minutos más
            await P.clock.fast_forward((durar[j] + (3 if durar[j] == 30 else 0)) * 60000); await P.click(".mr-sig")
        comprobar(await P.locator(".mr-sig.fin").is_enabled() and await P.locator(".mr-sig.fin span").is_visible(), f"{ancho}px: en la última, «Terminar»")
        await P.clock.fast_forward(4 * 60000); await P.click(".mr-sig"); await P.wait_for_selector(".eh-fin"); await P.wait_for_timeout(400)
        txt = await P.inner_text(".eh-fin")
        comprobar("minutos tarde" in txt and "2 min de más" in txt and "3 min de más" in txt and "3 reuniones" in txt, f"{ancho}px: al terminar dice cómo ha ido ({txt!r})")
        if cap: await P.screenshot(path=f"{cap}/terminar-{ancho}.png")
        await P.click(".eh-fin .pie .acento"); await P.wait_for_timeout(200)
        g = await P.evaluate("m=>import('./js/store.js').then(S=>S.datos.cfg.tiempos[m].entre)", mier)
        comprobar(120 <= g["p"]["discurso"][0] <= 122 and 180 <= g["p"]["estudio"][0] <= 182 and not await P.locator(".modo-r").count(), f"{ancho}px: se guarda por clase de parte, sin nombres ({g})")
        # con tres reuniones, lo que suele pasarse
        await P.evaluate("""async m=>{const S=await import('./js/store.js'),A=await import('./js/app.js');const t=S.datos.cfg.tiempos,x={r:240,p:{discurso:[90],perlas:[20],estudio:[250]}};
          t['2020-01-01']={entre:x};t['2020-01-08']={entre:x};t['2020-01-15']={entre:{r:0,p:{estudio:[0],perlas:[0]}}};S.guardar('cfg');A.refrescar()}""", mier)
        txt = await P.inner_text(".mo-suelen")
        comprobar("Estudio bíblico" in txt and "3 de 4 reuniones" in txt and "Discurso de Tesoros" in txt and "perlas" not in txt, f"{ancho}px: y en la página, lo que suele pasarse ({txt!r})")
        if cap: await P.locator(".mo-suelen").scroll_into_view_if_needed(); await P.screenshot(path=f"{cap}/suelen-{ancho}.png")
        # un ensayo otro día: cuenta desde que se toca «Empezar» y no se guarda
        await P.clock.set_system_time(await P.evaluate("f=>new Date(f+'T10:00').getTime()/1000-86400", fecha))
        await P.evaluate("async m=>{const S=await import('./js/store.js');S.datos.cfg.tiempos={};(await import('./js/modo-reunion.js')).abrirModoReunion(m)}", mier); await P.wait_for_selector(".modo-r")
        await P.click(".mr-go"); comprobar("Vais en hora" in await P.inner_text(".mr-va"), f"{ancho}px: un ensayo cuenta desde que se empieza")
        for _ in range(n - 1): await P.click(".mr-sig")
        await P.click(".mr-sig"); await P.wait_for_selector(".eh-fin"); await P.click(".eh-fin .pie .acento")
        comprobar(await P.evaluate("import('./js/store.js').then(S=>Object.keys(S.datos.cfg.tiempos).length)") == 0, f"{ancho}px: y no se apunta")
        comprobar(not errores, f"sin errores {errores}")
        await ctx.close()


async def modo_menu(b):
    print("Modo reunión en el menú, punto rojo y «Mis horas» para todos (1.0.177)")
    cap = os.environ.get("ATRIL_CAPTURAS")
    for ancho in (1300, 820, 390):
        ctx, P, errores = await pagina(b, ancho=ancho)
        await P.goto(WEB + "#modo"); await P.reload(); await P.wait_for_selector(".mo-carta")
        comprobar(await P.locator(".mo-carta").count() == 2, f"{ancho}px: las dos reuniones")
        # la semana con programa
        await P.evaluate("""async()=>{const S=await import('./js/store.js'),Sem=await import('./js/semanas.js');const o=document.querySelector('.nav-sem select');
          const v=[...o.options].map(x=>x.value).find(x=>Sem.semanaDe(x)&&!Sem.sinReunion(x,'entre')&&!Sem.sinReunion(x,'finde'));o.value=v;o.onchange()}""")
        entre = P.locator(".mo-carta[data-reunion=entre]")
        comprobar(await entre.locator("[data-a=abrir-modo]").count() == 1 and not await entre.locator(".mo-hora").count(), f"{ancho}px: se elige la semana y, sin hora puesta, no salen horas")
        await entre.locator(".mo-horas input").click(); await P.fill(".mo-inicio", "19:00"); await P.click(".velo .pie .acento")
        await P.wait_for_selector(".mo-hora")
        cfg = await P.evaluate("import('./js/store.js').then(S=>[S.datos.cfg.hora_reunion,!!S.datos.cfg.horas_partes])")
        comprobar(cfg == ["19:00", False], f"{ancho}px: la hora se guarda y el PDF no cambia ({cfg})")
        comprobar(await P.evaluate("document.documentElement.scrollWidth-innerWidth") <= 0, f"{ancho}px: cabe")
        if cap: await P.screenshot(path=f"{cap}/modo-menu-{ancho}.png")
        await entre.locator("[data-a=abrir-modo]").click(); await P.wait_for_selector(".mr-hora")
        for _ in range(2): await P.click(".mr-sig")
        await P.click(".mr-go"); titulo = await P.inner_text(".mr-carta h2")
        # alguien cambia quién la hace, con el Modo reunión abierto
        await P.evaluate("""async()=>{const S=await import('./js/store.js'),Sem=await import('./js/semanas.js');const v=document.querySelector('.nav-sem select').value;
          const p=Sem.programaDe(v),s=p.semanas.find(x=>x.fecha===v);s.tesoros[0].p='Nombre Cambiado';S.guardarPrograma(p);S.guardarYa()}""")
        await P.wait_for_timeout(300)
        comprobar("Nombre Cambiado" in await P.inner_text(".mr-quien") and await P.inner_text(".mr-carta h2") == titulo and await P.inner_text(".mr-go") == "Parar", f"{ancho}px: se pone al día sin perder la parte ni el reloj")
        if cap: await P.screenshot(path=f"{cap}/modo-abierto-{ancho}.png")
        await P.click(".mr-salir"); await P.wait_for_timeout(300)
        comprobar("Seguir" in await entre.locator("[data-a=abrir-modo]").inner_text(), f"{ancho}px: al salir, ofrece seguir")
        await entre.locator("[data-a=abrir-modo]").click(); await P.wait_for_selector(".modo-r")
        comprobar(await P.inner_text(".mr-carta h2") == titulo, f"{ancho}px: y sigue por donde iba")
        await P.click(".mr-salir"); await P.wait_for_timeout(300)
        await entre.locator(".mo-horas input").click(); await P.wait_for_timeout(200)
        await entre.locator("[data-a=abrir-modo]").click(); await P.wait_for_selector(".modo-r")
        comprobar(not await P.locator(".mr-hora").count(), f"{ancho}px: con la casilla quitada, sin horas")
        await P.click(".mr-salir"); await P.wait_for_timeout(300)
        await P.locator(".mo-carta[data-reunion=finde] [data-a=abrir-modo]").click(); await P.wait_for_selector(".modo-r")
        comprobar("fin de semana" in await P.inner_text(".mr-tit"), f"{ancho}px: y la del fin de semana")
        await P.click(".mr-salir"); await P.goto(WEB + "#inicio"); await P.wait_for_timeout(500)
        if cap: await P.screenshot(path=f"{cap}/inicio-{ancho}.png")
        if ancho > 860:
            m = await P.evaluate("[...document.querySelector('#nav').children].slice(0,3).map(x=>x.dataset.pag||x.textContent)")
            comprobar(m == ["inicio", "modo", "Preparar"], f"«Modo reunión», justo debajo de «Esta semana» y fuera de «Preparar» ({m})")
            for alto in (650, 900):   # 1.0.183: el menú, grande también en un portátil, con «Mis horas» y el nombre a la vista
                await P.set_viewport_size({"width": ancho, "height": alto})
                await P.goto(WEB + "#estadisticas"); await P.wait_for_timeout(400)
                g = await P.evaluate("""()=>{const n=document.querySelector('#nav').getBoundingClientRect(),q=s=>document.querySelector(s).getBoundingClientRect(),b=q('#nav [data-pag=reunion]'),a=q('#nav .activa'),m=q('#nav [data-pag=mishoras]');
                  return {letra:parseFloat(getComputedStyle(document.querySelector('#nav [data-pag=reunion]')).fontSize),alto:b.height,mis:m.bottom<=n.bottom+1,activo:a.top>=n.top-1&&a.bottom<=m.top+1,perfil:q('.perfil-btn').bottom<=innerHeight}}""")
                comprobar(g["letra"] >= 16 and g["alto"] >= 48 and g["mis"] and g["activo"] and g["perfil"], f"menú grande con {alto} de alto, y nada tapado ({g})")
            await P.goto(WEB + "#inicio"); await P.wait_for_timeout(300)
        else:
            await P.click("#pestanas [data-pag=mas]"); await P.wait_for_selector(".ha-op")
            comprobar(await P.locator(".hoja-apartados > :first-child [data-pag=modo]").is_visible(), f"{ancho}px: en «Más», el primero")
            if cap: await P.screenshot(path=f"{cap}/mas-{ancho}.png")
            await P.keyboard.press("Escape"); await P.wait_for_timeout(300)
        comprobar(not errores, f"{ancho}px: sin errores {errores}")
        await ctx.close()
    # con una sola tarea, y esperando el permiso
    for perfil in ("territorios", "servicios", "horas"):
        ctx, P, _ = await pagina(b, 390, perfil=perfil)
        await P.goto(WEB + "#inicio"); await P.reload(); await P.wait_for_timeout(700)
        await P.click("#pestanas [data-pag=mas]"); await P.wait_for_selector(".ha-op")
        comprobar(await P.locator(".ha-op[data-pag=mishoras]").count() == 1, f"«Mis horas» le sale a quien solo lleva {perfil}")
        await ctx.close()
    for ancho in (1300, 390):
        ctx, P, _ = await pagina(b, ancho)
        await P.evaluate("localStorage.setItem('asig.nube', JSON.stringify({cong:'00000000-0000-0000-0000-000000000000',codigo:'AAAA-AAAA-AAAA-AAAA-AAAA',yo:'Prueba',admin:false,perfil:'pendiente'}))")
        await P.goto(WEB + "#inicio"); await P.reload(); await P.wait_for_timeout(900)
        bar = "#nav" if ancho > 860 else "#pestanas"
        comprobar(await P.locator(".esperando").count() == 1 and await P.locator(f"{bar} [data-pag=mishoras]").is_visible(), f"{ancho}px: esperando el permiso, «Mis horas» está en el menú")
        await P.click(f"{bar} [data-pag=mishoras]"); await P.wait_for_timeout(500)
        comprobar(await P.locator(".hr").count() > 0, f"{ancho}px: y se abre")
        await ctx.close()


async def mas_segun_tarea(b):
    print("«Más» según lo que hace cada uno y la flecha para volver (1.0.180)")
    cap = os.environ.get("ATRIL_CAPTURAS")
    ops = "[...document.querySelectorAll('.menu-mas .carta:not(.todos-apartados) [data-op]')].map(x=>x.dataset.op)"
    async def con(ancho, perfil, admin=False):
        ctx, P, err = await pagina(b, ancho)
        await P.evaluate("([p,a])=>localStorage.setItem('asig.nube', JSON.stringify({cong:'00000000-0000-0000-0000-000000000000',codigo:'AAAA-AAAA-AAAA-AAAA-AAAA',yo:'Prueba',admin:a,perfil:p,pide:''}))", [perfil, admin])
        await P.goto(WEB + "#inicio"); await P.reload(); await P.wait_for_timeout(900)
        return ctx, P, err
    for ancho in (1300, 390):
        bar = "#nav" if ancho > 860 else "#pestanas"
        ctx, P, err = await con(ancho, "pendiente")
        comprobar(await P.locator(f"{bar} [data-pag=inicio]").is_visible() and await P.locator(".esperando [data-a=enlinea]").count() == 0, f"{ancho}px: esperando, «Inicio» en el menú y sin En línea")
        if cap: await P.screenshot(path=f"{cap}/esperando-{ancho}.png")
        await P.click(f"{bar} [data-pag=mas]"); await P.wait_for_timeout(400)
        r = await P.evaluate(ops)
        comprobar(r == ["ojo", "copia", "candado", "campana", "movil", "error", "escudo", "info"], f"{ancho}px: en «Más», solo lo de su dispositivo ({r})")
        comprobar(await P.locator(".todos-apartados").count() == 0, f"{ancho}px: sin apartados que aún no puede abrir")
        if cap: await P.screenshot(path=f"{cap}/mas-esperando-{ancho}.png")
        await P.click(":is(.pagina, #cab-titulo) [data-a=atras]"); await P.wait_for_timeout(400)
        comprobar(await P.is_visible(".esperando [data-a=pedir]"), f"{ancho}px: la flecha vuelve a «Esperando permiso»")
        for h in ("enlinea", "mas/ajustes", "admin"):
            await P.evaluate(f"location.hash='#{h}'"); await P.wait_for_timeout(300)
            comprobar(await P.locator(".enlinea-estado, .ajustes, .admin-app").count() == 0, f"{ancho}px: {h} no se abre esperando")
        await P.click("#chip-nube"); await P.wait_for_timeout(300)
        comprobar(await P.is_visible(".esperando"), f"{ancho}px: el estado de arriba no lleva a En línea")
        await P.click(".esperando [data-a=salir]"); await P.wait_for_timeout(300)
        comprobar(await P.locator(".velo .pie .peligro").count() == 1, f"{ancho}px: y puede salir si se equivocó de congregación")
        comprobar(not err, f"{ancho}px: sin errores {err[:2]}")
        await ctx.close()
    TODO = ["nube", "ojo", "ajustes", "pdf", "copia", "papelera", "candado", "campana", "movil", "libro", "error", "escudo", "info"]
    sin = lambda *x: [k for k in TODO if k not in x]
    PL = ["plantilla_es", "plantilla_va", "logo"]
    una = (sin("ajustes", "pdf", "copia", "papelera"), None)
    casos = {"reunion": una, "hojitas": una, "servicios": una, "reunion+hojitas": (sin("pdf", "copia", "papelera"), PL),
             "todo": (TODO, PL), "responsable": (TODO, 8)}
    for ancho in (1300, 390):
        for perfil, (esperado, filas) in casos.items():
            ctx, P, err = await con(ancho, "todo" if perfil == "responsable" else perfil, perfil == "responsable")
            await P.evaluate("location.hash='#hermanos'"); await P.wait_for_timeout(300)
            await P.evaluate("location.hash='#mas'"); await P.wait_for_timeout(400)
            r = await P.evaluate(ops)
            comprobar(r == esperado, f"{ancho}px, {perfil}: {r}")
            if cap: await P.screenshot(path=f"{cap}/mas-{perfil}-{ancho}.png")
            if filas:
                await P.click("[data-op=ajustes]"); await P.wait_for_timeout(300)
                v = await P.evaluate("[...document.querySelectorAll('.ajustes .fila')].filter(x=>x.offsetHeight).map(x=>x.querySelector('[data-k],[data-f]')).map(x=>x.dataset.k||x.dataset.f)")
                comprobar(v == filas or len(v) == filas, f"{ancho}px, {perfil}: en Ajustes {v}")
                if cap: await P.screenshot(path=f"{cap}/ajustes-{perfil}-{ancho}.png")
                await P.click(":is(.pagina, #cab-titulo) [data-a=atras]"); await P.wait_for_timeout(300)
            await P.click("[data-op=nube]"); await P.wait_for_timeout(400)
            if cap and perfil == "reunion": await P.screenshot(path=f"{cap}/enlinea-{ancho}.png")
            await P.click(":is(.pagina, #cab-titulo) [data-a=atras]"); await P.wait_for_timeout(300)
            comprobar(await P.evaluate("location.hash") == "#mas", f"{ancho}px, {perfil}: de En línea vuelve a «Más»")
            await P.click(":is(.pagina, #cab-titulo) [data-a=atras]"); await P.wait_for_timeout(300)
            comprobar(await P.evaluate("location.hash") == "#hermanos", f"{ancho}px, {perfil}: y de «Más», a donde estaba")
            pasos = await P.evaluate("""(async()=>{const T=await import('./js/tutorial.js'),A=await import('./js/app.js'),M=await import('./js/aplicacion/lo-mio.js');
              return T.GUIA.filter(p=>M.leToca(p,A.cambio)).map(p=>p.pagina.split('/')[0]+'|'+p.titulo)})()""")
            pags = {p.split("|")[0] for p in pasos}
            if perfil == "servicios":
                comprobar("servicios" in pags and not pags & {"reunion", "hojitas", "territorios", "discursos", "ppoc", "coordinacion"} and not any(x in p for p in pasos for x in ("Papelera", "Copia de", "Copia con", "Copia auto", "Plantillas", "Cambiar el código", "Añadir un hermano", "Alguien no puede")), f"{ancho}px: su tutorial, solo de lo suyo ({len(pasos)} pasos)")
            if perfil == "todo":
                comprobar(len(pasos) > 150, f"{ancho}px: quien lo lleva todo lo ve entero ({len(pasos)} pasos)")
            comprobar(not err, f"{ancho}px, {perfil}: sin errores {err[:2]}")
            await ctx.close()


async def opiniones(b):
    print("\n== 1.0.168 Avisar de un error o sugerencia: va directo por correo, sin WhatsApp")
    cap = os.environ.get("ATRIL_CAPTURAS")
    for ancho in (1300, 390):
        tag = "pc" if ancho == 1300 else "movil"
        ctx, pg, err = await pagina(b, ancho)
        recibidos, responde, abiertas = [], {"status": 200}, []
        async def funcion(ruta):
            if ruta.request.method == "POST":
                recibidos.append(json.loads(ruta.request.post_data))
            await ruta.fulfill(status=responde["status"], headers={"access-control-allow-origin": "*", "access-control-allow-headers": "*"}, body="x")
        await ctx.route(SUPABASE + "/functions/v1/opiniones", funcion)
        ctx.on("page", lambda p: abiertas.append(p.url))
        await pg.evaluate("location.hash='#mas'"); await pg.wait_for_timeout(500)
        if not await pg.evaluate("import('./js/config.js').then(c => c.OPINIONES_LISTO)"):
            comprobar(await pg.locator("[data-op=libro]").count() == 1 and await pg.locator("[data-op=error]").count() == 0, f"apagado: en «Más» no sale la opción ({tag})")
            await pg.evaluate("window.dispatchEvent(new ErrorEvent('error', { message: 'fallo de prueba', error: new Error('fallo de prueba') }))")
            await pg.wait_for_timeout(300)
            comprobar(await pg.locator(".toast").count() >= 1 and await pg.locator(".toast button").count() == 0, "apagado: un fallo se avisa sin botón para escribir")
            if cap:
                await pg.evaluate("document.querySelectorAll('.toast').forEach(x => x.remove()); document.querySelector('[data-op=libro]').scrollIntoView({ block: 'center' })")
                await pg.screenshot(path=f"{cap}/mas-sin-whatsapp-{tag}.png")
        # encendido, como quedará cuando la función esté en Supabase
        with open(os.path.join(RAIZ, "js", "config.js"), encoding="utf-8") as f:
            encendida = f.read().replace("OPINIONES_LISTO = false", "OPINIONES_LISTO = true")
        await ctx.route("**/js/config.js*", lambda ruta: ruta.fulfill(content_type="text/javascript", body=encendida))
        await pg.evaluate("navigator.serviceWorker.getRegistrations().then(r => Promise.all(r.map(x => x.unregister())))")
        await pg.reload(); await pg.wait_for_timeout(1000)
        await pg.click("[data-op=error]")
        enviar = pg.locator(".velo .pie .btn")
        comprobar(await enviar.all_inner_texts() == ["Enviar"], f"un solo botón, «Enviar» ({tag})")
        await enviar.click()
        comprobar(not recibidos and await pg.is_visible(".op-estado"), "sin escribir nada no se manda y lo dice")
        await pg.fill(".velo textarea", "Me gustaría ver la letra más grande"); await pg.fill(".op-contacto input", "persona@ejemplo.es")
        if cap:
            await pg.evaluate("document.querySelector('.op-estado').hidden = true")
            await pg.screenshot(path=f"{cap}/opiniones-1-escribir-{tag}.png")
        responde["status"] = 502
        await enviar.click(); await expect(pg.locator(".op-estado")).to_contain_text("No se ha podido enviar")
        comprobar(await pg.input_value(".velo textarea") == "Me gustaría ver la letra más grande" and await enviar.is_enabled(), "si falla, el texto sigue ahí y se puede repetir")
        if cap:
            await pg.screenshot(path=f"{cap}/opiniones-2-falla-{tag}.png")
        responde["status"] = 200
        await enviar.click(); await expect(pg.locator(".velo")).to_have_count(0)
        comprobar("Gracias" in await pg.locator(".toast").last.inner_text(), "al enviarse, da las gracias")
        if cap:
            await pg.screenshot(path=f"{cap}/opiniones-3-enviado-{tag}.png")
        d = recibidos[-1]
        comprobar(d["tipo"] == "idea" and d["contacto"] == "persona@ejemplo.es" and d["texto"].startswith("Me gustaría"), "llega el tipo, el texto y el contacto")
        comprobar(not abiertas, "no se abre WhatsApp ni otra ventana")
        comprobar(not err, f"sin errores ({err})")
        await ctx.close()


async def invitar_y_salidas(b):
    print("1.0.196 Invitar a un orador, discursos fuera y quién ha dicho que sí")
    for ancho in (1300, 390):
        ctx, pg, err = await pagina(b, ancho)
        d = await pg.evaluate("""(async()=>{const S=await import('./js/store.js'),L=await import('./js/logica.js'),Sem=await import('./js/semanas.js'),Y=await import('./js/yo.js');
          const f=L.diaFinde(L.masDias(Sem.miercolesDe(L.hoyIso()),7),5),h=S.datos.hermanos.lista.find(h=>h.privilegio==='anciano');
          S.datos.cfg.discursos={lista:[{n:12,t:'Tema 12'}],congs:[{id:'c',nombre:'Vecina'}],oradores:[{id:'a',nombre:'Orador Fuera',cong:'Vecina',nums:[12]}],dados:[],propia:{dir:'Calle Inventada, 1'}};
          S.datos.cfg.hora_finde='18:00';S.datos.cfg.dia_finde=5;const m=L.masDias(Sem.miercolesDe(L.hoyIso()),7);S.datos.servicios[m]={...(S.datos.servicios[m]||{}),atalaya:[h.nombre]};
          S.guardar('cfg','servicios');S.guardarYa();return {f,o:h.nombre,m}})()""")
        await pg.goto(WEB + "index.html#discursos/programa"); await pg.wait_for_timeout(600)
        await abrir_lateral(pg); await pg.locator(".lateral [data-a=programar]:visible").first.click(); await pg.wait_for_timeout(300)
        await pg.fill(".disc-prog [data-c=f]", d["f"]); await pg.fill(".disc-prog [data-c=o]", "Orador Fuera"); await pg.dispatch_event(".disc-prog [data-c=o]", "change"); await pg.wait_for_timeout(300)
        await pg.fill(".disc-prog [data-c=n]", "12"); await pg.wait_for_timeout(200)
        await pg.click(".disc-prog [data-a=invitar]"); await pg.wait_for_timeout(300)
        txt = await pg.input_value(".disc-inv [data-c=txt]")
        comprobar(txt.startswith("Querido hermano Orador Fuera:") and "Hora: 18:00" in txt and "Calle Inventada, 1" in txt and "12, «Tema 12»" in txt, f"{ancho}px: la invitación sale escrita ({txt[:60]!r})")
        await pg.fill(".disc-inv [data-c=txt]", "Cambiado a mano")
        comprobar("Cambiado%20a%20mano" in await pg.get_attribute(".disc-inv [data-a=wa]", "href"), f"{ancho}px: WhatsApp lleva lo que se ha cambiado")
        await foto_si(pg, f"invitar-{ancho}")
        # el mensaje de siempre: se guarda y sale con otro orador, también después de recargar
        await pg.click(".disc-inv [data-a=siempre]"); await pg.wait_for_timeout(300)
        await pg.fill(".disc-plantilla [data-c=txt]", "Hola, "); await pg.locator(".disc-plantilla [data-h]").first.click()
        comprobar(await pg.input_value(".disc-plantilla [data-c=txt]") == "Hola, [nombre]", f"{ancho}px: los huecos se ponen al tocarlos")
        await pg.locator(".velo .pie button").filter(has_text="Guardar").last.click(); await pg.wait_for_timeout(300)
        comprobar(await pg.input_value(".disc-inv [data-c=txt]") == "Hola, Orador Fuera", f"{ancho}px: el mensaje cambia al momento")
        await pg.reload(); await pg.wait_for_timeout(1000)
        await pg.evaluate("async f=>{const M=await import('./js/discursos/invitar.js');M.invitar({nombre:'Otro Orador',f})}", d["f"]); await pg.wait_for_timeout(300)
        comprobar(await pg.input_value(".disc-inv [data-c=txt]") == "Hola, Otro Orador", f"{ancho}px: y queda guardado para todos los oradores")
        comprobar(await pg.evaluate("(async()=>{const S=await import('./js/store.js'),T=await import('./js/datos/nube-trozos.js');return T.partirAjustes(S.datos.cfg)['cfg:disc'].invitacion.es})()") == "Hola, [nombre]", f"{ancho}px: y viaja con lo de Discursos a los demás")
        await pg.locator(".velo .pie button").filter(has_text="Cerrar").last.click(); await pg.wait_for_timeout(300)
        await pg.reload(); await pg.wait_for_timeout(1000)
        await abrir_lateral(pg); await pg.locator(".lateral [data-a=salida]:visible").first.click(); await pg.wait_for_timeout(300)
        await pg.select_option(".disc-salida [data-c=o]", d["o"]); await pg.fill(".disc-salida [data-c=f]", d["f"]); await pg.dispatch_event(".disc-salida [data-c=f]", "change")
        comprobar("Lector de La Atalaya" in await pg.inner_text(".disc-salida .disc-avisos"), f"{ancho}px: avisa de lo que ya tiene aquí ese día")
        await pg.fill(".disc-salida [data-c=cong]", "Vecina"); await foto_si(pg, f"salida-{ancho}")
        await pg.locator(".velo .pie button").filter(has_text="Guardar").click(); await pg.wait_for_timeout(500)
        comprobar("Lector de La Atalaya" in await pg.inner_text(".disc-salidas"), f"{ancho}px: sale en la lista, con su aviso")
        fuera = "(async()=>{const S=await import('./js/store.js');return (S.datos.hermanos.lista.find(h=>h.nombre===%r).fuera||[])})()" % d["o"]
        comprobar([d["f"], d["f"]] in await pg.evaluate(fuera), f"{ancho}px: ese día queda como que estará fuera")
        await foto_si(pg, f"salidas-{ancho}")
        await pg.click(".disc-salidas .disc-fila"); await pg.wait_for_timeout(300)
        await pg.locator(".velo .pie button").filter(has_text="Borrar").click(); await pg.wait_for_timeout(400)
        comprobar(await pg.locator(".disc-salidas").count() == 0 and [d["f"], d["f"]] not in await pg.evaluate(fuera), f"{ancho}px: al borrarlo vuelve a estar disponible")
        # recordatorios
        m = await pg.evaluate("""async()=>{const R=await import('./js/reunion/recordatorios.js'),L=await import('./js/logica.js'),S=await import('./js/store.js');
          const m=S.todosLosProgramas().flatMap(p=>p.semanas).find(s=>!s.asamblea&&s.fecha>L.hoyIso())?.fecha||S.todosLosProgramas()[0].semanas[0].fecha;R.abrirRecordatorios(m);return m}"""); await pg.wait_for_timeout(300)
        n = await pg.locator(".rec-fila").count()
        for _ in range(3): await pg.locator(".rec-fila:not(.hecho) .check-hoj").first.click()
        comprobar("3 sin contestar" in await pg.inner_text(".rec-progreso"), f"{ancho}px: dice cuántos faltan por contestar ({n} en la lista)")
        await pg.locator(".rec-si").first.click(); await pg.wait_for_timeout(100)
        si = await pg.evaluate("async(m)=>(await import('./js/store.js')).datos.cfg.rec_si[m].length", m)
        comprobar(si == 1 and "2 sin contestar" in await pg.inner_text(".rec-progreso") and await pg.locator(".rec-si.puesto").count() == 1, f"{ancho}px: «Ha dicho que sí» queda marcado")
        await pg.locator(".rec-fila.hecho").first.scroll_into_view_if_needed(); await foto_si(pg, f"recordatorios-{ancho}")
        comprobar(await pg.locator(".rec-fila.hecho .rec-no").count() >= 1, f"{ancho}px: hay «No puede»")
        await pg.locator(".rec-no").first.click(); await pg.wait_for_timeout(400)
        comprobar(await pg.locator(".rec-lista").count() == 0 and await pg.locator(".velo").count() == 1, f"{ancho}px: «No puede» lleva a buscar a otro")
        comprobar(not err, f"{ancho}px: sin errores ({err})")
        await ctx.close()


async def foto_si(pg, nombre):
    if os.environ.get("ATRIL_CAP"): await pg.screenshot(path=f"{os.environ['ATRIL_CAP']}/{nombre}.png")


async def contrasena(b):
    if not mock_listo():
        print("Contraseña: SALTADO (arranca antes: bash pruebas/nube/preparar.sh)")
        return
    print("1.0.196 Cambiar o recuperar la contraseña, y confirmar el correo")
    nube = "(async()=>{const N=await import('./js/nube.js');%s})()"
    sin_tuto = "(async()=>{const S=await import('./js/store.js');S.datos.cfg.tutorial_visto='9.9.9';S.guardar('cfg');S.guardarYa()})()"
    mias = "(async()=>{const M=await import('./js/horas/mis-datos.js');return M.mias().registros.map(r=>r.nota)})()"
    sinc = "(async()=>{const N=await import('./js/nube.js');await N.ahora();await (await import('./js/datos/nube-horas.js')).sincronizarHoras()})()"
    errores = []
    async def entrar(P, correo, clave):
        await a_iniciar_sesion(P); await P.fill("[data-c=correo]", correo); await P.fill("[data-c=clave]", clave); await P.click("button[type=submit]"); await P.wait_for_timeout(3500)
    async def olvido(P, correo, clave):
        await a_iniciar_sesion(P); await P.fill("[data-c=correo]", correo); await P.click("[data-a=olvido]")
        comprobar(await P.input_value("[data-c=correo]") == correo, "«He olvidado la contraseña» ya lleva el correo escrito")
        await P.click("button[type=submit]"); await P.wait_for_selector("[data-c=otp]")
        await P.fill("[data-c=otp]", "999999"); await P.fill("[data-c=clave]", clave); await P.click("button[type=submit]"); await P.wait_for_timeout(1200)
        comprobar("no es correcto" in await P.inner_text(".error-acceso"), "con un código equivocado, lo dice")
        await P.fill("[data-c=otp]", "123456"); await foto_si(P, "clave-nueva"); await P.click("button[type=submit]"); await P.wait_for_timeout(3500)
    dentro = lambda P: P.evaluate(nube % "return N.activo()")
    ctxa, A, e = await pagina(b, espacio=False, mock=True); errores.append(e)
    correo_a = correo_nuevo("a")
    codigo = await A.evaluate(nube % f"return await N.crearCuentaYCongregacion({{correo:'{correo_a}',contrasena:'clave-de-a-1',congregacion:'Ejemplo',yo:'Persona A',acceso:'prueba-acceso'}})")
    await A.evaluate(sin_tuto); await A.reload(); await A.wait_for_timeout(2000)
    # B confirma su correo al crear la cuenta
    ctxb, B, e = await pagina(b, datos=False, espacio=False, mock=True); errores.append(e)
    await B.evaluate(sin_tuto)
    correo_b = await crear_cuenta(B, codigo, "Persona Be", correo=correo_nuevo("conf-b"), clave="clave-de-b-1"); await B.wait_for_selector(".velo [data-c=otp]")
    await foto_si(B, "confirmar-correo")
    await B.fill(".velo [data-c=otp]", "111111"); await B.locator(".velo .pie .acento").click(); await B.wait_for_timeout(1200)
    comprobar("no es correcto" in await B.inner_text(".velo .error-acceso"), "al crear la cuenta hay que poner el código del correo; si no es, lo dice")
    await B.fill(".velo [data-c=otp]", "123456"); await B.locator(".velo .pie .acento").click(); await B.wait_for_timeout(4000)
    comprobar(await dentro(B), "con el código, entra")
    await A.evaluate(nube % "await N.ahora();const m=N.info().miembros.find(x=>!x.admin);await N.ponerPermisos(m.usuario,'servicios+horas',false)")
    await B.evaluate(sinc)
    await B.evaluate("(async()=>{const M=await import('./js/horas/mis-datos.js');M.cambiarMias({hecho:true,registros:[{id:'x',f:'2026-11-03',min:60,nota:'PRIMERA'}]})})()"); await B.evaluate(sinc)
    # cambiarla desde el perfil
    await B.evaluate(sin_tuto); await B.reload(); await B.wait_for_timeout(2000)
    await B.click("#perfil-btn"); await B.locator(".perfil-menu .pm-op", has_text="Cambiar la contraseña").click(); await B.wait_for_timeout(300)
    await B.fill(".velo [data-c=actual]", "no-es-esta"); await B.fill(".velo [data-c=nueva]", "clave-de-b-2"); await B.locator(".velo .pie .acento").click(); await B.wait_for_timeout(1500)
    comprobar("no es correcta" in await B.inner_text(".velo .error-acceso"), "si la contraseña de ahora no es, no la cambia")
    await foto_si(B, "cambiar-clave")
    await B.fill(".velo [data-c=actual]", "clave-de-b-1"); await B.locator(".velo .pie .acento").click(); await B.wait_for_timeout(3000)
    comprobar(await B.locator(".velo").count() == 0 and await dentro(B), "la cambia y sigue dentro")
    # con la nueva entra en otro dispositivo, con sus horas; con la vieja, no
    ctxc, C, e = await pagina(b, datos=False, espacio=False, mock=True); errores.append(e)
    await C.evaluate(sin_tuto); await entrar(C, correo_b, "clave-de-b-1")
    comprobar("no son correctos" in await C.inner_text(".error-acceso"), "la contraseña vieja ya no vale")
    await C.fill("[data-c=clave]", "clave-de-b-2"); await C.click("button[type=submit]"); await C.wait_for_timeout(4000); await C.evaluate(sinc)
    comprobar(await dentro(C) and await C.evaluate(mias) == ["PRIMERA"], "con la nueva entra solo, y con «Mis horas»")
    # la olvida, en un dispositivo nuevo: el responsable le vuelve a mandar el código sin hacer nada
    ctxd, D, e = await pagina(b, datos=False, espacio=False, mock=True); errores.append(e)
    await D.evaluate(sin_tuto); await olvido(D, correo_b, "clave-de-b-3")
    comprobar(await D.is_visible(".acceso-espera") and "Contraseña cambiada" in await D.inner_text(".acceso-espera"), "con la contraseña nueva, espera la llave de su congregación")
    await foto_si(D, "espera-llave")
    await A.evaluate(nube % "await N.entregarPendientes()")
    await D.click(".acceso-espera button[type=submit]"); await D.wait_for_timeout(4000)
    comprobar(await dentro(D), "y entra en cuanto el responsable abre Atril")
    per = await D.evaluate(nube % "await N.ahora();return [N.soyResponsable(),N.misPermisos()]")
    comprobar(per == [False, ["servicios", "horas"]], f"con los mismos permisos que tenía ({per})")
    await D.evaluate("(async()=>{const M=await import('./js/horas/mis-datos.js');M.cambiarMias({hecho:true,registros:[{id:'y',f:'2026-12-03',min:60,nota:'SEGUNDA'}]})})()"); await D.evaluate(sinc)
    # el dispositivo de antes: su sesión se cierra sola; al entrar con la nueva se juntan las horas de los dos
    await B.evaluate("localStorage.removeItem('asig.nube.sesion')"); await B.reload(); await B.wait_for_timeout(5500)
    comprobar(await B.is_visible(".entrada"), "en el otro dispositivo hay que volver a entrar")
    await entrar(B, correo_b, "clave-de-b-3"); await B.evaluate(sinc)
    comprobar(await dentro(B) and sorted(await B.evaluate(mias)) == ["PRIMERA", "SEGUNDA"], f"y no se pierden «Mis horas» ({await B.evaluate(mias)})")
    # el único responsable la olvida en su propio dispositivo, con la sesión cerrada sola: entra sin esperar a nadie
    await A.evaluate("localStorage.removeItem('asig.nube.sesion')"); await A.reload(); await A.wait_for_timeout(5500)
    await olvido(A, correo_a, "clave-de-a-2")
    comprobar(await dentro(A) and await A.evaluate(nube % "await N.ahora();return N.soyResponsable()"), "el responsable recupera la suya en su dispositivo y sigue siendo responsable")
    comprobar(await A.evaluate("localStorage.getItem('asig.nube.volver')") is None, "y no queda guardado lo que hacía falta para volver")
    # cerrar sesión a mano no deja nada
    await A.evaluate(nube % "await N.cerrarSesion()")
    comprobar(await A.evaluate("Object.keys(localStorage).filter(k=>/nube/.test(k)&&/codigo|priv/.test(localStorage[k])).length") == 0, "al cerrar sesión no queda el código ni la llave")
    comprobar(not sum(errores, []), f"sin errores ({sum(errores, [])[:3]})")
    for c in (ctxa, ctxb, ctxc, ctxd): await c.close()


PRUEBAS = {
    "territorio_salida": territorio_salida,
    "opiniones": opiniones,
    "horas": horas,
    "horas_linea": horas_linea,
    "iconos_deshacer": iconos_deshacer,
    "tutorial": tutorial,
    "bienvenida": bienvenida,
    "equilibrio": equilibrio,
    "tareas": tareas,
    "movil": movil,
    "movil_y_tableta": movil_y_tableta,
    "territorios": territorios,
    "visita": visita_e_inicio,
    "semana": semana,
    "lateral": reunion_lateral,
    "trata": de_que_trata,
    "ahora": reunion_ahora,
    "laterales": laterales,
    "reunion_orden": reunion_orden,
    "finde": reunion_finde,
    "modo": reunion_modo,
    "revision": revision,
    "coordinacion": coordinacion,
    "superintendente": superintendente,
    "seguridad": seguridad,
    "preparar": preparar,
    "flujos_servicios": flujos_servicios,
    "oracion_final_reunion": oracion_final_reunion,
    "pwa": pwa,
    "reparto": reparto,
    "coordinar": coordinar,
    "comodidad": comodidad,
    "modos": modos,
    "bloques": bloques_y_estadisticas,
    "discursos": discursos,
    "oradores": discursos_oradores,
    "congregaciones": discursos_congregaciones,
    "mapa_congregaciones": mapa_congregaciones,
    "enlinea": entrada_y_enlinea,
    "contrasena": contrasena,
    "invitar": invitar_y_salidas,
    "permisos": permisos,
    "trozos": trozos,
    "cuentas": cuentas,
    "cero": desde_cero,
    "admin": admin_y_permisos,
    "plantillas": plantillas,
    "iconos_reunion": iconos_reunion,
    "horas_partes": horas_partes,
    "modo_menu": modo_menu,
    "en_hora": en_hora,
    "mas_segun_tarea": mas_segun_tarea,
    "plano": plano,
    "diseno": diseno_servicios,
    "quitar_columnas": quitar_columnas,
    "aviso_version": aviso_version,
    "pregunta_avisos": pregunta_avisos,
    "cada": cada_reunion,
    "salidas_reparto": salidas_reparto,
    "importar": importar,
    "ppoc": ppoc,
    "turnos_linea": turnos_linea,
    "salidas_linea": salidas_linea,
    "salidas_veces": salidas_veces,
    "salidas_extras": salidas_extras,
    "lugares_distintos": lugares_distintos,
    "matrimonios": matrimonios,
    "preferencias": preferencias,
    "salidas_congregacion": salidas_congregacion,
    "quien_sale_tabla": quien_sale_tabla,
    "ficha_hermano": ficha_hermano,
    "permisos_hermanos": permisos_hermanos,
    "situaciones": situaciones,
    "situaciones_linea": situaciones_linea,
    "legal": legal,
    "ppoc_solo": ppoc_solo,
    "grupos": grupos_congregacion,
    "copia_mapas": copia_mapas,
}
GRUPOS = os.path.join(RAIZ, "pruebas", "grupos.json")


def elegir(args):
    """Qué pruebas tocan: todas, las que se nombran o las de un grupo (--grupo navegador-1)."""
    if args[:1] == ["--grupo"]:
        with open(GRUPOS, encoding="utf-8") as f:
            grupos = json.load(f)
        if sorted(n for g in grupos.values() for n in g) != sorted(PRUEBAS):
            sys.exit("pruebas/grupos.json: cada prueba tiene que estar en un grupo, y solo en uno")
        if len(args) != 2 or args[1] not in grupos:
            sys.exit("Grupos: " + ", ".join(grupos))
        if args[1].startswith("enlinea") and not mock_listo():
            sys.exit("En línea necesita la imitación de Supabase: bash pruebas/nube/preparar.sh")
        return grupos[args[1]]
    nombres = ["enlinea" if n == "entrada" else n for n in args]
    raros = [n for n in nombres if n not in PRUEBAS]
    if raros:
        sys.exit("No existe la prueba: " + ", ".join(raros))
    return [n for n in PRUEBAS if not nombres or n in nombres]


async def main(que):
    elegidas = elegir(que)
    srv = servidor()
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path=os.environ.get("ATRIL_CHROME") or None)
            for nombre in elegidas:
                await PRUEBAS[nombre](b)
            await b.close()
    finally:
        if srv:
            srv.terminate()
    print("\n" + ("TODO BIEN" if not fallos else f"FALLAN {len(fallos)}: " + "; ".join(fallos)))
    sys.exit(1 if fallos else 0)


if __name__ == "__main__":
    asyncio.run(main(sys.argv[1:]))
