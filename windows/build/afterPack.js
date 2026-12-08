/* Linux: el ejecutable pasa a llamarse «….bin» y en su lugar queda un lanzador corto.
   En Ubuntu 23.10 y posteriores el sistema no deja a los programas comunes crear el espacio
   aislado de Chromium (lo bloquea AppArmor), y un AppImage no puede traer el ayudante con permisos
   especiales que usa el paquete .deb: sin esto el AppImage no abre. Solo en ese caso, y solo desde
   el AppImage, se abre sin ese aislamiento; el programa carga únicamente su propio portal y los
   enlaces de Internet salen al navegador. Instalado con el .deb, se abre con aislamiento, salvo
   que se lo abra como administrador (root): Chromium se niega a abrir así sin --no-sandbox, y
   hay quienes usan Kali Linux como root. No es lo recomendado: conviene un usuario común. */
function lanzadorLinux(ctx) {
  const exe = path.join(ctx.appOutDir, ctx.packager.executableName);
  if (!fs.existsSync(exe) || fs.existsSync(exe + ".bin")) return;
  fs.renameSync(exe, exe + ".bin");
  const nombre = path.basename(exe) + ".bin";
  fs.writeFileSync(exe, [
    "#!/bin/sh",
    "# OPEN SOURCE PARIZ: lanzador (ver build/afterPack.js en el repositorio)",
    'DIR=$(dirname "$(readlink -f "$0")")',
    '# como administrador (root, por ejemplo en algunas instalaciones de Kali) Chromium no abre sin esto',
    'if [ "$(id -u)" = "0" ]; then exec "$DIR/' + nombre + '" --no-sandbox "$@"; fi',
    'if [ -n "$APPIMAGE" ] && [ "$(cat /proc/sys/kernel/apparmor_restrict_unprivileged_userns 2>/dev/null)" = "1" ]; then',
    '  exec "$DIR/' + nombre + '" --no-sandbox "$@"',
    "fi",
    'exec "$DIR/' + nombre + '" "$@"',
    ""].join("\n"), { mode: 0o755 });
  console.log("  • lanzador de Linux puesto en " + path.basename(exe));
}

/* Le pone al .exe el ícono propio y los datos del programa (nombre, versión, autor).
   electron-builder lo hace con rcedit, que en Linux necesita Wine; esto lo hace en JavaScript puro. */
const fs = require("fs");
const path = require("path");

exports.default = async function (ctx) {
  if (ctx.electronPlatformName === "linux") return lanzadorLinux(ctx);
  if (ctx.electronPlatformName !== "win32") return;
  const R = require("resedit/cjs"); /* resedit 3 es un módulo ES: esta es su entrada para require */
  const { NtExecutable, NtExecutableResource, Resource, Data } = await R.load();
  const info = ctx.packager.appInfo;
  const exe = path.join(ctx.appOutDir, info.productFilename + ".exe");
  const ico = path.join(ctx.packager.projectDir, "build", "icon.ico");

  const binario = NtExecutable.from(fs.readFileSync(exe), { ignoreCert: true });
  const recursos = NtExecutableResource.from(binario);

  /* ícono: se reemplaza el grupo principal (el que muestra el Explorador y la barra de tareas) */
  const grupos = Resource.IconGroupEntry.fromEntries(recursos.entries);
  const principal = grupos[0];
  const iconos = Data.IconFile.from(fs.readFileSync(ico)).icons.map((i) => i.data);
  Resource.IconGroupEntry.replaceIconsForResource(recursos.entries, principal ? principal.id : 1, principal ? principal.lang : 1033, iconos);

  /* datos de versión: lo que muestra Propiedades → Detalles y el Administrador de tareas */
  const vi = Resource.VersionInfo.fromEntries(recursos.entries)[0];
  const idioma = vi.getAllLanguagesForStringValues()[0] || { lang: 1033, codepage: 1200 };
  const [a, b, c] = info.version.split(".").map((x) => parseInt(x, 10) || 0);
  vi.setFileVersion(a, b, c, 0, idioma.lang);
  vi.setProductVersion(a, b, c, 0, idioma.lang);
  vi.setStringValues(idioma, {
    FileDescription: info.productName + " · Sistema LoRa Mesh",
    ProductName: info.productName,
    CompanyName: "Ramón Eliseo Pariz",
    LegalCopyright: "© " + new Date().getFullYear() + " Ramón Eliseo Pariz · GPL-3.0",
    OriginalFilename: info.productFilename + ".exe",
    InternalName: info.productFilename,
    FileVersion: info.version,
    ProductVersion: info.version,
  });
  vi.outputToResourceEntries(recursos.entries);
  recursos.outputResource(binario);
  fs.writeFileSync(exe, Buffer.from(binario.generate()));
  console.log("  • ícono y datos de versión puestos en " + path.basename(exe));
};
