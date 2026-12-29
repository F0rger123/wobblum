package io.github.f0rger123.wobblum;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/** Shows the live game full screen. The game keeps itself updated and offline; this adds sharing and reminders. */
public class Main extends Activity {
  static final String SITE = "https://f0rger123.github.io/wobblum/";
  static final String OFFLINE = "file:///android_asset/offline.html";
  private WebView web;
  private String wanted = SITE;

  static boolean ours(Uri u) {
    return u != null && "https".equals(u.getScheme()) && "f0rger123.github.io".equals(u.getHost()) && u.getPort() == -1
        && u.getUserInfo() == null && u.getPath() != null && u.getPath().startsWith("/wobblum/") && !u.getPath().contains("..");
  }

  @Override protected void onCreate(Bundle saved) {
    super.onCreate(saved);
    web = new WebView(this);
    web.setBackgroundColor(Color.parseColor("#ffc93c"));
    web.setOverScrollMode(View.OVER_SCROLL_NEVER);
    if (Build.VERSION.SDK_INT >= 30) {
      // Keep the game clear of the status bar, camera cutout and keyboard.
      web.setOnApplyWindowInsetsListener((v, in) -> {
        Insets i = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
        ((View) v.getParent()).setPadding(i.left, i.top, i.right, i.bottom);
        return WindowInsets.CONSUMED;
      });
    }
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setMediaPlaybackRequiresUserGesture(false);
    s.setTextZoom(100);
    s.setAllowContentAccess(false);
    web.addJavascriptInterface(new Bridge(), "WobblumApp");
    web.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        Uri u = r.getUrl();
        if (ours(u)) return false;
        // Anything else belongs in a real browser, never inside the game.
        if ("https".equals(u.getScheme())) try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception e) { /* no browser */ }
        return true;
      }
      @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
        if (r.isForMainFrame()) { wanted = r.getUrl().toString(); v.loadUrl(OFFLINE); }
      }
    });
    setContentView(web);
    if (Build.VERSION.SDK_INT >= 30) ((View) web.getParent()).setBackgroundColor(Color.parseColor("#ffc93c"));
    if (saved == null || web.restoreState(saved) == null) web.loadUrl(target(getIntent()));
  }

  private String target(Intent i) {
    Uri u = i == null ? null : i.getData();
    return ours(u) ? u.toString() : SITE;
  }
  @Override protected void onNewIntent(Intent i) {
    super.onNewIntent(i);
    if (ours(i.getData())) web.loadUrl(target(i));
  }
  @Override protected void onSaveInstanceState(Bundle out) { super.onSaveInstanceState(out); web.saveState(out); }
  @Override protected void onPause() { super.onPause(); web.onPause(); }
  @Override protected void onResume() { super.onResume(); web.onResume(); }
  @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }

  /** Back closes a sheet, then leaves a puzzle, then leaves the app. */
  @Override public void onBackPressed() {
    web.evaluateJavascript("window.wobblumBack ? wobblumBack() : false", done -> { if (!"true".equals(done)) moveTaskToBack(true); });
  }
  @Override public void onRequestPermissionsResult(int code, String[] names, int[] results) {
    if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) Reminder.set(this, true);
    else web.evaluateJavascript("window.wobblumDenied && wobblumDenied()", null);
  }

  /** Called by the game. Only pages from SITE and the bundled offline page ever load in this view. */
  private class Bridge {
    @JavascriptInterface public void share(String text) {
      Intent i = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text);
      runOnUiThread(() -> startActivity(Intent.createChooser(i, null)));
    }
    @JavascriptInterface public void note(String json) {
      getSharedPreferences("reminder", MODE_PRIVATE).edit().putString("note", json).apply();
    }
    @JavascriptInterface public void remind(boolean on) {
      runOnUiThread(() -> {
        if (on && Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
          requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, 1);
        else Reminder.set(Main.this, on);
      });
    }
    @JavascriptInterface public void retry() { runOnUiThread(() -> web.loadUrl(wanted)); }
  }
}
