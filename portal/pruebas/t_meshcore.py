#!/usr/bin/env python3
"""MeshCore: un nodo MeshCore de mentira (firmware «companion») por USB y por Bluetooth. Conexión,
datos del nodo, potencia, contactos, mensajes de canal y directos con confirmación, mensajes que
llegan con el portal abierto, historial guardado, mapa y el puente con un nodo LoRa Mesh de prueba.
Uso: python pruebas/t_meshcore.py"""
import os, sys
from playwright.sync_api import sync_playwright
from comun import PORTAL, chequeo, final, sin_red, nodo_de_prueba
FALSO = os.path.join(os.path.dirname(os.path.abspath(__file__)), "meshcore_falso.js")
PUERTO = 8114
F = "() => window.__mcFalso"
def esperar(pg, js, ms=6000):
    for _ in range(ms // 100):
        if pg.evaluate(js): return True
        pg.wait_for_timeout(100)
    return False

nodo = nodo_de_prueba(PUERTO, por_seg=4, libreta=20)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(); errs = []
        ctx = b.new_context(viewport={"width": 1440, "height": 900}); ctx.add_init_script(path=FALSO)
        pg = ctx.new_page(); sin_red(pg); pg.on("pageerror", lambda e: errs.append(str(e)[:200])); pg.on("dialog", lambda d: d.accept())
        pg.goto(PORTAL); pg.wait_for_timeout(800)
        # sin nodo LoRa Mesh: la pantalla de conexión ofrece MeshCore
        chequeo("la pantalla de conexión ofrece conectar un nodo MeshCore", "firmware MeshCore" in pg.inner_text("#main"))
        pg.click("button:has-text('Conectarlo en MeshCore')"); pg.wait_for_timeout(300)
        chequeo("Herramientas → MeshCore abre sin nodo LoRa Mesh", "Conectá un nodo con firmware MeshCore" in pg.inner_text("#main"))
        pg.click("#main button:has-text('USB (cable)')")
        chequeo("se conecta por USB y lee el nodo", esperar(pg, "() => window.__mc.S().est === 'ok'"), pg.evaluate("() => window.__mc.S().error"))
        pg.wait_for_timeout(600)
        t = pg.inner_text("#main")
        chequeo("muestra el nodo conectado y la conversación del canal Public", "Conectado a «Base Bariloche»" in t and "# Public" in t, t[:200])
        chequeo("trae el mensaje que esperaba en el nodo (canal, con su autor)", "¡Hola desde MeshCore!" in t and "Ana" in t)
        e = pg.evaluate("() => { const s = window.__mc.S(); return { dm: s.msgs.filter(m => m.conv[0] === 'd').length, can: s.canales.map(c => c.nombre), cont: s.contactos.size, noleidos: s.unread }; }")
        chequeo("lee canales (Public y Patagonia), contactos (3) y el directo de Ana", e["can"] == ["Public", "Patagonia"] and e["cont"] == 3 and e["dm"] == 1, e)
        chequeo("el directo sin leer aparece contado", "Mensajes (1)" in pg.inner_text(".mctabs") and pg.evaluate("() => [...document.querySelectorAll('#side .nav')].some(b => b.innerText.includes('MeshCore') && (b.querySelector('.bd') || {}).textContent === '1')"))
        # mandar al canal
        pg.fill("#mcinp", "Hola red MeshCore"); pg.press("#mcinp", "Enter")
        chequeo("un mensaje al canal sale por el nodo (comando 3, canal 0)", esperar(pg, F + ".enviadosCanal.some(x => x.idx === 0 && x.texto === 'Hola red MeshCore')"))
        pg.wait_for_timeout(300)
        chequeo("queda «enviado ✓»", "enviado ✓" in pg.inner_text("#mcmsgs"))
        # directo con confirmación
        pg.click(".mccv:has-text('Ana')"); pg.wait_for_timeout(200)
        chequeo("al abrir la conversación se borra el contador", pg.evaluate("() => !window.__mc.S().unread[window.__mc.S().conv]"))
        pg.fill("#mcinp", "¿Llegaste al refugio?"); pg.press("#mcinp", "Enter")
        chequeo("el directo sale a la clave de Ana", esperar(pg, F + ".enviadosDM.some(x => x.texto === '¿Llegaste al refugio?')"))
        chequeo("y queda «entregado ✓✓» cuando llega la confirmación", esperar(pg, "() => document.querySelector('#mcmsgs').innerText.includes('entregado ✓✓')"), pg.inner_text("#mcmsgs")[-200:])
        # llega un mensaje con el portal abierto
        pg.evaluate(F + ".llega(1, 'Juan: viento fuerte en el cerro')")
        chequeo("un mensaje nuevo en otro canal se descarga solo y se cuenta", esperar(pg, "() => window.__mc.S().unread.c1 === 1"))
        pg.click(".mccv:has-text('Patagonia')"); pg.wait_for_timeout(200)
        chequeo("y se ve en su canal con el autor", "viento fuerte en el cerro" in pg.inner_text("#mcmsgs") and "Juan" in pg.inner_text("#mcmsgs"))
        pg.fill("#mcinp", "x" * 200)
        chequeo("el contador avisa si el texto pasa el máximo de MeshCore", "200 /" in pg.inner_text(".mccnt") and pg.evaluate("() => document.querySelector('.mccnt').classList.contains('warn')"))
        pg.fill("#mcinp", "")
        # contactos
        pg.click(".tab:has-text('Contactos')"); pg.wait_for_timeout(200)
        t = pg.inner_text("#mcbody")
        chequeo("contactos con tipo, ruta y distancia", "Repetidor Cerro Otto" in t and "Repetidor" in t and "Sala" in t and "inundación" in t and "km" in t, t[:300])
        pg.evaluate(F + ".anuncioNuevo()")
        chequeo("un anuncio nuevo vuelve a leer los contactos", esperar(pg, "() => window.__mc.S().contactos.size === 4", 5000))
        # nodo y potencia
        pg.click(".tab:has-text('Nodo')"); pg.wait_for_timeout(200)
        t = pg.inner_text("#mcbody")
        chequeo("muestra equipo, firmware, batería y la potencia usada y máxima", "Heltec V3" in t and "v1.11.0" in t and "4,01 V" in t and "20 dBm (100 mW)" in t and "22 dBm (158 mW)" in t, t[:400])
        chequeo("con la frecuencia deduce la región y su límite (915,8 MHz → US, 30 dBm)", "Límite de la región US" in t)
        pg.fill("input[aria-label='Potencia de transmisión (dBm)']", "17"); pg.click("button:has-text('Cambiar potencia')")
        chequeo("cambia la potencia en el nodo", esperar(pg, F + ".tx === 17 && window.__mc.S().self.tx === 17"))
        pg.fill("input[aria-label='Nombre del nodo MeshCore']", "Base Frey"); pg.click("button:has-text('Cambiar nombre')")
        chequeo("cambia el nombre", esperar(pg, F + ".nombre === 'Base Frey'"))
        pg.evaluate("() => window.__ui.setView('antena')"); pg.wait_for_timeout(300)
        chequeo("«Potencia y antena» usa los datos del nodo MeshCore", "17 dBm (50 mW)" in pg.inner_text("#main"), pg.inner_text("#main")[:300])
        # mapa sin nodo LoRa Mesh
        pg.evaluate("() => window.__ui.setView('map')"); pg.wait_for_timeout(700)
        chequeo("el mapa abre con solo MeshCore y dibuja sus contactos", pg.query_selector("#mapc") is not None and "Contactos MeshCore" in pg.inner_text("#maplayers"))
        # historial guardado
        pg.wait_for_timeout(1200)
        pg.reload(); esperar(pg, "() => !!(window.__ui && window.__mc)", 8000)
        pg.evaluate("() => window.__ui.setView('meshcore')"); pg.wait_for_timeout(300)
        chequeo("recuerda el último nodo para reconectar", esperar(pg, "() => /Reconectar «Base (Bariloche|Frey)»/.test(document.querySelector('#main').innerText)", 8000), pg.inner_text("#main")[:200])
        pg.click("#main button:has-text('Bluetooth')")
        chequeo("se conecta por Bluetooth (servicio UART de Nordic)", esperar(pg, "() => window.__mc.S().est === 'ok'") and pg.evaluate(F + ".via") == "bt")
        chequeo("pide el servicio de MeshCore al elegir el equipo", "6e400001" in str(pg.evaluate(F + ".pedidoBT")))
        pg.wait_for_timeout(500)
        chequeo("el historial del mismo nodo sigue ahí", pg.evaluate("() => window.__mc.S().msgs.some(m => m.texto === 'Hola red MeshCore')"))
        pg.evaluate(F + ".desconectar()")
        chequeo("si se corta, lo avisa y vuelve a la pantalla de conexión", esperar(pg, "() => window.__mc.S().est === 'off'") and esperar(pg, "() => document.querySelector('#main').innerText.includes('Conectá un nodo con firmware MeshCore')"))
        # ecosistema de trabajo: solo MeshCore
        pg.click(".ecobox button:has-text('MeshCore')"); pg.wait_for_timeout(400)
        lado = pg.inner_text("#side")
        chequeo("con «MeshCore» el panel lateral pasa a la red MeshCore", "Sistema MeshCore" in lado and "Contactos" in lado and "estado del nodo meshcore" in lado.lower() and "configuración de radio" not in lado.lower(), lado[:300])
        chequeo("y la pantalla principal es la de MeshCore", "Conectá un nodo con firmware MeshCore" in pg.inner_text("#main") and "¿Con qué red trabajás?" in pg.inner_text("#main"))
        pg.evaluate("() => window.__ui.setView('nodes')"); pg.wait_for_timeout(300)
        chequeo("las pantallas propias de LoRa Mesh llevan a MeshCore", pg.evaluate("() => window.__mesh.view") == "meshcore")
        pg.click("#side button:has-text('Ajustes del portal')"); pg.wait_for_timeout(300)
        chequeo("los ajustes del portal siguen disponibles", "Sonidos" in pg.inner_text("#main"))
        pg.click("#side button:has-text('Conectar nodo MeshCore')"); pg.wait_for_timeout(200); pg.click("#main button:has-text('USB (cable)')")
        chequeo("conecta desde el modo MeshCore", esperar(pg, "() => window.__mc.S().est === 'ok'"))
        pg.wait_for_timeout(400); lado = pg.inner_text("#side")
        chequeo("el panel muestra canales, batería y potencia del nodo MeshCore", "Public" in lado and "Patagonia" in lado and "4,01 V" in lado and "Potencia TX" in lado, lado[-400:])
        pg.click("#side .nav.ch:has-text('Patagonia')"); pg.wait_for_timeout(300)
        chequeo("un canal del panel abre su conversación", pg.evaluate("() => window.__mc.S().conv") == "c1" and "viento fuerte" in pg.inner_text("#mcmsgs"))
        pg.click(".tab:has-text('Puente')"); pg.wait_for_timeout(200)
        chequeo("el puente avisa que necesita «Las dos»", "necesita trabajar con las dos redes" in pg.inner_text("#mcbody"))
        # solo LoRa Mesh
        pg.click(".ecobox button:has-text('LoRa Mesh')"); pg.wait_for_timeout(400)
        chequeo("con «LoRa Mesh» desaparece MeshCore del menú", not pg.evaluate("() => [...document.querySelectorAll('#side .nav')].some(b => b.innerText.includes('MeshCore'))") and "Conectá tu módulo LoRa Mesh" in pg.inner_text("#main") and "firmware MeshCore" not in pg.inner_text("#main"))
        chequeo("el ecosistema elegido queda guardado", pg.evaluate("() => localStorage.getItem('meshportal:ecosistema')") == "lora")
        pg.click(".ecoconn button:has-text('Las dos')"); pg.wait_for_timeout(300)
        pg.evaluate(F + ".desconectar()"); esperar(pg, "() => window.__mc.S().est === 'off'")
        pg.close()

        # ── puente con un nodo LoRa Mesh de prueba ──
        pg = ctx.new_page(); sin_red(pg); pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        pg.add_init_script("localStorage.setItem('meshportal:mc:puente', JSON.stringify({ on: true, lm: 0, mc: 1, dir: 'ambos' }))")
        pg.goto(PORTAL); pg.wait_for_timeout(800)
        r = pg.evaluate("""async (puerto) => { await window.__conn.connectNet("127.0.0.1:" + puerto, false, "Nodo de prueba");
          for (let i = 0; i < 100; i++) { const S = window.__mesh; if (S.me && S.status === 7 && S.nodes.size > 10) break; await new Promise(r => setTimeout(r, 100)); }
          const S = window.__mesh; S.__salidos = []; const o = S.device.sendText.bind(S.device);
          S.device.sendText = (t, d, a, ch, ...x) => { S.__salidos.push({ t, ch }); return o(t, d, a, ch, ...x); }; return S.status; }""", PUERTO)
        chequeo("conecta el nodo LoRa Mesh de prueba", r == 7, r)
        pg.evaluate("() => window.__mc.conectar('serial')")
        chequeo("y el MeshCore a la vez", esperar(pg, "() => window.__mc.S().est === 'ok'"))
        pg.evaluate("() => window.__ui.setView('meshcore')"); pg.wait_for_timeout(200); pg.click(".tab:has-text('Puente')"); pg.wait_for_timeout(200)
        chequeo("el puente está encendido y con los dos nodos", "Puente funcionando" in pg.inner_text("#mcbody"), pg.inner_text("#mcbody")[:300])
        pg.evaluate(F + ".llega(1, 'Ana: corte de ruta en el km 12')")
        chequeo("un mensaje del canal MeshCore elegido pasa a LoRa Mesh como «[MC] Ana: …»", esperar(pg, "() => window.__mesh.__salidos.some(x => x.t === '[MC] Ana: corte de ruta en el km 12' && x.ch === 0)", 8000), pg.evaluate("() => window.__mesh.__salidos"))
        chequeo("los mensajes de la red LoRa Mesh pasan a MeshCore como «[LM] …» al canal Patagonia", esperar(pg, F + ".enviadosCanal.some(x => x.idx === 1 && x.texto.startsWith('[LM] ') && x.texto.includes('Mensaje de prueba'))", 15000), pg.evaluate(F + ".enviadosCanal.slice(-3)"))
        n0 = pg.evaluate("() => window.__mesh.__salidos.length")
        pg.evaluate(F + ".llega(1, 'Pedro: [LM] Otro: eco de otro puente')"); pg.evaluate(F + ".llega(0, 'Luis: esto es del canal Public')")
        pg.wait_for_timeout(5000)
        chequeo("no reenvía lo que ya viene de un puente ni otros canales", pg.evaluate("() => window.__mesh.__salidos.length") == n0, pg.evaluate("() => window.__mesh.__salidos.slice(-3)"))
        chequeo("cuenta lo que pasó en cada sentido", "Pasados:" in pg.inner_text("#mcbody") and pg.evaluate("() => window.__mc.S().pc.hechos.aLm") == 1)
        pg.close()
        pg = b.new_page(viewport={"width": 390, "height": 844}); pg.add_init_script(path=FALSO); sin_red(pg); pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
        pg.goto(PORTAL); pg.wait_for_timeout(800); pg.evaluate("() => window.__ui.setView('meshcore')"); pg.evaluate("() => window.__mc.conectar('serial')")
        esperar(pg, "() => window.__mc.S().est === 'ok'"); pg.wait_for_timeout(500)
        chequeo("en el celular entra a lo ancho", pg.evaluate("document.documentElement.scrollWidth") <= 390 and pg.evaluate("document.querySelector('#main').scrollWidth") <= 392)
        chequeo("sin errores de JavaScript", not errs, errs[:3])
        b.close()
finally:
    nodo.kill()
sys.exit(final())
