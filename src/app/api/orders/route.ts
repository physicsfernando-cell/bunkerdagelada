import { NextResponse } from "next/server";
import { z } from "zod";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { evaluateDeliveryCoverage } from "@/lib/geo";
import { getMinOrderCentsForDistance } from "@/lib/delivery-rules";
import { formatBRL, sanitizeDigits } from "@/lib/format";
import type { Product, StoreSettings } from "@/types/database";

const CreateOrderSchema = z.object({
  customer: z.object({
    name: z.string().min(2, "Informe seu nome completo.").max(100),
    phone: z.string().min(10, "Informe um WhatsApp válido.").max(20),
    cpf: z.string().max(14).optional(),
  }),
  address: z.object({
    cep: z.string().min(8).max(10),
    street: z.string().min(2).max(150),
    number: z.string().min(1).max(20),
    complement: z.string().max(80).optional(),
    neighborhood: z.string().min(2).max(100),
    city: z.string().min(2).max(80),
    reference: z.string().max(150).optional(),
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
  }),
  items: z
    .array(
      z.object({
        productId: z.string().uuid(),
        quantity: z.number().int().min(1).max(99),
      })
    )
    .min(1, "Sua sacola está vazia."),
});

export async function POST(request: Request) {
  try {
    const rawBody = await request.json();
    const parsed = CreateOrderSchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || "Dados do pedido inválidos.",
        },
        { status: 400 }
      );
    }

    const { customer, address, items } = parsed.data;

    const { data: settings, error: settingsError } = await supabaseAdmin
      .from("store_settings")
      .select("*")
      .eq("id", 1)
      .single<StoreSettings>();

    if (settingsError || !settings) {
      return NextResponse.json(
        { error: "Erro ao carregar configurações da loja." },
        { status: 500 }
      );
    }

    if (!settings.is_open) {
      return NextResponse.json(
        { error: "A loja está fechada no momento." },
        { status: 400 }
      );
    }

    const coverage = evaluateDeliveryCoverage({
      lat: address.lat,
      lng: address.lng,
      city: address.city,
      settings,
    });

    if (
      !coverage.eligible ||
      coverage.feeCents === null ||
      coverage.etaMin === null ||
      coverage.etaMax === null
    ) {
      return NextResponse.json(
        { error: coverage.message || "Endereço fora da área de cobertura." },
        { status: 400 }
      );
    }

    const productIds = items.map((i) => i.productId);
    const { data: dbProducts, error: productsError } = await supabaseAdmin
      .from("products")
      .select("*")
      .in("id", productIds)
      .returns<Product[]>();

    if (productsError || !dbProducts || dbProducts.length === 0) {
      return NextResponse.json(
        { error: "Não foi possível validar os produtos da sacola." },
        { status: 400 }
      );
    }

    const productMap = new Map(dbProducts.map((p) => [p.id, p]));
    let subtotalCents = 0;

    const orderItemsToInsert: Array<{
      product_id: string;
      product_name_snapshot: string;
      unit_price_cents_snapshot: number;
      quantity: number;
      total_cents: number;
    }> = [];

    for (const item of items) {
      const prod = productMap.get(item.productId);
      if (!prod || !prod.is_active) {
        return NextResponse.json(
          { error: "Um dos produtos da sacola não está mais disponível." },
          { status: 400 }
        );
      }
      if (prod.stock_quantity < item.quantity) {
        return NextResponse.json(
          {
            error: `Estoque insuficiente para ${prod.name} (disponível: ${prod.stock_quantity}).`,
          },
          { status: 400 }
        );
      }
      const lineTotal = prod.price_cents * item.quantity;
      subtotalCents += lineTotal;
      orderItemsToInsert.push({
        product_id: prod.id,
        product_name_snapshot: prod.name,
        unit_price_cents_snapshot: prod.price_cents,
        quantity: item.quantity,
        total_cents: lineTotal,
      });
    }

    const requiredMinOrderCents = getMinOrderCentsForDistance(
      coverage.distanceKm,
      settings.min_order_cents
    );

    if (subtotalCents < requiredMinOrderCents) {
      return NextResponse.json(
        {
          error: `Pedido mínimo é de ${formatBRL(requiredMinOrderCents)} para essa faixa de distância.`,
        },
        { status: 400 }
      );
    }

    const deliveryFeeCents = coverage.feeCents;
        const rawPushEndpoint =
      typeof (rawBody as { pushEndpoint?: unknown } | null)?.pushEndpoint === "string"
        ? ((rawBody as { pushEndpoint: string }).pushEndpoint).trim()
        : "";
    let verifiedPushDiscount = false;
    if (rawPushEndpoint.length > 0) {
      const { data: pushSub } = await supabaseAdmin
        .from("push_subscriptions")
        .select("endpoint")
        .eq("endpoint", rawPushEndpoint)
        .maybeSingle();
      verifiedPushDiscount = Boolean(pushSub?.endpoint);
    }
    const pushDiscountCents = verifiedPushDiscount
      ? Math.round(subtotalCents * 0.1)
      : 0;
    const discountedSubtotalCents = Math.max(0, subtotalCents - pushDiscountCents);
    const totalCents = discountedSubtotalCents + deliveryFeeCents;
    const pixExpirationMinutes = settings.pix_expiration_minutes || 30;
    const pixExpiresAt = new Date(
      Date.now() + pixExpirationMinutes * 60 * 1000
    ).toISOString();

    const { data: createdOrder, error: orderError } = await supabaseAdmin
      .from("orders")
      .insert({
        customer_name: customer.name.trim(),
        customer_phone: sanitizeDigits(customer.phone),
        customer_cpf: customer.cpf ? sanitizeDigits(customer.cpf) : null,
        address_cep: sanitizeDigits(address.cep),
        address_street: address.street.trim(),
        address_number: address.number.trim(),
        address_complement: address.complement?.trim() || null,
        address_neighborhood: address.neighborhood.trim(),
        address_city: address.city.trim(),
        address_reference: address.reference?.trim() || null,
        delivery_lat: address.lat,
        delivery_lng: address.lng,
        distance_km: coverage.distanceKm,
        estimated_minutes_min: coverage.etaMin,
        estimated_minutes_max: coverage.etaMax,
        subtotal_cents: subtotalCents,
        delivery_fee_cents: deliveryFeeCents,
        total_cents: totalCents,
        status: "aguardando_pagamento",
        payment_status: "pending",
        payment_provider: "mercadopago",
        pix_expires_at: pixExpiresAt,
      })
      .select("*")
      .single();

    if (orderError || !createdOrder) {
      console.error("[API /orders] Erro ao inserir pedido:", orderError);
      return NextResponse.json(
        { error: "Erro ao registrar o pedido no banco de dados." },
        { status: 500 }
      );
    }

    const { error: itemsError } = await supabaseAdmin.from("order_items").insert(
      orderItemsToInsert.map((row) => ({
        ...row,
        order_id: createdOrder.id,
      }))
    );

    if (itemsError) {
      console.error("[API /orders] Erro ao inserir itens:", itemsError);
    }

    const mpToken = (process.env.MERCADOPAGO_ACCESS_TOKEN || "")
      .trim()
      .replace(/^["']|["']$/g, "");

    const isPlaceholderToken =
      !mpToken ||
      mpToken === "SEU_ACCESS_TOKEN_AQUI" ||
      mpToken.includes("0000000000");

    if (isPlaceholderToken) {
      return NextResponse.json(
        {
          error:
            "MERCADOPAGO_ACCESS_TOKEN não configurado no .env.local.",
        },
        { status: 400 }
      );
    }

    const nameParts = customer.name.trim().split(/\s+/);
    const firstName = nameParts[0] || "Cliente";
    const lastName = nameParts.slice(1).join(" ") || "Bunker";
    const cpfDigits = customer.cpf ? sanitizeDigits(customer.cpf) : "";

    const mpPayload: Record<string, unknown> = {
      transaction_amount: Number((totalCents / 100).toFixed(2)),
      description: `Bunker da Gelada - Pedido #${createdOrder.order_number}`,
      payment_method_id: "pix",
      date_of_expiration: pixExpiresAt,
      external_reference: createdOrder.id,
      payer: {
        email: `pedido-${createdOrder.order_number}@bunkerdagelada.com.br`,
        first_name: firstName,
        last_name: lastName,
        ...(cpfDigits.length === 11
          ? { identification: { type: "CPF", number: cpfDigits } }
          : {}),
      },
    };

    const mpRes = await fetch("https://api.mercadopago.com/v1/payments", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${mpToken}`,
        "X-Idempotency-Key": createdOrder.id,
      },
      body: JSON.stringify(mpPayload),
    });

    const mpData = await mpRes.json().catch(() => null);

    if (!mpRes.ok || !mpData) {
      console.error("[API /orders] Falha Mercado Pago:", mpData);
      await supabaseAdmin
        .from("orders")
        .update({ status: "cancelado", payment_status: "cancelled" })
        .eq("id", createdOrder.id);

      const mpDetail =
        mpData?.cause?.[0]?.description ||
        mpData?.message ||
        "O Mercado Pago recusou a cobrança Pix.";

      return NextResponse.json(
        { error: mpDetail },
        { status: 502 }
      );
    }

    const pixQrCode =
      mpData.point_of_interaction?.transaction_data?.qr_code ?? null;
    const pixQrCodeBase64 =
      mpData.point_of_interaction?.transaction_data?.qr_code_base64 ?? null;

    if (!pixQrCode) {
      return NextResponse.json(
        {
          error:
            "O Mercado Pago não retornou o código Pix copia-e-cola. Verifique se o Pix está ativo na conta.",
        },
        { status: 502 }
      );
    }

    await supabaseAdmin
      .from("orders")
      .update({
        mp_payment_id: String(mpData.id),
        pix_qr_code: pixQrCode,
        pix_qr_code_base64: pixQrCodeBase64,
      })
      .eq("id", createdOrder.id);

    return NextResponse.json(
      {
        orderId: createdOrder.id,
        orderNumber: createdOrder.order_number,
        trackingToken: createdOrder.tracking_token,
        totalCents,
        pixQrCode,
        pixQrCodeBase64,
        pixExpiresAt,
        isTestMode: mpToken.startsWith("TEST-"),
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("[API /orders] Erro inesperado:", err);
    return NextResponse.json(
      { error: "Erro interno ao criar pedido." },
      { status: 500 }
    );
  }
}
