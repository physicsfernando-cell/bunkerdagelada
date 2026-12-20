"use client";

import { useEffect, useState } from "react";
import { Bell, BellOff, Check, Loader2 } from "lucide-react";

type PushStatus =
  | "loading"
  | "unsupported"
  | "ios-needs-install"
  | "denied"
  | "subscribed"
  | "idle";

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function isIosStandaloneNeeded(): boolean {
  if (typeof window === "undefined") return false;
  const ua = window.navigator.userAgent.toLowerCase();
  const isIos = /iphone|ipad|ipod/.test(ua);
  const isStandalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
  return isIos && !isStandalone;
}

export function PushOptInButton() {
  const [status, setStatus] = useState<PushStatus>("loading");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function inspectSubscription() {
      if (
        typeof window === "undefined" ||
        !("serviceWorker" in navigator) ||
        !("PushManager" in window) ||
        !("Notification" in window)
      ) {
        if (active) setStatus(isIosStandaloneNeeded() ? "ios-needs-install" : "unsupported");
        return;
      }

      if (Notification.permission === "denied") {
        if (active) setStatus("denied");
        return;
      }

      try {
        const registration = await navigator.serviceWorker.ready;
        const existing = await registration.pushManager.getSubscription();
        if (active) {
          if (existing?.endpoint) {
          localStorage.setItem("bunker_push_endpoint", existing.endpoint);
          window.dispatchEvent(new CustomEvent("bunker:push-subscribed", { detail: { endpoint: existing.endpoint } }));
        }
        setStatus(existing ? "subscribed" : "idle");
        }
      } catch {
        if (active) setStatus("idle");
      }
    }

    inspectSubscription();
    return () => {
      active = false;
    };
  }, []);

  async function handleEnablePush() {
    setFeedback(null);
    const vapidPublicKey = (process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "").trim();

    if (!vapidPublicKey) {
      setFeedback("Chave pública VAPID não configurada.");
      return;
    }

    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission === "denied") {
        setStatus("denied");
        setFeedback("Permissão bloqueada nas configurações do navegador.");
        return;
      }
      if (permission !== "granted") {
        setFeedback("Permissão não concedida.");
        return;
      }

      const registration = await navigator.serviceWorker.ready;
      const applicationServerKey = urlBase64ToUint8Array(vapidPublicKey);

      const subscription =
        (await registration.pushManager.getSubscription()) ??
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: applicationServerKey.buffer as ArrayBuffer,
        }));

      const res = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(subscription.toJSON()),
      });
        const ep = subscription?.endpoint || "";
        if (ep) {
          localStorage.setItem("bunker_push_endpoint", ep);
          window.dispatchEvent(new CustomEvent("bunker:push-subscribed", { detail: { endpoint: ep } }));
        }

      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setFeedback(data?.error || "Não foi possível salvar sua assinatura.");
        return;
      }

      setStatus("subscribed");
      setFeedback("Alertas de cerveja gelada e descontos ativados!");
    } catch {
      setFeedback("Erro ao ativar notificações neste aparelho.");
    } finally {
      setBusy(false);
    }
  }

  if (status === "loading" || status === "unsupported") {
    return null;
  }

  if (status === "ios-needs-install") {
    return (
      <div className="rounded-xl border border-zinc-800 bg-zinc-900/90 px-3 py-2 text-[11px] text-zinc-300">
        No iPhone/iPad, toque em <strong>Compartilhar → Adicionar à Tela de Início</strong> para receber promoções.
      </div>
    );
  }

  if (status === "denied") {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900/80 px-3 py-2 text-[11px] text-zinc-400">
        <BellOff className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
        <span>Notificações bloqueadas no navegador.</span>
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <button
        type="button"
        onClick={handleEnablePush}
        disabled={busy || status === "subscribed"}
        className={`flex w-full items-center justify-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-extrabold transition ${
          status === "subscribed"
            ? "border border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
            : "border border-amber-500/40 bg-amber-500/15 text-amber-300 hover:bg-amber-500 hover:text-zinc-950 disabled:opacity-60"
        }`}
      >
        {busy ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Ativando alertas...
          </>
        ) : status === "subscribed" ? (
          <>
            <Check className="h-4 w-4" />
            Promoções ativadas neste app
          </>
        ) : (
          <>
            <Bell className="h-4 w-4" />
            Receber descontos e promoções (Push)
          </>
        )}
      </button>
      {feedback && <p className="text-[11px] text-zinc-400">{feedback}</p>}
    </div>
  );
}
