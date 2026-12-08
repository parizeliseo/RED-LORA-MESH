/* Arma el instalador y el portable de Windows, o (con «linux») el AppImage y el paquete .deb de Linux.
 *
 * En Windows usa el camino normal de electron-builder. En Linux, electron-builder genera el
 * desinstalador ejecutando el instalador bajo Wine; en macOS, en cambio, usa un lector de NSIS
 * escrito en JavaScript que lo saca del archivo sin ejecutar nada. Fuera de Windows se le pide
 * que use ese lector, así no hace falta Wine.
 *
 * Uso: npm run dist         (Windows: prepara el portal y después corre esto)
 *      npm run dist:linux   (Linux: AppImage y .deb, para PC de 64 bits y para ARM de 64 bits)
 */
const linux = process.argv[2] === "linux";
if (!linux && process.platform !== "win32") {
  const mac = require("app-builder-lib/out/util/macosVersion");
  mac.isMacOsCatalina = () => true; /* solo cambia cómo se obtiene el desinstalador de NSIS */
}
/* En Linux el ejecutable se llama «….bin» (al lado queda el lanzador: ver afterPack.js), así que
   los fusibles de seguridad se ponen en ese archivo y no en el lanzador. */
const { build, Platform, Arch } = require("electron-builder");
if (linux) {
  const fs = require("fs"), path = require("path");
  const { PlatformPackager } = require("app-builder-lib/out/platformPackager");
  const original = PlatformPackager.prototype.addElectronFuses;
  PlatformPackager.prototype.addElectronFuses = async function (ctx, fusibles) {
    const bin = path.join(ctx.appOutDir, this.executableName + ".bin");
    if (ctx.electronPlatformName === "linux" && fs.existsSync(bin)) {
      const { flipFuses } = await import("@electron/fuses");
      console.log("  • fusibles de seguridad en " + path.basename(bin));
      return flipFuses(bin, fusibles);
    }
    return original.call(this, ctx, fusibles);
  };
}
const targets = linux ? Platform.LINUX.createTarget(["AppImage", "deb"], Arch.x64, Arch.arm64) : Platform.WINDOWS.createTarget(["nsis", "zip"], Arch.x64);
/* Los .deb se vuelven a comprimir al máximo (xz -9 extremo): pasan de unos 105 MB a unos 95 MB y
   así entran en el repositorio (GitHub no acepta archivos de más de 100 MB). El contenido es el
   mismo; solo cambia la compresión. Hace falta dpkg-deb (está en Debian, Ubuntu y Kali). */
function recomprimirDeb(deb) {
  const { execFileSync } = require("child_process"), fs = require("fs"), os = require("os"), path = require("path");
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "pariz-deb-")), dir = path.join(tmp, "pkg"), nuevo = path.join(tmp, "nuevo.deb");
  try {
    execFileSync("dpkg-deb", ["-R", deb, dir]);
    execFileSync("dpkg-deb", ["--root-owner-group", "-Zxz", "-z9", "-Sextreme", "-b", dir, nuevo], { stdio: "ignore" });
    const antes = fs.statSync(deb).size; fs.copyFileSync(nuevo, deb);
    console.log("  • " + path.basename(deb) + ": " + (antes / 1048576).toFixed(1) + " MB → " + (fs.statSync(deb).size / 1048576).toFixed(1) + " MB");
  } catch (e) { console.log("  • sin dpkg-deb: " + path.basename(deb) + " queda como lo armó electron-builder (" + e.message.split("\n")[0] + ")"); }
  finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
build({ targets, publish: "never" })
  .then((archivos) => { if (linux) for (const a of archivos) if (/\.deb$/.test(a)) recomprimirDeb(a); return archivos; })
  .then((archivos) => { console.log("\nlisto:"); for (const a of archivos) console.log("  " + a); })
  .catch((e) => { console.error(e); process.exit(1); });
