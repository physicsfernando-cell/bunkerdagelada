import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { supabaseAdmin } from "@/lib/supabase/admin";

const UpdateOrderSchema = z.object({
  status: z
    .enum([
      "aguardando_pagamento",
      "pago",
      "em_separacao",
      "saiu_para_entrega",
      "entregue",
      "cancelado",
    ])
    .optional(),
  payment_status: z
    .enum(["pending", "approved", "rejected", "cancelled", "expired", "refunded"])
    .optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const store = await cookies();
  if (store.get("bunker_admin_session")?.value !== "authenticated") {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    const rawBody = await request.json();
    const parsed = UpdateOrderSchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json({ error: "Status inválido." }, { status: 400 });
    }

    const patch: Record<string, unknown> = { ...parsed.data };
    const now = new Date().toISOString();

    if (parsed.data.payment_status === "approved") patch.paid_at = now;
    if (parsed.data.status === "em_separacao") patch.accepted_at = now;
    if (parsed.data.status === "saiu_para_entrega") patch.dispatched_at = now;
    if (parsed.data.status === "entregue") patch.delivered_at = now;

    const { data, error } = await supabaseAdmin
      .from("orders")
      .update(patch)
      .eq("id", id)
      .select("*")
      .single();

    if (error || !data) {
      return NextResponse.json({ error: "Erro ao atualizar pedido." }, { status: 500 });
    }

    return NextResponse.json({ order: data });
  } catch {
    return NextResponse.json({ error: "Erro interno ao atualizar pedido." }, { status: 500 });
  }
}