package com.brownoutnights.app;

import android.app.Activity;
import android.app.ActivityManager;
import android.app.ApplicationExitInfo;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import java.util.Date;

/** Shows the start log of the test version, to copy or to take a picture of. */
public class StartLogActivity extends Activity {
    private TextView text;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        text = new TextView(this);
        text.setTypeface(Typeface.MONOSPACE);
        text.setTextSize(11);
        text.setTextIsSelectable(true);
        ScrollView scroll = new ScrollView(this);
        scroll.addView(text);

        LinearLayout buttons = new LinearLayout(this);
        buttons.addView(button("Copy", view -> copy()));
        buttons.addView(button("Clear", view -> {
            StartLog.clear(this);
            text.setText(describe());
        }));

        LinearLayout page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        page.setFitsSystemWindows(true);
        page.addView(buttons);
        page.addView(scroll);
        setContentView(page);
    }

    @Override
    protected void onResume() {
        super.onResume();
        text.setText(describe());
    }

    private Button button(String name, View.OnClickListener onClick) {
        Button button = new Button(this);
        button.setText(name);
        button.setOnClickListener(onClick);
        return button;
    }

    private void copy() {
        ClipboardManager clipboard = getSystemService(ClipboardManager.class);
        clipboard.setPrimaryClip(ClipData.newPlainText("BROWNOUT log", text.getText()));
        Toast.makeText(this, "Copied", Toast.LENGTH_SHORT).show();
    }

    private String describe() {
        StringBuilder all = new StringBuilder();
        all.append(Build.MANUFACTURER).append(' ').append(Build.MODEL)
                .append(", Android ").append(Build.VERSION.RELEASE)
                .append(" (").append(Build.VERSION.SDK_INT).append(")\n");

        PackageManager packages = getPackageManager();
        Intent page = new Intent(Intent.ACTION_VIEW, Uri.parse("https://example.com"))
                .addCategory(Intent.CATEGORY_BROWSABLE);
        ResolveInfo standard = packages.resolveActivity(page, PackageManager.MATCH_DEFAULT_ONLY);
        for (ResolveInfo browser : packages.queryIntentActivities(page, PackageManager.MATCH_ALL)) {
            String name = browser.activityInfo.packageName;
            all.append(name).append(' ').append(versionOf(name));
            if (standard != null && name.equals(standard.activityInfo.packageName)) all.append(" (default)");
            all.append('\n');
        }

        if (Build.VERSION.SDK_INT >= 30) {
            ActivityManager manager = getSystemService(ActivityManager.class);
            for (ApplicationExitInfo exit : manager.getHistoricalProcessExitReasons(null, 0, 4)) {
                all.append("ended ").append(new Date(exit.getTimestamp())).append(": reason ")
                        .append(exit.getReason()).append(' ').append(exit.getDescription()).append('\n');
            }
        }
        return all.append('\n').append(StartLog.read(this)).toString();
    }

    private String versionOf(String name) {
        try {
            return getPackageManager().getPackageInfo(name, 0).versionName;
        } catch (PackageManager.NameNotFoundException error) {
            return "?";
        }
    }
}
