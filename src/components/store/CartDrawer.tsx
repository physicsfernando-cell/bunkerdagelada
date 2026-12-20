"use client";
import { useMemo, useState } from "react";
import { AlertTriangle, ArrowRight, MapPin, Minus, Plus, ShoppingBag, Snowflake, Trash2, X } from "lucide-react";
import { formatBRL } from "@/lib/format";
import { getIfoodComparison } from "@/lib/pricing";
import { getMinOrderCentsForDistance } from "@/lib/delivery-rules";
import type { Product, StoreSettings } from "@/types/database";
import type { CartItem, ValidatedCustomerAddress } from "@/types/store-ui";

interface CartDrawerProps {
  hasPushDiscount?: boolean;
  isOpen: boolean;
  settings: StoreSettings;
  products: Product[];
  productMap: Map<string, Product>;
  cart: CartItem[];
  validatedAddress: ValidatedCustomerAddress | null;
  onClose: () => void;
  onAddProduct: (product: Product) => void;
  onDecrementProduct: (productId: string) => void;
  onRemoveProduct: (productId: string) => void;
  onOpenAddressModal: () => void;
  onOpenCheckout: () => void;
}

export function CartDrawer({ isOpen, settings, products, productMap, cart, validatedAddress, onClose, onAddProduct, onDecrementProduct, onRemoveProduct, onOpenAddressModal, onOpenCheckout,
  hasPushDiscount = false
}: CartDrawerProps) {
  const [checkoutNotice, setCheckoutNotice] = useState<string | null>(null);

  const enrichedItems = useMemo(() => cart.map((item) => {
    const product = productMap.get(item.productId);
    if (!product) return null;
    return { product, quantity: item.quantity, lineTotalCents: product.price_cents * item.quantity };
  }).filter((e): e is NonNullable<typeof e> => e !== null), [cart, productMap]);

  const bumpSuggestions = useMemo(() => {
    const inCartIds = new Set(cart.map((c) => c.productId));
    return products.filter((p) => p.is_active && p.stock_quantity > 0 && !inCartIds.has(p.id) && (p.is_order_bump || p.category === "gelo_conveniencia")).slice(0, 3);
  }, [products, cart]);

  if (!isOpen) return null;

  const subtotalCents = enrichedItems.reduce((sum, e) => sum + e.lineTotalCents, 0);
  const hasEligibleAddress = Boolean(validatedAddress?.coverage.eligible);
  const deliveryFeeCents = hasEligibleAddress ? validatedAddress?.coverage.feeCents ?? 0 : 0;
  const effectiveMinOrderCents = hasEligibleAddress
    ? getMinOrderCentsForDistance(validatedAddress?.coverage.distanceKm, settings.min_order_cents)
    : settings.min_order_cents;
  const remainingForMinOrderCents = Math.max(0, effectiveMinOrderCents - subtotalCents);
  const canProceed = settings.is_open && enrichedItems.length > 0 && remainingForMinOrderCents === 0 && hasEligibleAddress;
  const totalCents = subtotalCents + deliveryFeeCents;
  const totalSavingsCents = enrichedItems.reduce((sum, entry) => {
    const cmp = getIfoodComparison(entry.product);
    return cmp.hasDiscount ? sum + cmp.savingsCents * entry.quantity : sum;
  }, 0);

  function handleProceedToPix() {
    setCheckoutNotice(null);
    if (!settings.is_open) {
      setCheckoutNotice("A loja fechou no momento. Não é possível gerar cobrança Pix agora.");
      return;
    }
    if (enrichedItems.length === 0) { setCheckoutNotice("Sua sacola está vazia."); return; }
    if (!hasEligibleAddress) { onClose(); onOpenAddressModal(); return; }
    if (remainingForMinOrderCents > 0) {
      setCheckoutNotice(`Para entrega nessa faixa de distância, adicione mais ${formatBRL(remainingForMinOrderCents)} (mínimo ${formatBRL(effectiveMinOrderCents)}).`);
      return;
    }
    onClose();
    onOpenCheckout();
  }

  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-sm">
      <div className="flex h-full w-full max-w-md flex-col border-l border-zinc-800 bg-zinc-950 text-zinc-100 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-3.5">
          <div className="flex items-center gap-2">
            <ShoppingBag className="h-5 w-5 text-amber-400" />
            <h2 className="text-base font-extrabold text-white">Sua Sacola</h2>
            <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-xs font-bold text-zinc-300">{enrichedItems.reduce((acc, i) => acc + i.quantity, 0)}</span>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"><X className="h-5 w-5" /></button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {remainingForMinOrderCents > 0 && enrichedItems.length > 0 && (
            <div className="flex items-center gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-200">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
              <p>Faltam <strong className="text-amber-400">{formatBRL(remainingForMinOrderCents)}</strong> para o pedido mínimo de <strong>{formatBRL(effectiveMinOrderCents)}</strong>{hasEligibleAddress ? " nessa distância" : ""}.</p>
            </div>
          )}

          <button type="button" onClick={() => { onClose(); onOpenAddressModal(); }} className="flex w-full items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-900/90 px-3 py-2.5 text-left transition hover:border-amber-500/40">
            <div className="flex min-w-0 items-center gap-2">
              <MapPin className={`h-4 w-4 shrink-0 ${hasEligibleAddress ? "text-emerald-400" : "text-amber-400"}`} />
              {hasEligibleAddress && validatedAddress ? (
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-white">{validatedAddress.street}, {validatedAddress.number}</p>
                  <p className="text-[11px] text-zinc-400">{validatedAddress.neighborhood} • {validatedAddress.coverage.etaMin}–{validatedAddress.coverage.etaMax} min • Mín. {formatBRL(effectiveMinOrderCents)}</p>
                </div>
              ) : (
                <div className="min-w-0">
                  <p className="text-xs font-bold text-amber-400">Definir endereço de entrega</p>
                  <p className="text-[11px] text-zinc-400">Necessário para calcular frete e mínimo em Canoas</p>
                </div>
              )}
            </div>
            <span className="shrink-0 text-[11px] font-bold text-amber-400">{hasEligibleAddress ? "Trocar" : "Calcular"}</span>
          </button>

          {enrichedItems.length === 0 ? (
            <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/50 p-8 text-center">
              <Snowflake className="mx-auto h-8 w-8 text-amber-400/50" />
              <p className="mt-2.5 text-sm font-bold text-zinc-200">Sua sacola está vazia</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {enrichedItems.map(({ product, quantity, lineTotalCents }) => (
                <div key={product.id} className="flex items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-900 p-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-white">{product.name}</p>
                    <p className="mt-0.5 text-[11px] text-zinc-400">{formatBRL(product.price_cents)} cada</p>
                    <p className="mt-1 text-xs font-black text-amber-400">{formatBRL(lineTotalCents)}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <div className="flex items-center rounded-xl border border-zinc-700 bg-zinc-950 px-1 py-0.5">
                      <button type="button" onClick={() => onDecrementProduct(product.id)} className="flex h-7 w-7 items-center justify-center rounded-lg text-amber-400 hover:bg-zinc-800"><Minus className="h-3.5 w-3.5" /></button>
                      <span className="w-6 text-center text-xs font-black text-white">{quantity}</span>
                      <button type="button" onClick={() => onAddProduct(product)} disabled={quantity >= product.stock_quantity} className="flex h-7 w-7 items-center justify-center rounded-lg text-amber-400 hover:bg-zinc-800 disabled:opacity-35"><Plus className="h-3.5 w-3.5" /></button>
                    </div>
                    <button type="button" onClick={() => onRemoveProduct(product.id)} className="rounded-lg p-1.5 text-zinc-500 hover:bg-red-500/10 hover:text-red-400"><Trash2 className="h-4 w-4" /></button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {bumpSuggestions.length > 0 && (
            <div className="rounded-2xl border border-amber-500/25 bg-zinc-900/70 p-3">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-400">Vai faltar gelo ou limão?</p>
              <div className="mt-2.5 space-y-2">
                {bumpSuggestions.map((bump) => (
                  <div key={bump.id} className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950/80 px-3 py-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-zinc-100">{bump.name}</p>
                      <p className="text-[11px] font-bold text-amber-400">+ {formatBRL(bump.price_cents)}</p>
                    </div>
                    <button type="button" onClick={() => onAddProduct(bump)} className="shrink-0 rounded-lg bg-amber-500/15 px-2.5 py-1.5 text-xs font-extrabold text-amber-400 transition hover:bg-amber-500 hover:text-zinc-950">+ Adicionar</button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {!settings.is_open && (
            <div className="flex items-center gap-2.5 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2.5 text-xs text-red-200">
              <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" />
              <p><strong>Loja fechada no momento.</strong> Você pode ajustar os itens, mas a geração do Pix está bloqueada até a reabertura.</p>
            </div>
          )}

          {checkoutNotice && <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs font-medium text-amber-200">{checkoutNotice}</div>}
        </div>

        {enrichedItems.length > 0 && (
          <div className="border-t border-zinc-800 bg-zinc-900/95 p-4">
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between text-zinc-400"><span>Subtotal dos itens</span><span className="font-semibold text-zinc-200">{formatBRL(subtotalCents)}</span></div>
              <div className="flex justify-between text-zinc-400"><span>Taxa de entrega</span><span className="font-semibold text-zinc-200">{hasEligibleAddress ? formatBRL(deliveryFeeCents) : "Calcule o endereço"}</span></div>
              <div className="flex justify-between border-t border-zinc-800 pt-2 text-sm font-black text-white"><span>Total a pagar</span><span className="text-amber-400">{hasEligibleAddress ? formatBRL(totalCents) : `${formatBRL(subtotalCents)} + frete`}</span></div>
              {hasPushDiscount && totalSavingsCents > 0 && (
                <div className="mt-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-2 text-center text-xs font-bold text-emerald-300">
                  Você está economizando {formatBRL(totalSavingsCents)} em relação ao iFood neste pedido!
                </div>
              )}
            </div>
            <button type="button" onClick={handleProceedToPix} disabled={!settings.is_open} className={`mt-3.5 flex w-full items-center justify-center gap-2 rounded-xl py-3 text-xs font-black uppercase tracking-wider transition ${canProceed ? "bg-amber-500 text-zinc-950 hover:bg-amber-400 active:scale-[0.99]" : "bg-zinc-800 text-zinc-300 hover:bg-zinc-700"}`}>
              <span>{!hasEligibleAddress ? "Calcular Frete para Continuar" : remainingForMinOrderCents > 0 ? `Faltam ${formatBRL(remainingForMinOrderCents)} (Mín. ${formatBRL(effectiveMinOrderCents)})` : "Gerar Cobrança Pix"}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
