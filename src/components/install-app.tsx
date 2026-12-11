"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, Download, EllipsisVertical, MonitorDown, Share, SquarePlus, X } from "lucide-react";
import { cn } from "@/lib/format";

type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

// beforeinstallprompt can fire before React hydrates, so it is captured as early as this module loads.
let deferred: PromptEvent | null = null;
const listeners = new Set<() => void>();
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as PromptEvent;
    listeners.forEach((l) => l());
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    localStorage.setItem("cos-app-installed", "1");
    listeners.forEach((l) => l());
  });
}

const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

/**
 * "Install App" button for the member PWA. Uses the browser's install prompt where available (Chrome, Edge,
 * Samsung Internet, Android) and otherwise shows short Add-to-Home-Screen steps (iPhone/iPad Safari, others).
 * Hidden when already running as the installed app.
 */
export function InstallAppButton({ variant = "hero", appName }: { variant?: "hero" | "card"; appName: string }) {
  const [ready, setReady] = useState(false);
  const [canPrompt, setCanPrompt] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [help, setHelp] = useState(false);

  useEffect(() => {
    const sync = () => {
      setCanPrompt(!!deferred);
      setInstalled(isStandalone());
      setReady(true);
    };
    sync();
    listeners.add(sync);
    // registering the service worker makes the app installable on more browsers
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {});
    return () => {
      listeners.delete(sync);
    };
  }, []);

  if (!ready || installed) return null;

  const install = async () => {
    if (deferred) {
      const e = deferred;
      deferred = null;
      setCanPrompt(false);
      await e.prompt();
      const { outcome } = await e.userChoice;
      if (outcome === "accepted") setInstalled(true);
      return;
    }
    setHelp(true);
  };

  return (
    <>
      {variant === "hero" ? (
        <button
          type="button"
          onClick={install}
          className="relative mx-auto mt-4 flex items-center gap-2 rounded-full bg-white/15 px-4 py-2 text-sm font-bold text-white ring-1 ring-inset ring-white/30 backdrop-blur transition hover:bg-white/25 active:scale-95"
        >
          <Download className="h-4 w-4" /> Install App
          {canPrompt && <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_0_3px_rgba(52,211,153,0.3)]" />}
        </button>
      ) : (
        <button type="button" onClick={install} className="flex w-full items-center gap-3 rounded-2xl bg-white p-3 text-left shadow-card ring-1 ring-line/50 active:scale-[0.99]">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-violet-600 text-white shadow-lg">
            <Download className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-navy-900">Install App</span>
            <span className="block text-[11px] text-muted">Add {appName} to your home screen</span>
          </span>
        </button>
      )}
      {help && <InstallHelp onClose={() => setHelp(false)} appName={appName} />}
    </>
  );
}

function InstallHelp({ onClose, appName }: { onClose: () => void; appName: string }) {
  const ios = isIos();
  const desktop = !ios && !/Android/i.test(navigator.userAgent);
  const steps = ios
    ? [
        { icon: Share, text: "Tap the Share button in Safari's toolbar" },
        { icon: SquarePlus, text: "Scroll down and tap “Add to Home Screen”" },
        { icon: CheckCircle2, text: "Tap “Add”, then open the app from your Home Screen" },
      ]
    : desktop
      ? [
          { icon: MonitorDown, text: "Click the install icon at the right end of the address bar" },
          { icon: EllipsisVertical, text: "Or open the browser menu and choose “Install app” / “Install this site as an app”" },
          { icon: CheckCircle2, text: "Confirm with “Install”" },
        ]
      : [
          { icon: EllipsisVertical, text: "Open the browser menu (⋮)" },
          { icon: SquarePlus, text: "Tap “Install app” or “Add to Home screen”" },
          { icon: CheckCircle2, text: "Confirm, then open the app from your home screen" },
        ];
  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-end justify-center p-3 sm:items-center" role="dialog" aria-modal="true" aria-label="Install the app">
      <div className="animate-fade absolute inset-0 bg-navy-950/50 backdrop-blur-sm" onClick={onClose} />
      <div className="animate-pop relative w-full max-w-sm overflow-hidden rounded-3xl bg-white shadow-2xl">
        <div className="hero-band flex items-start gap-3 px-4 py-3.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon-192.png" alt="" className="relative h-11 w-11 rounded-xl shadow-lg" />
          <div className="relative min-w-0 flex-1">
            <p className="text-sm font-bold">Install {appName}</p>
            <p className="text-[11px] text-white/75">Opens full screen, works like an app and can send you notifications.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="relative rounded-lg p-1 text-white/80 hover:bg-white/15">
            <X className="h-4 w-4" />
          </button>
        </div>
        <ol className="space-y-2.5 p-4">
          {steps.map((s, i) => (
            <li key={i} className="flex items-center gap-3">
              <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-inset ring-brand-100")}>
                <s.icon className="h-4 w-4" />
              </span>
              <span className="text-[13px] text-ink">
                <b className="mr-1 text-brand-700">{i + 1}.</b>
                {s.text}
              </span>
            </li>
          ))}
        </ol>
        <div className="border-t border-line bg-slate-50 px-4 py-2.5 text-[11px] text-muted">{ios ? "Use Safari: other iPhone browsers can't install apps." : "If you don't see the option, the app may already be installed."}</div>
      </div>
    </div>,
    document.body,
  );
}
