import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import { Navigate, useRouterState } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { AppLockOverlay } from "./app-lock-overlay";
import { FullPageLoader } from "@/components/ui/loading";
import { UnityAppLock, isAndroidNative } from "@/lib/android-app-lock";
import {
  afterUnlock,
  handleLock,
  initializeMember,
  memberLogout,
  memberState,
  subscribeMember,
  watchMemberActivity,
} from "@/lib/member-session";

export function MemberSessionGate({ children }: { children: ReactNode }) {
  const client = useQueryClient();
  const location = useRouterState({ select: (s) => s.location });
  const state = useSyncExternalStore(subscribeMember, memberState, memberState);
  useEffect(() => {
    const subscription = isAndroidNative() ? UnityAppLock.addListener("lockStateChanged", handleLock) : null;
    void initializeMember(client);
    const stop = watchMemberActivity();
    return () => {
      stop();
      void subscription?.then((h) => h.remove()).catch(() => {});
    };
  }, [client]);

  useEffect(() => {
    if (isAndroidNative()) void UnityAppLock.notifyScreenReady().catch(() => {});
  }, []);

  if (state.phase === "locked" && state.lock) {
    return <AppLockOverlay status={state.lock} onUnlocked={afterUnlock} onPasswordLogin={() => memberLogout()} />;
  }
  if (state.phase === "retry" || state.phase === "update") {
    return (
      <main className="flex min-h-[100dvh] flex-col items-center justify-center gap-5 bg-[#FBF8FF] p-6 text-center text-[#001456]">
        <img src="/Cslogo.webp" alt="Unity Credit" width="64" height="64" />
        <p role="alert">{state.message}</p>
        {state.phase === "retry" && (
          <button
            className="rounded-xl bg-[#0039A8] px-6 py-3 text-white"
            onClick={() => void initializeMember(client)}
          >
            Retry
          </button>
        )}
      </main>
    );
  }
  if (state.phase === "initializing" || state.phase === "restoring") {
    return <FullPageLoader message="Restoring your session…" />;
  }
  const login = location.pathname === "/member/login";
  if (state.phase === "authenticated") {
    const redirect = location.search.redirect;
    const destination =
      typeof redirect === "string" && /^\/member\/(?!login|forgot-password)[a-z-]+$/.test(redirect)
        ? redirect
        : "/member/dashboard";
    return login ? <Navigate to={destination} replace /> : children;
  }
  if (!login && location.pathname !== "/member/forgot-password") {
    return <Navigate to="/member/login" replace search={{ redirect: location.href, expired: undefined }} />;
  }
  return children;
}
