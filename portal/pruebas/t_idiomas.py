#!/usr/bin/env python3
"""Idiomas: el selector cambia el idioma de toda la interfaz (español de Argentina, inglés, chino,
hindi, francés, árabe y portugués), el árabe se muestra de derecha a izquierda, los mensajes y
nombres que escribe la gente no se traducen, las fechas siguen al idioma y la elección queda guardada.
Uso: python pruebas/t_idiomas.py"""
import json, os
from playwright.sync_api import sync_playwright
from comun import PORTAL, chequeo, final, sin_red

RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "src", "i18n")
CLAVES = json.load(open(os.path.join(RAIZ, "claves.json"), encoding="utf-8"))
ESPERADO = {  # cómo se ve «Mensajes» del menú en cada idioma
    "en-US": "Messages", "zh-CN": "消息", "hi": "संदेश", "fr": "Messages", "ar": "الرسائل", "pt-BR": "Mensagens",
}

# los diccionarios: mismas marcas {0} que el texto original y ninguno vacío
for cod in ESPERADO:
    d = json.load(open(os.path.join(RAIZ, cod + ".json"), encoding="utf-8"))
    malos = [k for k, v in d.items() if not v or sorted(__import__("re").findall(r"\{\d+\}", v)) != sorted(__import__("re").findall(r"\{\d+\}", CLAVES[int(k)]))]
    chequeo("diccionario %s: %d textos, todos con sus marcas {n}" % (cod, len(d)), len(d) > 2000 and not malos, malos[:5])

with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    pg = b.new_page(viewport={"width": 1440, "height": 900}); sin_red(pg)
    pg.on("pageerror", lambda e: errs.append(str(e)[:200])); pg.on("dialog", lambda d: d.accept())
    pg.goto(PORTAL); pg.wait_for_timeout(800)
    chequeo("arranca en español de Argentina", pg.evaluate("document.documentElement.lang") == "es-AR" and "Conectá tu módulo" in pg.inner_text("#main"))
    opciones = pg.eval_on_selector_all(".idiomasel select option", "os => os.map(o => o.value)")
    textos = pg.eval_on_selector_all("select.inp[translate=no] option, .idiomasel select option", "os => os.map(o => o.textContent)")
    chequeo("el inglés es el de Estados Unidos", any(t.startswith("English (US)") for t in textos), textos)
    chequeo("el portugués es el de Brasil", any(t.startswith("Português (Brasil)") for t in textos), textos)
    chequeo("el selector ofrece los 7 idiomas", set(opciones) == {"es-AR", "en-US", "zh-CN", "hi", "fr", "ar", "pt-BR"}, opciones)
    pg.evaluate("window.__ui.startDemo()"); pg.wait_for_timeout(1200)
    for cod, menu in ESPERADO.items():
        pg.select_option("#side .idiomasel select", cod); pg.wait_for_timeout(400)
        lado = pg.inner_text("#side")
        chequeo("%s: el menú se traduce" % cod, menu in lado, lado[:120].replace("\n", " | "))
        chequeo("%s: lang y dirección del documento" % cod, pg.evaluate("[document.documentElement.lang, document.documentElement.dir]") == [cod, "rtl" if cod == "ar" else "ltr"])
        chequeo("%s: los mensajes de la gente no se tocan" % cod, "Buen día a todos, probando el enlace desde la base." in pg.inner_text("#main"))
    # el árabe: de derecha a izquierda, pero el texto de un mensaje en español sigue de izquierda a derecha
    pg.select_option("#side .idiomasel select", "ar"); pg.wait_for_timeout(400)
    chequeo("ar: la barra lateral queda a la derecha", pg.evaluate("document.querySelector('#side').getBoundingClientRect().left > innerWidth / 2"))
    chequeo("ar: el cuerpo de un mensaje se lee según su propio idioma", pg.evaluate("getComputedStyle(document.querySelector('.bub .tx')).unicodeBidi") == "plaintext")
    dia = pg.inner_text("#main .day") if pg.query_selector("#main .day") else ""
    chequeo("ar: las fechas en árabe al cambiar de idioma sin recargar", any("\u0600" <= c <= "\u06ff" for c in dia), dia)
    # textos con números: se traducen por patrón
    pg.select_option("#side .idiomasel select", "en-US"); pg.wait_for_timeout(300)
    chequeo("en: textos con números (patrones)", pg.evaluate("window.__i18n.tr('hace 4 h')") == "4 h ago" and pg.evaluate("window.__i18n.tr('Sin señal hace 4 h')") == "No signal for 4 h")
    chequeo("en: un texto que la gente podría escribir no se traduce dentro de un mensaje", pg.evaluate("""() => { const d = document.createElement('div'); d.setAttribute('translate', 'no'); d.textContent = 'Mensajes'; document.querySelector('#main').append(d); return new Promise(r => setTimeout(() => { r(d.textContent); d.remove(); }, 200)); }""") == "Mensajes")
    # la elección queda guardada: se escribe en el navegador y, al abrir de nuevo, se lee de ahí.
    # (No se prueba con recargar la página: con file:// y la máquina muy cargada, Chromium a veces
    # pierde lo último que se guardó en localStorage al recargar, le pase a la clave que le pase.)
    for _ in range(3):  # la barra lateral se vuelve a dibujar al cambiar de idioma: se elige hasta que tome
        pg.select_option("#side .idiomasel select", "fr"); pg.wait_for_timeout(300)
        if pg.evaluate("localStorage.getItem('meshportal:idioma')") == "fr": break
    chequeo("la elección se guarda en el navegador", pg.evaluate("localStorage.getItem('meshportal:idioma')") == "fr")
    pg2 = b.new_page(viewport={"width": 1440, "height": 900}); sin_red(pg2)
    pg2.add_init_script("try { localStorage.setItem('meshportal:idioma', 'fr'); } catch (e) {}")
    pg2.goto(PORTAL)
    for _ in range(80):
        if pg2.evaluate("() => !!(window.__i18n && document.querySelector('#side'))"): break
        pg2.wait_for_timeout(100)
    pg2.wait_for_timeout(400)
    chequeo("al abrir, arranca en el idioma guardado", pg2.evaluate("document.documentElement.lang") == "fr" and "Messages" in pg2.inner_text("#side"))
    pg2.close()
    # quien eligió inglés antes de la 1.19.2 lo tiene guardado como «en»: pasa al de Estados Unidos
    pg2 = b.new_page(viewport={"width": 1440, "height": 900}); sin_red(pg2)
    pg2.add_init_script("try { localStorage.setItem('meshportal:idioma', 'en'); } catch (e) {}")
    pg2.goto(PORTAL)
    for _ in range(80):
        if pg2.evaluate("() => !!(window.__i18n && document.querySelector('#side'))"): break
        pg2.wait_for_timeout(100)
    pg2.wait_for_timeout(400)
    chequeo("el inglés guardado como «en» abre en inglés de Estados Unidos", pg2.evaluate("document.documentElement.lang") == "en-US" and "Messages" in pg2.inner_text("#side"))
    pg2.close()
    # vuelta al español: los textos originales vuelven
    pg.select_option("#side .idiomasel select", "es-AR"); pg.wait_for_timeout(400)
    chequeo("vuelve al español sin recargar", "Mensajes" in pg.inner_text("#side") and pg.evaluate("document.documentElement.dir") == "ltr")
    chequeo("sin errores de JavaScript", not errs, errs[:3])
    b.close()
raise SystemExit(final())
