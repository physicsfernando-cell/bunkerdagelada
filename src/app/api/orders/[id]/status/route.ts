import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import type { Order, OrderItem } from "@/types/database";

export async function GET(
request: Request,
context: { params: Promise<{ id: string }> }
) {
try {
const { id } = await context.params;
const { searchParams } = new URL(request.url);
const token = (searchParams.get("token") ?? "").trim();

if (!id) {
  return NextResponse.json(
    { error: "Identificador do pedido ausente." },
    { status: 400 }
  );
}

const { data: order, error: orderError } = await supabaseAdmin
  .from("orders")
  .select("*")
  .eq("id", id)
  .single<Order>();

if (orderError || !order) {
  return NextResponse.json(
    { error: "Pedido não encontrado." },
    { status: 404 }
  );
}

if (order.tracking_token && token !== order.tracking_token) {
  return NextResponse.json(
    { error: "Token de acompanhamento inválido ou ausente." },
    { status: 403 }
  );
}

const { data: items } = await supabaseAdmin
  .from("order_items")
  .select("*")
  .eq("order_id", order.id)
  .returns<OrderItem[]>();

return NextResponse.json({
  order: {
    ...order,
    order_items: items ?? [],
  },
});
} catch (err) {
console.error("[API /orders/[id]/status] Erro:", err);
return NextResponse.json(
  { error: "Erro interno ao consultar pedido." },
  { status: 500 }
);
}
}