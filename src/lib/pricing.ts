import type { Product } from "@/types/database";

// Categorias-isca onde mostramos o desconto em relação ao preço estimado do iFood.
// Itens de gelo, conveniência e energéticos permanecem com margem cheia (sem âncora).
const CATEGORY_DISCOUNT_RATIO: Partial<Record<Product["category"], number>> = {
  cervejas: 0.87, // ~13% mais barato que o iFood
  combos: 0.90,   // ~10% mais barato que o iFood
};

export interface IfoodComparison {
  hasDiscount: boolean;
  ifoodPriceCents: number;
  savingsCents: number;
  discountPercent: number;
}

export function getIfoodComparison(product: Product): IfoodComparison {
  const customIfoodPrice = product.ifood_price_cents;
  const categoryRatio = CATEGORY_DISCOUNT_RATIO[product.category];

  let ifoodPriceCents: number;

  if (typeof customIfoodPrice === "number" && customIfoodPrice > product.price_cents) {
    ifoodPriceCents = customIfoodPrice;
  } else if (typeof categoryRatio === "number" && categoryRatio > 0 && categoryRatio < 1) {
    ifoodPriceCents = Math.round(product.price_cents / categoryRatio);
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
