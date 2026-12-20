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


