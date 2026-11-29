"""Mensajes en dos columnas: lista de conversaciones (canales y directos), filtros, búsqueda,
no leídos, el celular (lista o conversación) y el buscador "Ir a…" (Ctrl+K)."""
import sys
from comun import PORTAL, sin_red, chequeo, final, CARGAR
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    b = p.chromium.launch()
    errores = []
    # ── PC ──
    pg = b.new_page(viewport={"width": 1440, "height": 900}); pg.on("pageerror", lambda e: errores.append(str(e)))
    sin_red(pg); pg.goto(PORTAL); pg.wait_for_timeout(800)
    pg.evaluate("window.__ui.startDemo()"); pg.wait_for_timeout(1500)
    pg.evaluate("window.__ui.setView('messages')"); pg.wait_for_timeout(500)
    chequeo("PC: se ven la lista y la conversación a la vez", pg.is_visible(".convpane") and pg.is_visible("#msgin"))
    canales = pg.locator(".convlist .cvit:has(.cvhash)").count(); dms = pg.locator(".convlist .cvit:has(.avatar)").count()
    chequeo("la lista trae los canales y los mensajes directos", canales >= 2 and dms >= 1, "%d canales, %d directos" % (canales, dms))
    chequeo("cada conversación muestra el último mensaje", "Vos:" in pg.inner_text(".convlist"))
    # un mensaje que llega a otra conversación aparece como no leído y arriba
    pg.evaluate("""() => { const S = window.__mesh, n = [...S.nodes.keys()].find((k) => k !== S.me);
      S.msgs.push({ id: 777001, t: Date.now(), from: n, to: S.me, ch: 0, dm: true, text: 'Mensaje nuevo de prueba', mine: false });
      S.unread['dm' + n] = 2; window.__ui.renderMain(); return n; }""")
    pg.wait_for_timeout(300)
    primero = pg.locator(".convlist .cvsec:has-text('Mensajes directos') + .cvit")
    chequeo("el directo con mensaje nuevo queda primero y marcado", "Mensaje nuevo de prueba" in primero.inner_text() and "nl" in (primero.get_attribute("class") or ""))
    pg.click(".cvfil button:has-text('No leídas')"); pg.wait_for_timeout(200)
    chequeo("filtro No leídas deja solo las que tienen mensajes sin leer", pg.locator(".convlist .cvit").count() >= 1 and all("nl" in (c or "") for c in pg.eval_on_selector_all(".convlist .cvit", "l => l.map(x => x.className)")))
    pg.click(".cvfil button:has-text('Todas')")
    pg.fill("#convq", "prueb"); pg.wait_for_timeout(200)
    chequeo("buscar conversación por nombre", pg.locator(".convlist .cvit").count() == 1 and "PRUEBAS" in pg.inner_text(".convlist"))
    pg.fill("#convq", ""); pg.wait_for_timeout(200)
    pg.click(".convlist .cvit:has-text('Mensaje nuevo de prueba')"); pg.wait_for_timeout(300)
    chequeo("abrir la conversación la marca como leída", pg.evaluate("() => { const S = window.__mesh; return S.conv.startsWith('dm') && !S.unread[S.conv]; }"))
    chequeo("la cabecera del directo tiene la estrella de favorito", pg.locator(".ph .cvfav").count() == 1)
    # Ir a… con Ctrl+K
    pg.keyboard.press("Control+k"); pg.wait_for_selector(".modal.ira input:focus")
    chequeo("Ctrl+K abre «Ir a…»", pg.is_visible(".modal.ira"))
    pg.keyboard.type("mapa"); pg.wait_for_timeout(150); pg.keyboard.press("Enter"); pg.wait_for_timeout(400)
    chequeo("«Ir a…» lleva a la pantalla elegida", pg.evaluate("window.__mesh.view") == "map" and not pg.is_visible(".modal.ira"))
    pg.keyboard.press("Control+k"); pg.wait_for_selector(".modal.ira input:focus"); pg.keyboard.type("lora"); pg.wait_for_timeout(200)
    chequeo("«Ir a…» encuentra secciones de ajustes", "Configuración de radio" in pg.inner_text(".irares"))
    pg.keyboard.press("Escape"); pg.wait_for_timeout(150)
    chequeo("Esc cierra «Ir a…»", pg.locator(".modal.ira").count() == 0)
    pg.evaluate("window.__ui.setView('messages')"); pg.wait_for_timeout(300)
    pg.click(".cvfoot button"); pg.wait_for_timeout(200)
    n_lista = pg.locator(".irabox .irait").count()
    pg.locator(".irabox .irait").first.click(); pg.wait_for_timeout(300)
    chequeo("«Mensaje directo nuevo» lista los nodos y abre el elegido", n_lista >= 3 and pg.evaluate("window.__mesh.conv").startswith("dm"))
    # mucha carga: la lista sigue rápida
    pg.evaluate(CARGAR, [5000, 50000, 0, 0]); pg.wait_for_timeout(300)
    ms = pg.evaluate("""async () => { window.__ui.setView('messages'); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const t0 = performance.now(); for (let i = 0; i < 20; i++) { window.__mesh.msgs.push({ id: 880000 + i, t: Date.now(), from: window.__mesh.me, to: 0xffffffff, ch: 0, dm: false, text: 'x', mine: true, st: 'ok' }); document.getElementById('convq').dispatchEvent(new Event('input')); }
      return (performance.now() - t0) / 20; }""")
    chequeo("con 5000 nodos y 50000 mensajes la lista se redibuja rápido", ms < 60, "%.1f ms por redibujo" % ms)
    pg.close()
    # ── celular ──
    pg = b.new_page(viewport={"width": 390, "height": 844}); pg.on("pageerror", lambda e: errores.append(str(e)))
    sin_red(pg); pg.goto(PORTAL); pg.wait_for_timeout(800)
    pg.evaluate("window.__ui.startDemo()"); pg.wait_for_timeout(1500)
    pg.click("#bottomnav button:has-text('Mensajes')"); pg.wait_for_timeout(300)
    chequeo("celular: Mensajes abre la lista de conversaciones", pg.is_visible(".convpane") and not pg.is_visible("#msgin"))
    pg.locator(".convlist .cvit").first.click(); pg.wait_for_timeout(300)
    ancho = pg.evaluate("document.documentElement.scrollWidth")
    chequeo("celular: tocar una conversación la abre a pantalla completa", pg.is_visible("#msgin") and not pg.is_visible(".convpane"))
    chequeo("celular: sin desplazamiento horizontal", ancho <= 390, "%d px" % ancho)
    pg.click(".cvback"); pg.wait_for_timeout(300)
    chequeo("celular: la flecha vuelve a la lista", pg.is_visible(".convpane"))
    pg.close(); b.close()
    chequeo("sin errores de JavaScript", not errores, "; ".join(errores[:3]))
sys.exit(final())
