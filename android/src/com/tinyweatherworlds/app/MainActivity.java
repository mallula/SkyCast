package com.tinyweatherworlds.app;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.location.Address;
import android.location.Geocoder;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.webkit.*;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.List;
import java.util.Locale;
import org.json.JSONObject;

/** Shows the bundled page. Weather, maps and updates come from the internet; links open in the browser. */
public class MainActivity extends Activity {
    static final String HOST = "appassets.androidplatform.net", HOME = "https://" + HOST + "/index.html";
    static final String FINE = Manifest.permission.ACCESS_FINE_LOCATION, COARSE = Manifest.permission.ACCESS_COARSE_LOCATION;
    static volatile boolean showing; // on screen right now
    private static MainActivity current;
    WebView web;
    GeolocationPermissions.Callback geo;
    String geoOrigin;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b); current = this; Updater.schedule(this); look(false);
        web = new WebView(this);
        setContentView(web);
        web.setBackgroundColor(isNight() ? 0xff0d1740 : 0xff14245e); // no white flash before the opening scene
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setGeolocationEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        try { View.class.getMethod("setForceDarkAllowed", boolean.class).invoke(web, false); } catch (Exception e) { /* before Android 10 */ } // the app draws its own dark mode
        web.addJavascriptInterface(new Bars(), "AndroidBars");
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (!HOST.equals(u.getHost())) return null;
                try {
                    if ("/index.html".equals(u.getPath())) return new WebResourceResponse("text/html", "utf-8", getAssets().open("index.html"));
                } catch (IOException e) { /* falls through to an empty answer */ }
                return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0]));
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v, String url) {
                Uri u = Uri.parse(url);
                if (HOST.equals(u.getHost())) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception e) { /* no browser installed */ }
                return true;
            }
            /* Android 8+: overrides at run time, newer than the SDK this compiles against */
            public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { recreate(); return true; }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback cb) {
                if (allowed()) { cb.invoke(origin, true, false); return; }
                geo = cb; geoOrigin = origin;
                requestPermissions(new String[]{FINE, COARSE}, 1);
            }
        });
        String at = getIntent().getStringExtra("place"); web.loadUrl(at == null ? HOME : HOME + "?place=" + Uri.encode(at));
    }

    boolean isNight() { return (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES; }

    @Override public void onConfigurationChanged(Configuration c) {
        super.onConfigurationChanged(c);
        web.evaluateJavascript("window.skyTheme && skyTheme()", null);
    }

    boolean allowed() {
        return checkSelfPermission(FINE) == PackageManager.PERMISSION_GRANTED || checkSelfPermission(COARSE) == PackageManager.PERMISSION_GRANTED;
    }

    @Override public void onRequestPermissionsResult(int code, String[] p, int[] r) {
        if (geo != null) geo.invoke(geoOrigin, allowed(), false);
        geo = null;
    }

    @Override public void onBackPressed() {
        web.evaluateJavascript("window.tinyBack ? tinyBack() : false", new ValueCallback<String>() {
            @Override public void onReceiveValue(String v) { if (!"true".equals(v)) moveTaskToBack(true); }
        });
    }

    /** A widget was tapped while the app was already open. */
    @Override protected void onNewIntent(Intent i) {
        super.onNewIntent(i); String at = i.getStringExtra("place");
        if (at != null) web.evaluateJavascript("window.skyOpen && skyOpen(" + JSONObject.quote(at) + ")", null);
    }

    @Override protected void onStart() { super.onStart(); showing = true; }
    @Override protected void onStop() { showing = false; super.onStop(); if (!isChangingConfigurations()) Updater.left(this); }
    @Override protected void onPause() { super.onPause(); web.onPause(); }
    @Override protected void onResume() {
        super.onResume(); web.onResume(); look(false);
        if (System.currentTimeMillis() - Updater.prefs(this).getLong("wanted", 0) < 600000) { Updater.prefs(this).edit().remove("wanted").apply(); if (Updater.allowed(this)) update(); } // back from the permission screen
    }
    @Override protected void onDestroy() { if (current == this) current = null; web.destroy(); super.onDestroy(); }

    // ---------- updates ----------
    /** Tells the page that something about updates changed; `asked` when someone is waiting for the answer. */
    static void updateChanged(final boolean asked) {
        final MainActivity a = current; if (a == null) return;
        a.runOnUiThread(new Runnable() { @Override public void run() { if (!a.isDestroyed()) a.web.evaluateJavascript("window.skyUpdate && skyUpdate(" + asked + ")", null); } });
    }
    void look(final boolean now) { new Thread(new Runnable() { @Override public void run() { Updater.check(MainActivity.this, now); updateChanged(now); } }).start(); }
    void update() {
        if (Updater.allowed(this)) { new Thread(new Runnable() { @Override public void run() { Updater.install(MainActivity.this); } }).start(); return; }
        Updater.prefs(this).edit().putLong("wanted", System.currentTimeMillis()).commit();
        try { startActivity(new Intent("android.settings.MANAGE_UNKNOWN_APP_SOURCES", Uri.parse("package:" + getPackageName()))); } catch (Exception e) { Updater.failed(this); }
    }

    /** Lets the page tint the system bars to match its sky. */
    class Bars {
        /** True when the phone itself is in dark mode. */
        @JavascriptInterface public boolean dark() { return isNight(); }
        /** Looks up the neighbourhood and town at a position with the phone's own geocoder, then calls skyPlace in the page. */
        @JavascriptInterface public void place(final double lat, final double lon) {
            new Thread(new Runnable() {
                @Override public void run() {
                    String name = "", sub = "", cc = "", town = "";
                    try {
                        List<Address> l = new Geocoder(MainActivity.this, Locale.ENGLISH).getFromLocation(lat, lon, 1);
                        if (l != null && !l.isEmpty()) {
                            Address a = l.get(0);
                            town = a.getLocality() != null ? a.getLocality() : a.getSubAdminArea() != null ? a.getSubAdminArea() : a.getAdminArea();
                            name = a.getSubLocality() != null ? a.getSubLocality() : town; // the neighbourhood, as people there would say it
                            sub = a.getAdminArea(); cc = a.getCountryCode();
                        }
                    } catch (Exception e) { /* no geocoder or no network: the page keeps "My location" */ }
                    final String js = "skyPlace(" + q(name) + "," + q(sub) + "," + q(cc) + "," + q(town) + ")";
                    runOnUiThread(new Runnable() { @Override public void run() { if (!isDestroyed()) web.evaluateJavascript(js, null); } });
                }
            }).start();
        }
        /** Places, units and theme for the home screen widget. */
        @JavascriptInterface public void widgetState(String json) { try { SkyWidget.setState(MainActivity.this, json); } catch (Exception e) { android.util.Log.w("SkyWidget", e); } }
        /** A picture of a place's island by day, at dusk or by night. */
        @JavascriptInterface public boolean widgetPicture(String key, String when, String data) { try { SkyWidget.setPicture(MainActivity.this, key, when, data); return true; } catch (Exception e) { return false; } }
        /** The places that widgets show, one per line. */
        @JavascriptInterface public String widgetKeys() { StringBuilder b = new StringBuilder(); for (String k : SkyWidget.shown(MainActivity.this)) b.append(k).append('\n'); return b.toString(); }
        /** Asks the home screen to add a widget for a place. */
        @JavascriptInterface public boolean addWidget(String key) { return SkyWidget.pin(MainActivity.this, key); }
        /** Version, waiting update and settings, as JSON. */
        @JavascriptInterface public String updateState() { return Updater.state(MainActivity.this); }
        @JavascriptInterface public void updateCheck() { look(true); }
        @JavascriptInterface public void updateNow() { runOnUiThread(new Runnable() { @Override public void run() { update(); } }); }
        @JavascriptInterface public void updateAuto(boolean on) { Updater.prefs(MainActivity.this).edit().putBoolean("auto", on).commit(); Updater.schedule(MainActivity.this); if (on) look(false); }
        @JavascriptInterface public void updateLater() { Updater.later(MainActivity.this); }
        String q(String s) { return JSONObject.quote(s == null ? "" : s); }
        @JavascriptInterface public void set(final int top, final int bottom, final boolean lightTop, final boolean lightBottom) {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    getWindow().setStatusBarColor(0xff000000 | top);
                    getWindow().setNavigationBarColor(0xff000000 | bottom);
                    int f = lightTop ? View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR : 0;
                    if (lightBottom && Build.VERSION.SDK_INT >= 26) f |= 0x10; // SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
                    getWindow().getDecorView().setSystemUiVisibility(f);
                }
            });
        }
    }
}
