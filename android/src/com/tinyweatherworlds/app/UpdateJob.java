package com.tinyweatherworlds.app;

import android.app.job.JobParameters;
import android.app.job.JobService;

/** Looks for a new release now and then, and installs a waiting one while nobody is looking at the app. */
public class UpdateJob extends JobService {
    @Override public boolean onStartJob(final JobParameters p) {
        new Thread(new Runnable() { @Override public void run() {
            try { if (p.getJobId() == Updater.REGULAR) Updater.check(UpdateJob.this, false); if (Updater.auto(UpdateJob.this) && Updater.alone(UpdateJob.this) && !Updater.waiting(UpdateJob.this) && !MainActivity.showing) Updater.install(UpdateJob.this); } finally { jobFinished(p, false); }
        } }).start(); return true;
    }
    @Override public boolean onStopJob(JobParameters p) { return false; }
}
