"use strict";
/*
 * Actualizaciones automáticas desde el repositorio del proyecto.
 *
 * Cada 6 horas (y 30 segundos después de abrir) el programa lee publicado/actualizacion.json del
 * repositorio. Ahí dice qué versión del portal, de la app de Android y del programa de Windows
 * están publicadas, con el tamaño y la huella SHA-256 de cada archivo.
 *
 *  · Portal: es casi todo el programa (pantallas, conexión con el nodo, mapa, mensajes). Si hay uno
 *    más nuevo, se descarga solo, se comprueba la huella y queda guardado en la carpeta de datos.
 *    Se usa la próxima vez que se abre el programa, o enseguida si se toca «Reiniciar ahora».
 *    Si el portal nuevo no arranca bien en 30 segundos, se vuelve al que trae el programa y esa
 *    versión no se vuelve a intentar.
 *  · Programa (ventana, bandeja, puente MQTT): si en la página de versiones publicadas del
 *    repositorio hay uno más nuevo con su huella, se descarga, se comprueba y se instala al tocar
 *    «Instalar» (el programa se cierra y vuelve a abrir). En Windows es el instalador .exe, que
 *    corre en silencio; en Linux, el AppImage nuevo reemplaza al que está en uso. Si no hay
 *    archivo publicado (o en Linux se instaló el paquete .deb, que necesita permiso de
 *    administrador), avisa y ofrece abrir la página para descargarlo.
 *
 * Solo se descarga de las direcciones del repositorio (siempre por HTTPS) y nunca se usa un archivo
 * cuya huella no coincida con la del aviso. Se puede apagar en Ajustes → Actualizaciones.
 */
const { net } = require("electron");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { spawn } = require("child_process");

const REPO = "parizeliseo/RED-LORA-MESH";
const BASE = "https://raw.githubusercontent.com/" + REPO + "/main/publicado/";
const API_VERSION = "https://api.github.com/repos/" + REPO + "/releases/latest";
const CADA = 6 * 3600 * 1000, PRIMERA = 30 * 1000, ESPERA_LISTO = 30 * 1000;

const num = (v) => String(v || "0").replace(/^v/i, "").split(".").map((x) => parseInt(x, 10) || 0);
function mayor(a, b) { const x = num(a), y = num(b); for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; }
const sha256 = (b) => crypto.createHash("sha256").update(b).digest("hex");
function versionDe(texto) { const m = /<meta name="portal-version" content="([^"]+)">/.exec(String(texto).slice(0, 4000)); return m ? m[1] : null; }
function versionDeArchivo(ruta) { try { const fd = fs.openSync(ruta, "r"), b = Buffer.alloc(4000); fs.readSync(fd, b, 0, 4000, 0); fs.closeSync(fd); return versionDe(b.toString("utf8")); } catch (e) { return null; } }

async function bajar(url, maximo, ms) {
  if (!/^https:\/\//.test(url) && !/^http:\/\/127\.0\.0\.1[:/]/.test(url)) throw new Error("dirección sin HTTPS"); /* 127.0.0.1: solo las pruebas */
  const r = await net.fetch(url, { signal: AbortSignal.timeout(ms), headers: { "user-agent": "OPEN-SOURCE-PARIZ", "cache-control": "no-cache" } });
  if (!r.ok) throw new Error("HTTP " + r.status);
  const largo = +r.headers.get("content-length") || 0;
  if (largo > maximo) throw new Error("archivo demasiado grande");
  const b = Buffer.from(await r.arrayBuffer());
  if (b.length > maximo) throw new Error("archivo demasiado grande");
  return b;
}

/**
 * @param o.carpeta      carpeta de datos del programa
 * @param o.versionApp   versión de este programa (1.15.0)
 * @param o.portalIncluido  ruta del portal que trae el programa
 * @param o.pref / o.guardarPref  preferencias del programa
 * @param o.log, o.avisar(estado)  registro y aviso al portal
 * @param o.urlAviso     (solo pruebas) otra dirección para el aviso
 */
function crearActualizador(o) {
  const linux = (o.plataforma || process.platform) === "linux";
  const appImage = o.appImage === undefined ? process.env.APPIMAGE || "" : o.appImage; /* ruta del AppImage en uso (solo Linux) */
  const arqAppImage = process.arch === "arm64" ? "arm64" : "x86_64"; /* como los nombra el armado: …-Linux-1.19.0-x86_64.AppImage */
  const dir = path.join(o.carpeta, "actualizacion");
  const urlAviso = o.urlAviso || BASE + "actualizacion.json";
  const baseArchivos = urlAviso.slice(0, urlAviso.lastIndexOf("/") + 1);
  const urlVersion = o.urlVersion === undefined ? API_VERSION : o.urlVersion;
  const incluidoVer = versionDeArchivo(o.portalIncluido) || "0";
  const estado = { auto: o.pref().actualizarAuto !== false, buscando: false, ultima: 0, error: "", portal: { incluido: incluidoVer, activo: incluidoVer, nuevo: null, listo: false }, programa: { version: o.versionApp, nuevo: null, pagina: "", instalador: null, descargado: false } };
  let timer = null, tListo = null, cargado = null, cargadoArchivo = "", instActual = null;
  const avisar = () => { try { o.avisar(JSON.parse(JSON.stringify(estado))); } catch (e) { /* ventana cerrada */ } };

  /* qué portal abrir: el descargado si es válido, más nuevo que el incluido y no falló antes */
  function portalAUsar() {
    const p = o.pref(), a = p.portalAct;
    if (a && a.archivo && a.version && mayor(a.version, incluidoVer) && a.version !== p.portalMalo) {
      const ruta = path.join(dir, path.basename(a.archivo));
      try { const b = fs.readFileSync(ruta); if (sha256(b) === a.sha256 && versionDe(b.toString("utf8", 0, 4000)) === a.version) { estado.portal.activo = a.version; cargado = a.version; cargadoArchivo = path.basename(ruta); return ruta; } } catch (e) { /* no está */ }
      o.log("actualización: el portal guardado " + a.version + " no está o cambió; se usa el incluido");
    }
    estado.portal.activo = incluidoVer; cargado = null; cargadoArchivo = "";
    return o.portalIncluido;
  }
  /* se llama al cargar el portal: si es uno descargado y no avisa que arrancó, se vuelve atrás */
  function vigilarArranque(volverAlIncluido) {
    clearTimeout(tListo);
    if (!cargado) return;
    const ver = cargado;
    tListo = setTimeout(() => {
      o.log("actualización: el portal " + ver + " no arrancó en " + ESPERA_LISTO / 1000 + " s; se vuelve al incluido " + incluidoVer);
      const p = o.pref(); p.portalMalo = ver; delete p.portalAct; o.guardarPref();
      cargado = null; cargadoArchivo = ""; estado.portal.activo = incluidoVer;
      estado.portal.listo = false; estado.portal.nuevo = null; estado.error = "El portal " + ver + " no arrancó bien: se volvió al " + incluidoVer + ".";
      volverAlIncluido();
    }, ESPERA_LISTO);
  }
  function portalListo() { clearTimeout(tListo); if (cargado) o.log("actualización: portal " + cargado + " funcionando"); }

  async function buscar() {
    if (estado.buscando) return estado;
    estado.buscando = true; estado.error = ""; avisar();
    try {
      const m = JSON.parse((await bajar(urlAviso + "?t=" + Date.now(), 256 * 1024, 20000)).toString("utf8"));
      if (m.formato !== 1 || !m.portal) throw new Error("aviso con un formato que este programa no conoce");
      estado.ultima = Date.now();
      const minimo = (m.minimos && (linux ? m.minimos.linux || m.minimos.windows : m.minimos.windows)) || "0";
      /* portal */
      const p = m.portal, pref = o.pref();
      if (mayor(p.version, estado.portal.activo) && p.version !== pref.portalMalo) {
        if (mayor(minimo, o.versionApp)) { estado.portal.nuevo = p.version; estado.portal.requiere = minimo; }
        else if (pref.portalAct && pref.portalAct.version === p.version && fs.existsSync(path.join(dir, path.basename(pref.portalAct.archivo)))) { estado.portal.nuevo = p.version; estado.portal.listo = true; }
        else {
          if (!/^[\w.-]+\.html$/.test(p.archivo || "") || !/^[0-9a-f]{64}$/.test(p.sha256 || "")) throw new Error("aviso del portal incompleto");
          const b = await bajar(baseArchivos + p.archivo + "?v=" + encodeURIComponent(p.version), 32 * 1024 * 1024, 120000);
          if (b.length !== p.bytes || sha256(b) !== p.sha256) throw new Error("el portal descargado no coincide con su huella: se descartó");
          if (versionDe(b.toString("utf8", 0, 4000)) !== p.version) throw new Error("el portal descargado no dice ser la versión " + p.version);
          fs.mkdirSync(dir, { recursive: true });
          const nombre = "portal-" + p.version.replace(/[^\d.]/g, "") + ".html", tmp = path.join(dir, nombre + ".parcial");
          fs.writeFileSync(tmp, b); fs.renameSync(tmp, path.join(dir, nombre));
          for (const f of fs.readdirSync(dir)) if (/^portal-[\d.]+\.html$/.test(f) && f !== nombre && f !== cargadoArchivo) try { fs.unlinkSync(path.join(dir, f)); } catch (e) { /* en uso */ }
          pref.portalAct = { version: p.version, archivo: nombre, sha256: p.sha256 }; o.guardarPref();
          estado.portal.nuevo = p.version; estado.portal.listo = true;
          o.log("actualización: portal " + p.version + " descargado y comprobado");
        }
      }
      /* programa de escritorio (Windows o Linux: es el mismo, con la misma versión) */
      const w = (linux ? m.linux || m.windows : m.windows) || {};
      if (mayor(w.version, o.versionApp)) {
        estado.programa.nuevo = w.version; estado.programa.pagina = w.pagina || "https://github.com/" + REPO;
        let inst = !linux && w.instalador && w.instalador.url ? w.instalador : null;
        if (!inst && urlVersion) inst = await buscarInstalador(urlVersion, w.version).catch(() => null);
        instActual = inst && /^[0-9a-f]{64}$/.test(inst.sha256 || "") ? inst : null;
        estado.programa.instalador = instActual ? { version: instActual.version || w.version, bytes: instActual.bytes } : null;
        if (instActual && estado.auto) await bajarInstalador(instActual);
      } else { estado.programa.nuevo = null; estado.programa.instalador = null; }
    } catch (e) {
      estado.error = String(e && e.message || e);
      o.log("actualización: " + estado.error);
    } finally { estado.buscando = false; avisar(); }
    return estado;
  }
  /* el instalador, si está en la página de versiones publicadas del repositorio con su huella */
  async function buscarInstalador(url, minima) {
    const r = JSON.parse((await bajar(url, 512 * 1024, 20000)).toString("utf8"));
    const ver = String(r.tag_name || "").replace(/^v/i, "");
    if (!ver || mayor(minima, ver)) return null;
    if (linux && !appImage) return null; /* instalado con el .deb: se actualiza descargando el paquete nuevo */
    const busca = linux ? new RegExp("-Linux-[\\d.]+-" + arqAppImage + "\\.AppImage$", "i") : /-instalador\.exe$/i;
    const a = (r.assets || []).find((x) => busca.test(x.name));
    const dig = a && /^sha256:([0-9a-f]{64})$/.exec(a.digest || "");
    if (!a || !dig) return null; /* sin huella publicada no se instala nada */
    const local = /^http:\/\/127\.0\.0\.1[:/]/; /* solo las pruebas, con su repositorio de mentira en esta PC */
    if (!/^https:\/\/github\.com\/parizeliseo\/RED-LORA-MESH\/releases\/download\//i.test(a.browser_download_url) && !(local.test(url) && local.test(a.browser_download_url))) return null;
    return { version: ver, url: a.browser_download_url, sha256: dig[1], bytes: a.size };
  }
  let rutaInstalador = null;
  async function bajarInstalador(inst) {
    const nombre = "instalador-" + String(inst.version).replace(/[^\d.]/g, "") + (linux ? ".AppImage" : ".exe"), ruta = path.join(dir, nombre);
    try { if (sha256(fs.readFileSync(ruta)) === inst.sha256) { rutaInstalador = ruta; estado.programa.descargado = true; return; } } catch (e) { /* no está */ }
    const b = await bajar(inst.url, 400 * 1024 * 1024, 15 * 60000);
    if ((inst.bytes && b.length !== inst.bytes) || sha256(b) !== inst.sha256) throw new Error("el instalador descargado no coincide con su huella: se descartó");
    fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(ruta + ".parcial", b); fs.renameSync(ruta + ".parcial", ruta);
    rutaInstalador = ruta; estado.programa.descargado = true;
    o.log("actualización: instalador " + inst.version + " descargado y comprobado");
  }
  /* instala en silencio sobre la versión actual y vuelve a abrir el programa */
  async function instalarPrograma(salir) {
    if (!rutaInstalador && instActual) await bajarInstalador(instActual);
    if (!rutaInstalador) return false;
    o.log("actualización: se instala " + rutaInstalador);
    if (linux) {
      /* el AppImage nuevo ocupa el lugar del que está en uso (se escribe al lado y se renombra) */
      if (!appImage) return false;
      const tmp = appImage + ".nuevo";
      try { fs.copyFileSync(rutaInstalador, tmp); fs.chmodSync(tmp, 0o755); fs.renameSync(tmp, appImage); }
      catch (e) { try { fs.unlinkSync(tmp); } catch (e2) { /* no quedó */ } o.log("actualización: no se pudo reemplazar el AppImage: " + e.message); estado.error = "No se pudo reemplazar " + path.basename(appImage) + " (" + e.code + "): descargá el nuevo desde la página."; avisar(); return false; }
      spawn(appImage, [], { detached: true, stdio: "ignore" }).unref();
      setTimeout(salir, 500);
      return true;
    }
    spawn(rutaInstalador, ["/S", "--force-run"], { detached: true, stdio: "ignore" }).unref();
    setTimeout(salir, 500);
    return true;
  }
  function programar() {
    clearTimeout(timer);
    if (!estado.auto) return;
    timer = setTimeout(async function vuelta() { await buscar(); timer = setTimeout(vuelta, CADA); }, PRIMERA);
  }
  function auto(on) { estado.auto = !!on; const p = o.pref(); p.actualizarAuto = !!on; o.guardarPref(); programar(); avisar(); return estado; }

  programar();
  return { estado: () => estado, buscar, portalAUsar, vigilarArranque, portalListo, instalarPrograma, auto, detener: () => { clearTimeout(timer); clearTimeout(tListo); } };
}

module.exports = { crearActualizador, mayor, versionDe };
