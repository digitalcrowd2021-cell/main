package com.unitycredit.member;

import static org.junit.Assert.*;

import android.net.Uri;
import android.os.SystemClock;
import android.view.ViewGroup;
import android.webkit.WebView;

import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.filters.SdkSuppress;

import org.junit.Test;
import org.junit.runner.RunWith;

import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;

@RunWith(AndroidJUnit4.class)
public class UnityCameraTest {
    @Test
    public void trustOnlyThePortal() {
        assertTrue(UnityCameraPlugin.trusted(Uri.parse("https://unitycredit.in/member/login")));
        assertTrue(UnityCameraPlugin.trusted(Uri.parse("https://unitycredit.in:443/")));
        for (String other : new String[] {
            "http://unitycredit.in", "https://unitycredit.in.example.org", "https://unitycredit.in@other.example",
            "https://unitycredit.in:9443", "file:///android_asset/index.html", "https://other.example"
        }) assertFalse(other, UnityCameraPlugin.trusted(Uri.parse(other)));
    }

    // Use only this fixed, offline test document. No account APIs, JS interfaces, storage or frame export.
    private static final String PROBE = """
        <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'">
        <title>starting</title><video autoplay muted playsinline></video>
        <script>
        (async () => {
          const video = document.querySelector('video');
          for (let i = 0; i < 2; i++) {
            const stream = await navigator.mediaDevices.getUserMedia({
              video: {facingMode: {ideal: 'environment'}}, audio: false
            });
            const track = stream.getVideoTracks()[0];
            try {
              video.srcObject = stream;
              await video.play();
              await new Promise(resolve => video.requestVideoFrameCallback(resolve));
              if (!video.videoWidth || track.readyState !== 'live') throw Error('No live frames');
              if (track.getSettings().facingMode !== 'environment') throw Error('Expected rear camera');
              if (track.getCapabilities().torch) {
                for (const torch of [true, false]) await track.applyConstraints({advanced: [{torch}]});
              }
            } finally {
              stream.getTracks().forEach(t => t.stop());
              video.srcObject = null;
            }
            if (track.readyState !== 'ended') throw Error('Stream still open');
          }
          document.title = 'passed';
        })().catch(e => document.title = 'failed: ' + e.name + ' ' + e.message);
        </script>
        """;

    @Test
    @SdkSuppress(minSdkVersion = 26)
    public void reopenCameraWithExistingGrant() {
        try (ActivityScenario<MainActivity> scenario = ActivityScenario.launch(MainActivity.class)) {
            AtomicBoolean ready = new AtomicBoolean();
            long deadline = SystemClock.elapsedRealtime() + 60000;
            do {
                SystemClock.sleep(250);
                scenario.onActivity(a -> ready.set(UnityCameraPlugin.activePortal(a.getBridge())));
            } while (!ready.get() && SystemClock.elapsedRealtime() < deadline);
            assertTrue("Unlock the Unity portal to run the camera test", ready.get());
            AtomicReference<WebView> probe = new AtomicReference<>();
            try {
                scenario.onActivity(activity -> {
                    assertEquals("granted", UnityCameraPlugin.status(activity));
                    WebView view = new WebView(activity);
                    probe.set(view);
                    view.getSettings().setBlockNetworkLoads(true);
                    view.getSettings().setJavaScriptEnabled(true);
                    view.getSettings().setMediaPlaybackRequiresUserGesture(false);
                    view.setWebChromeClient(activity.getBridge().getWebView().getWebChromeClient());
                    activity.addContentView(view, new ViewGroup.LayoutParams(480, 360));
                    view.loadDataWithBaseURL("https://unitycredit.in/", PROBE, "text/html", "UTF-8", null);
                });
                AtomicReference<String> result = new AtomicReference<>();
                deadline = SystemClock.elapsedRealtime() + 30000;
                do {
                    SystemClock.sleep(250);
                    scenario.onActivity(a -> result.set(probe.get().getTitle()));
                } while (!"passed".equals(result.get()) && !String.valueOf(result.get()).startsWith("failed:")
                    && SystemClock.elapsedRealtime() < deadline);
                assertEquals("passed", result.get());
            } finally {
                scenario.onActivity(a -> {
                    WebView view = probe.get();
                    if (view == null) return;
                    if (view.getParent() instanceof ViewGroup parent) parent.removeView(view);
                    view.destroy();
                });
            }
        }
    }
}
