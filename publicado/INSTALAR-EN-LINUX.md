# Instalar OPEN SOURCE PARIZ en Linux (Debian, Ubuntu y Kali Linux)

La aplicación de escritorio para Linux viene como paquete **.deb**, el formato de Debian, Ubuntu,
Kali Linux, Linux Mint y Raspberry Pi OS. Hay uno para cada tipo de computadora:

| Archivo | Para qué computadora |
|---|---|
| [`OPEN-SOURCE-PARIZ-Linux-1.19.0-amd64.deb`](OPEN-SOURCE-PARIZ-Linux-1.19.0-amd64.deb) | PC o notebook común, de 64 bits (Intel o AMD). |
| [`OPEN-SOURCE-PARIZ-Linux-1.19.0-arm64.deb`](OPEN-SOURCE-PARIZ-Linux-1.19.0-arm64.deb) | Raspberry Pi 4 o 5 (y otras placas ARM de 64 bits). |

El instructivo completo, con capturas, es
[`OPEN-SOURCE-PARIZ-Instructivo-App-Linux.pdf`](OPEN-SOURCE-PARIZ-Instructivo-App-Linux.pdf).

## 1. Saber qué archivo bajar

Abrí una terminal y escribí:

```bash
uname -m
```

- `x86_64` → bajá el **amd64**.
- `aarch64` → bajá el **arm64**.
- Cualquier otra cosa (`armv7l`, `i686`) es un sistema de 32 bits: el programa no funciona ahí;
  usá el portal (`OPEN-SOURCE-PARIZ-Portal-LoRa-Mesh.html`) en Chromium o Chrome.

## 2. Bajar el paquete

Desde el navegador: abrí el archivo en esta carpeta del repositorio y tocá **Download** (o
**Descargar archivo sin procesar**). O desde la terminal:

```bash
cd ~/Descargas
wget https://github.com/parizeliseo/RED-LORA-MESH/raw/main/publicado/OPEN-SOURCE-PARIZ-Linux-1.19.0-amd64.deb
```

(En una Raspberry Pi, cambiá `amd64` por `arm64`. Si la carpeta se llama `Downloads`, usá esa.)

## 3. Instalar

### Ubuntu (22.04 o más nuevo) y Linux Mint (21 o más nuevo)

```bash
sudo apt update
sudo apt install ./OPEN-SOURCE-PARIZ-Linux-1.19.0-amd64.deb
```

También se puede con doble clic en el archivo: se abre el instalador de programas del sistema;
tocá **Instalar** y escribí tu contraseña.

### Debian 12 o más nuevo

Si tu usuario puede usar `sudo`, igual que en Ubuntu:

```bash
sudo apt update
sudo apt install ./OPEN-SOURCE-PARIZ-Linux-1.19.0-amd64.deb
```

Si `sudo` dice que tu usuario no está en *sudoers* (pasa cuando al instalar Debian se puso una
contraseña de root), entrá como administrador con `su -` y usá la ruta completa del archivo:

```bash
su -
apt update
apt install /home/TU_USUARIO/Descargas/OPEN-SOURCE-PARIZ-Linux-1.19.0-amd64.deb
exit
```

### Kali Linux

```bash
sudo apt update
sudo apt install ./OPEN-SOURCE-PARIZ-Linux-1.19.0-amd64.deb
```

Kali en una Raspberry Pi usa el **arm64**. Abrí el programa con tu usuario común (el de
fábrica es `kali`), no como `root`: funciona igual como root, pero no es lo recomendado.

### Raspberry Pi OS de 64 bits

```bash
sudo apt update
sudo apt install ./OPEN-SOURCE-PARIZ-Linux-1.19.0-arm64.deb
```

`apt` instala solo lo que haga falta del sistema (librerías de la ventana, avisos, etc.).

## 4. Abrir el programa

- Desde el menú de aplicaciones: buscá **OPEN SOURCE PARIZ** (está en la categoría *Internet* o
  *Red*, según el escritorio).
- Desde la terminal: `open-source-pariz`

## 5. Conectar el nodo por USB

El paquete deja instalada una regla del sistema (udev) para los chips USB de los nodos (CP210x
de la Heltec V3 y la T-Beam, CH340, CH9102, FTDI, ESP32-S3 y nRF52): **no hace falta ser
administrador ni estar en el grupo `dialout`**. Si el nodo ya estaba enchufado al instalar,
desenchufalo y volvé a enchufarlo. Después, en el programa: **USB (cable)** → elegí el puerto
marcado *probable nodo* (`ttyUSB0` o `ttyACM0`) → **Conectar**.

Para ver si Linux reconoce el nodo:

```bash
ls /dev/ttyUSB* /dev/ttyACM*
```

En Ubuntu, el servicio `brltty` (para lectores braille) a veces se queda con los chips CH340. Si
no usás braille y el nodo aparece y desaparece: `sudo apt remove brltty`.

## 6. Bluetooth

```bash
sudo systemctl enable --now bluetooth
rfkill unblock bluetooth
```

En el programa: **Bluetooth** → elegí el nodo → PIN (el de fábrica suele ser `123456`). Si con
tu PC no lo encuentra, usá el cable USB: es lo más estable para una estación fija.

## 7. Actualizar

Bajá el `.deb` nuevo e instalalo igual que la primera vez (`sudo apt install ./…deb`): se
instala encima y se conservan los mensajes, nodos y ajustes. El programa avisa solo cuando hay
una versión nueva, y el portal de adentro se actualiza solo.

## 8. Desinstalar

```bash
sudo apt remove open-source-pariz-escritorio
```

Se quitan el programa y la regla del USB. Los datos quedan en `~/.config/OPEN SOURCE PARIZ`; si
querés borrarlos también, eliminá esa carpeta.

## Qué se probó

Se armó y se probó en **Ubuntu 24.04 de 64 bits**: instalación y desinstalación del `.deb`,
el programa instalado (como usuario común y como root), el puente MQTT, la red y todas las
pantallas. **Todavía no se probó** con un nodo real enchufado en Linux, en una Raspberry Pi real
(el `.deb` arm64 se armó pero no se abrió), ni en Debian ni en Kali: se espera que funcione igual
porque usan el mismo formato de paquete y las mismas librerías, pero si algo falla, guardá
**Ayuda → Guardar registro de diagnóstico…** y avisá.
