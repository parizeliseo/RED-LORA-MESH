/* Actualizaciones automáticas del programa de Windows, con un servidor local en lugar del
   repositorio: descarga y comprobación del portal nuevo, «Reiniciar ahora», que se use al volver
   a abrir, que descarte un archivo con otra huella, que vuelva atrás si el portal nuevo no
   arranca, y el aviso de un programa nuevo sin instalador publicado.
   Uso: xvfb-run -a node pruebas/t_actualizar.js   (antes: PORTAL=../portal node build/portal.mjs) */
let pw; try { pw = require("playwright-core"); } catch (e) { pw = require("/opt/npm-tools/node_modules/playwright"); }
const path = require("path"), fs = require("fs"), os = require("os"), http = require("http"), crypto = require("crypto");

let fallas = 0;
const chequeo = (n, c, d) => { if (!c) fallas++; console.log((c ? "✓ " : "✗ ") + n + (d !== undefined ? " · " + (typeof d === "string" ? d : JSON.stringify(d)) : "")); };
const raiz = path.join(__dirname, "..");
const incluido = fs.readFileSync(path.join(raiz, "app", "index.html"), "utf8");
const verIncluida = /<meta name="portal-version" content="([^"]+)">/.exec(incluido)[1];
const conVersion = (v) => incluido.replace(/<meta name="portal-version" content="[^"]+">/, '<meta name="portal-version" content="' + v + '">');
const sha = (t) => crypto.createHash("sha256").update(t).digest("hex");

/* lo que "publica" el repositorio de mentira */
const pub = {};
let aviso = null;
function publicar(ver, html, opciones = {}) {
  pub["OPEN-SOURCE-PARIZ-Portal-LoRa-Mesh.html"] = html;
  aviso = { formato: 1, version: ver, portal: { version: ver, archivo: "OPEN-SOURCE-PARIZ-Portal-LoRa-Mesh.html", bytes: Buffer.byteLength(html), sha256: opciones.huellaMala ? "0".repeat(64) : sha(html) },
    windows: { version: opciones.programa || "1.15.0", pagina: "https://example.invalid/pagina" }, minimos: { windows: "1.15.0", android: "1.15" } };
}
const srv = http.createServer((req, res) => {
  const f = decodeURIComponent(req.url.split("?")[0].slice(1));
  if (f === "actualizacion.json") { res.writeHead(200, { "content-type": "application/json" }); return res.end(JSON.stringify(aviso)); }
  if (pub[f]) { res.writeHead(200); return res.end(pub[f]); }
  res.writeHead(404); res.end();
});

(async () => {
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const URL_AVISO = "http://127.0.0.1:" + srv.address().port + "/actualizacion.json";
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), "pariz-act-"));
  const env = { ...process.env, PARIZ_ACT_URL: URL_AVISO }; delete env.NODE_OPTIONS;
  const abrir = async () => {
    const app = await pw._electron.launch({ executablePath: require(path.join(raiz, "node_modules", "electron")), args: [raiz, "--no-sandbox", "--user-data-dir=" + datos], env, timeout: 60000 });
    const win = await app.firstWindow(); await win.waitForTimeout(2500); return { app, win };
  };
  const meta = (win) => win.evaluate(() => document.querySelector('meta[name="portal-version"]').content);
  const buscar = (win) => win.evaluate(() => window.__escritorio.actualizacion.buscar());

  /* 1) portal nuevo: se baja, se comprueba y se ofrece */
  publicar("9.9", conVersion("9.9"));
  let { app, win } = await abrir();
  chequeo("arranca con el portal que trae el programa (" + verIncluida + ")", (await meta(win)) === verIncluida);
  let e = await buscar(win);
  chequeo("encuentra el portal 9.9, lo descarga y lo comprueba", e.portal.nuevo === "9.9" && e.portal.listo && !e.error, e.portal);
  chequeo("lo guarda en la carpeta de datos", fs.existsSync(path.join(datos, "actualizacion", "portal-9.9.html")));
  await win.waitForTimeout(400);
  chequeo("el portal muestra el aviso arriba", /Portal 9\.9 descargado/.test(await win.locator("#bannerAct").innerText().catch(() => "")));
  await win.click("#bannerAct button:has-text('Reiniciar ahora')");
  await win.waitForTimeout(3000);
  chequeo("«Reiniciar ahora» abre el portal nuevo", (await meta(win)) === "9.9");
  await win.waitForTimeout(2000);
  await app.close();

  /* 2) al volver a abrir sigue con el nuevo */
  ({ app, win } = await abrir());
  chequeo("al volver a abrir usa el portal 9.9", (await meta(win)) === "9.9");
  await win.waitForTimeout(31000); /* pasa el tiempo de control: si no avisara que arrancó, volvería atrás */
  chequeo("el portal nuevo avisó que arrancó bien (no se volvió atrás)", (await meta(win)) === "9.9");

  /* 3) un archivo con otra huella se descarta */
  publicar("9.10", conVersion("9.10"), { huellaMala: true });
  e = await buscar(win);
  chequeo("descarta un portal cuya huella no coincide", /huella/.test(e.error) && !fs.existsSync(path.join(datos, "actualizacion", "portal-9.10.html")), e.error);

  /* 4) un portal que no arranca: a los 30 s se vuelve al que trae el programa */
  publicar("9.11", '<!doctype html><html><head><meta name="portal-version" content="9.11"><title>roto</title></head><body>no arranca</body></html>');
  e = await buscar(win);
  chequeo("descarga el 9.11", e.portal.listo && e.portal.nuevo === "9.11", e.portal);
  await win.evaluate(() => window.__escritorio.actualizacion.aplicar()).catch(() => {});
  await win.waitForTimeout(2500);
  chequeo("abre el 9.11", (await meta(win)) === "9.11");
  await win.waitForTimeout(32000);
  chequeo("como no arrancó, volvió solo al portal del programa", (await meta(win)) === verIncluida);
  const pref = JSON.parse(fs.readFileSync(path.join(datos, "preferencias.json"), "utf8"));
  chequeo("y no lo vuelve a intentar", pref.portalMalo === "9.11" && !pref.portalAct, { malo: pref.portalMalo });
  e = await buscar(win);
  chequeo("al buscar de nuevo no lo ofrece", !e.portal.listo, e.portal);

  /* 5) programa nuevo sin instalador publicado: avisa y ofrece la página */
  publicar("9.11", pub["OPEN-SOURCE-PARIZ-Portal-LoRa-Mesh.html"], { programa: "9.0.0" });
  e = await buscar(win);
  await win.waitForTimeout(400);
  chequeo("avisa que hay un programa nuevo (9.0.0) sin instalador", e.programa.nuevo === "9.0.0" && !e.programa.instalador, e.programa);
  chequeo("el aviso ofrece ver la página", /programa \(9\.0\.0\)/.test(await win.locator("#bannerAct").innerText().catch(() => "")));

  /* 6) apagarlo */
  e = await win.evaluate(() => window.__escritorio.actualizacion.auto(false));
  chequeo("se puede apagar y queda guardado", e.auto === false && JSON.parse(fs.readFileSync(path.join(datos, "preferencias.json"), "utf8")).actualizarAuto === false);

  await app.close(); srv.close();
  console.log(fallas ? "\n" + fallas + " comprobaciones fallaron" : "\nTODO BIEN");
  process.exit(fallas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
