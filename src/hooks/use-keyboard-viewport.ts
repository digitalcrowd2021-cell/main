import { useEffect, useState } from "react";

export type KeyboardViewportState = {
  isKeyboardOpen: boolean;
  viewportHeight: number;
  keyboardInset: number;
};

function isEditableElement(el: Element | null): el is HTMLElement {
  if (!el) return false;
  if (el instanceof HTMLInputElement) {
    const type = el.type.toLowerCase();
    return !["checkbox", "radio", "button", "submit", "reset", "file", "hidden", "range"].includes(type);
  }
  return el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement || (el as HTMLElement).isContentEditable;
}

/**
 * Tracks soft-keyboard visibility and visual viewport height without double-counting
 * native Android IME insets when the layout viewport has already resized.
 */
export function useKeyboardViewport(): KeyboardViewportState {
  const [state, setState] = useState<KeyboardViewportState>(() => {
    const h = typeof window !== "undefined" ? (window.visualViewport?.height ?? window.innerHeight) : 0;
    return { isKeyboardOpen: false, viewportHeight: h, keyboardInset: 0 };
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    const vv = window.visualViewport;
    let baselineHeight = vv?.height ?? window.innerHeight;

    const update = () => {
      const currentVvHeight = vv?.height ?? window.innerHeight;
      const layoutHeight = window.innerHeight;
      if (currentVvHeight > baselineHeight) {
        baselineHeight = currentVvHeight;
      }
      const focusedEditable = isEditableElement(document.activeElement);
      // Either the visual viewport shrank relative to layoutHeight (mobile web)
      // or the native activity resized the layout viewport while an input is focused.
      const visualDiff = Math.max(0, Math.round(layoutHeight - currentVvHeight));
      const heightDrop = Math.max(0, Math.round(baselineHeight - currentVvHeight));
      const isKeyboardOpen = focusedEditable && (visualDiff > 100 || heightDrop > 140);

      setState({
        isKeyboardOpen,
        viewportHeight: Math.round(currentVvHeight),
        keyboardInset: visualDiff > 80 ? visualDiff : 0,
      });
    };

    update();
    vv?.addEventListener("resize", update);
    vv?.addEventListener("scroll", update);
    window.addEventListener("resize", update);
    window.addEventListener("focusin", update);
    window.addEventListener("focusout", update);

    return () => {
      vv?.removeEventListener("resize", update);
      vv?.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      window.removeEventListener("focusin", update);
      window.removeEventListener("focusout", update);
    };
  }, []);

  return state;
}

/**
 * Globally ensures the currently focused input/select/textarea scrolls into
 * view whenever the soft keyboard opens or focus moves between fields.
 */
export function useKeyboardFocusScroll() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    let timer: number | undefined;

    const scrollActiveIntoView = () => {
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const active = document.activeElement;
        if (!isEditableElement(active)) return;
        try {
          active.scrollIntoView({ block: "center", inline: "nearest", behavior: "smooth" });
        } catch {
          active.scrollIntoView();
        }
      }, 90);
    };

    const onFocusIn = (e: FocusEvent) => {
      if (isEditableElement(e.target as Element | null)) {
        scrollActiveIntoView();
      }
    };

    const vv = window.visualViewport;
    window.addEventListener("focusin", onFocusIn, { passive: true });
    vv?.addEventListener("resize", scrollActiveIntoView, { passive: true });

    return () => {
      if (timer) window.clearTimeout(timer);
      window.removeEventListener("focusin", onFocusIn);
      vv?.removeEventListener("resize", scrollActiveIntoView);
    };
  }, []);
}
