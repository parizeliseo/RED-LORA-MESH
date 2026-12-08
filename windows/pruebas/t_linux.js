/* Lo propio de Linux en el programa de escritorio, sin ventana:
   · la actualización del programa cuando se usa el AppImage: busca en la página de versiones el
     AppImage de esta arquitectura, lo baja, comprueba la huella, reemplaza al que está en uso y lo
     vuelve a abrir;
   · que descarte un AppImage con otra huella;
   · que con el paquete .deb (sin AppImage) solo avise y ofrezca la página.
   Uso: npx electron pruebas/t_linux.js   (en Linux; con xvfb-run si no hay pantalla) */
const { app } = require("electron");
const path = require("path"), fs = require("fs"), os = require("os"), http = require("http"), crypto = require("crypto");
const { crearActualizador } = require("../src/actualizar");

let fallas = 0;
const chequeo = (n, c, d) => { if (!c) fallas++; console.log((c ? "✓ " : "✗ ") + n + (d !== undefined ? " · " + (typeof d === "string" ? d : JSON.stringify(d)) : "")); };
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");
const arq = process.arch === "arm64" ? "arm64" : "x86_64";

app.whenReady().then(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pariz-linux-"));
  const marca = path.join(dir, "se-abrio.txt");
  /* el AppImage "nuevo" es un script que deja una marca al abrirse */
  const nuevo = Buffer.from("#!/bin/sh\necho abierto > '" + marca + "'\n");
  let huella = sha(nuevo);
  const srv = http.createServer((req, res) => {
    const u = req.url.split("?")[0], base = "http://127.0.0.1:" + srv.address().port;
    if (u === "/actualizacion.json") return res.end(JSON.stringify({ formato: 1, version: "1.18", portal: { version: "0.0", archivo: "x.html", bytes: 1, sha256: "0".repeat(64) }, linux: { version: "9.0.0", pagina: "https://example.invalid/pagina" }, minimos: { linux: "1.0.0" } }));
    if (u === "/version") return res.end(JSON.stringify({ tag_name: "v9.0.0", assets: [
      { name: "OPEN-SOURCE-PARIZ-Windows-9.0.0-instalador.exe", browser_download_url: base + "/otro", digest: "sha256:" + "1".repeat(64), size: 3 },
      { name: "OPEN-SOURCE-PARIZ-Linux-9.0.0-" + (arq === "arm64" ? "x86_64" : "arm64") + ".AppImage", browser_download_url: base + "/otro", digest: "sha256:" + "2".repeat(64), size: 3 },
      { name: "OPEN-SOURCE-PARIZ-Linux-9.0.0-" + arq + ".AppImage", browser_download_url: base + "/nuevo.AppImage", digest: "sha256:" + huella, size: nuevo.length }] }));
    if (u === "/nuevo.AppImage") return res.end(nuevo);
    res.statusCode = 404; res.end();
  });
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const base = "http://127.0.0.1:" + srv.address().port;
  const pref = { actualizarAuto: true };
  const crear = (appImage, carpeta) => crearActualizador({ carpeta, versionApp: "1.18.0", portalIncluido: path.join(__dirname, "..", "app", "index.html"),
    pref: () => pref, guardarPref: () => {}, log: () => {}, avisar: () => {}, urlAviso: base + "/actualizacion.json", urlVersion: base + "/version", plataforma: "linux", appImage });

  /* 1) AppImage: baja el de esta arquitectura, lo comprueba, lo reemplaza y lo abre */
  const enUso = path.join(dir, "OPEN-SOURCE-PARIZ.AppImage");
  fs.writeFileSync(enUso, "viejo", { mode: 0o755 });
  let a = crear(enUso, path.join(dir, "datos1"));
  let e = await a.buscar();
  chequeo("ve el programa nuevo 9.0.0 con su AppImage", e.programa.nuevo === "9.0.0" && e.programa.instalador && e.programa.descargado, e.programa);
  let salio = false;
  const ok = await a.instalarPrograma(() => { salio = true; });
  await new Promise((r) => setTimeout(r, 1500));
  chequeo("reemplaza el AppImage en uso por el nuevo", ok && fs.readFileSync(enUso).equals(nuevo) && (fs.statSync(enUso).mode & 0o111) !== 0);
  chequeo("abre el nuevo y cierra el viejo", salio && fs.existsSync(marca));
  a.detener();

  /* 2) huella distinta: se descarta y el AppImage en uso no se toca */
  fs.writeFileSync(enUso, "viejo", { mode: 0o755 });
  huella = "3".repeat(64);
  a = crear(enUso, path.join(dir, "datos2"));
  e = await a.buscar();
  chequeo("descarta un AppImage con otra huella", !e.programa.descargado && /huella/.test(e.error), e.error);
  chequeo("el AppImage en uso queda como estaba", fs.readFileSync(enUso, "utf8") === "viejo");
  a.detener();

  /* 3) instalado con el .deb: no hay AppImage que reemplazar, solo avisa */
  a = crear("", path.join(dir, "datos3"));
  e = await a.buscar();
  chequeo("con el .deb avisa y ofrece la página", e.programa.nuevo === "9.0.0" && !e.programa.instalador && /example\.invalid/.test(e.programa.pagina), e.programa);
  a.detener();

  srv.close();
  console.log(fallas ? "\n" + fallas + " FALLAS" : "\nTODO BIEN");
  app.exit(fallas ? 1 : 0);
});
