import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Product, StoreSettings } from "@/types/database";

let cachedPublicClient: SupabaseClient | null = null;

function getSupabasePublic(): SupabaseClient {
  if (cachedPublicClient) {
    return cachedPublicClient;
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY são obrigatórias."
    );
  }

  cachedPublicClient = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  return cachedPublicClient;
}

export const supabasePublic: SupabaseClient = new Proxy({} as SupabaseClient, {
  get(_target, prop, receiver) {
    const client = getSupabasePublic();
    const value = Reflect.get(client, prop, receiver);
    return typeof value === "function" ? value.bind(client) : value;
  },
});

export async function fetchStoreCatalog(): Promise<{
  settings: StoreSettings | null;
  products: Product[];
}> {
  const { data: settings, error: settingsError } = await supabasePublic
    .from("store_settings")
    .select("*")
    .eq("id", 1)
    .maybeSingle<StoreSettings>();

  if (settingsError) {
    throw new Error(settingsError.message || "Erro ao carregar configurações da loja.");
  }

  const { data: products, error: productsError } = await supabasePublic
    .from("products")
    .select("*")
    .order("name", { ascending: true })
    .returns<Product[]>();

  if (productsError) {
    throw new Error(productsError.message || "Erro ao carregar produtos.");
  }

  return {
    settings: settings ?? null,
    products: products ?? [],
  };
}