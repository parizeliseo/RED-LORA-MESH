#!/usr/bin/env node
/* Arma publicado/actualizacion.json: el aviso que consultan el portal y las aplicaciones para
   saber si hay algo más nuevo. Lo leen desde
   https://raw.githubusercontent.com/parizeliseo/RED-LORA-MESH/main/publicado/actualizacion.json
   Por cada parte dice la versión, el archivo, su tamaño y su huella SHA-256: la aplicación
   descarga el archivo y lo descarta si la huella no coincide.

   Uso:  node herramientas/actualizacion.mjs              escribe el archivo
         node herramientas/actualizacion.mjs --comprobar  falla si el archivo no está al día
                                                          (lo usa GitHub en cada cambio)          */
import { readFileSync, writeFileSync, readdirSync, existsSync } from "fs";
import { createHash } from "crypto";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const PUB = join(RAIZ, "publicado");
const leer = (p) => readFileSync(join(RAIZ, p), "utf8");
const huella = (f) => { const b = readFileSync(f); return { bytes: b.length, sha256: createHash("sha256").update(b).digest("hex") }; };
const num = (v) => String(v).split(".").map((x) => parseInt(x, 10) || 0);
const mayor = (a, b) => { const x = num(a), y = num(b); for (let i = 0; i < Math.max(x.length, y.length); i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };

/* Versiones mínimas de las aplicaciones que pueden usar este portal. Hay que subirlas cuando el
   portal empiece a usar algo nuevo de la aplicación (una función de AndroidBridge o del
   programa de Windows que las versiones anteriores no tienen). 1.15 es la primera que se
   actualiza sola. */
const MINIMOS = { android: "1.15", windows: "1.15.0", linux: "1.19.0" };

const portalVer = /PORTAL_VER = "([^"]+)"/.exec(leer("portal/src/app.js"))[1];
const portalArchivo = join(PUB, "OPEN-SOURCE-PARIZ-Portal-LoRa-Mesh.html");
const meta = /<meta name="portal-version" content="([^"]+)">/.exec(readFileSync(portalArchivo, "utf8").slice(0, 4000));
if (!meta || meta[1] !== portalVer) { console.error("publicado/OPEN-SOURCE-PARIZ-Portal-LoRa-Mesh.html no es la versión " + portalVer + " (tiene " + (meta ? meta[1] : "otra sin etiqueta de versión") + "): copiá portal/dist/portal-meshtastic.html"); process.exit(1); }

/* la APK publicada de versión más alta (el nombre lleva la versión) */
let apk = null;
for (const f of readdirSync(PUB)) { const m = /^OPEN-SOURCE-PARIZ-App-Android-([\d.]+)\.apk$/.exec(f); if (m && (!apk || mayor(m[1], apk.version))) apk = { version: m[1], archivo: f }; }

/* fecha y novedades: las del primer apartado del CHANGELOG */
const cl = leer("CHANGELOG.md"), sec = /^## ([\d.]+) — (.+)$/m.exec(cl);
const cuerpo = cl.slice(sec.index + sec[0].length).split(/^## /m)[0];
const notas = [...cuerpo.matchAll(/^### (.+)$/gm)].map((m) => m[1].trim()).slice(0, 8);

const winVer = JSON.parse(leer("windows/package.json")).version;
const datos = {
  formato: 1,
  proyecto: "OPEN SOURCE PARIZ",
  version: sec[1],
  fecha: sec[2],
  notas,
  portal: { version: portalVer, archivo: "OPEN-SOURCE-PARIZ-Portal-LoRa-Mesh.html", ...huella(portalArchivo) },
  android: apk ? { version: apk.version, archivo: apk.archivo, ...huella(join(PUB, apk.archivo)) } : null,
  /* El instalador de Windows pesa unos 90 MB: no va en el repositorio. Si hay una versión publicada
     (Releases) con el instalador, el programa la toma de ahí; si no, avisa y lleva a la página. */
  windows: { version: winVer, pagina: "https://github.com/parizeliseo/RED-LORA-MESH#descargar-y-usar" },
  /* Linux: es el mismo programa que el de Windows (misma versión). El AppImage y el .deb pesan
     unos 100 MB y tampoco van en el repositorio: el AppImage se actualiza solo desde Releases. */
  linux: { version: winVer, pagina: "https://github.com/parizeliseo/RED-LORA-MESH#descargar-y-usar" },
  minimos: MINIMOS,
};
const txt = JSON.stringify(datos, null, 2) + "\n";
const destino = join(PUB, "actualizacion.json");
if (process.argv.includes("--comprobar")) {
  const ahora = existsSync(destino) ? readFileSync(destino, "utf8") : "";
  if (ahora !== txt) { console.error("publicado/actualizacion.json no está al día. Corré: node herramientas/actualizacion.mjs"); process.exit(1); }
  console.log("actualizacion.json al día: portal " + portalVer + (apk ? ", Android " + apk.version : "") + ", Windows y Linux " + winVer);
} else { writeFileSync(destino, txt); console.log("Escrito publicado/actualizacion.json (portal " + portalVer + ")"); }
