"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Loader2, Lock, MapPin, QrCode, X } from "lucide-react";
import { formatBRL, formatCpf, formatPhoneBR, sanitizeDigits } from "@/lib/format";
import { getIfoodComparison } from "@/lib/pricing";
import { getMinOrderCentsForDistance } from "@/lib/delivery-rules";
import type { Product, StoreSettings } from "@/types/database";
import type { CartItem, ValidatedCustomerAddress } from "@/types/store-ui";

interface CheckoutModalProps {
  hasPushDiscount?: boolean;
  isOpen: boolean;
  settings: StoreSettings;
  productMap: Map<string, Product>;
  cart: CartItem[];
  validatedAddress: ValidatedCustomerAddress | null;
  onClose: () => void;
  onClearCart: () => void;
}

export function CheckoutModal({ isOpen, settings, productMap, cart, validatedAddress, onClose, onClearCart,
  hasPushDiscount = false
}: CheckoutModalProps) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [cpf, setCpf] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen || !validatedAddress?.coverage.eligible) return null;

  const isStoreOpen = Boolean(settings.is_open);

  const subtotalCents = cart.reduce((sum, item) => {
    const prod = productMap.get(item.productId);
    return prod ? sum + prod.price_cents * item.quantity : sum;
  }, 0);
  const totalSavingsCents = cart.reduce((sum, item) => {
    const prod = productMap.get(item.productId);
    if (!prod) return sum;
    const cmp = getIfoodComparison(prod);
    return cmp.hasDiscount ? sum + cmp.savingsCents * item.quantity : sum;
  }, 0);
  const deliveryFeeCents = validatedAddress.coverage.feeCents ?? 0;
  const effectiveMinOrderCents = getMinOrderCentsForDistance(
    validatedAddress.coverage.distanceKm,
    settings.min_order_cents
  );
  const remainingForMinOrderCents = Math.max(0, effectiveMinOrderCents - subtotalCents);
  const totalCents = subtotalCents + deliveryFeeCents;

  async function handleCreateOrder(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    if (!isStoreOpen) {
      setErrorMsg("A loja fechou no momento. Não é possível gerar o Pix agora.");
      return;
    }
    if (remainingForMinOrderCents > 0) {
      setErrorMsg(`Pedido mínimo de ${formatBRL(effectiveMinOrderCents)} para essa distância. Faltam ${formatBRL(remainingForMinOrderCents)}.`);
      return;
    }
    if (!validatedAddress) return;
    if (name.trim().length < 2) { setErrorMsg("Informe seu nome."); return; }
    const phoneDigits = sanitizeDigits(phone);
    if (phoneDigits.length < 10) { setErrorMsg("Informe um WhatsApp válido com DDD."); return; }
    const cpfDigits = sanitizeDigits(cpf);
    if (cpfDigits.length > 0 && cpfDigits.length !== 11) { setErrorMsg("CPF deve ter 11 dígitos."); return; }

    setSubmitting(true);
    try {
      const pushEndpoint = typeof window !== "undefined" ? localStorage.getItem("bunker_push_endpoint") : null;
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(pushEndpoint ? { pushEndpoint } : {}),
          customer: { name: name.trim(), phone: phoneDigits, cpf: cpfDigits || undefined },
          address: {
            cep: validatedAddress.cep, street: validatedAddress.street, number: validatedAddress.number,
            complement: validatedAddress.complement || undefined, neighborhood: validatedAddress.neighborhood,
            city: validatedAddress.city, reference: validatedAddress.reference || undefined,
            lat: validatedAddress.lat, lng: validatedAddress.lng,
          },
          items: cart.map((i) => ({ productId: i.productId, quantity: i.quantity })),
        }),
      });
      const data = await res.json();
      if (!res.ok) { setErrorMsg(data.error || "Erro ao gerar Pix."); setSubmitting(false); return; }

      onClearCart();
      onClose();
      const q = data.trackingToken ? `?token=${encodeURIComponent(data.trackingToken)}` : "";
      router.push(`/pedido/${encodeURIComponent(data.orderId)}${q}`);
    } catch {
      setErrorMsg("Erro de rede ao gerar o Pix.");
      setSubmitting(false);
    }
  }

  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-zinc-800 bg-zinc-900 p-5 text-zinc-100 shadow-2xl sm:rounded-3xl">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
          <div className="flex items-center gap-2"><QrCode className="h-5 w-5 text-amber-400" /><h2 className="text-base font-extrabold text-white">Finalizar com Pix</h2></div>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"><X className="h-5 w-5" /></button>
        </div>
        {!isStoreOpen && (
          <div className="mt-3.5 flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
            <p><strong>Loja fechada no momento.</strong> A geração de cobrança Pix foi bloqueada porque a loja encerrou o atendimento.</p>
          </div>
        )}
        <div className="mt-3.5 rounded-2xl border border-zinc-800 bg-zinc-950/80 p-3 text-xs">
          <div className="flex items-start gap-2">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            <div>
              <p className="font-bold text-white">{validatedAddress.street}, {validatedAddress.number}</p>
              <p className="text-[11px] text-zinc-400">{validatedAddress.neighborhood}, {validatedAddress.city}/{validatedAddress.uf} • {validatedAddress.coverage.etaMin}–{validatedAddress.coverage.etaMax} min • Mín. {formatBRL(effectiveMinOrderCents)}</p>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-zinc-800/80 pt-2.5">
            <span className="text-zinc-400">Subtotal {formatBRL(subtotalCents)} + Frete {formatBRL(deliveryFeeCents)}</span>
            <span className="text-sm font-black text-amber-400">{formatBRL(totalCents)}</span>
          </div>
          {hasPushDiscount && totalSavingsCents > 0 && (
            <div className="mt-2.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-center text-xs font-bold text-emerald-300">
              Você economizou {formatBRL(totalSavingsCents)} em relação ao iFood neste pedido!
            </div>
          )}
        </div>
        <form onSubmit={handleCreateOrder} className="mt-4 space-y-3">
          <div><label className="mb-1 block text-xs font-bold text-zinc-300">Seu nome *</label><input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Fernando" required disabled={!isStoreOpen} className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm text-white focus:border-amber-500 focus:outline-none disabled:opacity-50" /></div>
          <div><label className="mb-1 block text-xs font-bold text-zinc-300">WhatsApp *</label><input type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(formatPhoneBR(e.target.value))} placeholder="(51) 99999-9999" required disabled={!isStoreOpen} className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm text-white focus:border-amber-500 focus:outline-none disabled:opacity-50" /></div>
          <div><label className="mb-1 block text-xs font-bold text-zinc-300">CPF (opcional)</label><input type="text" inputMode="numeric" value={cpf} onChange={(e) => setCpf(formatCpf(e.target.value))} placeholder="000.000.000-00" disabled={!isStoreOpen} className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm text-white focus:border-amber-500 focus:outline-none disabled:opacity-50" /></div>
          {errorMsg && <div className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" /><p>{errorMsg}</p></div>}
          <button type="submit" disabled={submitting || !isStoreOpen || remainingForMinOrderCents > 0} className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 py-3.5 text-xs font-black uppercase tracking-wider text-zinc-950 hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-zinc-400 disabled:opacity-70">
            {!isStoreOpen ? "Loja fechada — Pix indisponível" : remainingForMinOrderCents > 0 ? `Mínimo ${formatBRL(effectiveMinOrderCents)} nesta distância` : submitting ? <><Loader2 className="h-4 w-4 animate-spin" />Gerando Pix...</> : <><QrCode className="h-4 w-4" />Gerar Pix de {formatBRL(totalCents)}</>}
          </button>
          <p className="flex items-center justify-center gap-1.5 pt-1 text-[11px] text-zinc-500"><Lock className="h-3 w-3 text-emerald-500" /><span>{settings.store_name}</span></p>
        </form>
      </div>
    </div>
  );
}
