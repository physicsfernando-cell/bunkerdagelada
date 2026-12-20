import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";


async function isAdminAuthenticated(): Promise<boolean> {
  const cookieStore = await cookies();
  return cookieStore.get("bunker_admin_session")?.value === "authenticated";
}
export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }
  try {
    const { count, error } = await supabaseAdmin
      .from("push_subscriptions")
      .select("id", { count: "exact", head: true });

    if (error) {
      console.error("[API /admin/push/subscribers] Erro ao contar:", error);
      return NextResponse.json(
        { error: "Erro ao consultar inscritos." },
        { status: 500 }
      );
    }

    return NextResponse.json({ count: count ?? 0 }, { status: 200 });
  } catch (err) {
    console.error("[API /admin/push/subscribers] Erro inesperado:", err);
    return NextResponse.json(
      { error: "Erro interno ao consultar inscritos." },
      { status: 500 }
    );
  }
}
