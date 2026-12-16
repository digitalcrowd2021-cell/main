package com.unitycredit.member;

import android.app.Application;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.os.Build;

public final class UnityApplication extends Application {
    @Override
    public void onCreate() {
        super.onCreate();
        // Android can start only the Firebase service, without starting MainActivity or the WebView.
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager = getSystemService(NotificationManager.class);
        channel(manager, "transaction_alerts", "Transactions", NotificationManager.IMPORTANCE_HIGH);
        channel(manager, "fund_transfers", "Fund transfers", NotificationManager.IMPORTANCE_HIGH);
        channel(manager, "loan_payments", "Loan payments and approvals", NotificationManager.IMPORTANCE_HIGH);
        channel(manager, "emi_reminders", "EMI reminders", NotificationManager.IMPORTANCE_DEFAULT);
        channel(manager, "deposit_reminders", "Fixed and recurring deposits", NotificationManager.IMPORTANCE_DEFAULT);
        channel(manager, "general_announcements", "Society announcements", NotificationManager.IMPORTANCE_DEFAULT);
    }

    @androidx.annotation.RequiresApi(Build.VERSION_CODES.O)
    private void channel(NotificationManager manager, String id, String name, int importance) {
        NotificationChannel channel = new NotificationChannel(id, name, importance);
        channel.enableVibration(true);
        channel.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);
        // Android preserves user overrides on existing channels.
        manager.createNotificationChannel(channel);
    }
}
