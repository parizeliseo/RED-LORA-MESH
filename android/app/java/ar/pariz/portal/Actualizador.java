package ar.pariz.portal;

import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.util.Log;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Arrays;

/**
 * Actualizaciones automáticas desde el repositorio del proyecto.
 *
 * Al abrir la app (a los 20 segundos) y después cada 6 horas se lee publicado/actualizacion.json
 * del repositorio: dice qué versión del portal y de la app están publicadas, con el tamaño y la
 * huella SHA-256 de cada archivo.
 *
 *  · Portal (pantallas, conexión con el nodo, mapa, mensajes): si hay uno más nuevo se descarga
 *    solo, se comprueba la huella y se guarda dentro de la app. Se usa al volver a abrirla, o
 *    enseguida con «Reiniciar ahora». Si no arranca bien en 30 segundos se vuelve al que trae la
 *    app y esa versión no se vuelve a intentar.
 *  · App (la parte de Android: Bluetooth, USB, avisos): si hay una APK más nueva se descarga, se
 *    comprueba la huella y que esté firmada con la misma clave que la instalada, y se ofrece
 *    instalarla. Android pide siempre una confirmación para instalar: no se puede saltear.
 *
 * Solo se descarga del repositorio, por HTTPS, y nunca se usa un archivo cuya huella no coincida.
 */
class Actualizador {
    static final String TAG = "PARIZ-ACT";
    static final String BASE = "https://raw.githubusercontent.com/parizeliseo/RED-LORA-MESH/main/publicado/";
    static final long CADA = 6 * 3600 * 1000L, PRIMERA = 20 * 1000L, ESPERA_LISTO = 30 * 1000L;
    static final String ACCION_INSTALADA = "ar.pariz.portal.ACTUALIZACION_INSTALADA";

    final MainActivity a;
    final SharedPreferences sp;
    final File dir;
    final String incluido, versionApp;
    volatile boolean buscando, apkLista;
    volatile String error = "", portalNuevo = "", apkNueva = "", requiere = "";
    volatile long ultima;
    volatile String cargado = null; /* versión del portal descargado que se está mostrando */
    File apkArchivo;
    final Runnable vuelta = new Runnable() { public void run() { buscarEnSegundoPlano(); a.ui.postDelayed(this, CADA); } };
    final Runnable noArranco = new Runnable() { public void run() { volverAlIncluido(); } };

    Actualizador(MainActivity a) {
        this.a = a;
        this.sp = a.getSharedPreferences("actualizacion", Context.MODE_PRIVATE);
        this.dir = new File(a.getFilesDir(), "actualizacion");
        String inc = "0";
        try { inc = versionDe(leerInicio(a.getAssets().open("www/index.html"))); } catch (Exception e) { /* sin portal: no debería pasar */ }
        this.incluido = inc == null ? "0" : inc;
        String v = "0";
        try { v = a.getPackageManager().getPackageInfo(a.getPackageName(), 0).versionName; } catch (Exception e) { /* nunca */ }
        this.versionApp = v;
    }

    boolean auto() { return sp.getBoolean("auto", true); }
    void setAuto(boolean on) { sp.edit().putBoolean("auto", on).apply(); a.ui.removeCallbacks(vuelta); if (on) a.ui.postDelayed(vuelta, PRIMERA); avisar(); }
    void arrancar() { if (auto()) a.ui.postDelayed(vuelta, PRIMERA); }

    /* ── qué portal mostrar ── */
    File portalGuardado() {
        String ver = sp.getString("portal_ver", null), sha = sp.getString("portal_sha_local", null);
        if (ver == null || sha == null || !mayor(ver, incluido) || ver.equals(sp.getString("portal_malo", ""))) return null;
        File f = new File(dir, "portal.html");
        return f.isFile() ? f : null;
    }
    /** Lo llama el visor al pedir index.html: el descargado (comprobado una vez por apertura) o el incluido. */
    private volatile Boolean verificado = null;
    InputStream abrirPortal() throws Exception {
        File f = portalGuardado();
        if (f != null) {
            if (verificado == null) verificado = hex(sha256(leerTodo(new FileInputStream(f)))).equals(sp.getString("portal_sha_local", ""));
            if (verificado) { cargado = sp.getString("portal_ver", null); return new FileInputStream(f); }
            Log.w(TAG, "el portal guardado cambió: se usa el incluido");
        }
        cargado = null;
        return a.getAssets().open("www/index.html");
    }
    String activo() { File f = portalGuardado(); return f != null && Boolean.TRUE.equals(verificado) ? sp.getString("portal_ver", incluido) : incluido; }

    void cargoPagina() { a.ui.removeCallbacks(noArranco); if (cargado != null) a.ui.postDelayed(noArranco, ESPERA_LISTO); }
    void portalListo() { a.ui.removeCallbacks(noArranco); }
    void volverAlIncluido() {
        String ver = cargado; if (ver == null) return;
        Log.w(TAG, "el portal " + ver + " no arrancó: se vuelve al incluido " + incluido);
        sp.edit().putString("portal_malo", ver).remove("portal_ver").remove("portal_sha_local").apply();
        new File(dir, "portal.html").delete();
        cargado = null; verificado = null; portalNuevo = "";
        error = "El portal " + ver + " no arrancó bien: se volvió al " + incluido + ".";
        a.web.reload();
    }
    void aplicar() { verificado = null; a.ui.post(new Runnable() { public void run() { a.web.reload(); } }); }

    /* ── buscar ── */
    void buscarEnSegundoPlano() {
        if (buscando) return;
        buscando = true; error = ""; avisar();
        new Thread(new Runnable() { public void run() {
            try { buscar(); } catch (Exception e) { error = e.getMessage() == null ? e.toString() : e.getMessage(); Log.w(TAG, "buscar: " + error); }
            finally { buscando = false; avisar(); }
        } }, "actualizacion").start();
    }

    void buscar() throws Exception {
        JSONObject m = new JSONObject(new String(bajar(BASE + "actualizacion.json?t=" + System.currentTimeMillis(), 256 * 1024), "UTF-8"));
        if (m.optInt("formato") != 1) throw new Exception("aviso con un formato que esta app no conoce");
        ultima = System.currentTimeMillis();
        JSONObject min = m.optJSONObject("minimos");
        String minimo = min == null ? "0" : min.optString("android", "0");
        /* portal */
        JSONObject p = m.getJSONObject("portal");
        String pv = p.getString("version");
        if (mayor(pv, activo()) && !pv.equals(sp.getString("portal_malo", ""))) {
            portalNuevo = pv;
            if (mayor(minimo, versionApp)) requiere = minimo;
            else if (!pv.equals(sp.getString("portal_ver", ""))) {
                String arch = p.getString("archivo");
                if (!arch.matches("[\\w.-]+\\.html")) throw new Exception("aviso del portal incompleto");
                byte[] b = bajar(BASE + arch + "?v=" + Uri.encode(pv), 32 * 1024 * 1024);
                if (b.length != p.getLong("bytes") || !hex(sha256(b)).equals(p.getString("sha256"))) throw new Exception("el portal descargado no coincide con su huella: se descartó");
                String html = new String(b, "UTF-8");
                if (!pv.equals(versionDe(html.substring(0, Math.min(4000, html.length()))))) throw new Exception("el portal descargado no dice ser la versión " + pv);
                /* la capa de compatibilidad de Android va al principio, como al armar la app */
                String shim = new String(leerTodo(a.getAssets().open("www/shim.js")), "UTF-8").replace("</script", "<\\/script");
                if (!html.contains("<head>")) throw new Exception("el portal descargado no tiene el formato esperado");
                byte[] fin = html.replaceFirst("<head>", java.util.regex.Matcher.quoteReplacement("<head><script>" + shim + "</script>")).getBytes("UTF-8");
                dir.mkdirs();
                File tmp = new File(dir, "portal.parcial");
                FileOutputStream o = new FileOutputStream(tmp); o.write(fin); o.close();
                if (!tmp.renameTo(new File(dir, "portal.html"))) throw new Exception("no se pudo guardar el portal");
                sp.edit().putString("portal_ver", pv).putString("portal_sha_local", hex(sha256(fin))).apply();
                Log.i(TAG, "portal " + pv + " descargado y comprobado");
            }
        } else portalNuevo = "";
        /* app */
        JSONObject ap = m.optJSONObject("android");
        if (ap != null && mayor(ap.getString("version"), versionApp)) {
            apkNueva = ap.getString("version");
            if (auto() || apkArchivo != null) bajarApk(ap);
        } else { apkNueva = ""; apkLista = false; }
    }

    void bajarApk(JSONObject ap) throws Exception {
        String arch = ap.getString("archivo"), sha = ap.getString("sha256");
        if (!arch.matches("[\\w.-]+\\.apk")) throw new Exception("aviso de la app incompleto");
        File f = new File(new File(a.getCacheDir(), "actualizacion"), arch);
        if (!(f.isFile() && hex(sha256(leerTodo(new FileInputStream(f)))).equals(sha))) {
            byte[] b = bajar(BASE + arch, 200 * 1024 * 1024);
            if (b.length != ap.getLong("bytes") || !hex(sha256(b)).equals(sha)) throw new Exception("la app descargada no coincide con su huella: se descartó");
            f.getParentFile().mkdirs();
            FileOutputStream o = new FileOutputStream(f); o.write(b); o.close();
        }
        /* tiene que ser esta misma app y estar firmada con la misma clave: si no, ni se ofrece */
        PackageManager pm = a.getPackageManager();
        PackageInfo nueva = pm.getPackageArchiveInfo(f.getPath(), PackageManager.GET_SIGNATURES);
        PackageInfo actual = pm.getPackageInfo(a.getPackageName(), PackageManager.GET_SIGNATURES);
        if (nueva == null || !a.getPackageName().equals(nueva.packageName)) { f.delete(); throw new Exception("la APK descargada no es esta app"); }
        /* Android 7 y 8 no leen desde acá la firma v2/v3 de una APK sin instalar: ahí lo controla el
           propio instalador, que no deja instalar encima una APK firmada con otra clave */
        if (firmas(nueva).length > 0 && !Arrays.equals(firmas(nueva), firmas(actual))) { f.delete(); throw new Exception("la APK descargada no está firmada con la misma clave que la instalada: no se puede instalar encima"); }
        apkArchivo = f; apkLista = true;
        Notifier.show(a, "info", "", "Actualización lista", "Hay una versión nueva de la app (" + apkNueva + "). Abrila y tocá Instalar en el aviso de arriba.");
    }
    static byte[] firmas(PackageInfo p) { ByteArrayOutputStream o = new ByteArrayOutputStream(); if (p.signatures != null) for (Signature s : p.signatures) o.write(s.toByteArray(), 0, s.toByteArray().length); return o.toByteArray(); }

    /* ── instalar la APK: Android muestra su propia confirmación ── */
    void instalarApk() {
        if (apkArchivo == null || !apkArchivo.isFile()) { a.toastJs("Todavía no hay una versión descargada", "err"); return; }
        if (Build.VERSION.SDK_INT >= 26 && !a.getPackageManager().canRequestPackageInstalls()) {
            a.toastJs("Permití que OPEN SOURCE PARIZ instale actualizaciones y volvé a tocar Instalar", "info");
            try { a.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + a.getPackageName()))); } catch (Exception e) { /* sin esa pantalla */ }
            return;
        }
        new Thread(new Runnable() { public void run() {
            try {
                PackageInstaller pi = a.getPackageManager().getPackageInstaller();
                PackageInstaller.SessionParams sp2 = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
                sp2.setAppPackageName(a.getPackageName());
                int id = pi.createSession(sp2);
                PackageInstaller.Session s = pi.openSession(id);
                InputStream in = new FileInputStream(apkArchivo);
                OutputStream out = s.openWrite("app.apk", 0, apkArchivo.length());
                byte[] buf = new byte[65536]; int n;
                while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                s.fsync(out); out.close(); in.close();
                registrarRespuesta();
                Intent i = new Intent(ACCION_INSTALADA).setPackage(a.getPackageName());
                int fl = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? 33554432 /* FLAG_MUTABLE */ : 0);
                s.commit(PendingIntent.getBroadcast(a, id, i, fl).getIntentSender());
                s.close();
            } catch (Exception e) { a.toastJs("No se pudo instalar: " + e.getMessage(), "err"); }
        } }, "instalar").start();
    }
    private boolean registrado;
    void registrarRespuesta() {
        if (registrado) return; registrado = true;
        BroadcastReceiver r = new BroadcastReceiver() { @Override public void onReceive(Context c, Intent i) {
            int st = i.getIntExtra(PackageInstaller.EXTRA_STATUS, -999);
            if (st == PackageInstaller.STATUS_PENDING_USER_ACTION) {
                Intent conf = (Intent) i.getParcelableExtra(Intent.EXTRA_INTENT);
                if (conf != null) { conf.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); a.startActivity(conf); }
            } else if (st != PackageInstaller.STATUS_SUCCESS) {
                String msg = i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);
                a.toastJs("No se instaló la actualización" + (msg == null ? "" : ": " + msg), "err");
            }
        } };
        IntentFilter f = new IntentFilter(ACCION_INSTALADA);
        if (Build.VERSION.SDK_INT >= 33) a.registerReceiver(r, f, 4 /* RECEIVER_NOT_EXPORTED */); else a.registerReceiver(r, f);
    }

    /* ── estado para el portal ── */
    String estadoJson() {
        try {
            JSONObject e = new JSONObject();
            e.put("auto", auto()); e.put("buscando", buscando); e.put("ultima", ultima); e.put("error", error);
            JSONObject p = new JSONObject();
            p.put("incluido", incluido); p.put("activo", activo()); p.put("nuevo", portalNuevo.isEmpty() ? JSONObject.NULL : portalNuevo);
            String guardado = sp.getString("portal_ver", "");
            p.put("listo", !portalNuevo.isEmpty() && portalNuevo.equals(guardado) && !guardado.equals(activo()));
            if (!requiere.isEmpty()) p.put("requiere", requiere);
            e.put("portal", p);
            JSONObject ap = new JSONObject();
            ap.put("version", versionApp); ap.put("nuevo", apkNueva.isEmpty() ? JSONObject.NULL : apkNueva); ap.put("descargado", apkLista);
            e.put("programa", ap);
            return e.toString();
        } catch (Exception ex) { return "{}"; }
    }
    void avisar() { a.ev("actualizacion", estadoJson()); }

    /* ── ayudas ── */
    static byte[] bajar(String url, int maximo) throws Exception {
        if (!url.startsWith(BASE)) throw new Exception("dirección no permitida");
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(20000); c.setReadTimeout(60000); c.setRequestProperty("User-Agent", "OPEN-SOURCE-PARIZ");
        c.setUseCaches(false);
        try {
            int st = c.getResponseCode();
            if (st != 200) throw new Exception("HTTP " + st);
            if (c.getContentLength() > maximo) throw new Exception("archivo demasiado grande");
            InputStream in = c.getInputStream();
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            byte[] buf = new byte[65536]; int n, total = 0;
            while ((n = in.read(buf)) > 0) { total += n; if (total > maximo) throw new Exception("archivo demasiado grande"); o.write(buf, 0, n); }
            in.close();
            return o.toByteArray();
        } finally { c.disconnect(); }
    }
    static byte[] leerTodo(InputStream in) throws Exception {
        ByteArrayOutputStream o = new ByteArrayOutputStream(); byte[] buf = new byte[65536]; int n;
        try { while ((n = in.read(buf)) > 0) o.write(buf, 0, n); } finally { in.close(); }
        return o.toByteArray();
    }
    static String leerInicio(InputStream in) throws Exception {
        byte[] b = new byte[4000]; int n = 0, r;
        try { while (n < b.length && (r = in.read(b, n, b.length - n)) > 0) n += r; } finally { in.close(); }
        return new String(b, 0, n, "UTF-8");
    }
    static String versionDe(String t) {
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("<meta name=\"portal-version\" content=\"([^\"]+)\">").matcher(t);
        return m.find() ? m.group(1) : null;
    }
    static byte[] sha256(byte[] b) throws Exception { return MessageDigest.getInstance("SHA-256").digest(b); }
    static String hex(byte[] b) { StringBuilder s = new StringBuilder(); for (byte x : b) s.append(String.format("%02x", x & 0xff)); return s.toString(); }
    static boolean mayor(String a, String b) {
        String[] x = (a == null ? "0" : a.replaceFirst("^[vV]", "")).split("\\."), y = (b == null ? "0" : b.replaceFirst("^[vV]", "")).split("\\.");
        for (int i = 0; i < Math.max(x.length, y.length); i++) {
            int p = i < x.length ? num(x[i]) : 0, q = i < y.length ? num(y[i]) : 0;
            if (p != q) return p > q;
        }
        return false;
    }
    static int num(String s) { try { return Integer.parseInt(s.replaceAll("\\D.*$", "")); } catch (Exception e) { return 0; } }
}
