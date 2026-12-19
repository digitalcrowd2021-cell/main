package com.unitycredit.member;

import com.google.android.play.core.install.model.InstallStatus;

/** Main-thread state shared by Play's listener and the asynchronous resume check. */
final class UpdatePromptState {
    private boolean foreground;
    private boolean prompted;
    private boolean installing;

    boolean resume() {
        if (foreground) return false;
        foreground = true;
        prompted = false;
        return true;
    }

    boolean pause() {
        boolean wasActive = foreground;
        foreground = false;
        return wasActive;
    }

    boolean shouldShow(int status) {
        if (status != InstallStatus.DOWNLOADED || !foreground || prompted || installing) return false;
        prompted = true;
        return true;
    }

    void installing() {
        installing = true;
    }

    void failed() {
        installing = false;
    }
}
