import crypto from "crypto";
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import type { Order } from "@/types/database";

function verifyMercadoPagoSignature(params: {
  xSignature: string | null;
  xRequestId: string | null;
  dataId: string | null;
  secret: string;
}): boolean {
  const { xSignature, xRequestId, dataId, secret } = params;
  if (!xSignature || !dataId) return false;

  const parts = xSignature.split(",");
  let ts = "";
  let v1 = "";

  for (const part of parts) {
    const [k, v] = part.split("=").map((s) => s.trim());
    if (k === "ts") ts = v;
    if (k === "v1") v1 = v;
  }

  if (!ts || !v1) return false;

  const manifest = `id:${dataId};${xRequestId ? `request-id:${xRequestId};` : ""}ts:${ts};`;
  const computed = crypto
    .createHmac("sha256", secret)
    .update(manifest)
    .digest("hex");

  try {
    return crypto.timingSafeEqual(
      Buffer.from(computed, "hex"),
      Buffer.from(v1, "hex")
    );
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  try {
    const webhookSecret = (process.env.MERCADOPAGO_WEBHOOK_SECRET || "")
      .trim()
      .replace(/^["']|["']$/g, "");
    const mpToken = (process.env.MERCADOPAGO_ACCESS_TOKEN || "")
      .trim()
      .replace(/^["']|["']$/g, "");

    const url = new URL(request.url);
    const body = await request.json().catch(() => ({}));

    const paymentId =
      url.searchParams.get("data.id") ||
      body?.data?.id ||
      body?.id ||
      null;

    const xSignature = request.headers.get("x-signature");
    const xRequestId = request.headers.get("x-request-id");

    const isPlaceholderSecret =
      !webhookSecret || webhookSecret.includes("sua-chave-secreta");

    if (!isPlaceholderSecret) {
      const validSig = verifyMercadoPagoSignature({
        xSignature,
        xRequestId,
        dataId: paymentId ? String(paymentId) : null,
        secret: webhookSecret,
      });
      if (!validSig) {
        return NextResponse.json(
          { error: "Assinatura do webhook inválida." },
          { status: 401 }
        );
      }
    }

    if (!paymentId) {
      return NextResponse.json({ received: true });
    }

    let externalRef: string | null = body?.external_reference ?? null;
    let mpStatus: string = body?.status ?? "approved";

    if (mpToken) {
      const mpRes = await fetch(
        `https://api.mercadopago.com/v1/payments/${encodeURIComponent(String(paymentId))}`,
        {
          headers: { Authorization: `Bearer ${mpToken}` },
          cache: "no-store",
        }
      );

      if (!mpRes.ok) {
        console.error("[Webhook MP] Falha ao consultar pagamento:", await mpRes.text());
        return NextResponse.json(
          { error: "Falha ao verificar pagamento no Mercado Pago." },
          { status: 502 }
        );
      }

      const mpPayment = await mpRes.json();
      externalRef = mpPayment.external_reference ?? externalRef;
      mpStatus = mpPayment.status ?? mpStatus;
    }

    if (!externalRef) {
      return NextResponse.json({ received: true });
    }

    const { data: order } = await supabaseAdmin
      .from("orders")
      .select("*")
      .eq("id", externalRef)
      .single<Order>();

    if (!order) {
      return NextResponse.json({ received: true });
    }

    if (mpStatus === "approved" && order.payment_status !== "approved") {
      const now = new Date().toISOString();
      const nextStatus =
        order.status === "aguardando_pagamento" ? "pago" : order.status;

      await supabaseAdmin
        .from("orders")
        .update({
          payment_status: "approved",
          status: nextStatus,
          paid_at: now,
          mp_payment_id: String(paymentId),
        })
        .eq("id", order.id);

      try {
        await supabaseAdmin
          .from("order_realtime_signals")
          .insert({ order_id: order.id, event_type: "payment_approved" });
      } catch {
        // Ignora falha no sinal em tempo real para não quebrar o webhook
      }
    } else if (
      (mpStatus === "cancelled" || mpStatus === "rejected" || mpStatus === "expired") &&
      order.payment_status === "pending"
    ) {
      await supabaseAdmin
        .from("orders")
        .update({
          payment_status: mpStatus,
          status: mpStatus === "cancelled" ? "cancelado" : order.status,
          mp_payment_id: String(paymentId),
        })
        .eq("id", order.id);
    }

    return NextResponse.json({
      received: true,
      orderId: order.id,
      status: mpStatus,
    });
  } catch (err) {
    console.error("[API /webhooks/mercadopago] Erro:", err);
    return NextResponse.json(
      { error: "Erro no processamento do webhook." },
      { status: 500 }
    );
  }
}