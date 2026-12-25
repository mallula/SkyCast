package com.tinyweatherworlds.app;

import android.app.job.JobParameters;
import android.app.job.JobService;

/** Refreshes the widget's weather when there is a connection. */
public class WidgetJob extends JobService {
    @Override public boolean onStartJob(final JobParameters p) {
        new Thread(new Runnable() { @Override public void run() { boolean ok = false; try { ok = SkyWidget.refresh(WidgetJob.this); } finally { jobFinished(p, !ok && p.getJobId() == SkyWidget.NOW); } } }).start(); return true;
    }
    @Override public boolean onStopJob(JobParameters p) { return p.getJobId() == SkyWidget.NOW; }
}
