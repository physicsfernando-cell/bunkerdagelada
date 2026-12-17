import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import type { Order, OrderItem } from "@/types/database";

async function isAuthenticated(): Promise<boolean> {
  const store = await cookies();
  return store.get("bunker_admin_session")?.value === "authenticated";
}

export async function GET() {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  const { data: orders, error } = await supabaseAdmin
    .from("orders")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(50)
    .returns<Order[]>();

  if (error) {
    return NextResponse.json({ error: "Erro ao buscar pedidos." }, { status: 500 });
  }

  const orderIds = (orders ?? []).map((o) => o.id);
  let items: OrderItem[] = [];

  if (orderIds.length > 0) {
    const { data: dbItems } = await supabaseAdmin
      .from("order_items")
      .select("*")
      .in("order_id", orderIds)
      .returns<OrderItem[]>();
    items = dbItems ?? [];
  }

  const itemsByOrder = new Map<string, OrderItem[]>();
  for (const item of items) {
    const list = itemsByOrder.get(item.order_id) ?? [];
    list.push(item);
    itemsByOrder.set(item.order_id, list);
  }

  return NextResponse.json({
    orders: (orders ?? []).map((o) => ({
      ...o,
      order_items: itemsByOrder.get(o.id) ?? [],
    })),
  });
}