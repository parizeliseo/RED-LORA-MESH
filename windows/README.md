# Aplicación para Windows

El portal como **programa propio para Windows 10 y 11 (64 bits)** y para **Linux** (ver más abajo): su ventana, su ícono en el
menú Inicio y en la barra de tareas, y su lugar en la bandeja del sistema para seguir recibiendo
mensajes con la ventana cerrada. Es el mismo portal, con todas sus funciones, armado con
[Electron](https://www.electronjs.org/).

## Qué agrega frente al portal en el navegador

| Función | En el navegador | En la aplicación |
|---|---|---|
| USB y Bluetooth | Solo Chrome, Edge, Brave u Opera | Siempre, con su propio selector; marca los chips de las placas conocidas |
| PIN de Bluetooth | Ventana aparte de Windows | Lo pide la aplicación |
| Buscar nodos en la red | Hay que escribir la red; consultas web que dejan afuera a los equipos sin permiso CORS | Toma sola la red de la PC (IP y máscara), prueba los puertos de verdad y marca las placas ESP32 por la tabla de vecinos |
| Puente MQTT | Instalar Python y el puente aparte | **Incluido**, se abre solo; el ícono de la bandeja y de la barra de tareas muestran si está conectado (verde, ámbar o rojo) y avisa si se corta |
| Avisos | Con el navegador abierto | Avisos de Windows con la ventana cerrada; las alertas parpadean en la barra de tareas |
| Imprimir | Ventana del navegador | Guardar como PDF directo, o imprimir |

## Descargar

Cada cambio en `main` arma el instalador en una computadora con Windows de GitHub, lo **abre, lo
prueba, lo instala y lo desinstala**, y si todo da bien lo deja para descargar: pestaña
**Actions** → *Aplicación de Windows* → la última ejecución en verde → **Artifacts** →
`OPEN-SOURCE-PARIZ-Windows`. Trae:

- `OPEN-SOURCE-PARIZ-Windows-<versión>-instalador.exe` — el instalador.
- `OPEN-SOURCE-PARIZ-Windows-<versión>-portable.zip` — sin instalar: se descomprime y se abre.

El programa **no está firmado** con un certificado comercial: Windows muestra *«Windows protegió
su PC»*. Se sigue con **Más información → Ejecutar de todas formas**.

## Linux

La misma carpeta arma también la **versión para Linux** (desde la 1.19), con `npm run dist:linux`:

- `OPEN-SOURCE-PARIZ-Linux-<versión>-amd64.deb` y `…-arm64.deb` — Ubuntu, Linux Mint, Debian,
  Raspberry Pi OS. Instala en `/opt/OPEN SOURCE PARIZ`, el comando `open-source-pariz` y una regla
  de udev (`/etc/udev/rules.d/60-open-source-pariz.rules`) para abrir el puerto USB del nodo sin
  estar en el grupo `dialout`.
- `OPEN-SOURCE-PARIZ-Linux-<versión>-x86_64.AppImage` y `…-arm64.AppImage` — cualquier
  distribución, sin instalar. Se actualiza solo desde *Releases*.

Lo arma y lo prueba GitHub en Ubuntu (*Actions* → *Aplicación de Linux* → **Artifacts**). En
Linux el ejecutable real es `open-source-pariz.bin` y `open-source-pariz` es un lanzador corto
(ver `build/afterPack.js`): solo si es el AppImage y AppArmor no deja crear el aislamiento de
Chromium (Ubuntu 23.10 o más nuevo) lo abre con `--no-sandbox`.

## Cómo está hecho

```
src/main.js      ventana, bandeja, menú, avisos, impresión y permisos de USB y Bluetooth
src/preload.js   lo que el programa le ofrece al portal, y los selectores de puerto, nodo y PIN
src/red.js       red hecha por el programa (mismo contrato que la app de Android), redes de la PC y tabla de vecinos
src/puente.js    puente MQTT: WebSocket en 127.0.0.1:9001 → servidor MQTT por TCP; estado en /estado
build/           ícono, licencia del instalador y scripts de armado
pruebas/         pruebas del programa (humo.js es la que corre en Windows)
```

El portal reconoce que corre dentro del programa por `window.__escritorio` y usa la red, los
avisos y la impresión del programa. El puente usa el mismo contrato que `puente-mqtt.py`, así que
el portal no necesitó cambios para usarlo.

**Seguridad.** El puente escucha solo en `127.0.0.1`, solo reenvía a puertos MQTT (1883, 8883,
8886, 8884) y rechaza conexiones que vengan de páginas de Internet. La red del programa acepta el
certificado propio del nodo solo en direcciones de la red local. La ventana corre aislada
(`contextIsolation`, `sandbox`), los enlaces externos se abren en el navegador de Windows, y los
fusibles de Electron impiden usar el ejecutable como Node suelto, pasarle opciones por
`NODE_OPTIONS` o cargar código que no esté dentro del paquete.

## Armar

Requiere Node.js 20 o más nuevo. Funciona en Windows y también en Linux, **sin Wine**.

```bash
cd portal && npm ci --ignore-scripts && cd ..
cd windows
npm ci
npm run dist          # prepara el portal y el instructivo, y arma instalador y portable en dist/
npm start             # o abrirlo sin armar, para probar
```

`build/portal.mjs` compila el portal de `../portal` y copia el instructivo de `../publicado`
(se pueden indicar otras carpetas con `PORTAL=` e `INSTRUCTIVO=`). `build/afterPack.js` le pone
al `.exe` el ícono y los datos del programa sin necesitar Windows. Fuera de Windows,
`build/construir.js` le pide a electron-builder que saque el desinstalador de NSIS con su lector
en JavaScript en lugar de ejecutar el instalador bajo Wine.

## Probar

```bash
node pruebas/humo.js                       # abre el programa armado y revisa todo
node pruebas/t_puente.js                   # el puente contra un servidor MQTT por TCP en 1883
node pruebas/t_puente_estado.js            # lo que informa el puente, contra Mosquitto (ver el archivo)
node pruebas/t_puente_app.js               # bandeja, avisos y panel del puente en la aplicación
node pruebas/t_mired.js                    # búsqueda en la red de la PC (necesita una red de prueba)
```

Lo que **no** se puede probar sin hardware: puertos COM reales, el emparejamiento Bluetooth con
PIN y los avisos de Windows con un nodo de verdad.
