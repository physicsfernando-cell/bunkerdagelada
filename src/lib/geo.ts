import type { DeliveryTier, LatLngTuple, StoreSettings } from "@/types/database";

const EARTH_RADIUS_KM = 6371.0088;

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}

export function isPointInPolygon(
  point: LatLngTuple,
  polygon: LatLngTuple[]
): boolean {
  if (!Array.isArray(polygon) || polygon.length < 3) {
    return false;
  }

  const [x, y] = point;
  let inside = false;

  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];

    const intersect =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;

    if (intersect) {
      inside = !inside;
    }
  }

  return inside;
}

export interface CoverageEvaluationResult {
  eligible: boolean;
  distanceKm: number;
  feeCents: number | null;
  etaMin: number | null;
  etaMax: number | null;
  reasonCode?:
    | "CITY_NOT_SERVED"
    | "OUTSIDE_POLYGON"
    | "DISTANCE_EXCEEDED"
    | "NO_MATCHING_TIER";
  message: string;
}

export function evaluateDeliveryCoverage(params: {
  lat: number;
  lng: number;
  city?: string | null;
  settings: Pick<
    StoreSettings,
    | "origin_lat"
    | "origin_lng"
    | "max_distance_km"
    | "urban_tortuosity_factor"
    | "delivery_tiers"
    | "coverage_polygon"
  >;
}): CoverageEvaluationResult {
  const { lat, lng, city, settings } = params;

  if (city) {
    const normalizedCity = city
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim()
      .toLowerCase();

    if (normalizedCity !== "canoas") {
      return {
        eligible: false,
        distanceKm: 0,
        feeCents: null,
        etaMin: null,
        etaMax: null,
        reasonCode: "CITY_NOT_SERVED",
        message:
          "No momento entregamos exclusivamente em Canoas - RS (Niterói, Fátima, Centro, N. Sra. das Graças e parte do Rio Branco), sem cruzar para Porto Alegre.",
      };
    }
  }

  const straightKm = haversineDistanceKm(
    settings.origin_lat,
    settings.origin_lng,
    lat,
    lng
  );
  const tortuosity = Number(settings.urban_tortuosity_factor) || 1.32;
  const estimatedRouteKm = Number((straightKm * tortuosity).toFixed(2));

  const insidePolygon = isPointInPolygon([lat, lng], settings.coverage_polygon);

  if (!insidePolygon) {
    return {
      eligible: false,
      distanceKm: estimatedRouteKm,
      feeCents: null,
      etaMin: null,
      etaMax: null,
      reasonCode: "OUTSIDE_POLYGON",
      message:
        "Ops! Seu endereço está fora da nossa área de cobertura atual. Atendemos Niterói, Fátima, Centro, N. Sra. das Graças e parte do Rio Branco em Canoas - RS (não cruzamos para Porto Alegre / Anchieta / Farrapos).",
    };
  }

  const maxKm = Number(settings.max_distance_km) || 6.5;
  if (estimatedRouteKm > maxKm) {
    return {
      eligible: false,
      distanceKm: estimatedRouteKm,
      feeCents: null,
      etaMin: null,
      etaMax: null,
      reasonCode: "DISTANCE_EXCEEDED",
      message: `Seu endereço fica a cerca de ${estimatedRouteKm.toFixed(1).replace(".", ",")} km da nossa base no Niterói, ultrapassando nosso limite máximo de ${maxKm.toFixed(1).replace(".", ",")} km para manter a bebida trincando.`,
    };
  }

  const sortedTiers: DeliveryTier[] = [...settings.delivery_tiers].sort(
    (a, b) => a.max_km - b.max_km
  );

  const matchedTier = sortedTiers.find(
    (tier) => estimatedRouteKm <= Number(tier.max_km)
  );

  if (!matchedTier) {
    return {
      eligible: false,
      distanceKm: estimatedRouteKm,
      feeCents: null,
      etaMin: null,
      etaMax: null,
      reasonCode: "NO_MATCHING_TIER",
      message:
        "Não encontramos uma faixa de entrega ativa para este endereço. Entre em contato pelo WhatsApp da loja.",
    };
  }

  return {
    eligible: true,
    distanceKm: estimatedRouteKm,
    feeCents: matchedTier.fee_cents,
    etaMin: matchedTier.eta_min,
    etaMax: matchedTier.eta_max,
    message: `Entregamos no seu endereço! Distância estimada de ${estimatedRouteKm.toFixed(1).replace(".", ",")} km (${matchedTier.eta_min}–${matchedTier.eta_max} min).`,
  };
}