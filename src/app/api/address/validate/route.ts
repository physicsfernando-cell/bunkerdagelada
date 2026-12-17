import { NextResponse } from "next/server";
import { z } from "zod";
import { supabasePublic } from "@/lib/supabase/client";
import { evaluateDeliveryCoverage } from "@/lib/geo";
import { sanitizeDigits } from "@/lib/format";
import type { StoreSettings } from "@/types/database";

const ValidateAddressSchema = z.object({
  cep: z.string().max(12).optional(),
  street: z.string().max(150).optional(),
  number: z.string().max(20).optional(),
  complement: z.string().max(80).optional(),
  gpsLat: z.number().min(-90).max(90).optional(),
  gpsLng: z.number().min(-180).max(180).optional(),
});

interface ViaCepResponse {
  cep?: string;
  logradouro?: string;
  complemento?: string;
  bairro?: string;
  localidade?: string;
  uf?: string;
  erro?: boolean;
}

interface NominatimResult {
  lat: string;
  lon: string;
  display_name: string;
}

function normalizeStreetQuery(raw: string): string {
  return raw
    .replace(/^(Rua|Avenida|Av\.|R\.|Travessa|Tv\.|Alameda|Estrada|Rodovia)\s+/i, "")
    .trim();
}

async function resolveCepFromStreetInCanoas(streetInput: string): Promise<ViaCepResponse | null> {
  const normalized = normalizeStreetQuery(streetInput);
  if (normalized.length < 3) return null;

  const url = `https://viacep.com.br/ws/RS/Canoas/${encodeURIComponent(normalized)}/json/`;
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) return null;

  const data = (await res.json()) as ViaCepResponse[] | { erro?: boolean };
  if (!Array.isArray(data) || data.length === 0) return null;

  // Prefere o primeiro resultado com CEP válido
  const match = data.find((item) => item && !item.erro && item.cep) ?? data[0];
  return match?.cep ? match : null;
}

async function geocodeAddressInCanoas(params: {
  street: string;
  number: string;
  neighborhood: string;
  city: string;
}): Promise<{ lat: number; lng: number; precision: "exact" | "street" | "neighborhood" } | null> {
  const userAgent =
    process.env.NOMINATIM_USER_AGENT ||
    "BunkerDaGeladaPWA/1.0 (contato@bunkerdagelada.com.br)";

  const headers = {
    "User-Agent": userAgent,
    Accept: "application/json",
    "Accept-Language": "pt-BR,pt;q=0.9",
  };

  const cleanStreet = normalizeStreetQuery(params.street);

  const queries: Array<{
    url: string;
    precision: "exact" | "street" | "neighborhood";
  }> = [
    {
      url: `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=br&street=${encodeURIComponent(
        `${params.number} ${params.street}`
      )}&city=${encodeURIComponent(params.city)}&state=${encodeURIComponent(
        "Rio Grande do Sul"
      )}`,
      precision: "exact",
    },
    {
      url: `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=br&street=${encodeURIComponent(
        cleanStreet
      )}&city=${encodeURIComponent(params.city)}&state=${encodeURIComponent(
        "Rio Grande do Sul"
      )}`,
      precision: "street",
    },
    {
      url: `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=br&q=${encodeURIComponent(
        `${params.neighborhood}, ${params.city}, Rio Grande do Sul, Brasil`
      )}`,
      precision: "neighborhood",
    },
  ];

  for (const attempt of queries) {
    try {
      const res = await fetch(attempt.url, {
        headers,
        cache: "no-store",
      });
      if (!res.ok) continue;

      const data = (await res.json()) as NominatimResult[];
      if (Array.isArray(data) && data.length > 0) {
        const lat = Number(data[0].lat);
        const lng = Number(data[0].lon);
        if (!Number.isNaN(lat) && !Number.isNaN(lng)) {
          return { lat, lng, precision: attempt.precision };
        }
      }
    } catch {
      // Continua para próxima estratégia de fallback
    }
  }

  return null;
}

export async function POST(request: Request) {
  try {
    const rawBody = await request.json();
    const parsed = ValidateAddressSchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || "Dados de endereço inválidos.",
        },
        { status: 400 }
      );
    }

    const hasGps =
      typeof parsed.data.gpsLat === "number" &&
      typeof parsed.data.gpsLng === "number";

    const trimmedNumber = (parsed.data.number ?? "").trim();
    if (!trimmedNumber) {
      return NextResponse.json(
        {
          error: hasGps
            ? "Você ativou o GPS, mas precisa colocar o número da casa."
            : "Informe o número da casa ou prédio.",
        },
        { status: 400 }
      );
    }

    const cepDigits = sanitizeDigits(parsed.data.cep ?? "");
    const streetInput = (parsed.data.street ?? "").trim();

    let viaCepData: ViaCepResponse | null = null;

    if (cepDigits.length === 8) {
      const viaCepRes = await fetch(`https://viacep.com.br/ws/${cepDigits}/json/`, {
        cache: "no-store",
      });

      if (!viaCepRes.ok) {
        return NextResponse.json(
          { error: "Não foi possível consultar o CEP agora. Tente novamente." },
          { status: 502 }
        );
      }

      const json = (await viaCepRes.json()) as ViaCepResponse;
      if (json.erro || !json.localidade) {
        return NextResponse.json(
          { error: "CEP não encontrado. Verifique os números digitados." },
          { status: 404 }
        );
      }
      viaCepData = json;
    } else if (streetInput.length >= 3) {
      viaCepData = await resolveCepFromStreetInCanoas(streetInput);
      if (!viaCepData && !hasGps) {
        return NextResponse.json(
          {
            error:
              "Não encontramos o CEP dessa rua em Canoas. Digite o CEP ou use o GPS com o número da casa.",
          },
          { status: 404 }
        );
      }
    } else if (!hasGps) {
      return NextResponse.json(
        {
          error: "Informe o CEP (8 dígitos) ou o nome da rua para localizar.",
        },
        { status: 400 }
      );
    }

    const resolvedCepDigits = sanitizeDigits(viaCepData?.cep ?? cepDigits);
    const street =
      viaCepData?.logradouro?.trim() ||
      streetInput ||
      "Logradouro não especificado";
    const neighborhood = viaCepData?.bairro?.trim() || "Niterói";
    const city = viaCepData?.localidade?.trim() || "Canoas";
    const uf = viaCepData?.uf?.trim() || "RS";

    const { data: settings, error: settingsError } = await supabasePublic
      .from("store_settings")
      .select("*")
      .eq("id", 1)
      .single<StoreSettings>();

    if (settingsError || !settings) {
      return NextResponse.json(
        { error: "Erro ao carregar regras de entrega da loja." },
        { status: 500 }
      );
    }

    let lat: number;
    let lng: number;
    let geocodeSource: "gps" | "exact" | "street" | "neighborhood";

    if (hasGps) {
      lat = parsed.data.gpsLat!;
      lng = parsed.data.gpsLng!;
      geocodeSource = "gps";
    } else {
      const geocoded = await geocodeAddressInCanoas({
        street,
        number: trimmedNumber,
        neighborhood,
        city,
      });

      if (!geocoded) {
        return NextResponse.json(
          {
            error:
              "Não conseguimos localizar este endereço no mapa. Tente ativar o botão 'Usar GPS' com o número da casa.",
          },
          { status: 422 }
        );
      }

      lat = geocoded.lat;
      lng = geocoded.lng;
      geocodeSource = geocoded.precision;
    }

    const evaluation = evaluateDeliveryCoverage({
      lat,
      lng,
      city,
      settings,
    });

    return NextResponse.json({
      address: {
        cep: resolvedCepDigits,
        street,
        number: trimmedNumber,
        complement: parsed.data.complement?.trim() || "",
        neighborhood,
        city,
        uf,
        lat,
        lng,
        geocodeSource,
      },
      coverage: evaluation,
    });
  } catch (err) {
    console.error("[API /address/validate] Erro inesperado:", err);
    return NextResponse.json(
      { error: "Erro interno ao validar endereço." },
      { status: 500 }
    );
  }
}
