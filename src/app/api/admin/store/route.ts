import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { supabaseAdmin } from "@/lib/supabase/admin";

async function isAdminAuthenticated() {
  const cookieStore = await cookies();
  return cookieStore.get("bunker_admin_session")?.value === "authenticated";
}

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  const { data, error } = await supabaseAdmin
    .from("store_settings")
    .select("is_open")
    .eq("id", 1)
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: "Erro ao consultar status da loja." },
      { status: 500 }
    );
  }

  return NextResponse.json({ is_open: Boolean(data.is_open) });
}

export async function PATCH(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  try {
    const body = await request.json();
    if (typeof body?.is_open !== "boolean") {
      return NextResponse.json(
        { error: "Valor inválido para is_open." },
        { status: 400 }
      );
    }

    const { data, error } = await supabaseAdmin
      .from("store_settings")
      .update({ is_open: body.is_open })
      .eq("id", 1)
      .select("is_open")
      .single();

    if (error || !data) {
      return NextResponse.json(
        { error: "Erro ao atualizar status da loja." },
        { status: 500 }
      );
    }

    return NextResponse.json({ is_open: Boolean(data.is_open) });
  } catch {
    return NextResponse.json(
      { error: "Erro ao processar requisição." },
      { status: 400 }
    );
  }
}
