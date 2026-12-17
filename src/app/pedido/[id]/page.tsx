"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Bike,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Loader2,
  MapPin,
  Package,
  QrCode,
  Snowflake,
} from "lucide-react";
import { supabasePublic } from "@/lib/supabase/client";
import { formatBRL } from "@/lib/format";
import type { Order, OrderItem } from "@/types/database";

interface OrderDetailPayload extends Order {
  order_items: OrderItem[];
}

const STATUS_LABELS: Record<string, { title: string; subtitle: string }> = {
  aguardando_pagamento: {
    title: "Aguardando pagamento Pix",
    subtitle: "Copie o código Pix abaixo para concluir o pagamento.",
  },
  pago: {
    title: "Pagamento confirmado!",
    subtitle: "O Bunker da Gelada já recebeu o Pix e vai separar os itens.",
  },
  em_separacao: {
    title: "Separando e gelando",
    subtitle: "Seu pedido está sendo montado com cuidado.",
  },
  saiu_para_entrega: {
    title: "Saiu para entrega",
    subtitle: "A entrega está a caminho do seu endereço em Canoas.",
  },
  entregue: {
    title: "Pedido entregue",
    subtitle: "Aproveite sua bebida trincando de gelada!",
  },
  cancelado: {
    title: "Pedido cancelado",
    subtitle: "Este pedido foi cancelado ou o tempo do Pix expirou.",
  },
};

function PedidoContent() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const orderId = params?.id;
  const trackingToken = searchParams?.get("token") ?? "";

  const [order, setOrder] = useState<OrderDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!orderId) return;
    let active = true;

    async function loadOrder() {
      try {
        const res = await fetch(
          `/api/orders/${encodeURIComponent(orderId)}/status?token=${encodeURIComponent(
            trackingToken
          )}`,
          { cache: "no-store" }
        );
        const data = await res.json();
        if (!active) return;

        if (!res.ok) {
          setErrorMsg(data.error || "Pedido não encontrado.");
        } else {
          setOrder(data.order);
          setErrorMsg(null);
        }
      } catch {
        if (active) setErrorMsg("Erro ao consultar o status do pedido.");
      } finally {
        if (active) setLoading(false);
      }
    }

    loadOrder();

    // Fallback: consulta a cada 5s caso o sinal Realtime demore ou oscile
    const poll = setInterval(() => {
      loadOrder();
    }, 5000);

    const channel = supabasePublic
      .channel(`order-track-${orderId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "order_realtime_signals",
          filter: `order_id=eq.${orderId}`,
        },
        () => {
          loadOrder();
        }
      )
      .subscribe();

    return () => {
      active = false;
      clearInterval(poll);
      supabasePublic.removeChannel(channel);
    };
  }, [orderId, trackingToken]);

  async function handleCopyPix() {
    if (!order?.pix_qr_code) return;
    try {
      await navigator.clipboard.writeText(order.pix_qr_code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  }

  if (loading) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-zinc-950 text-zinc-200">
        <Loader2 className="h-7 w-7 animate-spin text-amber-400" />
        <p className="mt-2.5 text-xs text-zinc-400">Carregando seu pedido...</p>
      </main>
    );
  }

  if (errorMsg || !order) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-zinc-950 px-4 text-zinc-100">
        <div className="max-w-md rounded-2xl border border-zinc-800 bg-zinc-900 p-6 text-center">
          <Snowflake className="mx-auto h-8 w-8 text-amber-400/60" />
          <h1 className="mt-3 text-base font-extrabold text-white">
            Acompanhamento de Pedido
          </h1>
          <p className="mt-2 text-xs text-zinc-400">
            {errorMsg || "Pedido não encontrado."}
          </p>
          <Link
            href="/"
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-black text-zinc-950"
          >
            <ArrowLeft className="h-4 w-4" />
            Voltar para a loja
          </Link>
        </div>
      </main>
    );
  }

  const isPaid =
    order.payment_status === "approved" ||
    ["pago", "em_separacao", "saiu_para_entrega", "entregue"].includes(order.status);

  const statusMeta = STATUS_LABELS[order.status] ?? {
    title: order.status,
    subtitle: "Acompanhe o andamento do seu pedido.",
  };

  return (
    <main className="min-h-screen bg-zinc-950 px-4 py-6 text-zinc-100">
      <div className="mx-auto max-w-lg space-y-4">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs font-bold text-zinc-200 hover:border-zinc-700"
          >
            <ArrowLeft className="h-4 w-4" />
            Loja
          </Link>
          <span className="text-xs font-black text-amber-400">
            Pedido #{order.order_number}
          </span>
        </div>

        <section
          className={`rounded-2xl border p-4 transition-colors ${
            isPaid
              ? "border-emerald-500/40 bg-zinc-900"
              : "border-amber-500/30 bg-zinc-900"
          }`}
        >
          <div className="flex items-start gap-3">
            {isPaid ? (
              <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-400" />
            ) : (
              <Clock className="mt-0.5 h-6 w-6 shrink-0 text-amber-400" />
            )}
            <div>
              <h1 className="text-base font-extrabold text-white">
                {statusMeta.title}
              </h1>
              <p className="mt-0.5 text-xs text-zinc-400">
                {statusMeta.subtitle}
              </p>
            </div>
          </div>

          {isPaid && (
            <div className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-200">
              <div className="flex items-center gap-2 font-extrabold text-emerald-300">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>Pix recebido e confirmado!</span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-emerald-200/90">
                Valor confirmado: <strong>{formatBRL(order.total_cents)}</strong>.
                Não é necessário pagar novamente — estamos preparando seu pedido para entrega.
              </p>
            </div>
          )}

          {!isPaid && order.pix_qr_code && (
            <div className="mt-4 rounded-xl border border-zinc-800 bg-zinc-950 p-3.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-400">
                  <QrCode className="h-4 w-4" />
                  Pix Copia e Cola
                </span>
                <span className="text-xs font-black text-white">
                  {formatBRL(order.total_cents)}
                </span>
              </div>

              <p className="mt-2 break-all rounded-lg border border-zinc-800 bg-zinc-900 p-2.5 font-mono text-[11px] text-zinc-300">
                {order.pix_qr_code}
              </p>

              <button
                type="button"
                onClick={handleCopyPix}
                className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 py-2.5 text-xs font-black text-zinc-950 transition hover:bg-amber-400"
              >
                {copied ? (
                  <>
                    <Check className="h-4 w-4" />
                    Código Pix copiado!
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    Copiar código Pix
                  </>
                )}
              </button>

              <p className="mt-2 text-center text-[11px] text-zinc-400">
                Assim que você pagar, esta tela confirma automaticamente.
              </p>
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4 text-xs">
          <div className="flex items-center gap-2 font-bold text-white">
            <MapPin className="h-4 w-4 text-amber-400" />
            <span>Entrega em Canoas - RS</span>
          </div>
          <p className="mt-1.5 text-zinc-300">
            {order.address_street}, {order.address_number}
            {order.address_complement ? ` — ${order.address_complement}` : ""}
          </p>
          <p className="text-[11px] text-zinc-400">
            {order.address_neighborhood}, {order.address_city} • Previsão{" "}
            {order.estimated_minutes_min}–{order.estimated_minutes_max} min (
            <Bike className="inline h-3 w-3 text-amber-400" />{" "}
            {Number(order.distance_km).toFixed(1).replace(".", ",")} km)
          </p>
        </section>

        <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4 text-xs">
          <div className="flex items-center gap-2 font-bold text-white">
            <Package className="h-4 w-4 text-amber-400" />
            <span>Itens do pedido</span>
          </div>

          <div className="mt-3 space-y-2">
            {(order.order_items ?? []).map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between text-zinc-300"
              >
                <span>
                  <strong className="text-white">{item.quantity}x</strong>{" "}
                  {item.product_name_snapshot}
                </span>
                <span className="font-semibold text-zinc-200">
                  {formatBRL(item.total_cents)}
                </span>
              </div>
            ))}
          </div>

          <div className="mt-3 space-y-1 border-t border-zinc-800 pt-2.5">
            <div className="flex justify-between text-zinc-400">
              <span>Subtotal</span>
              <span>{formatBRL(order.subtotal_cents)}</span>
            </div>
            <div className="flex justify-between text-zinc-400">
              <span>Frete</span>
              <span>{formatBRL(order.delivery_fee_cents)}</span>
            </div>
            <div className="flex justify-between pt-1 text-sm font-black text-white">
              <span>Total</span>
              <span className="text-amber-400">{formatBRL(order.total_cents)}</span>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}

export default function PedidoPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen flex-col items-center justify-center bg-zinc-950 text-zinc-200">
          <Loader2 className="h-7 w-7 animate-spin text-amber-400" />
          <p className="mt-2.5 text-xs text-zinc-400">Carregando seu pedido...</p>
        </main>
      }
    >
      <PedidoContent />
    </Suspense>
  );
}
