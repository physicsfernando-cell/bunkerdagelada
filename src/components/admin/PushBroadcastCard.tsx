"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertCircle, BellRing, CheckCircle2, Loader2, RefreshCw, Send, Smartphone } from "lucide-react";

export function PushBroadcastCard() {
  const [title, setTitle] = useState("Promoção no Bunker da Gelada");
  const [body, setBody] = useState("");
  const [url, setUrl] = useState("/");
  const [subscriberCount, setSubscriberCount] = useState<number | null>(null);
  const [loadingCount, setLoadingCount] = useState(true);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{ sent: number; failed: number; removed: number } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadSubscriberCount = useCallback(async () => {
    setLoadingCount(true);
    try {
      const res = await fetch("/api/admin/push/subscribers", { cache: "no-store" });
      const data = await res.json();
      if (res.ok && typeof data.count === "number") {
        setSubscriberCount(data.count);
      }
    } catch {
      // mantém o último valor conhecido se a rede falhar
    } finally {
      setLoadingCount(false);
    }
  }, []);

  useEffect(() => {
    loadSubscriberCount();
  }, [loadSubscriberCount]);

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setResult(null);

    if (title.trim().length < 2) {
      setErrorMsg("Informe um título com pelo menos 2 caracteres.");
      return;
    }
    if (body.trim().length < 2) {
      setErrorMsg("Escreva a mensagem da promoção.");
      return;
    }

    setSending(true);
    try {
      const res = await fetch("/api/admin/push/broadcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          body: body.trim(),
          url: url.trim() || "/",
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Erro ao disparar notificações.");
        return;
      }

      setResult({
        sent: data.sent ?? 0,
        failed: data.failed ?? 0,
        removed: data.removed ?? 0,
      });
      setBody("");
      await loadSubscriberCount();
    } catch {
      setErrorMsg("Erro de rede ao conectar com o servidor.");
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4 text-zinc-100">
      <div className="flex items-start justify-between gap-3 border-b border-zinc-800 pb-3">
        <div className="flex items-center gap-2">
          <BellRing className="h-5 w-5 shrink-0 text-amber-400" />
          <div>
            <h2 className="text-sm font-extrabold text-white">Enviar Notificação Promocional</h2>
            <p className="text-[11px] text-zinc-400">
              Dispara push para clientes com o PWA instalado que ativaram alertas.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1 text-[11px] font-bold text-zinc-200">
            <Smartphone className="h-3.5 w-3.5 text-amber-400" />
            {loadingCount ? "..." : `${subscriberCount ?? 0} aparelho(s)`}
          </span>
          <button
            type="button"
            onClick={loadSubscriberCount}
            disabled={loadingCount || sending}
            title="Atualizar contagem"
            className="rounded-lg border border-zinc-700 bg-zinc-950 p-1.5 text-zinc-300 transition hover:border-zinc-500 hover:text-white disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingCount ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      <form onSubmit={handleSend} className="mt-4 space-y-3 text-xs">
        <div>
          <label className="mb-1 block font-bold text-zinc-300">Título *</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={80}
            required
            className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white focus:border-amber-500 focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-1 block font-bold text-zinc-300">Mensagem *</label>
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={200}
            rows={3}
            required
            placeholder="Ex.: Cervejas até 13% mais baratas que no iFood hoje em Canoas."
            className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white focus:border-amber-500 focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-1 block font-bold text-zinc-300">Link de destino</label>
          <input
            type="text"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            maxLength={200}
            placeholder="/"
            className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white focus:border-amber-500 focus:outline-none"
          />
        </div>

        {errorMsg && (
          <div className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-red-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
            <p>{errorMsg}</p>
          </div>
        )}

        {result && (
          <div className="flex items-start gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-emerald-200">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            <p>
              Enviado para <strong>{result.sent}</strong> aparelho(s) • <strong>{result.failed}</strong> falha(s) •{" "}
              <strong>{result.removed}</strong> expirado(s) removido(s).
            </p>
          </div>
        )}

        <button
          type="submit"
          disabled={sending}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 py-2.5 text-xs font-black uppercase tracking-wider text-zinc-950 hover:bg-amber-400 disabled:opacity-50"
        >
          {sending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Enviando...
            </>
          ) : (
            <>
              <Send className="h-4 w-4" />
              Enviar notificação
            </>
          )}
        </button>
      </form>
    </section>
  );
}
