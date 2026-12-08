#!/usr/bin/env python3
"""Potencia y antena: la potencia que usa el nodo, la máxima de su placa y el límite de la región
(en el panel lateral, en LoRa y en su pantalla), y la calculadora de potencia radiada.
Uso: python pruebas/t_antena.py"""
import sys
from playwright.sync_api import sync_playwright
from comun import PORTAL, chequeo, final, sin_red

CAMBIAR = """([hw, tx, reg]) => { const S = window.__mesh, me = S.nodes.get(S.me);
  me.user.hwModel = hw; S.cfg.lora = { ...S.cfg.lora, txPower: tx, region: reg }; window.__ui.renderMain(); }"""
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    pg = b.new_page(viewport={"width": 1440, "height": 900}); pg.on("pageerror", lambda e: errs.append(str(e)[:200])); sin_red(pg)
    pg.goto(PORTAL); pg.wait_for_timeout(800); pg.evaluate("window.__ui.startDemo()"); pg.wait_for_timeout(1500)
    fila = pg.inner_text(".potfila")
    chequeo("el panel lateral muestra la potencia usada y la máxima de la placa (Heltec V3: 22 de 22 dBm)", "22 dBm" in fila and "de 22 dBm" in fila, fila)
    pg.click(".potfila"); pg.wait_for_timeout(400)
    t = pg.inner_text("#main")
    chequeo("la fila lleva a «Potencia y antena»", "Potencia y antena" in t and "Usada ahora" in t)
    chequeo("muestra usada, máximo de la placa y límite de la región ANZ", "22 dBm (158 mW)" in t and "Límite de la región ANZ" in t and "30 dBm (1,0 W)" in t, t[:300])
    chequeo("recomienda antena para la banda: λ/4 de 7,7 cm y λ/2 de 15,5 cm a 921,5 MHz", "7,7 cm" in t and "15,5 cm" in t and "921,5 MHz" in t)
    chequeo("da las pautas de acoplamiento (50 Ω, ROE 1,5:1, conector IPEX de la placa)", "50 Ω" in t and "1,5:1" in t and "Conector de esta placa: IPEX" in t)
    # calculadora: 22 dBm, LMR-400 de 10 m, 2 conectores, antena de 6 dBi
    pg.fill(".picalc input[aria-label^='Ganancia']", "6"); pg.select_option(".picalc select", "5"); pg.fill(".picalc input[aria-label^='Largo']", "10"); pg.wait_for_timeout(200)
    r = pg.inner_text(".piresult")
    chequeo("la calculadora descuenta cable y conectores y suma la antena (PIRE 26,3 dBm)", "−1,7 dB" in r and "26,3 dBm" in r, r)
    pg.fill(".picalc input[aria-label^='Largo']", "40"); pg.select_option(".picalc select", "0"); pg.wait_for_timeout(200)
    chequeo("avisa si el cable pierde demasiado", "El cable se come" in pg.inner_text(".piresult"))
    # una placa de 1 W pidiendo 27 dBm en ANZ
    pg.evaluate(CAMBIAR, [117, 27, 6]); pg.evaluate("window.__ui.setView('antena')"); pg.wait_for_timeout(300)
    t = pg.inner_text("#main")
    chequeo("RAK3401 (1 W) con 27 dBm configurados: usa 27 de 30 dBm", "27 dBm (501 mW)" in t and "30 dBm (1,0 W)" in t and "nunca transmitir sin antena" in t)
    # Heltec V3 pidiendo 30 dBm en EU_868: lo limita la placa
    pg.evaluate(CAMBIAR, [43, 30, 3]); pg.evaluate("window.__ui.setView('antena')"); pg.wait_for_timeout(300)
    t = pg.inner_text("#main")
    chequeo("con 30 dBm pedidos en una placa de 22 dBm avisa que se limita", "se limita a 22 dBm" in t and "Límite de la región EU_868" in t and "27 dBm" in t)
    # placa sin dato
    pg.evaluate(CAMBIAR, [255, 0, 6]); pg.evaluate("window.__ui.setView('antena')"); pg.wait_for_timeout(300)
    chequeo("una placa sin dato se marca como aproximada", "(aprox.)" in pg.inner_text("#main"))
    pg.evaluate("window.__ui.setView('radio', 'radio.lora')"); pg.wait_for_timeout(400)
    chequeo("en Radio → LoRa también se ve la potencia y la máxima", "su placa da hasta" in pg.inner_text("#main"))
    pg.close()
    pg = b.new_page(viewport={"width": 390, "height": 844}); pg.on("pageerror", lambda e: errs.append(str(e)[:200])); sin_red(pg)
    pg.goto(PORTAL); pg.wait_for_timeout(800); pg.evaluate("window.__ui.setView('antena')"); pg.wait_for_timeout(400)
    chequeo("sin nodo también abre (guía para 915 MHz) y entra en el celular", "Conectá el nodo" in pg.inner_text("#main") and pg.evaluate("document.documentElement.scrollWidth") <= 390)
    chequeo("sin errores de JavaScript", not errs, errs[:3])
    b.close()
sys.exit(final())
