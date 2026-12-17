import type { Product } from "@/types/database";

// Categorias-isca onde mostramos o desconto em relação ao preço estimado do iFood.
// Itens de gelo, conveniência e energéticos permanecem com margem cheia (sem âncora).
const ANCHORED_CATEGORIES = new Set<Product["category"]>(["cervejas", "combos"]);

// Desconto médio do app próprio vs. iFood (~13%, voltando do ticket R$ 63,25 p/ ~R$ 55,00)
const DEFAULT_DIRECT_DISCOUNT_RATIO = 0.87;

export interface IfoodComparison {
  hasDiscount: boolean;
  ifoodPriceCents: number;
  savingsCents: number;
  discountPercent: number;
}

export function getIfoodComparison(product: Product): IfoodComparison {
  const customIfoodPrice = (product as Product & { ifood_price_cents?: number | null })
    .ifood_price_cents;

  let ifoodPriceCents: number;

  if (typeof customIfoodPrice === "number" && customIfoodPrice > product.price_cents) {
    ifoodPriceCents = customIfoodPrice;
  } else if (ANCHORED_CATEGORIES.has(product.category)) {
    ifoodPriceCents = Math.round(product.price_cents / DEFAULT_DIRECT_DISCOUNT_RATIO);
  } else {
    return {
      hasDiscount: false,
      ifoodPriceCents: product.price_cents,
      savingsCents: 0,
      discountPercent: 0,
    };
  }

  const savingsCents = Math.max(0, ifoodPriceCents - product.price_cents);
  const discountPercent = Math.round((savingsCents / ifoodPriceCents) * 100);

  return {
    hasDiscount: savingsCents > 0 && discountPercent >= 5,
    ifoodPriceCents,
    savingsCents,
    discountPercent,
  };
}
