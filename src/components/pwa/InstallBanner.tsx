"use client";

import { useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function InstallBanner() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [showIosTip, setShowIosTip] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // Não mostra se já estiver rodando como app (standalone)
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone ===
        true;
    if (isStandalone) return;

    // Não mostra no painel /admin
    if (window.location.pathname.startsWith("/admin")) return;

    // Detecta iOS (Safari)
    const ua = window.navigator.userAgent.toLowerCase();
    const isIos = /iphone|ipad|ipod/.test(ua);
    if (isIos) {
      setShowIosTip(true);
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    return () => {
      window.removeEventListener(
        "beforeinstallprompt",
        handleBeforeInstallPrompt
      );
    };
  }, []);

  if (dismissed || (!deferredPrompt && !showIosTip)) return null;

  async function handleInstallClick() {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === "accepted") {
      setDeferredPrompt(null);
    }
  }

  return (
    <div className="fixed bottom-4 left-4 right-4 z-50 mx-auto max-w-md rounded-2xl border border-amber-500/40 bg-zinc-900/95 p-3.5 text-zinc-100 shadow-2xl backdrop-blur">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <img
            src="/icons/icon-192.png"
            alt="Bunker da Gelada"
            className="h-10 w-10 rounded-xl border border-zinc-700"
          />
          <div className="text-xs">
            <p className="font-extrabold text-white">App Bunker da Gelada</p>
            {deferredPrompt ? (
              <p className="text-zinc-400">
                Instale para pedir mais rápido, sem abrir navegador.
              </p>
            ) : (
              <p className="text-zinc-300">
                Toque em{" "}
                <Share className="inline h-3.5 w-3.5 text-amber-400" />{" "}
                <strong>Compartilhar</strong> e depois em{" "}
                <strong>Adicionar à Tela de Início</strong>.
              </p>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setDismissed(true)}
          className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
          aria-label="Fechar"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {deferredPrompt && (
        <button
          type="button"
          onClick={handleInstallClick}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 py-2.5 text-xs font-black uppercase tracking-wider text-zinc-950 hover:bg-amber-400"
        >
          <Download className="h-4 w-4" />
          Instalar App Agora
        </button>
      )}
    </div>
  );
}
