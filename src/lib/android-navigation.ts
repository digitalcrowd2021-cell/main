import { useEffect, useRef } from "react";
import { registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import { useNavigate, useRouter, useRouterState } from "@tanstack/react-router";
import { isAndroidNative } from "./android-app-lock";

interface UnityNavigationPlugin {
  exitApp(): Promise<void>;
  addListener(eventName: "backPressed", listenerFunc: () => void): Promise<PluginListenerHandle>;
}

export const UnityNavigation = registerPlugin<UnityNavigationPlugin>("UnityNavigation");

const ROOT_PATHS = new Set(["/member/dashboard", "/member", "/dashboard", "/"]);
const AUTH_PATHS = new Set(["/member/login", "/member/forgot-password", "/auth"]);

function closeTopOverlay(): boolean {
  if (typeof document === "undefined") return false;
  const openOverlay = document.querySelector(
    '[role="alertdialog"][data-state="open"], [role="dialog"][data-state="open"], [data-radix-popper-content-wrapper], [data-vaul-drawer][data-state="open"]',
  );
  if (!openOverlay) return false;
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true }));
  window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true }));
  return true;
}

export function useAndroidBackNavigation({
  onRequestExit,
  enabled = true,
}: {
  onRequestExit: () => void;
  enabled?: boolean;
}) {
  const router = useRouter();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const stackRef = useRef<string[]>([]);
  const onRequestExitRef = useRef(onRequestExit);
  onRequestExitRef.current = onRequestExit;

  useEffect(() => {
    if (!pathname || AUTH_PATHS.has(pathname)) return;
    const stack = stackRef.current;
    if (stack[stack.length - 1] !== pathname) {
      stack.push(pathname);
      if (stack.length > 50) stack.shift();
    }
  }, [pathname]);

  useEffect(() => {
    if (!enabled || !isAndroidNative()) return;

    let handle: PluginListenerHandle | null = null;
    let active = true;

    UnityNavigation.addListener("backPressed", () => {
      if (!active) return;

      // 1. Close open dialogs, bottom sheets, dropdowns, or drawers first
      if (closeTopOverlay()) return;

      const current = router.state.location.pathname;

      // 2. On auth screens, exit cleanly
      if (AUTH_PATHS.has(current)) {
        void UnityNavigation.exitApp();
        return;
      }

      // 3. On root screen (Dashboard), show exit confirmation
      if (ROOT_PATHS.has(current)) {
        onRequestExitRef.current();
        return;
      }

      // 4. Step back 1 page in stack (never returning to login)
      const stack = stackRef.current;
      if (stack.length > 1) {
        stack.pop();
        const prev = stack[stack.length - 1];
        if (prev && !AUTH_PATHS.has(prev)) {
          if (window.history.length > 1) {
            router.history.back();
          } else {
            void navigate({ to: prev as any });
          }
          return;
        }
      }

      // 5. Opened directly on subpage without history (e.g. deep link): go to dashboard
      void navigate({ to: "/member/dashboard" as any });
    })
      .then((h) => {
        if (active) {
          handle = h;
        } else {
          void h.remove();
        }
      })
      .catch(() => {});

    return () => {
      active = false;
      void handle?.remove();
    };
  }, [enabled, navigate, router]);
}
