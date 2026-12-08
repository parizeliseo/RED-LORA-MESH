#!/usr/bin/env python3
"""Actualizaciones en el portal abierto en el navegador: con un aviso de mentira en lugar del
repositorio, que avise la versión nueva, que «Descargar» baje el archivo comprobando su huella,
que no lo baje si la huella no coincide, y la pantalla Ajustes → Actualizaciones.
Uso: python pruebas/t_actualizar.py"""
import sys, json, hashlib, re
from playwright.sync_api import sync_playwright
from comun import PORTAL, chequeo, final, sin_red

html = open(PORTAL.replace("file://", ""), encoding="utf-8").read()
ver = re.search(r'<meta name="portal-version" content="([^"]+)">', html).group(1)
nuevo = html.replace('content="' + ver + '"', 'content="9.9"', 1).encode()
estado = {"huella": hashlib.sha256(nuevo).hexdigest()}
def aviso():
    return {"formato": 1, "version": "9.9", "portal": {"version": "9.9", "archivo": "OPEN-SOURCE-PARIZ-Portal-LoRa-Mesh.html", "bytes": len(nuevo), "sha256": estado["huella"]},
            "windows": {"version": "1.15.0"}, "minimos": {"android": "1.15", "windows": "1.15.0"}}
def repo(r):
    u = r.request.url
    if "actualizacion.json" in u: return r.fulfill(status=200, content_type="application/json", headers={"access-control-allow-origin": "*"}, body=json.dumps(aviso()))
    if "OPEN-SOURCE-PARIZ-Portal-LoRa-Mesh.html" in u: return r.fulfill(status=200, content_type="text/plain", headers={"access-control-allow-origin": "*"}, body=nuevo)
    return r.abort()

with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={"width": 1440, "height": 900}, accept_downloads=True); sin_red(pg)
    pg.route("https://raw.githubusercontent.com/**", repo)  # la última ruta registrada manda
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:200]))
    pg.goto(PORTAL); pg.wait_for_timeout(1000)
    chequeo("el portal lleva su versión en una etiqueta al principio (" + ver + ")", ver == pg.evaluate("document.querySelector('meta[name=portal-version]').content"))
    e = pg.evaluate("() => window.__act.ACT.buscar()")
    chequeo("encuentra la versión 9.9 en el aviso", e["portal"]["nuevo"] == "9.9" and not e["error"], e)
    pg.wait_for_timeout(300)
    chequeo("avisa arriba con el botón Descargar", "9.9" in pg.inner_text("#bannerAct") and pg.locator("#bannerAct button:has-text('Descargar')").count() == 1)
    with pg.expect_download() as d:
        pg.click("#bannerAct button:has-text('Descargar')")
    dl = d.value
    contenido = open(dl.path(), "rb").read()
    chequeo("baja el archivo nuevo con su nombre y comprobado", dl.suggested_filename == "OPEN-SOURCE-PARIZ-Portal-LoRa-Mesh.html" and hashlib.sha256(contenido).hexdigest() == estado["huella"])
    estado["huella"] = "0" * 64
    pg.evaluate("() => window.__act.ACT.buscar()")
    bajo = []
    pg.on("download", lambda x: bajo.append(x))
    pg.click("#bannerAct button:has-text('Descargar')"); pg.wait_for_timeout(1500)
    chequeo("si la huella no coincide no baja nada y avisa", not bajo and "huella" in pg.inner_text("body"))
    pg.evaluate("() => window.__ui.setView('settings', 'portal.act')"); pg.wait_for_timeout(400)
    t = pg.inner_text("#main")
    chequeo("Ajustes → Actualizaciones muestra la versión, Buscar ahora y el interruptor", "Actualizaciones" in t and "Buscar ahora" in t and ver in t and pg.locator("#main .sw input").count() == 1)
    pg.locator("#main .sw").click(); pg.wait_for_timeout(200)
    chequeo("el interruptor queda guardado", pg.evaluate("() => JSON.parse(localStorage.getItem('meshportal:act')).auto") is False)
    chequeo("sin errores de JavaScript", not errs, errs[:3])
    b.close()
sys.exit(final())
