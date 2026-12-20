"use client";

import { Minus, Plus, Snowflake } from "lucide-react";
import { formatBRL } from "@/lib/format";
import { getIfoodComparison } from "@/lib/pricing";
import type { Product } from "@/types/database";

interface ProductCardProps {
  hasPushDiscount?: boolean;
  product: Product;
  quantityInCart: number;
  disabledStore: boolean;
  onAdd: (product: Product) => void;
  onDecrement: (productId: string) => void;
}

export function ProductCard({ product, quantityInCart, disabledStore, onAdd, onDecrement, hasPushDiscount = false }: ProductCardProps) {
  const outOfStock = product.stock_quantity <= 0;
  const reachedStockLimit = quantityInCart >= product.stock_quantity;
  const lowStock = product.stock_quantity > 0 && product.stock_quantity <= 5;
  const comparison = getIfoodComparison(product);

  return (
    <article
      className={`group flex items-stretch justify-between gap-3 rounded-2xl border p-3.5 transition ${
        outOfStock
          ? "border-zinc-800/60 bg-zinc-900/40 opacity-60"
          : quantityInCart > 0
          ? "border-amber-500/40 bg-zinc-900"
          : "border-zinc-800/90 bg-zinc-900/80 hover:border-zinc-700"
      }`}
    >
      <div className="flex min-w-0 flex-1 flex-col justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-1.5">
            {product.volume_label && (
              <span className="rounded-md bg-zinc-800 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-zinc-300">
                {product.volume_label}
              </span>
            )}
            {(hasPushDiscount && comparison.hasDiscount) && !outOfStock && (
              <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-extrabold text-emerald-400">
                -{comparison.discountPercent}% vs iFood
              </span>
            )}
            {lowStock && (
              <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-400">
                Restam {product.stock_quantity} un
              </span>
            )}
            {outOfStock && (
              <span className="rounded-md bg-red-500/15 px-2 py-0.5 text-[10px] font-bold text-red-400">
                Esgotado
              </span>
            )}
          </div>

          <h3 className="mt-1.5 text-sm font-bold leading-snug text-zinc-100">
            {product.name}
          </h3>

          {product.description && (
            <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-zinc-400">
              {product.description}
            </p>
          )}
        </div>

        <div className="mt-3 flex flex-col">
          {(hasPushDiscount && comparison.hasDiscount) && (
            <p className="text-[11px] font-medium text-zinc-500 line-through">
              {formatBRL(comparison.ifoodPriceCents)} no iFood
            </p>
          )}
          <p className="text-base font-black tracking-tight text-amber-400">
            {formatBRL(product.price_cents)}
          </p>
        </div>
      </div>

      <div className="flex w-24 shrink-0 flex-col items-center justify-between gap-2">
        <div className="relative flex h-20 w-24 items-center justify-center overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950">
          {product.image_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={product.image_url}
              alt={product.name}
              loading="lazy"
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex flex-col items-center justify-center text-zinc-600">
              <Snowflake className="h-7 w-7 text-amber-500/40" />
              <span className="mt-1 text-[9px] font-bold uppercase tracking-widest text-zinc-500">
                Trincando
              </span>
            </div>
          )}
        </div>

        {outOfStock || disabledStore ? (
          <button
            type="button"
            disabled
            className="w-full cursor-not-allowed rounded-xl bg-zinc-800 py-2 text-xs font-bold text-zinc-500"
          >
            Indisponível
          </button>
        ) : quantityInCart === 0 ? (
          <button
            type="button"
            onClick={() => onAdd(product)}
            className="flex w-full items-center justify-center gap-1 rounded-xl bg-amber-500 py-2 text-xs font-extrabold text-zinc-950 transition hover:bg-amber-400 active:scale-95"
          >
            <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
            Adicionar
          </button>
        ) : (
          <div className="flex w-full items-center justify-between rounded-xl border border-amber-500/50 bg-zinc-950 px-1.5 py-1">
            <button
              type="button"
              onClick={() => onDecrement(product.id)}
              aria-label="Diminuir quantidade"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-amber-400 transition hover:bg-zinc-800 active:scale-90"
            >
              <Minus className="h-3.5 w-3.5 stroke-[2.5]" />
            </button>
            <span className="text-xs font-black text-white">
              {quantityInCart}
            </span>
            <button
              type="button"
              onClick={() => onAdd(product)}
              disabled={reachedStockLimit}
              aria-label="Aumentar quantidade"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-amber-400 transition hover:bg-zinc-800 active:scale-90 disabled:cursor-not-allowed disabled:opacity-35"
            >
              <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
            </button>
          </div>
        )}
      </div>
    </article>
  );
}
