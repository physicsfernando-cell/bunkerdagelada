import { NextResponse } from "next/server";
import { z } from "zod";
import { supabasePublic } from "@/lib/supabase/client";
import { evaluateDeliveryCoverage } from "@/lib/geo";
import { sanitizeDigits } from "@/lib/format";
import type { StoreSettings } from "@/types/database";

const ValidateAddressSchema = z.object({
  cep: z.string().min(8, "Informe um CEP válido com 8 dígitos."),
  number: z.string().min(1, "Informe o número do endereço.").max(20),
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

  const cleanStreet = params.street
    .replace(/^(Rua|Avenida|Av\.|R\.|Travessa|Tv\.|Alameda)\s+/i, "")
    .trim();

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

    const cepDigits = sanitizeDigits(parsed.data.cep);
    if (cepDigits.length !== 8) {
      return NextResponse.json(
        { error: "O CEP deve conter exatamente 8 números." },
        { status: 400 }
      );
    }

    const viaCepRes = await fetch(`https://viacep.com.br/ws/${cepDigits}/json/`, {
      cache: "no-store",
    });

    if (!viaCepRes.ok) {
      return NextResponse.json(
        { error: "Não foi possível consultar o CEP agora. Tente novamente." },
        { status: 502 }
      );
    }

    const viaCepData = (await viaCepRes.json()) as ViaCepResponse;
    if (viaCepData.erro || !viaCepData.localidade) {
      return NextResponse.json(
        { error: "CEP não encontrado. Verifique os números digitados." },
        { status: 404 }
      );
    }

    const street = viaCepData.logradouro?.trim() || "Logradouro não especificado";
    const neighborhood = viaCepData.bairro?.trim() || "Centro";
    const city = viaCepData.localidade.trim();
    const uf = viaCepData.uf?.trim() || "RS";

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

    if (
      typeof parsed.data.gpsLat === "number" &&
      typeof parsed.data.gpsLng === "number"
    ) {
      lat = parsed.data.gpsLat;
      lng = parsed.data.gpsLng;
      geocodeSource = "gps";
    } else {
      const geocoded = await geocodeAddressInCanoas({
        street,
        number: parsed.data.number.trim(),
        neighborhood,
        city,
      });

      if (!geocoded) {
        return NextResponse.json(
          {
            error:
              "Não conseguimos localizar este endereço no mapa. Tente ativar o botão 'Usar minha localização GPS atual'.",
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
        cep: cepDigits,
        street,
        number: parsed.data.number.trim(),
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