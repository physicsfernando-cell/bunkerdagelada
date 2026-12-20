"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Bike, CheckCircle2, Loader2, Lock, LogOut, MapPin, Package, Power, RefreshCw, Snowflake } from "lucide-react";
import { formatBRL } from "@/lib/format";
import { useOrderAlerts } from "@/lib/order-alerts";
import type { Order, OrderItem, OrderStatus } from "@/types/database";
import { PushBroadcastCard } from "@/components/admin/PushBroadcastCard";

interface AdminOrder extends Order { order_items: OrderItem[]; }

const STATUS_BADGE: Record<OrderStatus, string> = {
  aguardando_pagamento: "border-amber-500/40 bg-amber-500/10 text-amber-300",
  pago: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
  em_separacao: "border-sky-500/40 bg-sky-500/10 text-sky-300",
  saiu_para_entrega: "border-purple-500/40 bg-purple-500/10 text-purple-300",
  entregue: "border-zinc-700 bg-zinc-800 text-zinc-300",
  cancelado: "border-red-500/40 bg-red-500/10 text-red-300",
};

const STATUS_TEXT: Record<OrderStatus, string> = {
  aguardando_pagamento: "Aguardando Pix",
  pago: "Pago",
  em_separacao: "Em separação",
  saiu_para_entrega: "Saiu p/ entrega",
  entregue: "Entregue",
  cancelado: "Cancelado",
};

export default function AdminPage() {
  const [authenticated, setAuthenticated] = useState<boolean | null>(null);
  const [activeTab, setActiveTab] = useState<"orders" | "marketing">("orders");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [storeOpen, setStoreOpen] = useState<boolean | null>(null);
  const [togglingStore, setTogglingStore] = useState(false);

  useOrderAlerts(orders, authenticated === true);

  async function fetchStoreStatus() {
    try {
      const res = await fetch("/api/admin/store", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (typeof data.is_open === "boolean") {
        setStoreOpen(data.is_open);
      }
    } catch {}
  }

  async function fetchOrders(silent = false) {
    if (!silent) setLoadingOrders(true);
    try {
      const res = await fetch("/api/admin/orders", { cache: "no-store" });
      if (res.status === 401) { setAuthenticated(false); return; }
      const data = await res.json();
      setAuthenticated(true);
      setOrders(data.orders ?? []);
      if (storeOpen === null) {
        await fetchStoreStatus();
      }
    } finally { if (!silent) setLoadingOrders(false); }
  }

  useEffect(() => { fetchOrders(); }, []);

  useEffect(() => {
    if (authenticated !== true) return;
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        fetchOrders(true);
      }
    }, 10000);
    return () => clearInterval(interval);
  }, [authenticated]);

  async function handleToggleStore() {
    if (storeOpen === null || togglingStore) return;
    setTogglingStore(true);
    const nextState = !storeOpen;
    try {
      const res = await fetch("/api/admin/store", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_open: nextState }),
      });
      if (res.ok) {
        const data = await res.json();
        setStoreOpen(Boolean(data.is_open));
      }
    } finally {
      setTogglingStore(false);
    }
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setAuthError(null);
    const res = await fetch("/api/admin/auth", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    if (!res.ok) { const data = await res.json(); setAuthError(data.error || "Senha incorreta."); return; }
    setPassword("");
    await fetchStoreStatus();
    await fetchOrders();
  }

  async function handleLogout() {
    await fetch("/api/admin/auth", { method: "DELETE" });
    setAuthenticated(false); setOrders([]); setStoreOpen(null);
  }

  async function updateOrder(orderId: string, payload: { status?: OrderStatus; payment_status?: string }) {
    setUpdatingId(orderId);
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(orderId)}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) await fetchOrders(true);
    } finally { setUpdatingId(null); }
  }

  if (authenticated === null) return <main className="flex min-h-screen items-center justify-center bg-zinc-950 text-zinc-200"><Loader2 className="h-7 w-7 animate-spin text-amber-400" />
</main>;

  if (!authenticated) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-zinc-950 px-4 text-zinc-100">
        <form onSubmit={handleLogin} className="w-full max-w-sm rounded-3xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-400"><Lock className="h-5 w-5" /></div>
            <div><h1 className="text-base font-extrabold text-white">Painel Bunker da Gelada</h1><p className="text-xs text-zinc-400">Acesso administrativo</p></div>
          </div>
          <div className="mt-5">
            <label className="mb-1 block text-xs font-bold text-zinc-300">Senha do painel</label>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Digite a senha..." required className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm text-white focus:border-amber-500 focus:outline-none" />
          </div>
          {authError && <p className="mt-2.5 text-xs font-semibold text-red-400">{authError}</p>}
          <button type="submit" className="mt-4 w-full rounded-xl bg-amber-500 py-3 text-xs font-black uppercase tracking-wider text-zinc-950 hover:bg-amber-400">Entrar</button>
          <p className="mt-3 text-center text-[11px] text-zinc-500">Padrão local: <strong className="text-zinc-300">bunker123</strong></p>
        </form>
</main>
    );
  }

  return (
    <main className="min-h-screen bg-zinc-950 px-4 py-6 text-zinc-100">
      <div className="mx-auto max-w-4xl space-y-5">
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-900 p-4">
          <div className="flex items-center gap-3">
            <Snowflake className="h-6 w-6 text-amber-400" />
            <div><h1 className="text-base font-extrabold text-white">Pedidos — Bunker da Gelada</h1><p className="text-xs text-zinc-400">{orders.length} pedido(s) recentes</p></div>
          </div>
        <div className="mb-5 flex gap-2 border-b border-zinc-800 pb-3">
          <button
            type="button"
            onClick={() => setActiveTab("orders")}
            className={ounded-full px-4 py-2 text-xs font-extrabold transition`}
          >
            Pedidos
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("marketing")}
            className={ounded-full px-4 py-2 text-xs font-extrabold transition`}
          >
            Marketing / Notificações
          </button>
        </div>
        {activeTab === "marketing" && (
          <div className="mb-6 max-w-2xl">
            <PushBroadcastCard />
          </div>
        )}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleToggleStore}
              disabled={storeOpen === null || togglingStore}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-extrabold transition disabled:opacity-50 ${
                storeOpen
                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25"
                  : "border-red-500/40 bg-red-500/15 text-red-300 hover:bg-red-500/25"
              }`}
            >
              {togglingStore ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Power className="h-3.5 w-3.5" />
              )}
              {storeOpen === null ? "Status..." : storeOpen ? "Loja Aberta" : "Loja Fechada"}
            </button>
            <button type="button" onClick={() => fetchOrders()} disabled={loadingOrders} className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs font-bold text-zinc-200 hover:border-amber-500/40"><RefreshCw className={`h-3.5 w-3.5 ${loadingOrders ? "animate-spin" : ""}`} />Atualizar</button>
            <Link href="/" className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs font-bold text-zinc-200 hover:border-zinc-600"><ArrowLeft className="h-3.5 w-3.5" />Vitrine</Link>
            <button type="button" onClick={handleLogout} className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-bold text-red-300 hover:bg-red-500/20"><LogOut className="h-3.5 w-3.5" />Sair</button>
          </div>
        </header>

        {orders.length === 0 ? (
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-10 text-center"><Package className="mx-auto h-8 w-8 text-zinc-600" /><p className="mt-2 text-sm font-bold text-zinc-300">Nenhum pedido ainda</p><p className="mt-1 text-xs text-zinc-500">Faça um pedido de teste na vitrine para vê-lo aparecer aqui.</p></div>
        ) : (
          <div className="space-y-3">
            {orders.map((order) => (
              <article key={order.id} className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-3">
                  <div className="flex items-center gap-2.5"><span className="text-sm font-black text-amber-400">#{order.order_number}</span><span className="font-bold text-white">{order.customer_name}</span><span className="text-zinc-400">{order.customer_phone}</span></div>
                  <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${STATUS_BADGE[order.status]}`}>{STATUS_TEXT[order.status]}</span>
                </div>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div>
                    <p className="flex items-start gap-1.5 text-zinc-300"><MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" /><span>{order.address_street}, {order.address_number}{order.address_complement ? ` (${order.address_complement})` : ""} — {order.address_neighborhood}</span></p>
                    <p className="mt-1 text-[11px] text-zinc-500"><Bike className="mr-1 inline h-3 w-3 text-amber-400" />{Number(order.distance_km).toFixed(1).replace(".", ",")} km • Previsão {order.estimated_minutes_min}–{order.estimated_minutes_max} min</p>
                  </div>
                  <div className="space-y-1">
                    {order.order_items.map((item) => (<div key={item.id} className="flex justify-between text-zinc-300"><span><strong className="text-white">{item.quantity}x</strong> {item.product_name_snapshot}</span><span>{formatBRL(item.total_cents)}</span></div>))}
                    <div className="flex justify-between border-t border-zinc-800 pt-1.5 font-black text-white"><span>Total (com frete {formatBRL(order.delivery_fee_cents)})</span><span className="text-amber-400">{formatBRL(order.total_cents)}</span></div>
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-zinc-800 pt-3">
                  {order.status === "aguardando_pagamento" && (<button type="button" disabled={updatingId === order.id} onClick={() => updateOrder(order.id, { status: "pago", payment_status: "approved" })} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 font-extrabold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50"><CheckCircle2 className="h-3.5 w-3.5" />Aprovar Pix (Teste)</button>)}
                  {order.status === "pago" && (<button type="button" disabled={updatingId === order.id} onClick={() => updateOrder(order.id, { status: "em_separacao" })} className="rounded-lg bg-sky-500 px-3 py-1.5 font-extrabold text-zinc-950 hover:bg-sky-400 disabled:opacity-50">Iniciar Separação</button>)}
                  {order.status === "em_separacao" && (<button type="button" disabled={updatingId === order.id} onClick={() => updateOrder(order.id, { status: "saiu_para_entrega" })} className="rounded-lg bg-purple-500 px-3 py-1.5 font-extrabold text-white hover:bg-purple-400 disabled:opacity-50">Saiu para Entrega</button>)}
                  {order.status === "saiu_para_entrega" && (<button type="button" disabled={updatingId === order.id} onClick={() => updateOrder(order.id, { status: "entregue" })} className="rounded-lg bg-amber-500 px-3 py-1.5 font-extrabold text-zinc-950 hover:bg-amber-400 disabled:opacity-50">Marcar Entregue</button>)}
                  {order.status !== "entregue" && order.status !== "cancelado" && (<button type="button" disabled={updatingId === order.id} onClick={() => updateOrder(order.id, { status: "cancelado" })} className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-1.5 font-bold text-red-300 hover:bg-red-500/20 disabled:opacity-50">Cancelar</button>)}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
</main>
  );
}








