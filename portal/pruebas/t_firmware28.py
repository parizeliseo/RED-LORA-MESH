#!/usr/bin/env python3
"""Lo nuevo del firmware 2.8.1 con un nodo de prueba conectado por red: nodos escuchados con otra
configuración de radio, mensajes firmados, entrega verificada de los directos, menciones (@!id)
y geocercas de los puntos de referencia. Uso: python pruebas/t_firmware28.py"""
import sys
from playwright.sync_api import sync_playwright
from comun import PORTAL, chequeo, final, sin_red, nodo_de_prueba
PUERTO = 8112
CONECTAR = """async (puerto) => { try { await window.__conn.connectNet("127.0.0.1:" + puerto, false, "Nodo de prueba"); } catch (e) { return "ERR " + e.message; }
  for (let i = 0; i < 100; i++) { const S = window.__mesh; if (S.me && S.nodes.size > 30 && window.__datos.estado().cacheLeido) break; await new Promise(r => setTimeout(r, 100)); }
  return true; }"""
nodo = nodo_de_prueba(PUERTO, por_seg=6, libreta=40)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(); ctx = b.new_context(viewport={"width": 1440, "height": 900}); pg = ctx.new_page(); sin_red(pg)
        errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:200])); pg.on("dialog", lambda d: d.accept())
        pg.goto(PORTAL); pg.wait_for_timeout(1000)
        chequeo("conecta al nodo de prueba", pg.evaluate(CONECTAR, PUERTO) is True)
        pg.wait_for_timeout(9000)
        e = pg.evaluate("""() => { const S = window.__mesh, n = [...S.nodes.values()];
          return { otra: n.filter(x => x.otraRadio).length, misma: n.filter(x => x.otraRadio === false).length,
            firmados: S.msgs.filter(m => m.firmado).length, sinFirma: S.msgs.filter(m => !m.mine && !m.firmado).length,
            menciones: S.msgs.filter(m => m.mencion).length, geo: (S.waypoints.get(77) || {}).geo || null }; }""")
        chequeo("marca los nodos escuchados con otra configuración de radio (10 de 40)", e["otra"] == 10 and e["misma"] >= 25, e)
        chequeo("los mensajes firmados quedan marcados y los demás no", e["firmados"] >= 3 and e["sinFirma"] >= 3, e)
        chequeo("reconoce las menciones a tu nodo (@!id)", e["menciones"] >= 1, e)
        chequeo("lee la geocerca del punto de referencia (500 m, avisa al entrar)", bool(e["geo"]) and e["geo"]["r"] == 500 and e["geo"]["entra"], e["geo"])
        # el filtro "Mi configuración" oculta los de otra radio
        pg.evaluate("() => window.__ui.setView('nodes')"); pg.wait_for_timeout(500)
        pg.click("#nodef button:has-text('Mi configuración')"); pg.wait_for_timeout(400)
        cab = pg.inner_text("#nodeh")
        chequeo("el filtro «Mi configuración» oculta los nodos de otra radio", "31 de 41" in cab, cab)
        pg.click("#nodef button:has-text('Todos') >> nth=0"); pg.wait_for_timeout(200)
        # mensaje directo con entrega verificada
        pg.evaluate("() => window.__ui.setView('messages')"); pg.wait_for_timeout(300)
        pg.evaluate("() => { const S = window.__mesh; const n = [...S.nodes.values()].find(x => x.num !== S.me && !x.otraRadio); document.querySelector('.cvfoot button').click(); return n.num; }")
        pg.wait_for_timeout(300); pg.locator(".irabox .irait").first.click(); pg.wait_for_timeout(300)
        pg.fill("#msgin", "Prueba de entrega verificada"); pg.press("#msgin", "Enter"); pg.wait_for_timeout(5000)
        m = pg.evaluate("() => { const l = window.__mesh.msgs.filter(x => x.mine && x.text === 'Prueba de entrega verificada'); return l.length ? { st: l[0].st, verif: !!l[0].verif } : null; }")
        chequeo("un directo con acuse probado queda como «entrega verificada»", m and m["st"] == "ok" and m["verif"], m)
        chequeo("y se ve en la burbuja", "entrega verificada" in pg.inner_text("#msglist"))
        # mencionar desde el cuadro de texto
        pg.fill("#msgin", "hola @V001"); pg.dispatch_event("#msgin", "input"); pg.wait_for_timeout(300)
        chequeo("al escribir @ aparecen los nodos para mencionar", pg.locator(".sugmenc .irait").count() >= 1)
        pg.keyboard.press("Enter"); pg.wait_for_timeout(150); pg.keyboard.press("Enter"); pg.wait_for_timeout(1500)
        t = pg.evaluate("() => { const l = window.__mesh.msgs.filter(x => x.mine); return l[l.length - 1].text; }")
        chequeo("la mención sale con el identificador del nodo (@!50000001)", "@!5000000" in t and "@Vecino" not in t, t)
        # 2.8 cambia el número del nodo: el historial del número viejo se puede traer
        pg.wait_for_timeout(6500)  # que se guarde el historial del primer número
        nodo.kill()
        nodo2 = nodo_de_prueba(PUERTO + 1, por_seg=1, libreta=5, numero="2b3c4d5e")
        try:
            pg.close(); pg = ctx.new_page(); sin_red(pg); pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
            pg.goto(PORTAL); pg.wait_for_timeout(1000)
            pg.evaluate(CONECTAR.replace("S.nodes.size > 30", "S.nodes.size > 4"), PUERTO + 1); pg.wait_for_timeout(2500)
            pg.evaluate("() => window.__ui.setView('messages')"); pg.wait_for_timeout(300)
            chequeo("con otro número de nodo y sin historial, ofrece traer el del número anterior", "!1a2b3c4d" in pg.inner_text("#main") and pg.locator("text=Traer historial").count() == 1)
            pg.click("text=Traer historial", timeout=5000); pg.wait_for_timeout(800)
            h = pg.evaluate("() => { const S = window.__mesh, mios = S.msgs.filter(m => m.mine); return { mios: mios.length, deMi: mios.every(m => m.from === S.me), total: S.msgs.length }; }")
            chequeo("trae los mensajes y los propios quedan a nombre del número nuevo", h["mios"] >= 2 and h["deMi"] and h["total"] > 100, h)
        finally:
            nodo2.kill()
        chequeo("sin errores de JavaScript", not errs, errs[:3])
        b.close()
finally:
    nodo.kill()
sys.exit(final())
