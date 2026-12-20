import { NextResponse } from "next/server";
import { createRequire } from "node:module";
import { z } from "zod";
import { supabaseAdmin } from "@/lib/supabase/admin";

const require = createRequire(import.meta.url);
const webpush = require("web-push") as {
  setVapidDetails: (subject: string, publicKey: string, privateKey: string) => void;
  sendNotification: (
    subscription: { endpoint: string; keys: { p256dh: string; auth: string } },
    payload?: string
  ) => Promise<unknown>;
};

function normalizeDestinationUrl(input?: string): string {
  const value = (input ?? "").trim();
  if (!value || value === "/") return "/";
  if (value.startsWith("/") || value.startsWith("http://") || value.startsWith("https://")) {
    return value;
  }
  const slug = value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, "-");
  return `/?categoria=${encodeURIComponent(slug)}`;
}
const BroadcastSchema = z.object({
  title: z.string().min(2).max(80),
  body: z.string().min(2).max(200),
  url: z.string().max(200).optional(),
});

export async function POST(request: Request) {
  try {
    const publicKey = (process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "").trim();
    const privateKey = (process.env.VAPID_PRIVATE_KEY || "").trim();
    const subject = (
      process.env.VAPID_SUBJECT || "mailto:contato@bunkerdagelada.com.br"
    ).trim();

    if (!publicKey || !privateKey) {
      return NextResponse.json(
        { error: "Chaves VAPID não configuradas no servidor." },
        { status: 500 }
      );
    }

    webpush.setVapidDetails(subject, publicKey, privateKey);

    const rawBody = await request.json();
    const parsed = BroadcastSchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados da notificação inválidos." },
        { status: 400 }
      );
    }

    const { data: subscriptions, error } = await supabaseAdmin
      .from("push_subscriptions")
      .select("id, endpoint, p256dh, auth");

    if (error) {
      console.error("[API /admin/push/broadcast] Erro ao buscar inscritos:", error);
      return NextResponse.json(
        { error: "Erro ao consultar assinaturas." },
        { status: 500 }
      );
    }

    if (!subscriptions || subscriptions.length === 0) {
      return NextResponse.json({ sent: 0, failed: 0, removed: 0 });
    }

    const payload = JSON.stringify({
      title: parsed.data.title,
      body: parsed.data.body,
      url: normalizeDestinationUrl(parsed.data.url),
    });

    let sent = 0;
    let failed = 0;
    const expiredIds: string[] = [];

    await Promise.all(
      subscriptions.map(async (sub) => {
        try {
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: {
                p256dh: sub.p256dh,
                auth: sub.auth,
              },
            },
            payload
          );
          sent += 1;
        } catch (err: unknown) {
          failed += 1;
          const statusCode = (err as { statusCode?: number })?.statusCode;
          if (statusCode === 404 || statusCode === 410) {
            expiredIds.push(sub.id);
          }
        }
      })
    );

    if (expiredIds.length > 0) {
      await supabaseAdmin
        .from("push_subscriptions")
        .delete()
        .in("id", expiredIds);
    }

    return NextResponse.json({
      sent,
      failed,
      removed: expiredIds.length,
    });
  } catch (err) {
    console.error("[API /admin/push/broadcast] Erro inesperado:", err);
    return NextResponse.json(
      { error: "Erro interno ao disparar notificações." },
      { status: 500 }
    );
  }
}

