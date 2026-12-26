package com.brownoutnights.app;

import android.content.Context;
import android.net.Uri;
import android.os.Bundle;
import android.util.Log;

import androidx.browser.customtabs.CustomTabsCallback;

import com.google.androidbrowserhelper.trusted.LauncherActivity;
import com.google.androidbrowserhelper.trusted.TwaLauncher;

/**
 * The start of the test version, which writes down how it goes. It also does not crash when the browser finds
 * fault with the site, as the original does, but writes down what the browser said.
 */
public class WatchedLauncherActivity extends LauncherActivity {
    @Override
    protected void onCreate(Bundle saved) {
        Context app = getApplicationContext();
        Thread.UncaughtExceptionHandler others = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler((thread, error) -> {
            StartLog.add(app, "CRASH " + Log.getStackTraceString(error));
            if (others != null) others.uncaughtException(thread, error);
        });
        write("--- create, flags 0x" + Integer.toHexString(getIntent().getFlags())
                + ", saved " + (saved != null) + ", root " + isTaskRoot()
                + ", " + getResources().getConfiguration().orientation);
        super.onCreate(saved);
        write("created, finishing " + isFinishing());
    }

    @Override
    protected void launchTwa() {
        write("launch");
        super.launchTwa();
    }

    @Override
    protected TwaLauncher createTwaLauncher() {
        TwaLauncher launcher = super.createTwaLauncher();
        write("browser " + launcher.getProviderPackage());
        return launcher;
    }

    @Override
    protected TwaLauncher.FallbackStrategy getFallbackStrategy() {
        TwaLauncher.FallbackStrategy original = super.getFallbackStrategy();
        return (context, builder, provider, done) -> {
            write("fallback, browser " + provider);
            original.launch(context, builder, provider, done);
        };
    }

    @Override
    protected CustomTabsCallback getCustomTabsCallback() {
        Context app = getApplicationContext();
        return new CustomTabsCallback() {
            @Override
            public void onNavigationEvent(int event, Bundle extras) {
                StartLog.add(app, "page event " + event);
            }

            @Override
            public void onRelationshipValidationResult(int relation, Uri origin, boolean ok, Bundle extras) {
                StartLog.add(app, "belongs to " + origin + ": " + ok);
            }

            @Override
            public Bundle extraCallbackWithResult(String name, Bundle args) {
                StringBuilder said = new StringBuilder();
                if (args != null) {
                    for (String key : args.keySet()) said.append(' ').append(key).append('=').append(args.get(key));
                }
                StartLog.add(app, "browser says " + name + said);
                return Bundle.EMPTY;
            }
        };
    }

    @Override
    public void finish() {
        StackTraceElement[] callers = Thread.currentThread().getStackTrace();
        write("finish, asked by " + (callers.length > 3 ? callers[3] : "?"));
        super.finish();
    }

    @Override
    protected void onStop() {
        write("stop");
        super.onStop();
    }

    @Override
    protected void onRestart() {
        write("restart");
        super.onRestart();
    }

    @Override
    protected void onDestroy() {
        write("destroy, changing " + isChangingConfigurations());
        super.onDestroy();
    }

    private void write(String line) {
        StartLog.add(this, line);
    }
}
