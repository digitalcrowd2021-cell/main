import { useCallback, useEffect, useRef, useState } from "react";
import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import jsQR from "jsqr";

type Permission = "granted" | "prompt" | "denied" | "blocked";
const camera = registerPlugin<{
  getStatus(): Promise<{ status: Permission }>;
  openSettings(): Promise<void>;
  addListener(event: "background" | "foreground", fn: () => void): Promise<PluginListenerHandle>;
}>("UnityCamera");

function nativeCamera() {
  return Capacitor.getPlatform() === "android" && Capacitor.isPluginAvailable("UnityCamera");
}

async function permission() {
  return nativeCamera() ? (await camera.getStatus()).status : undefined;
}

function cameraError(error: unknown, status?: Permission) {
  if (status === "blocked")
    return "Allow Camera in Android Settings under Permissions, then return to Scan & Pay.";
  if (status === "denied")
    return "Camera permission was denied. Tap Open Camera Scanner to try again or use a QR image.";
  const name = error instanceof Error ? error.name : "";
  if (name === "NotFoundError") return "No camera found. Select a QR image from your gallery.";
  if (name === "NotReadableError")
    return "Camera unavailable. Close other camera apps and check camera privacy settings.";
  if (name === "NotAllowedError" || name === "SecurityError") {
    return status === "granted"
      ? "Android allows camera access, but this page cannot start it. Check camera privacy settings or use the gallery."
      : "Camera access was denied. Allow camera access or select a QR image.";
  }
  return "Could not start the camera. Try again or select a QR image.";
}

export function useScanCamera(onDecoded: (payload: string) => void) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const trackRef = useRef<MediaStreamTrack | null>(null);
  const decoded = useRef(onDecoded);
  const resume = useRef(false);
  const [phase, setPhase] = useState<"idle" | "starting" | "live">("idle");
  const [error, setError] = useState("");
  const [blocked, setBlocked] = useState(false);
  const [torch, setTorch] = useState<boolean | null>(null);

  useEffect(() => {
    decoded.current = onDecoded;
  }, [onDecoded]);

  const start = useCallback(() => {
    resume.current = false;
    setError("");
    setBlocked(false);
    setPhase("starting");
  }, []);

  const stop = useCallback(() => {
    resume.current = false;
    setPhase("idle");
    setTorch(null);
  }, []);

  async function openSettings() {
    resume.current = true;
    try {
      await camera.openSettings();
    } catch {
      resume.current = false;
      setError("Open Android Settings, choose Unity Credit, then allow Camera under Permissions.");
    }
  }

  useEffect(() => {
    let active = true;
    const background = () => {
      if (!active) return;
      if (trackRef.current) resume.current = true;
      setPhase("idle");
      setTorch(null);
    };
    const foreground = async () => {
      if (!active || document.hidden) return;
      const status = await permission().catch(() => undefined);
      if (!active || document.hidden) return;
      setBlocked(status === "blocked");
      if (status === "granted") setError("");
      if (status === "blocked") setError(cameraError(null, status));
      if (!resume.current) return;
      resume.current = false;
      // Returning from Settings/background must never trigger another permission prompt.
      if (status === "granted") start();
      else if (status === "blocked" || status === "denied") setError(cameraError(null, status));
    };
    const visibility = () => (document.hidden ? background() : void foreground());
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", background);
    window.addEventListener("pageshow", foreground);
    const listeners = nativeCamera()
      ? [camera.addListener("background", background), camera.addListener("foreground", foreground)]
      : [];
    void foreground();
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", background);
      window.removeEventListener("pageshow", foreground);
      for (const handle of listeners) void handle.then((h) => h.remove()).catch(() => {});
    };
  }, [start]);

  const enabled = phase !== "idle";
  useEffect(() => {
    const video = videoRef.current;
    if (!enabled || !video) return;
    let cancelled = false;
    let stream: MediaStream | undefined;
    let frame = 0;
    let timeout: number | undefined;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });

    function release() {
      cancelled = true;
      cancelAnimationFrame(frame);
      window.clearTimeout(timeout);
      stream?.getTracks().forEach((track) => track.stop());
      if (video && video.srcObject === stream) video.srcObject = null;
      trackRef.current = null;
    }

    function fail(message: string) {
      if (cancelled) return;
      release();
      stop();
      setError(message);
    }

    async function capture(video: HTMLVideoElement) {
      const policy = (document as Document & { featurePolicy?: { allowsFeature(name: string): boolean } })
        .featurePolicy;
      if (policy && !policy.allowsFeature("camera")) {
        fail("This page blocks camera access. Reload after the portal is updated or use Scan from Gallery.");
        return;
      }
      if (!navigator.mediaDevices?.getUserMedia || !ctx) {
        fail("Camera scanning requires a secure browser connection. Use Scan from Gallery.");
        return;
      }
      try {
        const status = await permission();
        if (cancelled) return;
        if (status === "blocked") {
          setBlocked(true);
          fail(cameraError(null, status));
          return;
        }
        // The WebView client is the only component that requests Android permission.
        // A denial can be retried only by explicitly opening the scanner again.
        const acquired = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (cancelled || document.hidden) {
          acquired.getTracks().forEach((track) => track.stop());
          if (!cancelled) stop();
          return;
        }
        stream = acquired;
        const track = acquired.getVideoTracks()[0];
        if (!track || track.readyState !== "live") throw new Error("No live video track");
        trackRef.current = track;
        track.onended = () => fail("Camera stopped. Check camera access and open the scanner again.");
        const stalled = () => fail("Camera preview unavailable. Close other camera apps and try again.");
        const watchdog = () => {
          window.clearTimeout(timeout);
          timeout = window.setTimeout(stalled, 10000);
        };
        watchdog();
        video.srcObject = acquired;
        await video.play();
        if (cancelled) return;
        const capabilities = track.getCapabilities?.() as MediaTrackCapabilities & { torch?: boolean };
        setTorch(capabilities?.torch ? false : null);
        setPhase("live");
        let lastScan = -Infinity;
        let lastTime = -1;
        const tick = (now: number) => {
          if (cancelled) return;
          if (
            now - lastScan >= 125 &&
            video.readyState >= 2 &&
            video.videoWidth &&
            video.videoHeight &&
            !track.muted &&
            video.currentTime !== lastTime
          ) {
            lastScan = now;
            lastTime = video.currentTime;
            watchdog();
            try {
              const scale = Math.min(1, 960 / Math.max(video.videoWidth, video.videoHeight));
              const width = Math.round(video.videoWidth * scale);
              const height = Math.round(video.videoHeight * scale);
              if (canvas.width !== width || canvas.height !== height) {
                canvas.width = width;
                canvas.height = height;
              }
              ctx.drawImage(video, 0, 0, width, height);
              const code = jsQR(ctx.getImageData(0, 0, width, height).data, width, height);
              if (code?.data) {
                release();
                stop();
                decoded.current(code.data);
                return;
              }
            } catch {
              fail("Cannot read the camera preview. Reopen the scanner or select a QR image.");
              return;
            }
          }
          frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
      } catch (error) {
        if (cancelled) return;
        const status = await permission().catch(() => undefined);
        if (cancelled) return;
        setBlocked(status === "blocked");
        fail(cameraError(error, status));
      }
    }
    void capture(video);
    return release;
  }, [enabled, stop]);

  async function toggleTorch() {
    const track = trackRef.current;
    if (!track || torch === null) return;
    try {
      await track.applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] });
      if (track === trackRef.current) setTorch(!torch);
    } catch {
      if (track === trackRef.current) setError("Flashlight unavailable on this camera.");
    }
  }

  return { videoRef, phase, start, stop, torch, toggleTorch, error, blocked, openSettings };
}
