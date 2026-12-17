export interface DeliveryTier {
  maxKm: number;
  feeCents: number;
  minOrderCents: number;
  etaMin: number;
  etaMax: number;
  label: string;
}

export const DELIVERY_TIERS: DeliveryTier[] = [
  { maxKm: 2.5, feeCents: 299, minOrderCents: 2500, etaMin: 15, etaMax: 25, label: "0 a 2,5 km" },
  { maxKm: 4.5, feeCents: 499, minOrderCents: 3500, etaMin: 25, etaMax: 30, label: "2,5 a 4,5 km" },
  { maxKm: 6.5, feeCents: 799, minOrderCents: 4500, etaMin: 35, etaMax: 40, label: "4,5 a 6,5 km" },
];

export function getDeliveryTierByDistance(distanceKm: number): DeliveryTier | null {
  if (!Number.isFinite(distanceKm) || distanceKm < 0) return null;
  for (const tier of DELIVERY_TIERS) {
    if (distanceKm <= tier.maxKm) return tier;
  }
  return null;
}

export function getMinOrderCentsForDistance(
  distanceKm: number | null | undefined,
  fallbackMinOrderCents = 2500
): number {
  if (typeof distanceKm !== "number" || !Number.isFinite(distanceKm)) {
    return fallbackMinOrderCents;
  }
  const tier = getDeliveryTierByDistance(distanceKm);
  return tier ? tier.minOrderCents : fallbackMinOrderCents;
}
