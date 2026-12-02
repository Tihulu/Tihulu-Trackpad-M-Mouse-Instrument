package com.tihulu.mobile.preview;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.res.Configuration;
import android.graphics.Rect;
import android.os.Bundle;
import android.os.SystemClock;
import android.text.Layout;
import android.view.View;
import android.widget.Button;
import com.tihulu.mobile.air.R;

/** Measures native widgets in the packaged diagnostic app on a configured emulator. */
public final class TransportGeometryAudit extends Instrumentation {
    private Bundle scenario;
    // Accessed only from Activity lifecycle callbacks and main-thread observations.
    private Activity resumedStage;

    @Override public void callActivityOnResume(Activity activity) {
        super.callActivityOnResume(activity);
        if (activity.getComponentName().getClassName().equals("com.tihulu.mobile.air.AirPreviewActivity")) {
            resumedStage = activity;
        }
    }

    @Override public void callActivityOnPause(Activity activity) {
        if (activity == resumedStage) resumedStage = null;
        super.callActivityOnPause(activity);
    }

    @Override public void onCreate(Bundle arguments) {
        super.onCreate(arguments);
        scenario = arguments;
        start();
    }

    private static void require(boolean condition, String reason) {
        if (!condition) throw new AssertionError(reason);
    }

    private Rect measure(Button button, Rect window, float density) {
        Rect bounds = new Rect();
        require(button.getGlobalVisibleRect(bounds), "Button hidden: " + button.getText());
        require(window.contains(bounds) && bounds.width() == button.getWidth() &&
                bounds.height() == button.getHeight(), "Button clipped: " + bounds);
        require(Math.min(bounds.width(), bounds.height()) >= Math.round(48 * density), "Short target: " + bounds);
        Layout label = button.getLayout();
        require(label != null && label.getLineCount() > 0, "Missing label layout");
        for (int line = 0; line < label.getLineCount(); line++) {
            require(label.getEllipsisCount(line) == 0 && label.getLineWidth(line) <= label.getWidth() + 1,
                    "Truncated label: " + button.getText());
        }
        require(label.getLineEnd(label.getLineCount() - 1) == label.getText().length() &&
                label.getHeight() <= button.getHeight() - button.getCompoundPaddingTop() -
                        button.getCompoundPaddingBottom(), "Label does not fit: " + button.getText());
        return bounds;
    }

    @Override public void onStart() {
        Bundle report = new Bundle();
        Activity activity = null;
        try {
            Intent intent = new Intent().setClassName(getTargetContext(), "com.tihulu.mobile.air.AirPreviewActivity");
            activity = startActivitySync(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            // The launcher can remain portrait even with user rotation locked to landscape.
            // Observe the foreground Activity, including replacements after configuration changes.
            final int requestedOrientation = scenario.getString("orientation").equals("portrait")
                    ? Configuration.ORIENTATION_PORTRAIT : Configuration.ORIENTATION_LANDSCAPE;
            final int screenOrientation = requestedOrientation == Configuration.ORIENTATION_PORTRAIT
                    ? ActivityInfo.SCREEN_ORIENTATION_PORTRAIT : ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE;
            final Activity launchedStage = activity;
            runOnMainSync(() -> launchedStage.setRequestedOrientation(screenOrientation));
            final float requestedScale = Float.parseFloat(scenario.getString("scale"));
            long deadline = SystemClock.uptimeMillis() + 20000;
            Activity[] settled = {null};
            String[] observed = {"no resumed stage"};
            do {
                runOnMainSync(() -> {
                    Activity current = resumedStage;
                    if (current == null || current.isFinishing() || current.isDestroyed()) return;
                    Configuration config = current.getResources().getConfiguration();
                    View start = current.findViewById(R.id.air_start);
                    observed[0] = "orientation=" + config.orientation + " font=" + config.fontScale +
                            " dp=" + config.screenWidthDp + "x" + config.screenHeightDp;
                    if (config.orientation == requestedOrientation && Math.abs(config.fontScale - requestedScale) < .01f
                            && start != null && start.isLaidOut() && !start.isLayoutRequested()) settled[0] = current;
                });
                if (settled[0] != null) break;
                SystemClock.sleep(50);
            } while (SystemClock.uptimeMillis() < deadline);
            require(settled[0] != null, "Foreground layout did not reach " + scenario + "; last " + observed[0]);
            final Activity stage = settled[0];
            Throwable[] failure = {null};
            runOnMainSync(() -> {
                try {
                    Configuration config = stage.getResources().getConfiguration();
                    float density = stage.getResources().getDisplayMetrics().density;
                    boolean portrait = config.orientation == Configuration.ORIENTATION_PORTRAIT;
                    boolean tablet = scenario.getString("size").equals("tablet");
                    boolean large = scenario.getString("scale").equals("2.0");
                    require(portrait == scenario.getString("orientation").equals("portrait"), "Rotation did not apply");
                    require(Math.abs(config.fontScale - (large ? 2f : 1f)) < .01f, "Font setting did not apply");
                    require((config.smallestScreenWidthDp >= 600) == tablet, "Unexpected form factor");
                    require((stage.findViewById(R.id.air_two_panes) != null) == tablet, "Wrong layout variant");
                    Rect window = new Rect();
                    stage.getWindow().getDecorView().getGlobalVisibleRect(window);
                    Rect start = measure(stage.findViewById(R.id.air_start), window, density);
                    Rect stop = measure(stage.findViewById(R.id.air_stop), window, density);
                    require(!Rect.intersects(start, stop), "Targets overlap");
                    boolean stacked = large && portrait && !tablet;
                    require(stacked ? start.bottom <= stop.top : start.right <= stop.left, "Unexpected order");
                    report.putString("geometry", "size=" + scenario.getString("size") + " orientation=" +
                            scenario.getString("orientation") + " font=" + config.fontScale + " density=" +
                            density + " window=" + window.toShortString() + " start=" +
                            start.toShortString() + " stop=" + stop.toShortString());
                } catch (Throwable problem) { failure[0] = problem; }
            });
            if (failure[0] != null) throw failure[0];
            finish(Activity.RESULT_OK, report);
        } catch (Throwable problem) {
            report.putString("failure", problem.toString());
            finish(Activity.RESULT_CANCELED, report);
        }
    }
}
