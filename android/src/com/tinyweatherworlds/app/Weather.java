package com.tinyweatherworlds.app;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/** Weather at one place for the widget. The rules and colours follow web/js/app.js, so widget and app always agree. */
class Weather {
    static final String API = "https://api.open-meteo.com/v1/forecast", AIR = "https://air-quality-api.open-meteo.com/v1/air-quality";

    double hour, sunHour, height, day, dusk, rain, snow, dust, fog, wind, temp, cloud, depth, hi, lo;
    boolean storm;
    int today;
    private double[] rains, snows, dusts;

    static String fetch(double lat, double lon) throws Exception {
        String at = String.format(Locale.US, "?latitude=%.4f&longitude=%.4f&timezone=auto&forecast_days=3", lat, lon);
        JSONObject j = new JSONObject(get(API + at + "&current=temperature_2m,wind_speed_10m,cloud_cover,rain,showers,snowfall"
            + "&hourly=temperature_2m,rain,showers,snowfall,snow_depth,weather_code,cloud_cover&daily=temperature_2m_max,temperature_2m_min,sunrise,sunset,daylight_duration"));
        try { j.put("dust", new JSONObject(get(AIR + at + "&hourly=dust")).getJSONObject("hourly").getJSONArray("dust")); } catch (Exception e) { /* a bonus */ }
        j.getJSONObject("hourly").getJSONArray("temperature_2m").getDouble(0); // an odd answer fails here, not while drawing
        return j.toString();
    }

    private static String get(String u) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(u).openConnection();
        c.setConnectTimeout(12000); c.setReadTimeout(12000);
        try {
            if (c.getResponseCode() != 200) throw new java.io.IOException("HTTP " + c.getResponseCode());
            InputStream in = c.getInputStream(); ByteArrayOutputStream o = new ByteArrayOutputStream(); byte[] b = new byte[8192];
            for (int n; (n = in.read(b)) > 0; ) o.write(b, 0, n);
            return o.toString("UTF-8");
        } finally { c.disconnect(); }
    }

    /** Reads a saved answer at a moment; null once that moment is past the saved forecast. */
    static Weather at(String saved, long now) {
        try {
            JSONObject j = new JSONObject(saved), h = j.getJSONObject("hourly"), d = j.getJSONObject("daily"), c = j.getJSONObject("current");
            Weather w = new Weather();
            java.text.SimpleDateFormat f = new java.text.SimpleDateFormat("yyyy-MM-dd", Locale.US); f.setTimeZone(java.util.TimeZone.getTimeZone("UTC"));
            double H = (now / 1000.0 + j.getDouble("utc_offset_seconds") - f.parse(d.getJSONArray("time").getString(0)).getTime() / 1000.0) / 3600;
            double[] t = list(h, "temperature_2m"), cl = list(h, "cloud_cover"), code = list(h, "weather_code");
            if (H < 0 || H > t.length - 1) return null;
            w.rains = sum(list(h, "rain"), list(h, "showers")); w.snows = list(h, "snowfall"); w.dusts = j.has("dust") ? list(j, "dust") : new double[0];
            w.hour = H; w.today = (int) (H / 24);
            double rate = 3600 / c.optDouble("interval", 900), k = Math.max(0, 1 - Math.abs(H - clock(c.getString("time"))) / 1.2);
            w.rain = amount(mix(val(w.rains, H), (c.optDouble("rain", 0) + c.optDouble("showers", 0)) * rate, k)); w.snow = amount(mix(val(w.snows, H), c.optDouble("snowfall", 0) * rate, k));
            w.temp = mix(val(t, H), c.getDouble("temperature_2m"), k); w.cloud = mix(val(cl, H), c.optDouble("cloud_cover", 0), k) / 100; w.wind = c.optDouble("wind_speed_10m", 0);
            w.cloud = Math.max(w.cloud, smooth(Math.max(w.rain, w.snow) / .1) * .92); // while it rains or snows the sky is covered
            w.dust = dusty(val(w.dusts, H)); w.depth = val(list(h, "snow_depth"), H) * 100;
            int now1 = (int) code[(int) Math.min(code.length - 1, Math.round(H))]; w.fog = now1 == 45 || now1 == 48 ? 1 : 0; w.storm = now1 >= 95;
            w.hi = list(d, "temperature_2m_max")[w.today]; w.lo = list(d, "temperature_2m_min")[w.today];
            double x = H % 24, up = clock(d.getJSONArray("sunrise").getString(w.today)), dn = clock(d.getJSONArray("sunset").getString(w.today)), len = list(d, "daylight_duration")[w.today];
            w.sunHour = len < 900 ? 0 : len > 85500 ? 12 : x < up ? 6 * x / up : x > dn ? 18 + 6 * (x - dn) / (24 - dn) : 6 + 12 * (x - up) / (dn - up);
            w.height = Math.sin((w.sunHour - 6) / 12 * Math.PI); w.day = smooth((w.height + .14) / .42); w.dusk = Math.exp(-Math.pow((w.height - .06) / .24, 2));
            return w;
        } catch (Exception e) { return null; }
    }

    String say() {
        double[] now = {snow, rain, dust}; String[] name = {"Snow", "Rain", "Dust"};
        for (int k = 0; k < 3; k++) if (now[k] > .12) {
            double end = hour + .5; for (double H = hour; H < 71 && H < end + 2; H += .25) if (force(k, H) > .12) end = H + .25;
            boolean v = now[k] > .6; String a = k == 1 ? storm ? "Thunderstorm" : v ? "Heavy rain" : "Rain" : k == 0 ? v ? "Heavy snow" : "Snow" : v ? "Dust storm" : "Blowing dust";
            return end - hour > 20 ? a + " on and off" : a + " until " + oclock(end);
        }
        String a = fog > 0 ? "Foggy" : cloud > .8 ? "Overcast" : cloud > .4 ? "Partly cloudy" : height > 0 ? "Blue sky" : "Clear night";
        for (double H = hour; H < Math.min(71, hour + 12); H += .25) for (int k = 0; k < 3; k++) if (force(k, H) > .12) return a + ". " + name[k] + " from " + oclock(H);
        return a;
    }

    private double force(int k, double H) { return k == 0 ? amount(val(snows, H)) : k == 1 ? amount(val(rains, H)) : dusty(val(dusts, H)); }
    static String oclock(double v) { int h = (int) (Math.round(v) % 24); return h == 0 ? "midnight" : h == 12 ? "noon" : h % 12 + (h < 12 ? " AM" : " PM"); }

    // ---------- sky ----------
    /** Night, day and low-sun colours of each kind of place, top and bottom. */
    private static int[] palette(String kind) {
        if ("city".equals(kind)) return new int[]{0x100f3a, 0x4b2a78, 0x4fa9ee, 0xd2ecf8, 0x5b4aa8, 0xff9a86};
        if ("mount".equals(kind)) return new int[]{0x0d1740, 0x33508c, 0x4d9fe6, 0xd9eefb, 0x4f5fae, 0xffb08a};
        if ("coast".equals(kind)) return new int[]{0x07243c, 0x17617a, 0x35aee0, 0xcdf1ea, 0x2f6b9c, 0xffb36b};
        if ("desert".equals(kind)) return new int[]{0x17123c, 0x6d3a62, 0x48a4e2, 0xfbe6bd, 0xa2527c, 0xffa552};
        return new int[]{0x0c1f3f, 0x2f5a6e, 0x4aaaf0, 0xe2f3d9, 0x5a5ea8, 0xffb27a};
    }

    double[][] sky(String kind, boolean dark) {
        int[] P = palette(kind); double[][] out = new double[2][]; double grey = Math.max(Math.max(0, cloud - .3) * .95, fog * .85);
        int[][] dull = {{0x141934, 0x30325c}, {0x7e92a8, 0xced7de}}, sand = {{0x3c2628, 0x3c2628}, {0xe2aa68, 0xe2aa68}};
        for (int i = 0; i < 2; i++) {
            double[] c = blend(rgb(P[i]), rgb(P[2 + i]), day); c = blend(c, rgb(P[4 + i]), dusk * .9 * (1 - cloud * .55));
            c = blend(c, blend(rgb(dull[0][i]), rgb(dull[1][i]), day), grey); c = blend(c, blend(rgb(sand[0][i]), rgb(sand[1][i]), day), dust * .75);
            out[i] = dark ? blend(c, new double[]{9, 14, 34}, i == 0 ? .46 : .7) : c;
        }
        return out;
    }

    static double light(double[] c) { double[] k = {.2126, .7152, .0722}; double s = 0; for (int i = 0; i < 3; i++) { double v = c[i] / 255; s += k[i] * (v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4)); } return s; }
    static int colour(double[] c) { return 0xff000000 | (int) Math.round(c[0]) << 16 | (int) Math.round(c[1]) << 8 | (int) Math.round(c[2]); }

    // ---------- small sums ----------
    static double clamp(double v) { return Math.min(1, Math.max(0, v)); }
    static double smooth(double v) { v = clamp(v); return v * v * (3 - 2 * v); }
    static double mix(double a, double b, double t) { return a + (b - a) * t; }
    static double amount(double v) { return clamp((.1 + .45 * Math.sqrt(Math.max(0, v))) * smooth((v - .02) / .08)); }
    static double dusty(double v) { return smooth((v - 180) / 900); }
    private static double[] rgb(int c) { return new double[]{c >> 16 & 255, c >> 8 & 255, c & 255}; }
    private static double[] blend(double[] a, double[] b, double t) { return new double[]{mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)}; }
    private static double clock(String s) { return Integer.parseInt(s.substring(11, 13)) + Integer.parseInt(s.substring(14, 16)) / 60.0; }
    private static double val(double[] a, double H) { if (a.length == 0) return 0; double x = Math.min(Math.max(0, H), a.length - 1.001); int i = (int) x; return mix(a[i], a[Math.min(i + 1, a.length - 1)], x - i); }
    private static double[] sum(double[] a, double[] b) { double[] r = a.clone(); for (int i = 0; i < r.length && i < b.length; i++) r[i] += b[i]; return r; }
    private static double[] list(JSONObject o, String k) throws Exception { JSONArray a = o.getJSONArray(k); double[] r = new double[a.length()]; double last = 0; for (int i = 0; i < r.length; i++) r[i] = last = a.optDouble(i, last); return r; }
}
