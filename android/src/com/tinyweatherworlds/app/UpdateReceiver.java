package com.tinyweatherworlds.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;

/** Hears how an installation went, and that a new version has taken over. */
public class UpdateReceiver extends BroadcastReceiver {
    static final String RESULT = "com.tinyweatherworlds.app.UPDATE_RESULT";
    @Override public void onReceive(Context c, Intent i) {
        if (Intent.ACTION_MY_PACKAGE_REPLACED.equals(i.getAction())) { Updater.done(c); return; }
        if (!RESULT.equals(i.getAction())) return; int s = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (s == PackageInstaller.STATUS_PENDING_USER_ACTION) { // Android wants a yes first; without the app on screen it waits for the next visit
            Intent ask = i.getParcelableExtra(Intent.EXTRA_INTENT); if (MainActivity.showing && ask != null) try { c.startActivity(ask.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } catch (Exception e) { Updater.failed(c); }
        } else if (s != PackageInstaller.STATUS_SUCCESS && s != PackageInstaller.STATUS_FAILURE_ABORTED) { android.util.Log.w("SkyUpdate", "status " + s + " " + i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE)); Updater.failed(c); }
    }
}
