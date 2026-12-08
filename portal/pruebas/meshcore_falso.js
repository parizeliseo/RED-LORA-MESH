/* Nodo MeshCore de mentira para las pruebas: imita el firmware "companion radio" por USB (Web Serial)
   y por Bluetooth (servicio UART de Nordic). Se inyecta en la página antes de que cargue el portal.
   window.__mcFalso permite mirar lo que el portal le mandó y hacer llegar mensajes. */
(() => {
  const te = new TextEncoder(), td = new TextDecoder();
  const NUS = "6e400001-b5a3-f393-e0a9-e50e24dcca9e", RX = "6e400002-b5a3-f393-e0a9-e50e24dcca9e", TX = "6e400003-b5a3-f393-e0a9-e50e24dcca9e";
  const clave = (n) => Uint8Array.from({ length: 32 }, (_, i) => (n * 37 + i * 11) & 255);
  const hx = (u) => Array.from(u, (b) => b.toString(16).padStart(2, "0")).join("");
  const ahora = () => Math.floor(Date.now() / 1000);
  const F = window.__mcFalso = {
    nombre: "Base Bariloche", tx: 20, txMax: 22, freq: 915800, bw: 250000, sf: 10, cr: 5, lat: -41.1335, lon: -71.3103,
    contactos: [
      { pk: clave(1), tipo: 1, ruta: 1, nombre: "Ana", lat: -41.1450, lon: -71.3000 },
      { pk: clave(2), tipo: 2, ruta: 0, nombre: "Repetidor Cerro Otto", lat: -41.1480, lon: -71.3480 },
      { pk: clave(3), tipo: 3, ruta: -1, nombre: "Sala Refugio Frey", lat: 0, lon: 0 },
    ],
    canales: [{ nombre: "Public", sec: "8b3387e9c5cdea6ac9e5edbaa115cd72" }, { nombre: "Patagonia", sec: "00112233445566778899aabbccddeeff" }],
    cola: [], comandos: [], enviadosCanal: [], enviadosDM: [], conectado: false, via: "",
  };
  const pkAna = () => F.contactos[0].pk;
  F.cola.push({ canal: 0, texto: "Ana: ¡Hola desde MeshCore!", ts: ahora() - 60 });
  F.cola.push({ de: pkAna(), texto: "Te escribo directo", ts: ahora() - 30 });

  let emitir = () => {};
  const w = () => { const b = []; const o = { u8: (v) => (b.push(v & 255), o), u16: (v) => (b.push(v & 255, (v >> 8) & 255), o), u32: (v) => (b.push(v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255), o), bytes: (u) => (b.push(...u), o), cstr: (s, n) => { const u = te.encode(s).slice(0, n - 1), x = new Uint8Array(n); x.set(u); b.push(...x); return o; }, str: (s) => (b.push(...te.encode(s)), o), fin: () => new Uint8Array(b) }; return o; };
  const contacto = (c, cod = 3) => w().u8(cod).bytes(c.pk).u8(c.tipo).u8(0).u8(c.ruta & 255).bytes(new Uint8Array(64)).cstr(c.nombre, 32).u32(ahora() - 300).u32(Math.round(c.lat * 1e6)).u32(Math.round(c.lon * 1e6)).u32(ahora()).fin();
  const selfInfo = () => w().u8(5).u8(1).u8(F.tx).u8(F.txMax).bytes(clave(9)).u32(Math.round(F.lat * 1e6)).u32(Math.round(F.lon * 1e6)).u8(0).u8(0).u8(0).u8(0).u32(F.freq).u32(F.bw).u8(F.sf).u8(F.cr).str(F.nombre).fin();
  const ok = () => w().u8(0).fin(), err = (c) => w().u8(1).u8(c).fin();
  function atender(f) {
    const c = f[0], v = new DataView(f.buffer, f.byteOffset, f.byteLength), r = [];
    F.comandos.push(c);
    switch (c) {
      case 1: r.push(selfInfo()); break;
      case 22: r.push(w().u8(13).u8(8).u8(50).u8(8).u32(123456).cstr("08 Dec 2026", 12).cstr("Heltec V3", 40).cstr("v1.11.0", 20).fin()); break;
      case 6: r.push(ok()); break;
      case 4: r.push(w().u8(2).u32(F.contactos.length).fin(), ...F.contactos.map((x) => contacto(x)), w().u8(4).u32(ahora()).fin()); break;
      case 31: { const i = f[1]; const ch = F.canales[i]; r.push(ch ? w().u8(18).u8(i).cstr(ch.nombre, 32).bytes(Uint8Array.from(ch.sec.match(/../g).map((x) => parseInt(x, 16)))).fin() : w().u8(18).u8(i).cstr("", 32).bytes(new Uint8Array(16)).fin()); break; }
      case 20: r.push(w().u8(12).u16(4012).fin()); break;
      case 10: {
        const m = F.cola.shift();
        if (!m) r.push(w().u8(10).fin());
        else if (m.canal !== undefined) r.push(w().u8(17).u8(26).u8(0).u8(0).u8(m.canal).u8(2).u8(0).u32(m.ts).str(m.texto).fin());
        else r.push(w().u8(16).u8(30).u8(0).u8(0).bytes(m.de.slice(0, 6)).u8(1).u8(0).u32(m.ts).str(m.texto).fin());
        break;
      }
      case 3: { const idx = f[2], texto = td.decode(f.slice(7)); F.enviadosCanal.push({ idx, texto }); r.push(ok()); break; }
      case 2: {
        const pre = hx(f.slice(7, 13)), texto = td.decode(f.slice(13)), crc = 0x1000 + F.enviadosDM.length;
        F.enviadosDM.push({ a: pre, texto });
        r.push(w().u8(6).u8(0).u32(crc).u32(3000).fin());
        setTimeout(() => emitir(w().u8(0x82).u32(crc).u32(850).fin()), 300); /* llega la confirmación del destinatario */
        break;
      }
      case 12: F.tx = f[1]; r.push(ok()); break;
      case 8: F.nombre = td.decode(f.slice(1)); r.push(ok()); break;
      case 11: F.freq = v.getUint32(1, true); F.bw = v.getUint32(5, true); F.sf = f[9]; F.cr = f[10]; r.push(ok()); break;
      case 14: F.lat = v.getInt32(1, true) / 1e6; F.lon = v.getInt32(5, true) / 1e6; r.push(ok()); break;
      case 7: F.anuncios = (F.anuncios || 0) + 1; r.push(ok()); break;
      case 13: r.push(ok()); break;
      default: r.push(err(1));
    }
    r.forEach((x, i) => setTimeout(() => emitir(x), 4 + i * 2));
  }
  /* desde la prueba: hace llegar un mensaje al nodo y avisa al portal, como la radio real */
  F.llega = (canal, texto) => { F.cola.push({ canal, texto, ts: ahora() }); emitir(w().u8(0x83).fin()); };
  F.llegaDM = (texto) => { F.cola.push({ de: pkAna(), texto, ts: ahora() }); emitir(w().u8(0x83).fin()); };
  F.anuncioNuevo = () => { const c = { pk: clave(7), tipo: 1, ruta: -1, nombre: "Bruno", lat: -41.12, lon: -71.40 }; F.contactos.push(c); emitir(w().u8(0x80).bytes(c.pk).fin()); };

  /* USB: tramas "<" largo datos hacia el nodo y ">" largo datos desde el nodo */
  function puertoFalso() {
    let ctl, buf = [];
    const port = new EventTarget();
    port.readable = null; port.writable = null;
    port.getInfo = () => ({ usbVendorId: 0x303a, usbProductId: 0x1001 });
    port.open = async () => {
      port.readable = new ReadableStream({ start: (c) => { ctl = c; } });
      port.writable = new WritableStream({ write: (chunk) => {
        buf.push(...chunk);
        while (buf.length >= 3 && buf[0] === 0x3c) { const n = buf[1] | (buf[2] << 8); if (buf.length < 3 + n) break; const f = Uint8Array.from(buf.slice(3, 3 + n)); buf = buf.slice(3 + n); atender(f); }
      } });
      emitir = (f) => { if (!ctl) return; const o = new Uint8Array(3 + f.length); o[0] = 0x3e; o[1] = f.length & 255; o[2] = f.length >> 8; o.set(f, 3); try { ctl.enqueue(Uint8Array.from([0x0d, 0x0a])); ctl.enqueue(o); } catch (e) {} }; /* con basura antes, como los mensajes de arranque */
      F.conectado = true; F.via = "usb";
    };
    port.close = async () => { F.conectado = false; try { ctl.close(); } catch (e) {} ctl = null; port.readable = null; };
    F.desconectar = () => { F.conectado = false; try { ctl.close(); } catch (e) {} ctl = null; port.dispatchEvent(new Event("disconnect")); };
    return port;
  }
  const serial = new EventTarget();
  serial.requestPort = async () => puertoFalso();
  serial.getPorts = async () => [];
  Object.defineProperty(navigator, "serial", { value: serial, configurable: true });

  /* Bluetooth */
  function dispositivoFalso() {
    const dev = new EventTarget(), tx = new EventTarget();
    dev.id = "mc-falso"; dev.name = "MeshCore-Base";
    tx.uuid = TX; tx.value = null;
    tx.startNotifications = async () => { emitir = (f) => { tx.value = new DataView(f.buffer); tx.dispatchEvent(new Event("characteristicvaluechanged")); }; return tx; };
    const rx = { uuid: RX, writeValueWithResponse: async (f) => atender(new Uint8Array(f.buffer ? f.buffer.slice(f.byteOffset || 0, (f.byteOffset || 0) + f.byteLength) : f)), writeValue: async (f) => rx.writeValueWithResponse(f) };
    const svc = { uuid: NUS, getCharacteristic: async (u) => (u === RX ? rx : u === TX ? tx : Promise.reject(new DOMException("no", "NotFoundError"))) };
    const gatt = { connected: false, connect: async () => { gatt.connected = true; F.conectado = true; F.via = "bt"; return gatt; }, disconnect: () => { gatt.connected = false; F.conectado = false; dev.dispatchEvent(new Event("gattserverdisconnected")); }, getPrimaryService: async (u) => (u === NUS ? svc : Promise.reject(new DOMException("no", "NotFoundError"))) };
    dev.gatt = gatt;
    F.desconectar = () => gatt.disconnect();
    return dev;
  }
  const bt = { requestDevice: async (o) => { F.pedidoBT = o; return dispositivoFalso(); }, getDevices: async () => [], getAvailability: async () => true, addEventListener() {}, removeEventListener() {} };
  Object.defineProperty(navigator, "bluetooth", { value: bt, configurable: true });
})();
