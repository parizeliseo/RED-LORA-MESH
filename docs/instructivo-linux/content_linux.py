# -*- coding: utf-8 -*-
# Instructivo de la aplicación para Linux. Mismos tipos de bloque que los otros instructivos.
# Los capítulos propios de Linux (instalación, permisos, bandeja, actualización, problemas) están
# acá; los de uso del programa, que son iguales en Windows y en Linux, se toman del instructivo de
# Windows y se adaptan las pocas frases que nombran al sistema.
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "instructivo-windows"))
from content_win import CH as CH_WIN

VERSION = "1.19"
FECHA = "8 de diciembre de 2026"
DEB64, DEBARM = f"OPEN-SOURCE-PARIZ-Linux-{VERSION}.0-amd64.deb", f"OPEN-SOURCE-PARIZ-Linux-{VERSION}.0-arm64.deb"
AI64, AIARM = f"OPEN-SOURCE-PARIZ-Linux-{VERSION}.0-x86_64.AppImage", f"OPEN-SOURCE-PARIZ-Linux-{VERSION}.0-arm64.AppImage"
CH = []
def ch(title, *blocks): CH.append((title, list(blocks)))

# capítulos del instructivo de Windows que valen igual en Linux, con sus frases adaptadas
REUSO = ["La ventana principal", "Mensajes", "Botón de EMERGENCIAS", "Nodos", "Mapa", "Topología de la red",
         "Telemetría y consola", "Novedades, libro de guardia y parte de situación", "Internet, MQTT y el puente integrado",
         "Configuración del nodo", "Ajustes del programa", "Copia de seguridad y pasar los datos",
         "MeshCore y ecosistema de trabajo", "Idiomas", "Potencia y antena", "Firmware 2.8: firmas, menciones y avisos"]
CAMBIOS = [
    ("la ventana de impresión de Windows", "la ventana de impresión del sistema"),
    ("un aviso de Windows", "un aviso del escritorio"),
    ("avisos de Windows", "avisos del escritorio"),
    ("aplicación de Windows", "aplicación de Linux"),
    ("programa de Windows", "programa de Linux"),
    ("Solo sirve si Windows sabe dónde está la PC (<b>Configuración → Privacidad y seguridad → Ubicación</b> activada); en una PC de escritorio sin GPS la ubicación suele ser aproximada o no estar disponible.",
     "Solo sirve si el sistema sabe dónde está la PC (en Linux lo da el servicio de ubicación del escritorio, si está activado); en una PC de escritorio sin GPS la ubicación suele ser aproximada o no estar disponible."),
    ("(Windows)", "(Linux)"),
    ("Windows", "Linux"),  # lo que quede (por ejemplo «en Windows» en una explicación general)
]
def adaptar(x):
    if isinstance(x, str):
        for a, b in CAMBIOS: x = x.replace(a, b)
        return x
    if isinstance(x, (list, tuple)): return type(x)(adaptar(y) for y in x)
    return x
REUSADOS = {t: adaptar(b) for t, b in CH_WIN if t in REUSO}
def reusar(t): CH.append((t, REUSADOS[t]))

ch("Qué es la aplicación para Linux",
 ("p", "<b>OPEN SOURCE PARIZ</b> para Linux es el mismo programa de escritorio que el de Windows, armado para Linux: maneja un módulo de radio <b>LoRa Mesh</b> (y nodos <b>MeshCore</b>) desde la computadora. Con él escribís y recibís mensajes por radio, ves a los demás nodos en una lista, en un mapa y en un diagrama de la red, llevás el libro de guardia, configurás el equipo y, cuando hay Internet, sumás servidores MQTT."),
 ("p", "Tiene su ventana, su ícono en el menú de aplicaciones y un lugar en la <b>bandeja del sistema</b> para seguir recibiendo mensajes con la ventana cerrada. El puente MQTT viene adentro: no hace falta instalar Python."),
 ("h3", "Para qué computadoras"),
 ("table", ["Computadora", "Archivo"], [
   ["PC o notebook común (procesador Intel o AMD de 64 bits)", f"<b>{DEB64}</b> o <b>{AI64}</b>"],
   ["Raspberry Pi 4 o 5, y otras placas ARM de 64 bits", f"<b>{DEBARM}</b> o <b>{AIARM}</b>"]]),
 ("tip", "Una <b>Raspberry Pi</b> con el nodo enchufado por USB es una estación base barata, chica y de bajo consumo que puede quedar encendida todo el día. Con la opción <i>Iniciar con el sistema</i> el programa arranca solo cada vez que la Raspberry se enciende."),
 ("note", "Todo funciona <b>sin Internet</b>: la radio, los mensajes, los nodos, la topología, la telemetría y el libro de guardia. Internet solo hace falta para los mapas de fondo y para MQTT."),
 ("warn", "<b>Seguridad.</b> El botón de EMERGENCIAS manda un mensaje por radio LoRa: llega solamente si hay otro nodo o un repetidor al alcance. <b>No reemplaza</b> a los servicios de emergencia (911 / 105 / 100). Probá siempre el sistema antes de depender de él."),
)

ch("Antes de empezar",
 ("h3", "Qué hace falta"),
 ("table", ["Requisito", "Detalle"], [
   ["Sistema", "Linux de <b>64 bits</b> con escritorio gráfico. Pensado para Ubuntu 22.04 o más nuevo, Debian 12 o más nuevo, Kali Linux, Linux Mint 21 o más nuevo, Raspberry Pi OS de 64 bits (Bookworm) y, con el AppImage, Fedora, openSUSE, Arch y otras."],
   ["Espacio", "Unos 300 MB libres en el disco."],
   ["Nodo LoRa Mesh", "Un módulo con firmware 2.x. El programa se probó contra la Heltec V3 con firmware 2.8."],
   ["Para conectar por cable", "Un cable USB <b>de datos</b> (muchos cables de cargador son solo de carga y no sirven). En Linux <b>no hace falta instalar controladores</b>: los chips CP210x, CH340 y CH9102 ya vienen reconocidos."],
   ["Para conectar por Bluetooth", "Bluetooth 4.0 o más nuevo y el servicio de Bluetooth del sistema (BlueZ) encendido."],
   ["Para conectar por red", "Que el nodo tenga WiFi (o Ethernet) con la interfaz web encendida y que esté en la misma red que la PC."]]),
 ("h3", "Qué archivo usar"),
 ("table", ["Archivo", "Para qué"], [
   [".deb", "<b>El recomendado en Debian, Ubuntu, Kali Linux, Linux Mint y Raspberry Pi OS.</b> Se instala como cualquier programa, aparece en el menú de aplicaciones y deja listo el permiso para el USB. Pide la contraseña de administrador una vez, al instalar. Está en la carpeta <b>publicado</b> del repositorio."],
   [".AppImage", "Un solo archivo que <b>no se instala</b>: se le da permiso de ejecución y se abre. Sirve en casi cualquier distribución (Fedora, Arch, openSUSE…) y no necesita ser administrador. Se actualiza solo (capítulo «Actualizaciones automáticas»). Por su tamaño no está en el repositorio: se entrega aparte y lo arma GitHub en cada cambio (pestaña Actions → <i>Aplicación de Linux</i> → Artifacts)."]]),
 ("h3", "¿Mi computadora es de 64 bits común o ARM?"),
 ("p", "Abrí una terminal (en Ubuntu: <b>Ctrl+Alt+T</b>) y escribí:"),
 ("code", "uname -m"),
 ("p", "Si dice <b>x86_64</b>, usá los archivos <b>amd64</b> o <b>x86_64</b>. Si dice <b>aarch64</b>, usá los <b>arm64</b>. Si dice otra cosa (por ejemplo <i>armv7l</i> o <i>i686</i>), el sistema es de 32 bits y el programa no funciona: usá el portal en el navegador."),
)

ch("Instalar en Debian, Ubuntu y Kali Linux",
 ("p", "Es la forma recomendada en <b>Debian</b>, <b>Ubuntu</b>, <b>Kali Linux</b>, Linux Mint y Raspberry Pi OS: todos usan paquetes <b>.deb</b>."),
 ("h3", "Bajar el paquete del repositorio"),
 ("p", "Los dos .deb están en la carpeta <b>publicado</b> del repositorio del proyecto, junto con una guía corta de instalación (<b>INSTALAR-EN-LINUX.md</b>). Desde el navegador: <b>github.com/parizeliseo/RED-LORA-MESH</b> → carpeta <b>publicado</b> → el archivo → <b>Download</b>. O desde la terminal:"),
 ("code", f"cd ~/Descargas\nURL=https://github.com/parizeliseo/RED-LORA-MESH/raw/main/publicado\nwget $URL/{DEB64}"),
 ("p", "En una Raspberry Pi (o cualquier equipo que en <i>uname -m</i> diga <b>aarch64</b>), cambiá <b>amd64</b> por <b>arm64</b>."),
 ("h3", "Ubuntu y Linux Mint"),
 ("code", f"sudo apt update\nsudo apt install ./{DEB64}"),
 ("p", "También se puede con doble clic en el archivo: se abre el instalador de programas del sistema; tocá <b>Instalar</b> y escribí tu contraseña. Puede avisar que el programa no viene de la tienda oficial: es así, se distribuye desde el proyecto."),
 ("h3", "Debian"),
 ("p", "Si tu usuario puede usar <b>sudo</b>, igual que en Ubuntu. Si <b>sudo</b> responde que tu usuario <i>no está en el archivo sudoers</i> (pasa cuando al instalar Debian se puso una contraseña de root), entrá como administrador con <b>su -</b> y usá la ruta completa del archivo:"),
 ("code", f"su -\napt update\napt install /home/TU_USUARIO/Descargas/{DEB64}\nexit"),
 ("h3", "Kali Linux"),
 ("code", f"sudo apt update\nsudo apt install ./{DEB64}"),
 ("p", "Kali en una Raspberry Pi usa el <b>arm64</b>. Abrí el programa con tu usuario común (el de fábrica es <b>kali</b>). Si lo abrís como <b>root</b> también funciona (el programa se adapta, porque Chromium no abre como root con su aislamiento normal), pero no es lo recomendado."),
 ("h3", "Raspberry Pi OS (64 bits)"),
 ("code", f"sudo apt update\nsudo apt install ./{DEBARM}"),
 ("note", "<b>apt</b> instala solo lo que haga falta del sistema (librerías de la ventana, de los avisos, etc.). Usá <b>apt install ./archivo.deb</b> y no <b>dpkg -i</b>: dpkg no baja lo que falta."),
 ("h3", "Qué deja instalado"),
 ("table", ["Qué", "Dónde"], [
   ["El programa", "/opt/OPEN SOURCE PARIZ"],
   ["El acceso en el menú de aplicaciones", "/usr/share/applications/open-source-pariz.desktop (categoría Internet / Red)"],
   ["El comando para abrirlo desde la terminal", "open-source-pariz"],
   ["El permiso para los nodos USB", "/etc/udev/rules.d/60-open-source-pariz.rules (ver el capítulo de permisos)"]]),
)

ch("Usar el AppImage (sin instalar)",
 ("steps", [
   f"Guardá <b>{AI64}</b> en una carpeta fija, por ejemplo una carpeta <i>Programas</i> dentro de tu carpeta personal. No lo dejes en Descargas si después la vaciás.",
   "Dale permiso de ejecución: clic derecho en el archivo → <b>Propiedades</b> → <b>Permisos</b> → marcá <b>«Permitir ejecutar el archivo como un programa»</b>.",
   "Hacé doble clic en el archivo para abrirlo."]),
 ("p", "O, desde la terminal:"),
 ("code", f"chmod +x ~/Programas/{AI64}\n~/Programas/{AI64}"),
 ("warn", "<b>Si no abre y la terminal habla de FUSE</b> (<i>«dlopen(): error loading libfuse.so.2»</i>), falta una librería que usan todos los AppImage. Instalala una vez: en Ubuntu 24.04 o más nuevo, <b>sudo apt install libfuse2t64</b>; en Ubuntu 22.04, Mint 21 y Debian 12, <b>sudo apt install libfuse2</b>."),
 ("note", "El AppImage no agrega el programa al menú de aplicaciones: se abre con doble clic en el archivo. Si querés que aparezca en el menú, usá una herramienta como <i>Gear Lever</i> o <i>AppImageLauncher</i>, que lo integran. Para que arranque solo al iniciar la sesión, marcá <i>Iniciar con el sistema</i> en el menú del ícono de la bandeja."),
)

ch("Permisos para el USB y el Bluetooth",
 ("h3", "USB instalado con el .deb: listo"),
 ("p", "El paquete .deb instala una regla del sistema (<b>udev</b>) que le da al usuario con la sesión abierta acceso a los chips USB de los nodos: CP210x (Heltec V3, T-Beam), CH340 y CH9102, FTDI, el USB propio del ESP32-S3 y el de las placas nRF52 (RAK4631, Seeed). <b>No hace falta hacer nada más.</b> Si el nodo ya estaba enchufado al instalar, desenchufalo y volvé a enchufarlo."),
 ("h3", "USB con el AppImage: el grupo dialout"),
 ("p", "En Linux, los puertos serie (<i>/dev/ttyUSB0</i>, <i>/dev/ttyACM0</i>) son del grupo <b>dialout</b>. Si el programa muestra el puerto pero no lo puede abrir, sumá tu usuario a ese grupo una sola vez y <b>cerrá la sesión y volvé a entrar</b> (o reiniciá):"),
 ("code", "sudo usermod -aG dialout $USER"),
 ("p", "En Fedora el grupo es el mismo; en Arch y Manjaro se llama <b>uucp</b>: <i>sudo usermod -aG uucp $USER</i>."),
 ("fig", "l03_usb_vacio", "Si no aparece ningún puerto, el selector explica qué revisar", []),
 ("h3", "Bluetooth"),
 ("ul", ["El Bluetooth de la PC tiene que estar encendido (en la configuración del escritorio) y el servicio del sistema activo. Si no lo está: <i>sudo systemctl enable --now bluetooth</i>.",
         "Si el Bluetooth figura como bloqueado: <i>rfkill unblock bluetooth</i>.",
         "El nodo no tiene que estar conectado a un celular: atiende a un solo equipo por vez.",
         "El PIN se pide dentro del programa, igual que en Windows: el de fábrica suele ser <b>123456</b> o el que muestra la pantalla del nodo."]),
 ("note", "En Linux, el Bluetooth de las páginas y programas web (el que usa este programa) depende de la versión de BlueZ y del adaptador. Si con tu PC no encuentra el nodo por Bluetooth, usá el cable USB, que es lo más estable para una estación fija."),
)

ch("Abrir el programa y conectar el nodo",
 ("p", "Al abrirlo aparece la pantalla de inicio. Todavía no hay ningún nodo conectado, así que la barra de arriba dice <b>LoRa: sin nodo</b>."),
 ("fig", "l01_inicio", "Pantalla de inicio de la aplicación para Linux", [
   "<b>Barra superior:</b> reloj UTC y local, botón EMERGENCIAS y el estado del nodo, de MeshCore, de Internet, del puente y de MQTT.",
   "<b>Menú lateral:</b> todas las pantallas del programa.",
   "<b>Formas de conectar:</b> USB (cable), Bluetooth o Red (WiFi / LAN). Debajo, los consejos para Linux.",
   "<b>Ver modo demo (sin nodo):</b> carga una red de ejemplo para conocer el programa sin tener un nodo."],
  [(700, 24), (130, 330), (813, 465), (813, 782)]),
 ("h3", "Por cable USB"),
 ("steps", [
   "Enchufá el nodo con un cable de datos.",
   "Cerrá cualquier otro programa que use el puerto (otra app LoRa Mesh, un monitor serie, el portal en el navegador).",
   "Tocá <b>USB (cable)</b>. Aparece <b>Elegí el puerto USB del nodo</b> con los puertos que Linux ve; el del chip de un nodo lleva la marca <b>probable nodo</b>.",
   "Tocá <b>Conectar</b>. En unos segundos la barra dice <b>LoRa: USB</b>."]),
 ("fig", "l02_usb", "Selector de puerto USB en Linux: el chip CP2102 de la Heltec V3 se marca como probable nodo", [
   "<b>Puerto marcado como probable nodo:</b> /dev/ttyUSB0 con el chip reconocido.",
   "<b>Conectar</b> con el puerto elegido."],
  [(683, 437), (896, 572)]),
 ("tip", "Para ver si Linux reconoce el nodo, en la terminal: <i>ls /dev/ttyUSB* /dev/ttyACM*</i> con el nodo enchufado. Tiene que aparecer al menos uno."),
 ("h3", "Por Bluetooth y por la red"),
 ("p", "Funcionan igual que en Windows: <b>Bluetooth</b> abre la lista de nodos cercanos y pide el PIN la primera vez; <b>Red (WiFi / LAN)</b> toma la red de la PC, busca las placas con chip ESP32 y permite escribir la dirección IP del nodo. En Linux, la lista de vecinos de la red se lee del propio sistema, sin instalar nada."),
)

for t in REUSO[:9]: reusar(t)

ch("La bandeja del sistema y los avisos",
 ("h3", "Cerrar la ventana no cierra el programa"),
 ("p", "Al cerrar la ventana con la <b>X</b> (o con Ctrl+W), el programa queda funcionando en la <b>bandeja del sistema</b> y sigue recibiendo mensajes, reintentando envíos y avisando."),
 ("table", ["Escritorio", "Dónde está la bandeja"], [
   ["KDE Plasma, Cinnamon (Linux Mint), XFCE, MATE, LXQt", "En el panel, al lado del reloj. Funciona sin hacer nada."],
   ["GNOME (Ubuntu)", "Ubuntu trae la extensión <i>AppIndicator</i> encendida: el ícono aparece arriba a la derecha. En otras distribuciones con GNOME hay que instalar y activar la extensión <b>AppIndicator and KStatusNotifierItem Support</b>."],
   ["Raspberry Pi OS", "En el panel de arriba, a la derecha."]]),
 ("p", "Si tu escritorio no muestra el ícono, desmarcá <b>Cerrar la ventana la deja en la bandeja</b> (menú del ícono, o reabrí el programa): así la X cierra el programa del todo y no queda escondido."),
 ("table", ["Menú de la bandeja", "Qué hace"], [
   ["Abrir OPEN SOURCE PARIZ", "Vuelve a mostrar la ventana."],
   ["🚨 Emergencias… / Parte de situación…", "Abren directo esos cuadros."],
   ["Puente MQTT … / Ver el estado del puente…", "El estado de cada servidor y su panel."],
   ["Iniciar con el sistema (en la bandeja)", "El programa arranca solo al iniciar la sesión, directamente en la bandeja. Crea el archivo <i>~/.config/autostart/open-source-pariz.desktop</i>, que entienden GNOME, KDE, Cinnamon, XFCE, MATE y Raspberry Pi OS."],
   ["Cerrar la ventana la deja en la bandeja", "Si lo desmarcás, la X cierra el programa del todo."],
   ["Salir", "Cierra el programa del todo (igual que Ctrl+Q)."]]),
 ("tip", "En una estación de guardia, o en una Raspberry Pi como estación base, marcá <b>Iniciar con el sistema</b> y configurá el escritorio para que inicie sesión solo: si se corta la luz, al volver queda escuchando sin que nadie lo abra."),
 ("h3", "Avisos del escritorio"),
 ("p", "Con la ventana cerrada o minimizada, los mensajes llegan como <b>avisos del escritorio</b> (las notificaciones del sistema). Un clic en el aviso abre la conversación. Si no aparece ninguno, revisá que el modo <i>No molestar</i> del escritorio esté apagado y, en el programa, <b>Ajustes → Sonidos y notificaciones</b>."),
)

for t in REUSO[9:]: reusar(t)

ch("Actualizar, desinstalar y dónde quedan los datos",
 ("h3", "Qué versión tengo"),
 ("p", f"En el menú lateral, <b>Versión del software</b> dice <i>Portal: {VERSION} (Linux)</i>. En <b>Ajustes → Actualizaciones</b> figuran el portal y el <b>Programa de Linux</b>."),
 ("fig", "l04_ajustes", "Ajustes → Actualizaciones en Linux", []),
 ("h3", "Actualizar a una versión nueva"),
 ("ul", ["<b>Con el .deb:</b> cerrá el programa del todo (bandeja → <b>Salir</b>) e instalá el .deb nuevo igual que la primera vez: se instala encima del anterior.",
         "<b>Con el AppImage:</b> se actualiza solo (capítulo siguiente). También podés bajar el nuevo y reemplazar el archivo a mano."]),
 ("p", "En los dos casos los mensajes, nodos y ajustes se conservan: no se guardan con el programa sino en la carpeta de datos."),
 ("h3", "Dónde quedan los datos"),
 ("table", ["Qué", "Dónde"], [
   ["Los datos (mensajes, ajustes, mapas guardados…)", "<i>~/.config/OPEN SOURCE PARIZ</i> (la carpeta <i>.config</i> está oculta: en el administrador de archivos se ve con <b>Ctrl+H</b>). Se abre directo con <b>Ayuda → Carpeta de datos del programa</b>."],
   ["Archivos que exportás (PDF, Excel, copias)", "Donde elijas al guardar; el programa propone la carpeta <b>Descargas</b>."]]),
 ("h3", "Desinstalar"),
 ("ul", ["<b>.deb:</b> desde el instalador de programas del sistema (buscá OPEN SOURCE PARIZ → <b>Desinstalar</b>) o en la terminal: <i>sudo apt remove open-source-pariz-escritorio</i>. También se quita la regla del USB.",
         "<b>AppImage:</b> borrá el archivo. Si habías marcado <i>Iniciar con el sistema</i>, desmarcalo antes (o borrá <i>~/.config/autostart/open-source-pariz.desktop</i>)."]),
 ("note", "Al desinstalar, <b>los datos no se borran</b>. Para borrarlo todo, eliminá la carpeta <i>~/.config/OPEN SOURCE PARIZ</i> (antes guardá una copia de seguridad si te puede hacer falta)."),
 ("h3", "Si algo falla: el registro de diagnóstico"),
 ("p", "<b>Ayuda → Guardar registro de diagnóstico…</b> guarda un archivo de texto con lo que hizo el programa: versión, conexiones con el nodo, el puente MQTT y los últimos problemas. No incluye tus mensajes ni contraseñas. Si el programa ni siquiera abre, ejecutalo desde la terminal (<i>open-source-pariz</i>, o la ruta del AppImage) y copiá lo que aparece."),
)

ch("Actualizaciones automáticas",
 ("p", "El programa se fija solo si hay algo nuevo en el repositorio del proyecto: 30 segundos después de abrir y luego cada 6 horas, si la PC tiene Internet. Sin Internet todo funciona igual."),
 ("ul", ["<b>El portal</b> (pantallas, conexión con el nodo, mapa, mensajes) se descarga y se comprueba solo, con el .deb y con el AppImage. Se usa al volver a abrir el programa, o enseguida con <b>Reiniciar ahora</b>.",
         "<b>El programa, si usás el AppImage:</b> cuando la versión nueva está publicada en la página de versiones del repositorio, se descarga sola y aparece <b>Instalar y reiniciar</b>: el AppImage nuevo reemplaza al que estás usando, en la misma carpeta y con el mismo nombre, y se vuelve a abrir.",
         "<b>El programa, si lo instalaste con el .deb:</b> instalar un paquete necesita la contraseña de administrador, así que el aviso ofrece <b>Ver página</b> para bajar el .deb nuevo e instalarlo encima."]),
 ("h3", "Cómo se protege"),
 ("ul", ["Solo descarga del repositorio del proyecto, por HTTPS, y comprueba la huella SHA-256 de cada archivo: si no coincide, lo descarta y no toca nada.",
         "El AppImage solo se reemplaza si el nuevo está publicado con su huella y es de la misma arquitectura (64 bits común o ARM).",
         "Si un portal nuevo no arranca bien en 30 segundos, vuelve solo al que trae el programa."]),
)

ch("Solución de problemas",
 ("table", ["Problema", "Qué probar"], [
   ["El AppImage no abre y habla de FUSE o libfuse.", "Instalá <b>libfuse2t64</b> (Ubuntu 24.04 o más nuevo) o <b>libfuse2</b> (Ubuntu 22.04, Mint 21, Debian 12)."],
   ["Doble clic en el AppImage no hace nada.", "Falta el permiso de ejecución: clic derecho → Propiedades → Permisos → <i>Permitir ejecutar</i>. O ejecutalo desde la terminal para ver el mensaje."],
   ["Dice que la arquitectura no es la correcta, o «Exec format error».", "Bajaste el archivo de la otra arquitectura. Mirá <i>uname -m</i> (capítulo 2)."],
   ["El puerto USB aparece pero no conecta.", "Con el AppImage, sumá tu usuario al grupo <b>dialout</b> y volvé a iniciar sesión (capítulo 5). Revisá también que ningún otro programa use el puerto."],
   ["No aparece ningún puerto USB.", "Usá un cable de datos y probá otro puerto USB. En la terminal, <i>ls /dev/ttyUSB* /dev/ttyACM*</i> tiene que mostrar el nodo. En Ubuntu, el servicio <b>brltty</b> (para lectores braille) a veces se queda con los chips CH340: si no usás braille, <i>sudo apt remove brltty</i>."],
   ["No encuentra el nodo por Bluetooth.", "<i>sudo systemctl enable --now bluetooth</i> y <i>rfkill unblock bluetooth</i>. Que el nodo no esté conectado a un celular. Si igual no aparece, usá el cable USB."],
   ["No veo el ícono en la bandeja.", "En GNOME fuera de Ubuntu hace falta la extensión <b>AppIndicator</b>. Mientras tanto, desmarcá <i>Cerrar la ventana la deja en la bandeja</i>."],
   ["Cerré la ventana y el programa sigue abierto.", "Es a propósito: sigue recibiendo mensajes en la bandeja. Para cerrarlo: ícono de la bandeja → <b>Salir</b>, o <b>Ctrl+Q</b> con la ventana abierta."],
   ["El botón dice «Puente: con problemas».", "Hacé clic: el panel dice qué falló con cada servidor. Si otro programa ocupa el puerto 9001 (por ejemplo el puente de Python), cerralo."],
   ["No aparecen avisos.", "Revisá el modo <i>No molestar</i> del escritorio y <b>Ajustes → Sonidos y notificaciones</b> en el programa."],
   ["La pantalla quedó en blanco o rara.", "Presioná <b>F5</b> (Volver a cargar). No se pierde nada guardado."],
   ["Perdí los mensajes y ajustes.", "¿Cambiaste de usuario o de PC? Cada usuario tiene su carpeta <i>~/.config/OPEN SOURCE PARIZ</i>. Restaurá una copia de seguridad."]]),
)

ch("Preguntas frecuentes, licencia y avisos",
 ("h3", "Preguntas frecuentes"),
 ("ul", ["<b>¿Es el mismo programa que el de Windows?</b> Sí: las mismas pantallas, el mismo puente MQTT y la misma versión. Cambian la instalación, los permisos del USB y la bandeja.",
         "<b>¿Necesito Internet?</b> No. La radio y todas las pantallas funcionan sin Internet; solo los mapas de fondo y MQTT lo necesitan.",
         "<b>¿Se envía mi información a algún servidor?</b> Solo si activás MQTT, y solo lo que publicás en los servidores que elegiste. El programa no tiene cuenta ni servidor propio, ni manda estadísticas de uso.",
         "<b>¿Funciona en Linux de 32 bits o en una Raspberry Pi 3 con sistema de 32 bits?</b> No: hace falta un sistema de 64 bits. Una Raspberry Pi 3 sirve si tiene instalado Raspberry Pi OS de 64 bits.",
         "<b>¿Y en Mac?</b> Por ahora no hay versión para Mac: se usa el portal en Chrome o Edge.",
         "<b>¿Hace falta ser administrador?</b> Para instalar el .deb, sí (una vez). El AppImage no lo necesita; solo el grupo <i>dialout</i> para el USB."]),
 ("h3", "Qué se probó y qué no"),
 ("p", "Esta versión se armó y se probó en <b>Ubuntu 24.04 de 64 bits</b> con pantalla virtual: se instaló y desinstaló el .deb, se abrieron el programa instalado (con un usuario común y como root) y el AppImage (también con un usuario común), y se comprobaron el puente MQTT, la red, las pantallas, los selectores y la actualización automática del AppImage con un repositorio de prueba. <b>Todavía no se probó:</b> con un nodo real enchufado por USB o por Bluetooth en Linux, en una Raspberry Pi real (los archivos arm64 se armaron pero no se abrieron), en Debian, en Kali ni en otras distribuciones, ni en cada escritorio (bandeja y avisos). Debian y Kali usan el mismo formato de paquete y las mismas librerías que Ubuntu, así que se espera que funcione igual. Si algo no se comporta como dice este instructivo, guardá el registro de diagnóstico y avisá."),
 ("h3", "Licencia y avisos"),
 ("p", "OPEN SOURCE PARIZ es software libre, publicado bajo la licencia <b>GPL-3.0</b>, e incluye componentes de código abierto, entre ellos las librerías oficiales de la red LoRa Mesh. Podés usarlo, copiarlo y compartirlo gratuitamente; si lo distribuís, tenés que entregar también el código fuente completo y mantener la misma licencia. El código está en <b>github.com/parizeliseo/RED-LORA-MESH</b>."),
 ("p", "Es un proyecto <b>independiente</b>, sin afiliación ni respaldo de las organizaciones propietarias de las marcas y servicios mencionados. Los nombres de productos y servidores pertenecen a sus respectivos dueños."),
 ("warn", "El botón de EMERGENCIAS y las comunicaciones LoRa dependen del alcance de la radio, de la energía de los equipos y de que haya otros nodos. No garantizan la entrega de un mensaje. Usá siempre los medios oficiales de emergencia cuando estén disponibles."),
)

assert all(t in REUSADOS for t in REUSO), [t for t in REUSO if t not in REUSADOS]

# las referencias «capítulo N» de los capítulos tomados de Windows apuntan a la numeración de
# Windows: se pasan a la de este instructivo, por el título del capítulo
import re as _re
_TIT_WIN = [t for t, _ in CH_WIN]
_NUM_LIN = {t: i + 1 for i, (t, _) in enumerate(CH)}
_EQUIV = {"La bandeja del sistema y los avisos de Windows": "La bandeja del sistema y los avisos"}
def _renumerar(x):
    if isinstance(x, str):
        def f(m):
            t = _TIT_WIN[int(m.group(1)) - 1]; t = _EQUIV.get(t, t)
            return "capítulo " + str(_NUM_LIN[t]) if t in _NUM_LIN else m.group(0)
        return _re.sub(r"capítulo (\d+)", f, x)
    if isinstance(x, (list, tuple)): return type(x)(_renumerar(y) for y in x)
    return x
CH[:] = [(t, _renumerar(b) if t in REUSADOS else b) for t, b in CH]
