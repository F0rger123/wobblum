package io.github.f0rger123.wobblum;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import java.util.Calendar;
import org.json.JSONObject;

/** One reminder a day around 6 pm, in words the game wrote from the player's progress. */
public class Reminder extends BroadcastReceiver {
  private static PendingIntent alarm(Context c) {
    return PendingIntent.getBroadcast(c, 1, new Intent(c, Reminder.class), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
  }
  static void set(Context c, boolean on) {
    c.getSharedPreferences("reminder", 0).edit().putBoolean("on", on).apply();
    AlarmManager m = c.getSystemService(AlarmManager.class);
    m.cancel(alarm(c));
    if (!on) return;
    Calendar at = Calendar.getInstance();
    at.set(Calendar.HOUR_OF_DAY, 18); at.set(Calendar.MINUTE, 0); at.set(Calendar.SECOND, 0);
    if (at.getTimeInMillis() <= System.currentTimeMillis()) at.add(Calendar.DATE, 1);
    m.setInexactRepeating(AlarmManager.RTC_WAKEUP, at.getTimeInMillis(), AlarmManager.INTERVAL_DAY, alarm(c));
  }
  @Override public void onReceive(Context c, Intent i) {
    boolean on = c.getSharedPreferences("reminder", 0).getBoolean("on", false);
    if (!on) return;
    if (Intent.ACTION_BOOT_COMPLETED.equals(i.getAction())) { set(c, true); return; }
    String title = "Today's tray is ready", body = "One new puzzle. No timer, no ads.", url = "?daily";
    try {
      JSONObject n = new JSONObject(c.getSharedPreferences("reminder", 0).getString("note", "{}"));
      title = n.optString("title", title); body = n.optString("body", body); url = n.optString("url", url).replaceFirst("^\\./", "");
    } catch (Exception e) { /* keep the defaults */ }
    NotificationManager m = c.getSystemService(NotificationManager.class);
    m.createNotificationChannel(new NotificationChannel("daily", "Daily reminder", NotificationManager.IMPORTANCE_DEFAULT));
    Intent open = new Intent(Intent.ACTION_VIEW, Uri.parse(Main.SITE + url), c, Main.class);
    m.notify(1, new Notification.Builder(c, "daily").setSmallIcon(R.drawable.note).setColor(0xffff3f58).setContentTitle(title).setContentText(body).setAutoCancel(true)
        .setContentIntent(PendingIntent.getActivity(c, 2, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE)).build());
  }
}
