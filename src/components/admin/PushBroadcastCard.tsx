"use client";

import { useState } from "react";
import { BellRing, CheckCircle2, Loader2, Send, AlertCircle } from "lucide-react";

export function PushBroadcastCard() {
  const [title, setTitle] = useState("Promoção no Bunker da Gelada");
  const [body, setBody] = useState("");
  const [url, setUrl] = useState("/");
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{ sent: number; failed: number; removed: number } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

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
    } catch {
      setErrorMsg("Erro de rede ao conectar com o servidor.");
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4 text-zinc-100">
      <div className="flex items-center gap-2 border-b border-zinc-800 pb-3">
        <BellRing className="h-5 w-5 text-amber-400" />
        <div>
          <h2 className="text-sm font-extrabold text-white">Notificações Promocionais (Push)</h2>
          <p className="text-[11px] text-zinc-400">
            Envia alerta para clientes com o app/PWA instalado que ativaram notificações.
          </p>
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
            placeholder="Ex.: Heineken trincando com 13% OFF"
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
            placeholder="Ex.: Peça direto no app e economize em relação ao iFood. Entrega rápida em Canoas!"
            className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white focus:border-amber-500 focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-1 block font-bold text-zinc-300">Link ao tocar na notificação</label>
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
              Disparo concluído: <strong>{result.sent}</strong> enviados,{" "}
              <strong>{result.failed}</strong> falhas ({result.removed} assinaturas expiradas removidas).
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
              Disparar promoção agora
            </>
          )}
        </button>
      </form>
    </section>
  );
}
