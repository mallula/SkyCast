package com.tinyweatherworlds.app;

import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.os.Build;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Arrays;
import org.json.JSONObject;

/**
 * Keeps SkyCast up to date from its GitHub releases. A newer release is downloaded, checked and then installed: by itself
 * once the app is closed where Android allows that (Android 12 and later), otherwise after a tap on Update.
 */
class Updater {
    static final String RELEASES = "https://github.com/mallula/SkyCast/releases/";
    static final int REGULAR = 11, SOON = 12;
    private static final long PAUSE = 3600000L, LIMIT = 80 << 20;
    private static String problem = ""; // shown in the menu until the next try

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("update", Context.MODE_PRIVATE); }
    static boolean auto(Context c) { return prefs(c).getBoolean("auto", true); }
    static File file(Context c) { return new File(c.getFilesDir(), "update.apk"); }
    static String version(Context c) { try { return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionName; } catch (Exception e) { return "0"; } }

    /** The downloaded version waiting to be installed, or "". */
    static String ready(Context c) { String v = prefs(c).getString("ready", ""); return !v.isEmpty() && newer(v, version(c)) && file(c).exists() ? v : ""; }

    static String state(Context c) {
        try { return new JSONObject().put("version", version(c)).put("ready", ready(c)).put("auto", auto(c)).put("alone", alone(c)).put("allowed", allowed(c)).put("waiting", waiting(c)).put("problem", problem).put("checked", prefs(c).getLong("checked", 0)).toString(); } catch (Exception e) { return "{}"; }
    }

    /** 1.10 is newer than 1.9. */
    static boolean newer(String a, String b) {
        String[] x = a.split("\\."), y = b.split("\\.");
        for (int i = 0; i < Math.max(x.length, y.length); i++) { int p = part(x, i), q = part(y, i); if (p != q) return p > q; } return false;
    }
    private static int part(String[] v, int i) { try { return i < v.length ? Integer.parseInt(v[i].replaceAll("\\D.*", "")) : 0; } catch (NumberFormatException e) { return 0; } }

    /** Looks for a newer release and downloads it. Call it away from the main thread. */
    static synchronized void check(Context c, boolean now) {
        if (!now && (!auto(c) || Math.abs(System.currentTimeMillis() - prefs(c).getLong("checked", 0)) < PAUSE)) return;
        File part = new File(c.getFilesDir(), "update.part");
        try {
            HttpURLConnection h = open(RELEASES + "latest"); h.setInstanceFollowRedirects(false); String to; try { h.getResponseCode(); to = h.getHeaderField("Location"); } finally { h.disconnect(); }
            int at = to == null ? -1 : to.indexOf("/releases/tag/v"); if (at < 0) throw new IOException("no release"); String v = to.substring(at + 15);
            if (!v.matches("[0-9]+(\\.[0-9]+)*")) throw new IOException("odd version"); problem = "";
            if (newer(v, version(c)) && !v.equals(ready(c))) {
                download(RELEASES + "download/v" + v + "/skycast.apk", part);
                if (!genuine(c, part)) { problem = "refused"; android.util.Log.w("SkyUpdate", "refused " + v); }
                else { prefs(c).edit().remove("ready").commit(); if (!part.renameTo(file(c))) throw new IOException("rename"); prefs(c).edit().putString("ready", v).commit(); }
            }
            prefs(c).edit().putLong("checked", System.currentTimeMillis()).apply();
        } catch (Exception e) { problem = "offline"; android.util.Log.w("SkyUpdate", e.toString()); } finally { part.delete(); }
    }

    private static HttpURLConnection open(String u) throws IOException { HttpURLConnection h = (HttpURLConnection) new URL(u).openConnection(); h.setConnectTimeout(15000); h.setReadTimeout(20000); return h; }

    private static void download(String u, File to) throws IOException {
        HttpURLConnection h = open(u);
        try {
            if (h.getResponseCode() != 200) throw new IOException("HTTP " + h.getResponseCode()); long size = h.getContentLength(), n = 0; InputStream in = h.getInputStream(); OutputStream out = new FileOutputStream(to);
            try { byte[] b = new byte[32768]; for (int k; (k = in.read(b)) > 0; ) { if ((n += k) > LIMIT) throw new IOException("too large"); out.write(b, 0, k); } } finally { out.close(); }
            if (size > 0 && n != size) throw new IOException("cut short");
        } finally { h.disconnect(); }
    }

    /** Only a later SkyCast signed with the same key as this one. Android checks the signature again when installing. */
    @SuppressWarnings("deprecation")
    private static boolean genuine(Context c, File f) {
        try {
            PackageManager m = c.getPackageManager(); PackageInfo a = m.getPackageArchiveInfo(f.getPath(), PackageManager.GET_SIGNATURES), b = m.getPackageInfo(c.getPackageName(), PackageManager.GET_SIGNATURES);
            return a != null && a.packageName.equals(b.packageName) && a.versionCode > b.versionCode && a.signatures != null && a.signatures.length > 0 && Arrays.equals(a.signatures, b.signatures);
        } catch (Exception e) { return false; }
    }

    // ---------- installing ----------
    /** Whether the phone lets SkyCast install its own updates; Android asks for this once. */
    static boolean allowed(Context c) {
        if (Build.VERSION.SDK_INT < 26) return true;
        try { return (Boolean) PackageManager.class.getMethod("canRequestPackageInstalls").invoke(c.getPackageManager()); } catch (Exception e) { return false; }
    }
    /** Whether updates can install without a question. */
    static boolean alone(Context c) { return Build.VERSION.SDK_INT >= 31 && allowed(c); }

    static synchronized void install(Context c) {
        PackageInstaller.Session s = null;
        try {
            if (ready(c).isEmpty()) return; File f = file(c); PackageInstaller p = c.getPackageManager().getPackageInstaller(); for (PackageInstaller.SessionInfo i : p.getMySessions()) try { p.abandonSession(i.getSessionId()); } catch (Exception e) { /* already gone */ }
            PackageInstaller.SessionParams o = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL); o.setAppPackageName(c.getPackageName()); o.setSize(f.length());
            if (Build.VERSION.SDK_INT >= 31) try { PackageInstaller.SessionParams.class.getMethod("setRequireUserAction", int.class).invoke(o, 2); } catch (Exception e) { /* Android will ask */ }
            int id = p.createSession(o); s = p.openSession(id); InputStream in = new FileInputStream(f); OutputStream out = s.openWrite("skycast", 0, f.length());
            try { byte[] b = new byte[65536]; for (int k; (k = in.read(b)) > 0; ) out.write(b, 0, k); s.fsync(out); } finally { out.close(); in.close(); }
            Intent i = new Intent(c, UpdateReceiver.class).setAction(UpdateReceiver.RESULT); // Android fills in the outcome, so this one must stay changeable
            s.commit(PendingIntent.getBroadcast(c, id, i, PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? 0x02000000 : 0)).getIntentSender());
        } catch (Exception e) { android.util.Log.w("SkyUpdate", e); failed(c); } finally { if (s != null) s.close(); }
    }

    /** "Later" was tapped: nothing installs by itself for a day. */
    static void later(Context c) { prefs(c).edit().putLong("later", System.currentTimeMillis()).apply(); }
    static boolean waiting(Context c) { return Math.abs(System.currentTimeMillis() - prefs(c).getLong("later", 0)) < 24 * 3600000L; }

    static void failed(Context c) { problem = "failed"; MainActivity.updateChanged(true); }
    /** The new version is in place. */
    static void done(Context c) { file(c).delete(); prefs(c).edit().remove("ready").remove("wanted").apply(); schedule(c); }

    // ---------- in the background ----------
    static void schedule(Context c) {
        JobScheduler j = (JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE); if (!auto(c)) { j.cancel(REGULAR); j.cancel(SOON); return; }
        for (JobInfo i : j.getAllPendingJobs()) if (i.getId() == REGULAR) return;
        j.schedule(new JobInfo.Builder(REGULAR, new ComponentName(c, UpdateJob.class)).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPeriodic(12 * 3600000L).build());
    }
    /** The app was left: if an update is waiting and may install by itself, do it in a little while. */
    static void left(Context c) {
        if (auto(c) && alone(c) && !waiting(c) && !ready(c).isEmpty()) ((JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE)).schedule(new JobInfo.Builder(SOON, new ComponentName(c, UpdateJob.class)).setMinimumLatency(60000).setOverrideDeadline(15 * 60000L).build());
    }
}
