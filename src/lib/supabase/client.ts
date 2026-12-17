import { createClient } from "@supabase/supabase-js";
import type { Product, StoreSettings } from "@/types/database";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    "Variáveis NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY são obrigatórias."
  );
}

export const supabasePublic = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
});

export async function fetchStoreCatalog(): Promise<{
  settings: StoreSettings;
  products: Product[];
}> {
  const [settingsRes, productsRes] = await Promise.all([
    supabasePublic
      .from("store_settings")
      .select("*")
      .eq("id", 1)
      .single<StoreSettings>(),
    supabasePublic
      .from("products")
      .select("*")
      .eq("is_active", true)
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true })
      .returns<Product[]>(),
  ]);

  if (settingsRes.error || !settingsRes.data) {
    throw new Error(
      `Erro ao carregar configurações da loja: ${settingsRes.error?.message ?? "sem dados"}`
    );
  }

  if (productsRes.error) {
    throw new Error(
      `Erro ao carregar catálogo de produtos: ${productsRes.error.message}`
    );
  }

  return {
    settings: settingsRes.data,
    products: productsRes.data ?? [],
  };
}