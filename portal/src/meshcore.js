/* ───────────────────────── MeshCore: radio compañera por USB o Bluetooth ─────────────────────────
   MeshCore es otra red LoRa en malla, con su propio firmware y su propio protocolo: no se entiende
   por aire con los nodos LoRa Mesh. Su firmware "companion radio" atiende a una aplicación por
   USB (serie) o Bluetooth (servicio UART de Nordic) con un protocolo de tramas binarias.
   Este módulo habla ese protocolo. Está escrito a partir de la documentación pública
   (docs.meshcore.io/companion_protocol) y de la biblioteca meshcore.js de Liam Cottle (licencia MIT).
   Diferencias con esa biblioteca: un comando por vez con tiempo de espera (si el nodo no contesta,
   el portal no queda colgado), y sin dependencias de Node. */

export const NUS = "6e400001-b5a3-f393-e0a9-e50e24dcca9e";
export const NUS_RX = "6e400002-b5a3-f393-e0a9-e50e24dcca9e"; /* el portal escribe acá */
export const NUS_TX = "6e400003-b5a3-f393-e0a9-e50e24dcca9e"; /* el nodo avisa acá */
export const PROTO = 3;

export const CMD = { AppStart: 1, SendTxtMsg: 2, SendChannelTxtMsg: 3, GetContacts: 4, GetDeviceTime: 5, SetDeviceTime: 6, SendSelfAdvert: 7, SetAdvertName: 8, SyncNextMessage: 10, SetRadioParams: 11, SetTxPower: 12, ResetPath: 13, SetAdvertLatLon: 14, RemoveContact: 15, Reboot: 19, GetBatteryVoltage: 20, DeviceQuery: 22, GetChannel: 31, SetChannel: 32, GetStats: 56 };
export const RESP = { Ok: 0, Err: 1, ContactsStart: 2, Contact: 3, EndOfContacts: 4, SelfInfo: 5, Sent: 6, ContactMsgRecv: 7, ChannelMsgRecv: 8, CurrTime: 9, NoMoreMessages: 10, BatteryVoltage: 12, DeviceInfo: 13, Disabled: 15, ContactMsgRecvV3: 16, ChannelMsgRecvV3: 17, ChannelInfo: 18, Stats: 24, ChannelDataRecv: 27 };
export const PUSH = { Advert: 0x80, PathUpdated: 0x81, SendConfirmed: 0x82, MsgWaiting: 0x83, RawData: 0x84, LogRxData: 0x88, NewAdvert: 0x8a };
export const ERRORES = { 1: "el nodo no conoce ese comando (firmware viejo)", 2: "no encontrado", 3: "la tabla está llena", 4: "el nodo no está listo", 5: "error de memoria del nodo", 6: "valor no válido" };
export const TIPOS = { 0: "Sin tipo", 1: "Chat", 2: "Repetidor", 3: "Sala", 4: "Sensor" };
/* clave del canal público que trae todo nodo MeshCore (documentación oficial) */
export const PUBLICO = "8b3387e9c5cdea6ac9e5edbaa115cd72";

const te = new TextEncoder(), td = new TextDecoder();
export const hex = (u) => Array.from(u || [], (b) => b.toString(16).padStart(2, "0")).join("");
export const deHex = (s) => new Uint8Array(String(s).match(/../g).map((x) => parseInt(x, 16)));
export const bytesTexto = (s) => te.encode(String(s)).length;

class Escritor {
  constructor() { this.b = []; }
  u8(v) { this.b.push(v & 255); return this; }
  u32(v) { v >>>= 0; this.b.push(v & 255, (v >>> 8) & 255, (v >>> 16) & 255, v >>> 24); return this; }
  i32(v) { return this.u32(v | 0); }
  bytes(u) { for (const x of u) this.b.push(x); return this; }
  str(s) { return this.bytes(te.encode(String(s))); }
  cstr(s, n) { const u = te.encode(String(s)).slice(0, n - 1), o = new Uint8Array(n); o.set(u); return this.bytes(o); }
  fin() { return new Uint8Array(this.b); }
}
class Lector {
  constructor(u) { this.u = u; this.i = 0; }
  quedan() { return Math.max(0, this.u.length - this.i); }
  u8() { return this.i < this.u.length ? this.u[this.i++] : 0; }
  i8() { const v = this.u8(); return v > 127 ? v - 256 : v; }
  u16() { return this.u8() | (this.u8() << 8); }
  i16() { const v = this.u16(); return v > 32767 ? v - 65536 : v; }
  u32() { return (this.u8() | (this.u8() << 8) | (this.u8() << 16) | (this.u8() << 24)) >>> 0; }
  i32() { return this.u32() | 0; }
  bytes(n) { const o = this.u.slice(this.i, this.i + n); this.i += n; return o; }
  cstr(n) { const b = this.bytes(n), z = b.indexOf(0); return td.decode(z >= 0 ? b.slice(0, z) : b); }
  str() { return td.decode(this.bytes(this.quedan())); }
}

/* Traduce una trama del nodo a un objeto. */
export function decodificar(f) {
  const r = new Lector(f), c = r.u8(), o = { c };
  switch (c) {
    case RESP.Err: o.err = r.quedan() ? r.u8() : 0; break;
    case RESP.ContactsStart: o.cuantos = r.u32(); break;
    case RESP.Contact: case PUSH.NewAdvert: Object.assign(o, contacto(r)); break;
    case RESP.EndOfContacts: o.ultimo = r.u32(); break;
    case RESP.SelfInfo:
      Object.assign(o, { tipo: r.u8(), tx: r.u8(), txMax: r.u8(), clave: hex(r.bytes(32)), lat: r.i32() / 1e6, lon: r.i32() / 1e6 });
      r.bytes(3); o.manual = !!r.u8();
      Object.assign(o, { freq: r.u32() / 1000, bw: r.u32() / 1000, sf: r.u8(), cr: r.u8(), nombre: r.str() });
      break;
    case RESP.Sent: Object.assign(o, { inund: r.i8() === 1, crc: r.u32(), espera: r.u32() }); break;
    case RESP.ContactMsgRecv: case RESP.ContactMsgRecvV3: {
      if (c === RESP.ContactMsgRecvV3) { o.snr = r.i8() / 4; r.bytes(2); }
      Object.assign(o, { de: hex(r.bytes(6)), saltos: r.u8(), tt: r.u8(), ts: r.u32() });
      if (o.tt === 2) o.autor = hex(r.bytes(4)); /* mensaje de una sala: lleva el comienzo de la clave de quien lo escribió */
      o.texto = r.str(); break;
    }
    case RESP.ChannelMsgRecv: case RESP.ChannelMsgRecvV3:
      if (c === RESP.ChannelMsgRecvV3) { o.snr = r.i8() / 4; r.bytes(2); }
      Object.assign(o, { canal: r.u8(), saltos: r.u8(), tt: r.u8(), ts: r.u32(), texto: r.str() }); break;
    case RESP.CurrTime: o.ts = r.u32(); break;
    case RESP.BatteryVoltage: o.mv = r.u16(); break;
    case RESP.DeviceInfo:
      o.ver = r.u8();
      if (o.ver >= 3) { o.maxContactos = r.u8() * 2; o.maxCanales = r.u8(); o.pin = r.u32(); o.compilado = r.cstr(12); o.modelo = r.cstr(40); o.version = r.cstr(20); }
      else { r.bytes(6); o.compilado = r.cstr(12); o.modelo = r.str(); }
      break;
    case RESP.ChannelInfo: o.idx = r.u8(); o.nombre = r.cstr(32); o.secreto = hex(r.bytes(r.quedan())); break;
    case RESP.Stats: o.tipo = r.u8(); if (o.tipo === 0) Object.assign(o, { mv: r.u16(), activo: r.u32(), errores: r.u16(), cola: r.u8() }); else if (o.tipo === 1) Object.assign(o, { ruido: r.i16(), rssi: r.i8(), snr: r.i8() / 4, txSeg: r.u32(), rxSeg: r.u32() }); break;
    case PUSH.Advert: case PUSH.PathUpdated: o.clave = hex(r.bytes(32)); break;
    case PUSH.SendConfirmed: o.ack = r.u32(); o.ida = r.u32(); break;
    case PUSH.LogRxData: o.snr = r.i8() / 4; o.rssi = r.i8(); break;
  }
  return o;
}
function contacto(r) {
  const o = { clave: hex(r.bytes(32)), tipo: r.u8(), flags: r.u8(), ruta: r.i8() };
  r.bytes(64);
  Object.assign(o, { nombre: r.cstr(32), anuncio: r.u32(), lat: r.i32() / 1e6, lon: r.i32() / 1e6, mod: r.u32() });
  return o;
}

/* ── transportes: { enviar(trama), cerrar(), alRecibir(fn), alCerrar(fn), tipo, nombre } ── */
/* USB: el nodo usa tramas "<" + largo (16 bits) + datos hacia él y ">" + largo + datos desde él */
export async function abrirSerie(puerto) {
  const port = puerto || await navigator.serial.requestPort({ filters: [] });
  await port.open({ baudRate: 115200 });
  let rx = () => {}, fin = () => {}, cerrado = false, buf = new Uint8Array(0);
  const lector = port.readable.getReader();
  const terminar = () => { if (cerrado) return; cerrado = true; fin(); };
  (async () => {
    try {
      for (;;) {
        const { value, done } = await lector.read();
        if (done) break;
        const n = new Uint8Array(buf.length + value.length); n.set(buf); n.set(value, buf.length); buf = n;
        while (buf.length >= 3) {
          if (buf[0] !== 0x3e) { buf = buf.slice(1); continue; } /* basura (mensajes de arranque del nodo): se salta */
          const largo = buf[1] | (buf[2] << 8);
          if (!largo || largo > 300) { buf = buf.slice(1); continue; }
          if (buf.length < 3 + largo) break;
          const f = buf.slice(3, 3 + largo); buf = buf.slice(3 + largo);
          try { rx(f); } catch (e) { console.warn("MeshCore:", e); }
        }
      }
    } catch (e) { /* el puerto se cerró o se desenchufó */ }
    try { lector.releaseLock(); } catch (e) {}
    terminar();
  })();
  port.addEventListener && port.addEventListener("disconnect", terminar);
  const info = port.getInfo ? port.getInfo() : {};
  return {
    tipo: "serial", nombre: "USB", info,
    async enviar(f) { const w = port.writable.getWriter(); try { const o = new Uint8Array(3 + f.length); o[0] = 0x3c; o[1] = f.length & 255; o[2] = f.length >> 8; o.set(f, 3); await w.write(o); } finally { w.releaseLock(); } },
    async cerrar() { cerrado = true; try { await lector.cancel(); } catch (e) {} try { lector.releaseLock(); } catch (e) {} try { await port.close(); } catch (e) {} fin(); },
    alRecibir(fn) { rx = fn; }, alCerrar(fn) { fin = fn; },
  };
}
/* Bluetooth: servicio UART de Nordic; cada escritura y cada aviso es una trama entera */
export async function abrirBLE(disp) {
  const dev = disp || await navigator.bluetooth.requestDevice({ filters: [{ services: [NUS] }, { namePrefix: "MeshCore" }], optionalServices: [NUS] });
  let rx = () => {}, fin = () => {}, cerrado = false;
  const terminar = () => { if (cerrado) return; cerrado = true; fin(); };
  dev.addEventListener("gattserverdisconnected", terminar);
  const gatt = await dev.gatt.connect();
  const svc = await gatt.getPrimaryService(NUS);
  const chRx = await svc.getCharacteristic(NUS_RX), chTx = await svc.getCharacteristic(NUS_TX);
  chTx.addEventListener("characteristicvaluechanged", (e) => { const v = e.target.value; try { rx(new Uint8Array(v.buffer, v.byteOffset, v.byteLength).slice()); } catch (er) { console.warn("MeshCore:", er); } });
  await chTx.startNotifications();
  let cola = Promise.resolve(); /* el Bluetooth no admite dos escrituras a la vez */
  return {
    tipo: "bluetooth", nombre: dev.name || "Bluetooth", id: dev.id, dev,
    enviar(f) { const p = cola.then(() => (chRx.writeValueWithResponse ? chRx.writeValueWithResponse(f) : chRx.writeValue(f))); cola = p.catch(() => {}); return p; },
    async cerrar() { cerrado = true; try { gatt.disconnect(); } catch (e) {} fin(); },
    alRecibir(fn) { rx = fn; }, alCerrar(fn) { fin = fn; },
  };
}

/* ── el cliente ── */
export class MeshCore {
  constructor(tr) {
    this.tr = tr; this.oy = new Map(); this.cola = Promise.resolve(); this.espera = null; this.cerrado = false;
    tr.alRecibir((f) => this._rx(f));
    tr.alCerrar(() => { this.cerrado = true; if (this.espera) this.espera.mal(new Error("se cortó la conexión")); this._ev("cerrado"); });
  }
  on(ev, fn) { if (!this.oy.has(ev)) this.oy.set(ev, []); this.oy.get(ev).push(fn); return this; }
  _ev(ev, x) { for (const fn of this.oy.get(ev) || []) { try { fn(x); } catch (e) { console.warn("MeshCore:", e); } } }
  _rx(f) {
    if (!f || !f.length) return;
    const o = decodificar(f);
    this._ev("trama", o);
    if (o.c >= 0x80) { /* avisos que el nodo manda solo */
      if (o.c === PUSH.MsgWaiting) this._ev("hayMensajes");
      else if (o.c === PUSH.SendConfirmed) this._ev("confirmado", o);
      else if (o.c === PUSH.Advert || o.c === PUSH.PathUpdated) this._ev("anuncio", o);
      else if (o.c === PUSH.NewAdvert) this._ev("nuevoContacto", o);
      else if (o.c === PUSH.LogRxData) this._ev("rx", o);
      return;
    }
    const w = this.espera;
    if (w && w.acepta(o)) return;
  }
  /* Manda un comando y espera la respuesta. "fin" decide con cada trama si ya terminó
     (devuelve undefined para seguir esperando). Un solo comando por vez: así lo pide el nodo. */
  pedir(trama, fin, ms = 6000) {
    const p = this.cola.then(() => new Promise((ok, mal) => {
      if (this.cerrado) return mal(new Error("sin conexión con el nodo MeshCore"));
      const to = setTimeout(() => { this.espera = null; mal(new Error("el nodo MeshCore no contestó")); }, ms);
      this.espera = {
        acepta: (o) => {
          if (o.c === RESP.Err) { clearTimeout(to); this.espera = null; const e = new Error("el nodo respondió con un error: " + (ERRORES[o.err] || "código " + o.err)); e.codigo = o.err; mal(e); return true; }
          let r; try { r = fin(o); } catch (e) { clearTimeout(to); this.espera = null; mal(e); return true; }
          if (r === undefined) return false;
          clearTimeout(to); this.espera = null; ok(r); return true;
        },
        mal: (e) => { clearTimeout(to); this.espera = null; mal(e); },
      };
      Promise.resolve(this.tr.enviar(trama)).catch((e) => { if (this.espera) this.espera.mal(e); });
    }));
    this.cola = p.catch(() => {});
    return p;
  }
  _ok(trama) { return this.pedir(trama, (o) => (o.c === RESP.Ok ? true : undefined)); }

  presentarse(app = "OPEN SOURCE PARIZ") { return this.pedir(new Escritor().u8(CMD.AppStart).u8(PROTO).bytes(new Uint8Array(6)).str(app).fin(), (o) => (o.c === RESP.SelfInfo ? o : undefined)); }
  consultar() { return this.pedir(new Escritor().u8(CMD.DeviceQuery).u8(PROTO).fin(), (o) => (o.c === RESP.DeviceInfo ? o : undefined)); }
  ponerHora(seg = Math.floor(Date.now() / 1000)) { return this._ok(new Escritor().u8(CMD.SetDeviceTime).u32(seg).fin()); }
  contactos() {
    const lista = [];
    return this.pedir(new Escritor().u8(CMD.GetContacts).fin(), (o) => {
      if (o.c === RESP.Contact) { lista.push(o); return undefined; }
      if (o.c === RESP.EndOfContacts) return lista;
      return undefined;
    }, 20000);
  }
  canal(i) { return this.pedir(new Escritor().u8(CMD.GetChannel).u8(i).fin(), (o) => (o.c === RESP.ChannelInfo ? o : undefined), 4000); }
  fijarCanal(i, nombre, secreto) { return this._ok(new Escritor().u8(CMD.SetChannel).u8(i).cstr(nombre, 32).bytes(typeof secreto === "string" ? deHex(secreto) : secreto).fin()); }
  siguienteMensaje() { return this.pedir(new Escritor().u8(CMD.SyncNextMessage).fin(), (o) => ([RESP.ContactMsgRecv, RESP.ContactMsgRecvV3, RESP.ChannelMsgRecv, RESP.ChannelMsgRecvV3, RESP.ChannelDataRecv].includes(o.c) ? o : o.c === RESP.NoMoreMessages ? null : undefined)); }
  async mensajesEnEspera(max = 200) { const r = []; for (let i = 0; i < max; i++) { const m = await this.siguienteMensaje(); if (!m) break; if (m.texto !== undefined) r.push(m); } return r; }
  enviarDirecto(clave, texto, intento = 0) {
    const pk = typeof clave === "string" ? deHex(clave) : clave;
    return this.pedir(new Escritor().u8(CMD.SendTxtMsg).u8(0).u8(intento).u32(Math.floor(Date.now() / 1000)).bytes(pk.slice(0, 6)).str(texto).fin(), (o) => (o.c === RESP.Sent ? o : undefined));
  }
  enviarCanal(i, texto) { return this._ok(new Escritor().u8(CMD.SendChannelTxtMsg).u8(0).u8(i).u32(Math.floor(Date.now() / 1000)).str(texto).fin()); }
  bateria() { return this.pedir(new Escritor().u8(CMD.GetBatteryVoltage).fin(), (o) => (o.c === RESP.BatteryVoltage ? o.mv : undefined)); }
  potencia(dbm) { return this._ok(new Escritor().u8(CMD.SetTxPower).u8(dbm).fin()); }
  radio(mhz, khz, sf, cr) { return this._ok(new Escritor().u8(CMD.SetRadioParams).u32(Math.round(mhz * 1000)).u32(Math.round(khz * 1000)).u8(sf).u8(cr).fin()); }
  nombre(s) { return this._ok(new Escritor().u8(CMD.SetAdvertName).str(s).fin()); }
  posicion(lat, lon) { return this._ok(new Escritor().u8(CMD.SetAdvertLatLon).i32(Math.round(lat * 1e6)).i32(Math.round(lon * 1e6)).fin()); }
  anunciar(aTodaLaRed) { return this._ok(new Escritor().u8(CMD.SendSelfAdvert).u8(aTodaLaRed ? 1 : 0).fin()); }
  borrarContacto(clave) { return this._ok(new Escritor().u8(CMD.RemoveContact).bytes(deHex(clave)).fin()); }
  reiniciarRuta(clave) { return this._ok(new Escritor().u8(CMD.ResetPath).bytes(deHex(clave)).fin()); }
  estadisticas(tipo = 0) { return this.pedir(new Escritor().u8(CMD.GetStats).u8(tipo).fin(), (o) => (o.c === RESP.Stats ? o : undefined), 3000); }
  cerrar() { this.cerrado = true; return this.tr.cerrar(); }
}
