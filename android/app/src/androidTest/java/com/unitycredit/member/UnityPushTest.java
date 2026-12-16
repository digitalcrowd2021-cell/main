package com.unitycredit.member;

import static org.junit.Assert.*;

import android.app.Notification;
import android.app.NotificationManager;
import android.content.Context;
import android.os.Bundle;
import android.os.SystemClock;
import android.service.notification.StatusBarNotification;

import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.filters.SdkSuppress;
import androidx.test.platform.app.InstrumentationRegistry;

import com.google.android.gms.tasks.Tasks;
import com.google.firebase.messaging.FirebaseMessaging;
import com.google.firebase.messaging.CommonNotificationBuilder;
import com.google.firebase.messaging.NotificationParams;
import com.google.firebase.messaging.RemoteMessage;

import java.util.UUID;
import java.util.concurrent.TimeUnit;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class UnityPushTest {
    private final Context context = InstrumentationRegistry.getInstrumentation().getTargetContext();
    private final NotificationManager manager = context.getSystemService(NotificationManager.class);

    @Test
    public void firebaseIssuesToken() throws Exception {
        assertTrue(UnityPushGuardPlugin.ensureFirebaseInitialized(context));
        String token = Tasks.await(FirebaseMessaging.getInstance().getToken(), 45, TimeUnit.SECONDS);
        assertTrue("FCM did not return a token", token != null && !token.isEmpty());
    }

    @Test
    @SdkSuppress(minSdkVersion = 26)
    public void channelsExistBeforeActivity() {
        for (String id : new String[]{"transaction_alerts", "fund_transfers", "loan_payments",
                "emi_reminders", "deposit_reminders", "general_announcements"}) {
            assertNotNull(id, manager.getNotificationChannel(id));
        }
    }

    // Exercises local foreground presentation only. This is not a network delivery receipt.
    @Test
    @SdkSuppress(minSdkVersion = 26)
    public void foregroundPresentation() {
        assertTrue("Notification permission required", manager.areNotificationsEnabled());
        String id = UUID.randomUUID().toString();
        String tag = "unity-" + id;
        Bundle extras = new Bundle();
        extras.putString("gcm.n.e", "1");
        extras.putString("gcm.n.title", "Unity Credit");
        extras.putString("gcm.n.body", "Local notification display test");
        extras.putString("gcm.n.android_channel_id", "fund_transfers");
        extras.putString("gcm.n.icon", "ic_stat_unity");
        extras.putString("gcm.n.color", "#1D4ED8");
        extras.putString("gcm.n.tag", tag);
        extras.putString("gcm.n.visibility", "0");
        extras.putString("google.message_id", id);
        extras.putString("notification_id", id);
        // Compare the icon selected by the Firebase SDK with the device's posted notification.
        Notification built = CommonNotificationBuilder.createNotificationInfo(
            context, context, new NotificationParams(extras), "fund_transfers", new Bundle()
        ).notificationBuilder.build();
        assertEquals(R.drawable.ic_stat_unity, built.getSmallIcon().getResId());
        try (ActivityScenario<MainActivity> scenario = ActivityScenario.launch(MainActivity.class)) {
            scenario.onActivity(activity -> {
                Object plugin = activity.getBridge().getPlugin("PushNotifications").getInstance();
                assertTrue(plugin instanceof GuardedPushNotificationsPlugin);
                ((GuardedPushNotificationsPlugin) plugin).fireNotification(new RemoteMessage(extras));
            });
            for (int i = 0; i < 40; i++) {
                SystemClock.sleep(125);
                for (StatusBarNotification item : manager.getActiveNotifications()) {
                    if (!tag.equals(item.getTag())) continue;
                    Notification notification = item.getNotification();
                    assertEquals("fund_transfers", notification.getChannelId());
                    assertEquals(Notification.VISIBILITY_PRIVATE, notification.visibility);
                    assertNotNull(notification.contentIntent);
                    assertEquals(R.drawable.ic_stat_unity, notification.getSmallIcon().getResId());
                    return;
                }
            }
            fail("No test notification posted");
        } finally {
            for (StatusBarNotification item : manager.getActiveNotifications()) {
                if (tag.equals(item.getTag())) manager.cancel(tag, item.getId());
            }
        }
    }
}
