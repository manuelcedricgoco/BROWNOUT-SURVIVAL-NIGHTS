package com.brownoutnights.app;

import android.content.Context;
import android.content.SharedPreferences;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** What happened while the app opened. It survives a crash, because every line is written at once. */
final class StartLog {
    private static final String FILE = "start-log";
    private static final String TEXT = "text";
    private static final int LONGEST = 12_000;

    private StartLog() {}

    static void add(Context context, String line) {
        String time = new SimpleDateFormat("HH:mm:ss.SSS", Locale.US).format(new Date());
        String text = read(context) + time + "  " + line + "\n";
        if (text.length() > LONGEST) text = text.substring(text.length() - LONGEST);
        file(context).edit().putString(TEXT, text).commit();
    }

    static String read(Context context) {
        return file(context).getString(TEXT, "");
    }

    static void clear(Context context) {
        file(context).edit().clear().commit();
    }

    private static SharedPreferences file(Context context) {
        return context.getApplicationContext().getSharedPreferences(FILE, Context.MODE_PRIVATE);
    }
}
