import { cookies } from "next/headers";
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
  if (value.startsWith("http://") || value.startsWith("https://")) {
    return value;
  }
  if (value.startsWith("/?") || value.startsWith("/pedido/")) {
    return value;
  }
  const slug = value
    .replace(/^\/+/, "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, "-")
    .trim();

  if (!slug || slug === "todas" || slug === "todos") return "/";
  return `/?categoria=${encodeURIComponent(slug)}`;
}

const BroadcastSchema = z.object({
  title: z.string().trim().min(1).max(120),
  body: z.string().trim().min(1).max(300),
  url: z.string().trim().max(500).optional(),
});

type SubscriptionRow = {
  endpoint: string;
  p256dh: string;
  auth: string;
};


async function isAdminAuthenticated(): Promise<boolean> {
  const cookieStore = await cookies();
  return cookieStore.get("bunker_admin_session")?.value === "authenticated";
}
export async function POST(req: Request) {
  try {
    if (!(await isAdminAuthenticated())) {
      return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
    }
    const rawBody = await req.json().catch(() => null);
    const parsed = BroadcastSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Informe título e mensagem válidos." },
        { status: 400 }
      );
    }

    const publicKey = (process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "").trim();
    const privateKey = (process.env.VAPID_PRIVATE_KEY || "").trim();
    const subject = (process.env.VAPID_SUBJECT || "mailto:contato@bunkerdagelada.com.br").trim();

    if (!publicKey || !privateKey) {
      return NextResponse.json(
        { error: "Chaves VAPID não configuradas no servidor." },
        { status: 500 }
      );
    }

    webpush.setVapidDetails(subject, publicKey, privateKey);

    const { data, error } = await supabaseAdmin
      .from("push_subscriptions")
      .select("endpoint, p256dh, auth");

    if (error) {
      console.error("[push/broadcast] supabase error:", error);
      return NextResponse.json(
        { error: "Erro ao consultar assinaturas de push." },
        { status: 500 }
      );
    }

    const rows = (data ?? []) as SubscriptionRow[];
    if (rows.length === 0) {
      return NextResponse.json({ sent: 0, failed: 0, removed: 0 });
    }

    const payload = JSON.stringify({
      title: parsed.data.title,
      body: parsed.data.body,
      url: normalizeDestinationUrl(parsed.data.url),
    });

    let sent = 0;
    let failed = 0;
    const staleEndpoints: string[] = [];

    await Promise.all(
      rows.map(async (row) => {
        try {
          await webpush.sendNotification(
            {
              endpoint: row.endpoint,
              keys: { p256dh: row.p256dh, auth: row.auth },
            },
            payload
          );
          sent += 1;
        } catch (err: unknown) {
          failed += 1;
          const statusCode =
            typeof err === "object" && err !== null && "statusCode" in err
              ? Number((err as { statusCode?: number }).statusCode)
              : 0;
          if (statusCode === 404 || statusCode === 410) {
            staleEndpoints.push(row.endpoint);
          }
          console.error("[push/broadcast] send error:", row.endpoint, err);
        }
      })
    );

    if (staleEndpoints.length > 0) {
      await supabaseAdmin
        .from("push_subscriptions")
        .delete()
        .in("endpoint", staleEndpoints);
    }

    return NextResponse.json({
      sent,
      failed,
      removed: staleEndpoints.length,
    });
  } catch (err) {
    console.error("[push/broadcast] unexpected error:", err);
    return NextResponse.json(
      { error: "Erro interno ao enviar notificações." },
      { status: 500 }
    );
  }
}