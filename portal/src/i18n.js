/* ───────────────────────── idiomas ─────────────────────────
   El portal está escrito en español (Argentina), que es su idioma principal. Para los demás
   idiomas, cada texto que aparece en pantalla se busca en el diccionario de ese idioma
   (i18n/claves.json tiene los textos en español; i18n/<idioma>.json, sus traducciones por
   número). Lo que todavía no está traducido se muestra en inglés (de Estados Unidos) y, si tampoco, en español.
   Los textos que escribe la gente (mensajes, nombres de nodos) llevan translate="no" y no se tocan. */
import CLAVES from "./i18n/claves.json";
import EN from "./i18n/en-US.json";
import ZH from "./i18n/zh-CN.json";
import HI from "./i18n/hi.json";
import FR from "./i18n/fr.json";
import AR from "./i18n/ar.json";
import PT from "./i18n/pt-BR.json";

export const IDIOMAS = [
  ["es-AR", "Español (Argentina)"], ["en-US", "English (US)"], ["zh-CN", "中文（普通话）"], ["hi", "हिन्दी"],
  ["fr", "Français"], ["ar", "العربية"], ["pt-BR", "Português (Brasil)"],
];
const DATOS = { "en-US": EN, "zh-CN": ZH, hi: HI, fr: FR, ar: AR, "pt-BR": PT };
const RTL = new Set(["ar"]);
const CLAVE_LS = "meshportal:idioma";

let idioma = "es-AR", dic = null, pats = [], porIni = new Map(), porFin = new Map(), libres = [], cache = new Map();
export const idiomaActual = () => idioma;
export const esRTL = () => RTL.has(idioma);
/* el formato de fechas y números sigue al idioma elegido */
export const locale = () => idioma;

function armar(datos, fallback) {
  const m = new Map(), p = [];
  const poner = (d) => { for (const k in d) { const es = CLAVES[+k]; if (es === undefined || !d[k]) continue; if (/\{\d+\}/.test(es)) p.push([es, d[k]]); else if (!m.has(es)) m.set(es, d[k]); } };
  poner(datos); if (fallback) poner(fallback);
  return { m, p };
}
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function compilar(lista) {
  pats = []; porIni = new Map(); porFin = new Map(); libres = [];
  const vistos = new Set();
  for (const [es, tr] of lista) {
    if (vistos.has(es)) continue; vistos.add(es);
    const partes = es.split(/(\{\d+\})/), re = new RegExp("^" + partes.map((x) => (/^\{\d+\}$/.test(x) ? "([\\s\\S]+?)" : escRe(x))).join("") + "$");
    const nums = partes.filter((x) => /^\{\d+\}$/.test(x)).map((x) => +x.slice(1, -1));
    const o = { re, nums, tr };
    pats.push(o);
    const ini = partes[0], fin = partes[partes.length - 1];
    if (ini.length >= 3) { const k = ini.slice(0, 3); if (!porIni.has(k)) porIni.set(k, []); porIni.get(k).push(o); }
    else if (fin.length >= 3) { const k = fin.slice(-3); if (!porFin.has(k)) porFin.set(k, []); porFin.get(k).push(o); }
    else libres.push(o);
  }
}
/* Traduce un texto en español al idioma elegido; si no lo conoce, lo devuelve tal cual. */
export function tr(s) {
  if (!dic || typeof s !== "string") return s;
  const t = s.trim(); if (!t || !/[A-Za-zÁÉÍÓÚáéíóúñÑ]/.test(t)) return s;
  let r = cache.get(t);
  if (r === undefined) {
    r = dic.get(t);
    if (r === undefined) {
      r = null;
      /* símbolos adelante («⚠ », «● ») y números, dos puntos o puntos suspensivos atrás: se traduce el medio */
      const x = /^([^A-Za-zÁÉÍÓÚáéíóúñÑ¿¡]*)([\s\S]*?)([\s:·]*(?:\(\d[\d.,]*\)|\d[\d.,]*\s*%?|…|\.)?[\s:▲▼↑↓]*)$/.exec(t);
      if (x && (x[1] || x[3]) && x[2]) { const m2 = dic.get(x[2]) || dic.get(x[2] + ":") || dic.get(x[2] + "…"); if (m2) r = x[1] + m2.replace(/[:…]$/, "") + x[3]; }
    }
    if (r === null) {
      const cand = [...(porIni.get(t.slice(0, 3)) || []), ...(porFin.get(t.slice(-3)) || []), ...libres];
      for (const o of cand) {
        const m = o.re.exec(t); if (!m) continue;
        r = o.tr.replace(/\{(\d+)\}/g, (_, i) => { const v = m[o.nums.indexOf(+i) + 1]; return v === undefined ? "" : tr(v); });
        break;
      }
    }
    if (r === null && /( · |: )/.test(t)) { /* «MQTT: apagado», «12:55 · enviado ✓»: se traduce cada parte */
      let alguna = false;
      const partes = t.split(/( · |: )/).map((p, i) => { if (i % 2) return p; const q = tr(p); if (q !== p) alguna = true; return q; });
      if (alguna) r = partes.join("");
    }
    if (r === null && /[.!?] \S/.test(t)) { /* «Iniciar puente. Abre el programa…»: se traduce cada oración */
      let alguna = false;
      const partes = t.split(/(?<=[.!?]) (?=\S)/).map((p) => { const q = tr(p); if (q !== p) alguna = true; return q; });
      if (alguna) r = partes.join(" ");
    }
    if (cache.size > 8000) cache.clear();
    cache.set(t, r);
  }
  if (r == null) return s;
  const a = s.match(/^\s*/)[0], b = s.match(/\s*$/)[0];
  return a + r + b;
}

/* ── la página: cada texto nuevo que aparece se traduce; el original queda guardado ── */
const ATRS = ["placeholder", "title", "aria-label", "alt"];
const SALTAR = new Set(["SCRIPT", "STYLE", "TEXTAREA", "CODE", "PRE"]);
const ORIG = new WeakMap(), PUESTO = new WeakMap();
const noTocar = (el) => !el || SALTAR.has(el.nodeName) || (el.closest && el.closest("[translate=no]"));
function textoNodo(n) {
  const v = n.nodeValue;
  if (PUESTO.get(n) === v) return; /* es lo que pusimos nosotros */
  if (noTocar(n.parentElement)) return;
  ORIG.set(n, v);
  const t = tr(v);
  if (t !== v) { PUESTO.set(n, t); n.nodeValue = t; } else PUESTO.delete(n);
}
function atributos(el) {
  if (noTocar(el)) return;
  let o = ORIG.get(el); if (!o) { o = {}; ORIG.set(el, o); }
  for (const a of ATRS) {
    if (!el.hasAttribute(a)) continue;
    const v = el.getAttribute(a), pv = o["p:" + a];
    if (pv === v) continue;
    o[a] = v; const t = tr(v); o["p:" + a] = t;
    if (t !== v) el.setAttribute(a, t);
  }
  if (el.nodeName === "INPUT" && (el.type === "button" || el.type === "submit") && el.value) { const t = tr(el.value); if (t !== el.value) el.value = t; }
}
function recorrer(raiz) {
  if (raiz.nodeType === 3) return textoNodo(raiz);
  if (raiz.nodeType !== 1 || noTocar(raiz)) return;
  atributos(raiz);
  const w = document.createTreeWalker(raiz, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.nodeType === 1 && noTocar(n) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
  let n; while ((n = w.nextNode())) { if (n.nodeType === 3) textoNodo(n); else atributos(n); }
}
let obs = null;
function observar() {
  if (obs || !document.body) return;
  obs = new MutationObserver((lista) => {
    if (!dic) return;
    for (const m of lista) {
      if (m.type === "childList") for (const n of m.addedNodes) recorrer(n);
      else if (m.type === "characterData") textoNodo(m.target);
      else if (m.type === "attributes") atributos(m.target);
    }
  });
  obs.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATRS });
}
/* volver todo al español guardado y traducir de nuevo (al cambiar de idioma) */
function retraducir() {
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  let n; while ((n = w.nextNode())) {
    if (n.nodeType === 3) { const o = ORIG.get(n); if (o !== undefined && PUESTO.get(n) === n.nodeValue) { n.nodeValue = o; PUESTO.delete(n); } }
    else { const o = ORIG.get(n); if (o) for (const a of ATRS) if (o[a] !== undefined && n.getAttribute(a) === o["p:" + a]) { n.setAttribute(a, o[a]); delete o["p:" + a]; } }
  }
  if (dic) recorrer(document.body);
}

export function ponerIdioma(id, guardar = true) {
  if (id === "en") id = "en-US"; /* hasta la 1.19.1 el inglés se guardaba como «en»: es el de Estados Unidos */
  if (!IDIOMAS.some(([k]) => k === id)) id = "es-AR";
  idioma = id; cache = new Map();
  if (id === "es-AR") { dic = null; pats = []; }
  else { const x = armar(DATOS[id] || {}, id === "en-US" ? null : EN); dic = x.m; compilar(x.p); }
  if (guardar) try { localStorage.setItem(CLAVE_LS, id); } catch (e) {}
  const h = document.documentElement; h.lang = id; h.dir = RTL.has(id) ? "rtl" : "ltr";
  if (document.body) { observar(); retraducir(); }
}
export function iniciarIdioma() {
  let id = "es-AR"; try { id = localStorage.getItem(CLAVE_LS) || "es-AR"; } catch (e) {}
  ponerIdioma(id, false);
  /* los cuadros del navegador (confirmar, avisar, preguntar) también */
  for (const f of ["confirm", "alert", "prompt"]) { const o = window[f]; if (typeof o === "function" && !o.__tr) { const w = function (m, ...r) { return o.call(window, tr(String(m ?? "")), ...r); }; w.__tr = true; window[f] = w; } }
}
/* cuánto está traducido cada idioma (para mostrarlo al elegir) */
export function avance(id) {
  if (id === "es-AR") return 100;
  const d = DATOS[id] || {}; let n = 0; for (const k in d) if (d[k]) n++;
  return Math.min(100, Math.round((100 * n) / CLAVES.length));
}
