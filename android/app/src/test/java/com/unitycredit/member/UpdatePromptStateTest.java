package com.unitycredit.member;

import com.google.android.play.core.install.model.InstallStatus;
import org.junit.Test;
import static org.junit.Assert.*;

public class UpdatePromptStateTest {
    @Test public void promptsOnlyOncePerVisitAndRecoversOnResume() {
        UpdatePromptState state = new UpdatePromptState();
        assertFalse(state.shouldShow(InstallStatus.DOWNLOADED));
        assertTrue(state.resume());
        assertFalse(state.shouldShow(InstallStatus.DOWNLOADING));
        assertTrue(state.shouldShow(InstallStatus.DOWNLOADED));
        assertFalse(state.resume());
        assertFalse(state.shouldShow(InstallStatus.DOWNLOADED));
        assertTrue(state.pause());
        assertFalse(state.pause());
        assertFalse(state.shouldShow(InstallStatus.DOWNLOADED));
        assertTrue(state.resume());
        assertTrue(state.shouldShow(InstallStatus.DOWNLOADED));
    }

    @Test public void waitsForInstallAndAllowsRetryAfterFailure() {
        UpdatePromptState state = new UpdatePromptState();
        state.resume();
        assertTrue(state.shouldShow(InstallStatus.DOWNLOADED));
        state.installing();
        state.pause();
        state.resume();
        assertFalse(state.shouldShow(InstallStatus.DOWNLOADED));
        state.failed();
        state.pause();
        state.resume();
        assertTrue(state.shouldShow(InstallStatus.DOWNLOADED));
    }
}
