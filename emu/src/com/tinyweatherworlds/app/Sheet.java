package com.tinyweatherworlds.app;
import android.app.Instrumentation; import android.graphics.*; import android.os.Bundle; import java.io.*; import org.json.*;
/** Draws the widget in many weathers and sizes from made-up forecasts. */
public class Sheet extends Instrumentation {
    @Override public void onCreate(Bundle b) { super.onCreate(b); start(); }
    static String fake(double t, double rain, double snow, double cloud, int code, double depth, double dust) throws Exception {
        JSONObject h = new JSONObject(), d = new JSONObject(), c = new JSONObject(), j = new JSONObject(); String[] k = {"temperature_2m", "rain", "showers", "snowfall", "snow_depth", "weather_code", "cloud_cover"}; double[] v = {t, rain, 0, snow, depth, code, cloud};
        for (int i = 0; i < 7; i++) { JSONArray a = new JSONArray(); for (int n = 0; n < 72; n++) a.put(v[i]); h.put(k[i], a); } JSONArray du = new JSONArray(); for (int n = 0; n < 72; n++) du.put(dust); j.put("dust", du);
        d.put("time", new JSONArray("[\"2026-12-25\",\"2026-12-26\",\"2026-12-27\"]")).put("temperature_2m_max", new JSONArray(new double[]{t + 6, t + 6, t + 6})).put("temperature_2m_min", new JSONArray(new double[]{t - 7, t - 7, t - 7})).put("sunrise", new JSONArray("[\"2026-12-25T06:40\",\"2026-12-26T06:40\",\"2026-12-27T06:40\"]")).put("sunset", new JSONArray("[\"2026-12-25T17:45\",\"2026-12-26T17:45\",\"2026-12-27T17:45\"]")).put("daylight_duration", new JSONArray("[39900,39900,39900]"));
        c.put("time", "2026-12-25T00:00").put("interval", 900).put("temperature_2m", t).put("wind_speed_10m", 18).put("cloud_cover", cloud).put("rain", 0).put("showers", 0).put("snowfall", 0);
        return j.put("utc_offset_seconds", 0).put("hourly", h).put("daily", d).put("current", c).toString();
    }
    @Override public void onStart() {
        Bundle r = new Bundle();
        try {
            android.content.Context x = getTargetContext(); File out = new File(x.getFilesDir(), "sheet"); out.mkdirs(); long day = 1798156800000L; // 25 Dec 2026, 00:00 UTC
            Object[][] w = {{"clear", 12.0, fake(27, 0, 0, 5, 1, 0, 0), "city"}, {"cloudy", 13.0, fake(24, 0, 0, 60, 2, 0, 0), "country"}, {"rain", 15.0, fake(23, 5, 0, 95, 63, 0, 0), "coast"}, {"storm", 21.0, fake(23, 9, 0, 98, 95, 0, 0), "city"}, {"dusk", 17.4, fake(25, 0, 0, 30, 2, 0, 0), "city"}, {"night", 22.8, fake(21, 0, 0, 5, 0, 0, 0), "city"}, {"snow", 11.0, fake(-4, 0, 1.4, 90, 73, .2, 0), "mount"}, {"fog", 8.0, fake(12, 0, 0, 80, 45, 0, 0), "country"}, {"dust", 13.0, fake(38, 0, 0, 20, 1, 0, 900), "desert"}};
            for (int i = 0; i < w.length; i++) {
                Weather q = Weather.at((String) w[i][2], day + (long) ((Double) w[i][1] * 3600000)); if (q == null) throw new Exception("no weather " + w[i][0]);
                Bitmap is = SkyWidget.picture(x, "me", q.height > .22 ? "day" : q.height > -.03 ? "dusk" : "night").exists() ? BitmapFactory.decodeFile(SkyWidget.picture(x, "me", q.height > .22 ? "day" : q.height > -.03 ? "dusk" : "night").getPath()) : null;
                save(out, i + "_" + w[i][0], WidgetArt.draw(x, 900, 460, 2.75f, i == 1 ? "Thiruvananthapuram Central" : "Kukatpally", (String) w[i][3], q, is, false, false, null));
                if (i < 5) { int[][] z = {{440, 460}, {900, 210}, {900, 860}, {440, 860}, {900, 460}}; save(out, "z" + i, WidgetArt.draw(x, z[i][0], z[i][1], 2.75f, "Kukatpally", (String) w[i][3], q, is, i == 4, i == 4, i == 4 ? "Updated 8:10 PM" : null)); }
            }
            save(out, "preview", WidgetArt.draw(x, 900, 420, 2.75f, "SkyCast", "city", Weather.at(fake(26, 0, 0, 38, 2, 0, 0), day + 39600000L), BitmapFactory.decodeFile(SkyWidget.picture(x, "me", "day").getPath()), false, false, null));
            save(out, "z5", WidgetArt.draw(x, 900, 460, 2.75f, "Kukatpally", "city", null, null, false, false, null)); r.putString("result", "ok");
        } catch (Throwable e) { StringWriter s = new StringWriter(); e.printStackTrace(new PrintWriter(s)); r.putString("result", s.toString()); }
        finish(0, r);
    }
    static void save(File d, String n, Bitmap b) throws Exception { FileOutputStream o = new FileOutputStream(new File(d, n + ".png")); b.compress(Bitmap.CompressFormat.PNG, 100, o); o.close(); }
}
