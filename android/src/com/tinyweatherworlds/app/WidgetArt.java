package com.tinyweatherworlds.app;

import android.content.Context;
import android.graphics.*;
import android.text.TextPaint;
import android.text.TextUtils;
import java.util.ArrayList;
import java.util.List;
import java.util.Random;

/** Draws the widget as one picture: the sky, the place's own island (made by the app) and the weather acting on it. */
class WidgetArt {
    private static Typeface bold, text;
    private final Canvas c;
    private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
    private final float W, H, d;

    private WidgetArt(Bitmap b, float d) { c = new Canvas(b); W = b.getWidth(); H = b.getHeight(); this.d = d; }

    /** w, h and d are pixels and pixels per dp. Without weather it still shows the name and the island. */
    static Bitmap draw(Context x, int w, int h, float d, String name, String kind, Weather q, Bitmap island, boolean dark, boolean fahrenheit, String note) {
        if (bold == null) { bold = Typeface.createFromAsset(x.getAssets(), "widget-bold.ttf"); text = Typeface.createFromAsset(x.getAssets(), "widget-text.ttf"); }
        Bitmap flat = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        new WidgetArt(flat, d).paint(name, kind, q, island, dark, fahrenheit, note);
        Bitmap round = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888); // smooth corners
        Paint k = new Paint(Paint.ANTI_ALIAS_FLAG); k.setShader(new BitmapShader(flat, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP));
        float r = Math.min(26 * d, Math.min(w, h) / 2f); new Canvas(round).drawRoundRect(new RectF(0, 0, w, h), r, r, k); flat.recycle(); return round;
    }

    private void paint(String name, String kind, Weather q, Bitmap island, boolean dark, boolean fahrenheit, String note) {
        double[][] sky = q == null ? new double[][]{{13, 23, 64}, {51, 80, 140}} : q.sky(kind, dark);
        p.setShader(new LinearGradient(0, 0, W, H * .25f, Weather.colour(sky[0]), Weather.colour(sky[1]), Shader.TileMode.CLAMP)); c.drawRect(0, 0, W, H, p); p.setShader(null);
        boolean light = !dark && q != null && (Weather.light(sky[0]) + Weather.light(sky[1])) / 2 > .3; int ink = light ? 0xff14203a : 0xffffffff;
        boolean strip = H < 96 * d, wide = W / H > 1.45f; Random n = new Random(name.hashCode());

        // the island's box: right of the text when there is room, otherwise below it
        float pad = 18 * d, s = strip ? Math.min(1, H / (72 * d)) : wide ? clamp(H / (158 * d), .72f, 1.3f) : clamp(Math.min(W / (178 * d), H / (195 * d)), .72f, 1.5f), words = pad + 90 * s * d, peak = peak(island); boolean wet = q != null && (q.rain > .02 || q.snow > .02); // where the text ends when it sits on top, and where the skyline starts
        boolean airy = wet && !strip; float hill = Math.max(peak, .2f); // in the wet: room for the bank of cloud and open air under it
        float ih = airy ? wide ? Math.min((H - 7 * d) / (1.21f - hill), W * .54f) : Math.min((H - words) / (1.19f - hill), W * .9f) : strip ? H * 1.5f : wide ? Math.min(H * 1.06f, W * .54f) : Math.min((H - words) / (.92f - peak), W * .9f), iw = ih / .9f, ix = wide ? W - iw - (strip ? 6 : 2) * d : (W - iw) / 2, iy = airy && wide ? H - 3 * d - ih * .95f : strip ? -H * .3f : wide ? (H - ih) / 2 + H * .05f : H - ih * .92f;
        float left = wide ? Math.max(W * .42f, ix - 10 * d) : W * .5f;
        if (q != null && q.day < .3 && q.cloud < .7) { p.setColor(0xffffffff); for (int i = 0; i < 26; i++) { float sx = left + n.nextFloat() * (W - left), sy = n.nextFloat() * H * (wide ? .45f : .3f); p.setAlpha((int) ((90 + n.nextInt(130)) * (1 - q.day / .3) * (1 - q.cloud))); c.drawCircle(sx, sy, (.5f + n.nextFloat() * .7f) * d, p); } p.setAlpha(255); }
        if (q != null) weather(q, n, left, ix, iy, iw, ih, wide, words, pad + 34 * s * d, peak, true); // clouds go behind the skyline
        if (island != null) {
            if (q != null && q.day > .3) { ColorMatrix m = new ColorMatrix(); m.setSaturation((float) (1 - .3 * Weather.clamp((q.cloud - .5) * 2))); float k = (float) (1 - .14 * Weather.clamp((q.cloud - .6) * 2.5)); m.postConcat(new ColorMatrix(new float[]{k, 0, 0, 0, 0, 0, k, 0, 0, 0, 0, 0, k, 0, 0, 0, 0, 0, 1, 0})); p.setColorFilter(new ColorMatrixColorFilter(m)); }
            c.drawBitmap(island, null, new RectF(ix, iy, ix + iw, iy + ih), p); p.setColorFilter(null);
        }
        if (q != null) weather(q, n, left, ix, iy, iw, ih, wide, words, pad + 34 * s * d, peak, false);

        // words
        float room = (wide ? ix + iw * .02f : W - pad) - pad, top = wide && !wet ? Math.max(room, W * .5f - pad) : room; // the name is above the island, so it has more room
        TextPaint a = pen(bold, 19 * s, ink), t = pen(bold, (strip ? 34 : 52) * s, ink), b = pen(text, 14.5f * s, ink), e = pen(text, 13 * s, ink); t.setLetterSpacing(-.03f);
        String deg = q == null ? "\u2013" : degrees(q.temp, fahrenheit), low = q == null ? "" : "H " + degrees(q.hi, fahrenheit) + "   L " + degrees(q.lo, fahrenheit);
        if (strip) { float y = H / 2 + 12 * s * d; c.drawText(deg, pad, y, t); float x = pad + t.measureText(deg) + 12 * d, r = Math.max(40 * d, ix + iw * .08f - x); c.drawText(cut(name, a, r), x, H / 2 - 2 * d, a); c.drawText(cut(note != null ? note : q == null ? "" : q.say(), e, r), x, H / 2 + 16 * s * d, e); return; }
        List<String> say = wrap(note != null && q == null ? note : q == null ? "Waiting for the forecast" : q.say(), b, room, wide ? 2 : 1); if (!wide && say.get(0).endsWith("\u2026") && q != null) say = wrap(q.say().split(" on and off|\\. | until ")[0], b, room, 1);
        float line = 17.5f * s * d, total = 19 * s * d + 47 * s * d + 6 * s * d + line * say.size() + (wide ? 21 * s * d : 0), y = wide ? (H - total) / 2 + 15 * s * d : pad + 13 * s * d;
        a.setTextSize(a.getTextSize() * clamp(top / a.measureText(name), .78f, 1)); c.drawText(cut(name, a, top), pad, y, a); y += 47 * s * d; c.drawText(deg, pad - 1.5f * d, y, t); y += 6 * s * d;
        for (String l : say) { y += line; c.drawText(l, pad, y, b); }
        if (wide) { e.setAlpha(225); c.drawText(cut(note != null && q != null ? note : low, e, room), pad, y + 21 * s * d, e); }
    }

    private void weather(Weather q, Random n, float left, float ix, float iy, float iw, float ih, boolean wide, float words, float beside, float peak, boolean back) {
        boolean wet = q.rain > .02 || q.snow > .02; int many = q.cloud < .12 ? 0 : (int) Math.round(1 + q.cloud * 4.4);
        boolean day = q.day > .4; double g = Weather.clamp((q.cloud - .5) * 1.8);
        int base = day ? shade(0xffffff, 0xb4bfcd, g) : shade(0x5864a8, 0x454d7a, g), under = day ? shade(0xd4e2f3, 0x94a1b4, g) : shade(0x3c4684, 0x30365c, g); if (q.dusk > .5 && q.cloud < .85) { base = shade(base, 0xffc9b4, q.dusk * .5); under = shade(under, 0xd98f9a, q.dusk * .4); }
        float unit = Math.min(ih * .1f, 17 * d), from = wide ? Math.max(left, W * .52f) + unit * 1.6f : iy + ih * peak - words > unit * 3.4f ? W * .2f : W * .66f, span = W - unit * 1.8f - from; float top = wide ? H * .09f : from < W * .5f ? iy + ih * peak - unit * 3f : beside - unit; if (!wide && from > W * .5f) many = Math.min(many, 3);
        from -= unit * 1.6f; span += unit * 3.2f; many = Math.min(many, Math.max(1, (int) (span / (unit * 3.2f)))); float each = span / many; // each cloud has its own stretch of sky, so none touch
        if (wet) many = 11; // one unbroken bank over the whole island: five clouds behind, six in front
        float[] cx = new float[many], cy = new float[many], cu = new float[many];
        for (int i = 0; i < many; i++) { cu[i] = Math.min(unit, each / 3.7f) * (.8f + (i * .37f % 1) * .3f); cx[i] = from + each * (i + .5f); cy[i] = top + cu[i] + (i % 2) * cu[i] * .8f; if (wet) { float u = iw / 6 / 2.35f, step = (iw * .97f - u * 3.1f) / 5; boolean far = i < 5; cu[i] = u * (i % 2 == 0 ? 1.06f : .97f); cx[i] = ix + iw / 2 + step * (far ? i - 2 : i - 7.5f); cy[i] = Math.max(u * 1.45f + 3 * d, iy + ih * Math.max(peak, .2f) - ih * .11f - u * .5f) - (far ? u * .55f : 0) + (i % 2) * u * .08f; } if (back) cloud(cx[i], cy[i], cu[i], base, under); }
        if (back) return;
        if (q.fog > 0) { p.setShader(new LinearGradient(0, iy + ih * .3f, 0, iy + ih, 0x00ffffff, day ? 0xc8eef2f6 : 0x907c86b4, Shader.TileMode.CLAMP)); c.drawRect(0, iy + ih * .3f, W, H, p); p.setShader(null); }
        if (q.dust > .05) { p.setColor(day ? 0xffe2aa68 : 0xff5a3a34); p.setAlpha((int) (105 * q.dust)); c.drawRect(0, 0, W, H, p); p.setAlpha(255); }
        // every drop and flake starts under the bank of cloud, and they land all over the island
        float lean = (float) Math.min(.5, q.wind * .009);
        for (int kind = 0; kind < 2; kind++) { double much = kind == 0 ? q.rain : q.snow; if (much <= .02) continue;
            for (int i = 0; i < 34 + much * 150; i++) {
                float side = n.nextFloat() * 1.88f - .94f, mid = ix + iw / 2, y0 = cy[7] + cu[7] * .5f, low = iy + ih * (.55f + .24f * (n.nextFloat() * 2 - 1) * (float) Math.sqrt(1 - side * side)), y = y0 + n.nextFloat() * Math.max(0, low - y0), x = Math.max(ix + iw * .03f, Math.min(ix + iw * .97f, mid + side * iw * .48f + lean * (low - y)));
                if (kind == 0) { float l = Math.min((6 + n.nextFloat() * 7) * d, low + 3 * d - y); if (l <= 0) continue; p.setStrokeWidth(1.3f * d); p.setStrokeCap(Paint.Cap.ROUND); p.setColor(day ? 0xeaf4ff : 0xa9c4ff); p.setAlpha(120 + n.nextInt(110)); c.drawLine(x, y, x - lean * l, y + l, p); }
                else { p.setColor(0xffffffff); p.setAlpha(150 + n.nextInt(105)); c.drawCircle(x, y, (.9f + n.nextFloat() * 1.5f) * d, p); }
            }
        }
        if (q.storm) { Path z = new Path(); int k = wet ? 8 : many / 2; float x = many > 0 ? cx[k] : ix + iw * .62f, y = many > 0 ? cy[k] + cu[k] * .5f : iy + ih * peak - 14 * d; z.moveTo(x, y); z.lineTo(x - 9 * d, y + 19 * d); z.lineTo(x - 1 * d, y + 18 * d); z.lineTo(x - 7 * d, y + 37 * d); z.lineTo(x + 10 * d, y + 12 * d); z.lineTo(x + 2 * d, y + 13 * d); z.lineTo(x + 7 * d, y); z.close(); p.setColor(0xffffe27a); c.drawPath(z, p); }
        p.setAlpha(255);
    }

    private void cloud(float x, float y, float u, int base, int under) {
        Path a = new Path(); a.addCircle(x - u * .75f, y - u * .1f, u * .62f, Path.Direction.CW); a.addCircle(x + u * .1f, y - u * .42f, u * .85f, Path.Direction.CW); a.addCircle(x + u * .95f, y - u * .02f, u * .58f, Path.Direction.CW); a.addRoundRect(new RectF(x - u * 1.5f, y - u * .2f, x + u * 1.6f, y + u * .55f), u * .37f, u * .37f, Path.Direction.CW);
        p.setShader(new LinearGradient(0, y - u, 0, y + u * .6f, 0xff000000 | base, 0xff000000 | under, Shader.TileMode.CLAMP)); p.setAlpha(238); c.drawPath(a, p); p.setShader(null); p.setAlpha(255);
    }

    /** How far down the picture the tallest tower or hill starts, 0 to 1. */
    private static float peak(Bitmap b) {
        if (b == null) return .27f; int w = b.getWidth(), h = b.getHeight(); int[] row = new int[w];
        for (int y = 0; y < h / 2; y += 4) { b.getPixels(row, 0, w, 0, y, w, 1); int n = 0; for (int x = 0; x < w; x += 2) if (row[x] >>> 24 > 150) n++; if (n > 5) return Math.max(0, y / (float) h - .01f); }
        return .3f;
    }

    private TextPaint pen(Typeface f, float dp, int ink) { TextPaint t = new TextPaint(Paint.ANTI_ALIAS_FLAG); t.setTypeface(f); t.setTextSize(dp * d); t.setColor(ink); return t; }
    private static String cut(String s, TextPaint t, float w) { return TextUtils.ellipsize(s, t, w, TextUtils.TruncateAt.END).toString(); }
    private static List<String> wrap(String s, TextPaint t, float w, int max) {
        List<String> out = new ArrayList<String>(); String l = ""; String[] v = s.split(" ");
        for (int i = 0; i < v.length; i++) { String m = l.isEmpty() ? v[i] : l + " " + v[i]; if (t.measureText(m) <= w || l.isEmpty()) { l = m; continue; } if (out.size() == max - 1) { StringBuilder r = new StringBuilder(l); for (; i < v.length; i++) r.append(' ').append(v[i]); l = r.toString(); break; } out.add(l); l = v[i]; }
        out.add(cut(l, t, w)); return out;
    }
    static String degrees(double t, boolean f) { long v = Math.round(f ? t * 1.8 + 32 : t); return (v < 0 ? "\u2013" : "") + Math.abs(v) + "\u00b0"; }
    private static float clamp(float v, float a, float b) { return Math.min(b, Math.max(a, v)); }
    private static int shade(int a, int b, double t) { t = Weather.clamp(t); int r = 0; for (int i = 16; i >= 0; i -= 8) r |= (int) Math.round(Weather.mix(a >> i & 255, b >> i & 255, t)) << i; return r; }
}
