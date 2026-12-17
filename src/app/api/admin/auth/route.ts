import { NextResponse } from "next/server";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const password = String(body?.password ?? "").trim();
    const adminPassword = (process.env.ADMIN_PASSWORD || "bunker123").trim();

    if (!password || password !== adminPassword) {
      return NextResponse.json({ error: "Senha incorreta." }, { status: 401 });
    }

    const res = NextResponse.json({ ok: true });
    res.cookies.set("bunker_admin_session", "authenticated", {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  } catch {
    return NextResponse.json({ error: "Erro ao autenticar." }, { status: 400 });
  }
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set("bunker_admin_session", "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return res;
}