"use client";

import { Bike, MapPin, ShieldCheck, ShoppingBag, Snowflake } from "lucide-react";
import { formatBRL } from "@/lib/format";
import type { ValidatedCustomerAddress } from "@/types/store-ui";

interface StoreHeaderProps {
  storeName: string;
  isOpen: boolean;
  minOrderCents: number;
  validatedAddress: ValidatedCustomerAddress | null;
  totalItemsCount: number;
  onOpenAddressModal: () => void;
  onOpenCart: () => void;
}

export function StoreHeader({
  storeName,
  isOpen,
  minOrderCents,
  validatedAddress,
  totalItemsCount,
  onOpenAddressModal,
  onOpenCart,
}: StoreHeaderProps) {
  const hasEligibleAddress = Boolean(validatedAddress?.coverage.eligible);

  return (
    <header className="sticky top-0 z-30 border-b border-zinc-800/90 bg-zinc-950/90 backdrop-blur-lg">
      <div className="mx-auto max-w-2xl px-4 pt-3 pb-2.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-500/30 bg-gradient-to-br from-amber-500/20 to-zinc-900 text-amber-400 shadow-amberGlow">
              <Snowflake className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-extrabold tracking-tight text-white">
                  {storeName}
                </h1>
                {isOpen ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                    Aberto
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full border border-red-500/30 bg-red-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-red-400">
                    Fechado
                  </span>
                )}
              </div>
              <p className="flex items-center gap-1.5 text-[11px] text-zinc-400">
                <Bike className="h-3 w-3 text-amber-400" />
                <span>Base Niterói, Canoas • Pedido mín. {formatBRL(minOrderCents)}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenCart}
            aria-label="Abrir sacola"
            className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-900 text-zinc-100 transition hover:border-amber-500/40 hover:text-amber-400 active:scale-95"
          >
            <ShoppingBag className="h-5 w-5" />
            {totalItemsCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-500 px-1 text-[11px] font-black text-zinc-950">
                {totalItemsCount}
              </span>
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenAddressModal}
          className="mt-2.5 flex w-full items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-900/90 px-3 py-2 text-left transition hover:border-amber-500/40 active:scale-[0.99]"
        >
          <div className="flex min-w-0 items-center gap-2">
            <MapPin
              className={`h-4 w-4 shrink-0 ${
                hasEligibleAddress ? "text-amber-400" : "text-zinc-400"
              }`}
            />
            {hasEligibleAddress && validatedAddress ? (
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-zinc-100">
                  {validatedAddress.street}, {validatedAddress.number} —{" "}
                  {validatedAddress.neighborhood}
                </p>
                <p className="text-[11px] text-amber-400">
                  Frete {formatBRL(validatedAddress.coverage.feeCents ?? 0)} •{" "}
                  {validatedAddress.coverage.etaMin}–{validatedAddress.coverage.etaMax} min (
                  {validatedAddress.coverage.distanceKm.toFixed(1).replace(".", ",")} km)
                </p>
              </div>
            ) : (
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-zinc-200">
                  Calcular frete e prazo de entrega
                </p>
                <p className="truncate text-[11px] text-zinc-400">
                  Toque para informar seu CEP em Canoas - RS
                </p>
              </div>
            )}
          </div>

          <span className="shrink-0 rounded-lg bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-400">
            {hasEligibleAddress ? "Alterar" : "Informar"}
          </span>
        </button>

        <div className="mt-2 flex items-center justify-between text-[11px] text-zinc-500">
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
            Pagamento 100% Pix automático
          </span>
          <span>A partir de R$ 2,99</span>
        </div>
      </div>
    </header>
  );
}
