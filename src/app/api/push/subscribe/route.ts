import { NextResponse } from "next/server";
import { z } from "zod";
import { supabaseAdmin } from "@/lib/supabase/admin";

const SubscribeSchema = z.object({
  endpoint: z.string().url(),
  keys: z.object({
    p256dh: z.string().min(1),
    auth: z.string().min(1),
  }),
});

export async function POST(request: Request) {
  try {
    const rawBody = await request.json();
    const parsed = SubscribeSchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Assinatura Web Push inválida." },
        { status: 400 }
      );
    }

    const { endpoint, keys } = parsed.data;
    const userAgent = request.headers.get("user-agent") || null;

    const { error } = await supabaseAdmin.from("push_subscriptions").upsert(
      {
        endpoint,
        p256dh: keys.p256dh,
        auth: keys.auth,
        user_agent: userAgent,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "endpoint" }
    );

    if (error) {
      console.error("[API /push/subscribe] Erro ao salvar:", error);
      return NextResponse.json(
        { error: "Erro ao salvar assinatura no banco de dados." },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (err) {
    console.error("[API /push/subscribe] Erro inesperado:", err);
    return NextResponse.json(
      { error: "Erro interno ao registrar notificação." },
      { status: 500 }
    );
  }
}
