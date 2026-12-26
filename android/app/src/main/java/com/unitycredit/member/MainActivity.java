package com.unitycredit.member;

import android.graphics.Color;
import android.graphics.Typeface;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebView;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;

import androidx.activity.OnBackPressedCallback;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private FrameLayout startupGateOverlay;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private boolean gateReleased = false;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE);
        UnityPushGuardPlugin.ensureFirebaseInitialized(this);
        registerPlugin(UnityAppLockPlugin.class);
        registerPlugin(UnityCameraPlugin.class);
        registerPlugin(UnityCardPdfPlugin.class);
        registerPlugin(UnityReceiptPlugin.class);
        registerPlugin(UnityPushGuardPlugin.class);
        registerPlugin(UnityNavigationPlugin.class);
        registerPlugin(UnityAppUpdatePlugin.class);
        // Capacitor appends initialPlugins after plugins discovered from assets.
        initialPlugins.add(GuardedPushNotificationsPlugin.class);
        super.onCreate(savedInstanceState);
        applySystemBarInsets();

        if (getBridge() != null) {
            getBridge().getWebView().setWebChromeClient(new UnityCameraChromeClient(getBridge()));
            getBridge().getWebView().setOverScrollMode(View.OVER_SCROLL_NEVER);
        }
        installNativeStartupGate();

        // Prevent Android back button from bypassing the native App Lock screen
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WindowInsetsCompat rootInsets = ViewCompat.getRootWindowInsets(getWindow().getDecorView());
                if (rootInsets != null && rootInsets.isVisible(WindowInsetsCompat.Type.ime())) {
                    new WindowInsetsControllerCompat(getWindow(), getWindow().getDecorView())
                            .hide(WindowInsetsCompat.Type.ime());
                    return;
                }
                if (UnityAppLockPlugin.isCurrentlyLocked()) {
                    return;
                }
                if (UnityNavigationPlugin.dispatchBackToWeb()) {
                    return;
                }
                setEnabled(false);
                getOnBackPressedDispatcher().onBackPressed();
                setEnabled(true);
            }
        });
    }

    private void installNativeStartupGate() {
        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView != null) {
            if (android.os.Build.VERSION.SDK_INT >= 26) {
                webView.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
            }
            webView.setVisibility(View.INVISIBLE);
        }

        ViewGroup root = findViewById(android.R.id.content);
        if (root == null) return;

        startupGateOverlay = new FrameLayout(this);
        startupGateOverlay.setBackgroundColor(Color.parseColor("#F8FAFC"));
        startupGateOverlay.setClickable(true);
        startupGateOverlay.setFocusable(true);

        LinearLayout column = new LinearLayout(this);
        column.setOrientation(LinearLayout.VERTICAL);
        column.setGravity(Gravity.CENTER);
        int pad = dp(24);
        column.setPadding(pad, pad, pad, pad);

        ImageView logo = new ImageView(this);
        logo.setImageResource(R.mipmap.ic_launcher);
        LinearLayout.LayoutParams logoParams = new LinearLayout.LayoutParams(dp(72), dp(72));
        logoParams.bottomMargin = dp(16);
        column.addView(logo, logoParams);

        TextView title = new TextView(this);
        title.setText("UNITY CO-OPERATIVE");
        title.setTextColor(Color.parseColor("#0F172A"));
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        title.setLetterSpacing(0.08f);
        title.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams titleParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        titleParams.bottomMargin = dp(8);
        column.addView(title, titleParams);

        TextView subtitle = new TextView(this);
        subtitle.setText("Securing your session…");
        subtitle.setTextColor(Color.parseColor("#64748B"));
        subtitle.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        subtitle.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams subParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        subParams.bottomMargin = dp(20);
        column.addView(subtitle, subParams);

        ProgressBar spinner = new ProgressBar(this);
        spinner.setIndeterminate(true);
        LinearLayout.LayoutParams spinParams = new LinearLayout.LayoutParams(dp(28), dp(28));
        column.addView(spinner, spinParams);

        FrameLayout.LayoutParams centerParams = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER);
        startupGateOverlay.addView(column, centerParams);

        root.addView(startupGateOverlay, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        // Safety fallback only if WebView cannot reach server (e.g. offline error page)
        mainHandler.postDelayed(() -> {
            if (!gateReleased) {
                spinner.setVisibility(View.GONE);
                subtitle.setText("Unable to connect. Check your network and tap to retry.");
                startupGateOverlay.setOnClickListener(v -> recreate());
            }
        }, 12000);
    }

    public void hideStartupGate() {
        runOnUiThread(() -> {
            gateReleased = true;
            WebView webView = getBridge() != null ? getBridge().getWebView() : null;
            if (webView != null && webView.getVisibility() != View.VISIBLE) {
                webView.setVisibility(View.VISIBLE);
            }
            if (startupGateOverlay != null && startupGateOverlay.getParent() instanceof ViewGroup) {
                startupGateOverlay.animate()
                        .alpha(0f)
                        .setDuration(150)
                        .withEndAction(() -> {
                            if (startupGateOverlay.getParent() instanceof ViewGroup) {
                                ((ViewGroup) startupGateOverlay.getParent()).removeView(startupGateOverlay);
                            }
                        })
                        .start();
            }
        });
    }

    private void applySystemBarInsets() {
        View root = findViewById(android.R.id.content);
        if (root == null) return;
        root.setBackgroundColor(Color.parseColor("#F4F7FC"));
        WindowInsetsControllerCompat controller = new WindowInsetsControllerCompat(getWindow(), getWindow().getDecorView());
        controller.setAppearanceLightStatusBars(true);
        controller.setAppearanceLightNavigationBars(true);
        ViewCompat.setOnApplyWindowInsetsListener(root, (v, windowInsets) -> {
            Insets bars = windowInsets.getInsets(WindowInsetsCompat.Type.systemBars());
            Insets ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime());
            int bottom = Math.max(bars.bottom, ime.bottom);
            v.setPadding(bars.left, bars.top, bars.right, bottom);
            return WindowInsetsCompat.CONSUMED;
        });
    }

    private int dp(int value) {
        return Math.round(TypedValue.applyDimension(
                TypedValue.COMPLEX_UNIT_DIP, value, getResources().getDisplayMetrics()));
    }
}
