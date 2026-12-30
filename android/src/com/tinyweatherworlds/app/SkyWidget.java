package com.tinyweatherworlds.app;

import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.os.Build;
import android.os.Bundle;
import android.util.Base64;
import android.util.DisplayMetrics;
import android.widget.RemoteViews;
import java.io.File;
import java.io.FileOutputStream;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * The home screen widget. The app hands over its places and pictures of their islands; the widget fetches the weather
 * itself about every half hour, so it stays right while the app is closed.
 */
public class SkyWidget extends AppWidgetProvider {
    static final int NOW = 1, REGULAR = 2;
    static final long FRESH = 25 * 60000L;

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("widget", Context.MODE_PRIVATE); }
    static int[] ids(Context c) { return AppWidgetManager.getInstance(c).getAppWidgetIds(new ComponentName(c, SkyWidget.class)); }

    @Override public void onUpdate(final Context c, AppWidgetManager m, int[] ids) { later(c, true); }
    @Override public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle o) { later(c, false); }
    @Override public void onDeleted(Context c, int[] ids) { SharedPreferences.Editor e = prefs(c).edit(); for (int id : ids) e.remove("on" + id); e.apply(); }
    @Override public void onDisabled(Context c) { JobScheduler j = (JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE); j.cancel(NOW); j.cancel(REGULAR); }

    private void later(final Context c, final boolean check) {
        final PendingResult r = goAsync();
        new Thread(new Runnable() { @Override public void run() { try { drawAll(c); if (check) refreshIfOld(c); } catch (Exception e) { android.util.Log.w("SkyWidget", e); } finally { r.finish(); } } }).start();
    }

    /** The place a widget shows. A new widget takes the place just chosen in the app, or else the current location. */
    static synchronized String placeOf(Context c, int id) {
        SharedPreferences s = prefs(c); String k = s.getString("on" + id, null); if (k != null) return k;
        k = System.currentTimeMillis() - s.getLong("nextAt", 0) < 180000 ? s.getString("next", "me") : "me";
        if (!s.contains("place " + k)) k = s.getString("first", "me");
        if (s.contains("place " + k)) s.edit().putString("on" + id, k).remove("nextAt").apply(); return k;
    }

    static Set<String> shown(Context c) { Set<String> k = new LinkedHashSet<String>(); for (int id : ids(c)) k.add(placeOf(c, id)); return k; }

    // ---------- from the app ----------
    static void setState(Context c, String json) throws Exception {
        JSONObject j = new JSONObject(json); JSONArray a = j.getJSONArray("places"); SharedPreferences s = prefs(c); SharedPreferences.Editor e = s.edit();
        e.putString("theme", j.optString("theme", "phone")).putBoolean("fahrenheit", j.optBoolean("f"));
        for (int i = 0; i < a.length(); i++) {
            JSONObject p = a.getJSONObject(i); String k = p.getString("key"), old = s.getString("place " + k, null); if (i == 0) e.putString("first", k);
            if (old != null) { JSONObject o = new JSONObject(old); if (Math.abs(o.getDouble("lat") - p.getDouble("lat")) + Math.abs(o.getDouble("lon") - p.getDouble("lon")) > .05) e.remove("wx " + k).remove("at " + k); } // moved to another town
            e.putString("place " + k, p.toString());
        }
        e.apply(); if (ids(c).length > 0) { drawAll(c); refreshIfOld(c); }
    }

    static File picture(Context c, String key, String when) { return new File(c.getFilesDir(), "island_" + key.replaceAll("[^\\w.-]", "_") + "_" + when.replaceAll("\\W", "") + ".webp"); }
    static void setPicture(Context c, String key, String when, String data) throws Exception {
        File f = picture(c, key, when), t = new File(f.getPath() + ".new"); FileOutputStream o = new FileOutputStream(t); try { o.write(Base64.decode(data, Base64.DEFAULT)); } finally { o.close(); }
        if (!t.renameTo(f)) throw new java.io.IOException("rename"); if (ids(c).length > 0) drawAll(c);
    }

    /** Asks the home screen to place a widget (Android 8 and later). False when it does not offer that. */
    static boolean pin(final Context c, final String key) {
        if (Build.VERSION.SDK_INT < 26) return false;
        prefs(c).edit().putString("next", key).putLong("nextAt", System.currentTimeMillis()).commit();
        try {
            AppWidgetManager m = AppWidgetManager.getInstance(c); if (!(Boolean) AppWidgetManager.class.getMethod("isRequestPinAppWidgetSupported").invoke(m)) return false;
            Thread t = new Thread(new Runnable() { @Override public void run() { try { fetch(c, key); } catch (Exception e) { /* it follows after placing */ } } }); t.start(); t.join(4000); // so the preview shows today's weather
            Bundle b = new Bundle(); try { b.putParcelable("appWidgetPreview", view(c, 0, key, 300, 140)); } catch (Exception e) { /* the stock picture will do */ }
            return (Boolean) AppWidgetManager.class.getMethod("requestPinAppWidget", ComponentName.class, Bundle.class, PendingIntent.class).invoke(m, new ComponentName(c, SkyWidget.class), b, null);
        } catch (Exception e) { return false; }
    }

    // ---------- weather ----------
    static void refreshIfOld(Context c) {
        JobScheduler j = (JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE); ComponentName s = new ComponentName(c, WidgetJob.class);
        boolean set = false; for (JobInfo i : j.getAllPendingJobs()) if (i.getId() == REGULAR) set = true;
        if (!set) j.schedule(new JobInfo.Builder(REGULAR, s).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPeriodic(30 * 60000L).build());
        for (String k : shown(c)) if (System.currentTimeMillis() - prefs(c).getLong("at " + k, 0) > FRESH) { j.schedule(new JobInfo.Builder(NOW, s).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).build()); return; }
    }

    /** Fetches what is due, then redraws. False if a place could not be reached. */
    static boolean refresh(Context c) {
        boolean ok = true;
        for (String k : shown(c)) try {
            fetch(c, k);
        } catch (Exception e) { ok = false; }
        drawAll(c); return ok;
    }

    private static void fetch(Context c, String k) throws Exception {
        String p = prefs(c).getString("place " + k, null); if (p == null || System.currentTimeMillis() - prefs(c).getLong("at " + k, 0) < FRESH - 600000) return;
        JSONObject o = new JSONObject(p); String w = Weather.fetch(o.getDouble("lat"), o.getDouble("lon")); prefs(c).edit().putString("wx " + k, w).putLong("at " + k, System.currentTimeMillis()).apply();
    }

    // ---------- drawing ----------
    static synchronized void drawAll(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c); boolean tall = c.getResources().getConfiguration().orientation != Configuration.ORIENTATION_LANDSCAPE;
        for (int id : ids(c)) {
            Bundle o = m.getAppWidgetOptions(id); int w = o.getInt(tall ? AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH : AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH), h = o.getInt(tall ? AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT : AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT);
            try { m.updateAppWidget(id, view(c, id, placeOf(c, id), w > 40 ? w : 300, h > 30 ? h : 140)); } catch (Exception e) { android.util.Log.w("SkyWidget", e); }
        }
    }

    static RemoteViews view(Context c, int id, String key, int w, int h) throws Exception {
        SharedPreferences s = prefs(c); String raw = s.getString("place " + key, null), wx = s.getString("wx " + key, null); long at = s.getLong("at " + key, 0), now = System.currentTimeMillis();
        JSONObject p = raw == null ? new JSONObject() : new JSONObject(raw); Weather q = wx == null ? null : Weather.at(wx, now); String name = p.optString("name", "SkyCast");
        String note = raw == null ? "Tap to choose a place" : q != null && now - at > 95 * 60000L ? "Updated " + new SimpleDateFormat(now - at > 20 * 3600000L ? "EEE h a" : "h:mm a", Locale.ENGLISH).format(new Date(at)) : null;
        String theme = s.getString("theme", "phone"); boolean dark = theme.equals("dark") || (theme.equals("phone") && (c.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES);
        DisplayMetrics d = c.getResources().getDisplayMetrics(); float k = Math.min(d.density, 1000f / Math.max(w, h)); // big enough to be sharp, small enough to send to the home screen
        Bitmap b = WidgetArt.draw(c, Math.round(w * k), Math.round(h * k), k, name, p.optString("kind", "city"), q, island(c, key, q), dark, s.getBoolean("fahrenheit", false), note);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget); v.setImageViewBitmap(R.id.picture, b);
        v.setContentDescription(R.id.picture, q == null ? name : name + ", " + WidgetArt.degrees(q.temp, s.getBoolean("fahrenheit", false)) + ", " + q.say());
        Intent i = new Intent(c, MainActivity.class).setAction("open " + key).putExtra("place", key).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        v.setOnClickPendingIntent(R.id.widget, PendingIntent.getActivity(c, id, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE)); return v;
    }

    private static Bitmap island(Context c, String key, Weather q) {
        String when = q == null || q.height > .22 ? "day" : q.height > -.03 ? "dusk" : "night"; File f = picture(c, key, when + "snow");
        if (q == null || q.depth < 1 || !f.exists()) f = picture(c, key, when); return f.exists() ? BitmapFactory.decodeFile(f.getPath()) : null;
    }
}
