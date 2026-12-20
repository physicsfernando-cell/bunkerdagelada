"use client";
import { useEffect, useMemo, useState } from "react";
import { PushOptInButton } from "@/components/store/PushOptInButton";
import { Loader2, ShoppingBag, Snowflake, Sparkles } from "lucide-react";
import { StoreHeader } from "@/components/store/StoreHeader";
import { CategoryTabs } from "@/components/store/CategoryTabs";
import { ProductCard } from "@/components/store/ProductCard";
import { AddressModal } from "@/components/store/AddressModal";
import { CartDrawer } from "@/components/store/CartDrawer";
import { CheckoutModal } from "@/components/checkout/CheckoutModal";
import { fetchStoreCatalog } from "@/lib/supabase/client";
import { formatBRL } from "@/lib/format";
import type { Product, ProductCategory, StoreSettings } from "@/types/database";
import type { CartItem, ValidatedCustomerAddress } from "@/types/store-ui";

export function StorefrontClient() {
  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<ProductCategory | "todas">("todas");
  const [searchQuery, setSearchQuery] = useState("");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [validatedAddress, setValidatedAddress] = useState<ValidatedCustomerAddress | null>(null);
  const [addressModalOpen, setAddressModalOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
    const [pushEndpoint, setPushEndpoint] = useState<string | null>(null);
  const [pushGranted, setPushGranted] = useState<boolean>(false);

  useEffect(() => {
    let cancelled = false;
    const syncPush = async () => {
      if (typeof window === "undefined") return;
      const granted = typeof Notification !== "undefined" && Notification.permission === "granted";
      if (!cancelled) setPushGranted(granted);
      const saved = localStorage.getItem("bunker_push_endpoint");
      if (granted && saved) {
        if (!cancelled) setPushEndpoint(saved);
        return;
      }
      if (granted && "serviceWorker" in navigator) {
        try {
          const reg = await navigator.serviceWorker.ready;
          const sub = await reg.pushManager.getSubscription();
          if (sub?.endpoint) {
            localStorage.setItem("bunker_push_endpoint", sub.endpoint);
            if (!cancelled) setPushEndpoint(sub.endpoint);
            return;
          }
        } catch {
          // ignora falha transit?ria do SW
        }
      }
      if (!cancelled) setPushEndpoint(null);
    };

    syncPush();
    const onSub = (e: Event) => {
      const detailEp = (e as CustomEvent<{ endpoint?: string | null }>).detail?.endpoint;
      if (detailEp) {
        localStorage.setItem("bunker_push_endpoint", detailEp);
        setPushEndpoint(detailEp);
        setPushGranted(true);
      } else {
        syncPush();
      }
    };
    const onVis = () => {
      if (document.visibilityState === "visible") syncPush();
    };

    window.addEventListener("bunker:push-subscribed", onSub);
    window.addEventListener("focus", syncPush);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      cancelled = true;
      window.removeEventListener("bunker:push-subscribed", onSub);
      window.removeEventListener("focus", syncPush);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  const hasPushDiscount = Boolean(pushEndpoint) || pushGranted;

  useEffect(() => {
    if (typeof window === "undefined" || products.length === 0) return;

    const rawParam = new URLSearchParams(window.location.search).get("categoria");
    if (!rawParam) return;

    const normalize = (str: string) =>
      str
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/\s+/g, "-")
        .trim();

    const target = normalize(rawParam);
    if (target === "todas" || target === "todos") {
      setSelectedCategory("todas");
      return;
    }

    const availableCategories = Array.from(new Set(products.map((p) => p.category)));
    const match = availableCategories.find((cat) => normalize(String(cat)) === target);
    if (match) {
      setSelectedCategory(match);
    }
  }, [products]);

  useEffect(() => {
    let active = true;

    async function loadCatalog(initial = false) {
      try {
        const data = await fetchStoreCatalog();
        if (!active) return;
        setSettings(data.settings);
        setProducts(data.products);
        setCatalogError(null);
      } catch (err: unknown) {
        if (!active || !initial) return;
        setCatalogError(err instanceof Error ? err.message : "Erro ao carregar catálogo.");
      } finally {
        if (active && initial) setLoadingCatalog(false);
      }
    }

    loadCatalog(true);

    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        loadCatalog(false);
      }
    }, 15000);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  const productMap = useMemo(() => {
    const map = new Map<string, Product>();
    for (const p of products) map.set(p.id, p);
    return map;
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((product) => {
      const matchesCategory = selectedCategory === "todas" || product.category === selectedCategory;
      const matchesSearch = !q || product.name.toLowerCase().includes(q) || (product.description && product.description.toLowerCase().includes(q)) || (product.volume_label && product.volume_label.toLowerCase().includes(q));
      return matchesCategory && matchesSearch;
    });
  }, [products, selectedCategory, searchQuery]);

  const totalItemsCount = useMemo(() => cart.reduce((acc, item) => acc + item.quantity, 0), [cart]);
  const subtotalCents = useMemo(() => cart.reduce((acc, item) => {
    const prod = productMap.get(item.productId);
    return prod ? acc + prod.price_cents * item.quantity : acc;
  }, 0), [cart, productMap]);

  function handleAddProduct(product: Product) {
    if (!settings?.is_open || product.stock_quantity <= 0) return;
    setCart((prev) => {
      const existing = prev.find((i) => i.productId === product.id);
      if (existing) {
        if (existing.quantity >= product.stock_quantity) return prev;
        return prev.map((i) => i.productId === product.id ? { ...i, quantity: i.quantity + 1 } : i);
      }
      return [...prev, { productId: product.id, quantity: 1 }];
    });
  }

  function handleDecrementProduct(productId: string) {
    setCart((prev) => prev.map((i) => i.productId === productId ? { ...i, quantity: i.quantity - 1 } : i).filter((i) => i.quantity > 0));
  }

  function handleRemoveProduct(productId: string) {
    setCart((prev) => prev.filter((i) => i.productId !== productId));
  }

  function getQty(productId: string): number {
    return cart.find((i) => i.productId === productId)?.quantity ?? 0;
  }

  if (loadingCatalog) {
    return <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-950 text-zinc-200"><Loader2 className="h-7 w-7 animate-spin text-amber-400" /><p className="mt-2.5 text-xs font-semibold text-zinc-400">Carregando bebidas trincando...</p></div>;
  }

  if (catalogError || !settings) {
    return <main className="flex min-h-screen items-center justify-center bg-zinc-950 px-4 text-zinc-100"><div className="max-w-md rounded-2xl border border-red-500/30 bg-zinc-900 p-6 text-center"><h1 className="text-lg font-extrabold text-white">Bunker da Gelada</h1><p className="mt-2 text-xs leading-relaxed text-zinc-400">{catalogError ?? "Não foi possível carregar as configurações."}</p></div>
</main>;
  }

  const deliveryFeeCents = validatedAddress?.coverage.eligible ? validatedAddress.coverage.feeCents ?? 0 : 0;
  const remainingForMinOrderCents = Math.max(0, settings.min_order_cents - subtotalCents);

  return (
    <div className="min-h-screen bg-zinc-950 pb-28 text-zinc-100">
      <StoreHeader storeName={settings.store_name} isOpen={settings.is_open} minOrderCents={settings.min_order_cents} validatedAddress={validatedAddress} totalItemsCount={totalItemsCount} onOpenAddressModal={() => setAddressModalOpen(true)} onOpenCart={() => setCartOpen(true)} />

      <section className="mx-auto max-w-2xl px-4 pt-3">
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-amber-500/25 bg-gradient-to-r from-amber-500/15 via-zinc-900 to-zinc-900 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-5 w-5 shrink-0 text-amber-400" />
            <div>
              {hasPushDiscount ? (<p className="text-xs font-extrabold text-white">Direto no app: de 10% a 13% mais barato que no iFood</p>) : (<p className="text-xs font-extrabold text-amber-300">Ative as notificações para liberar até 13% off vs. iFood</p>)}
              <p className="text-[11px] text-zinc-300">Pedido mínimo de <strong className="text-amber-400">{formatBRL(settings.min_order_cents)}</strong> • Entrega rápida na região do Niterói</p>
            </div>
          </div>
          <Snowflake className="h-5 w-5 shrink-0 text-amber-400/70" />
        </div>
      </section>

      <CategoryTabs selectedCategory={selectedCategory} searchQuery={searchQuery} onSelectCategory={setSelectedCategory} onSearchChange={setSearchQuery} />

      <main className="mx-auto max-w-2xl px-4 pt-4">
      <div className="mx-auto max-w-6xl px-4 pt-3"><PushOptInButton /></div>

        {!settings.is_open && (
          <div className="mb-4 rounded-2xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-xs text-red-200">
            <p className="font-extrabold text-red-300">Loja fechada no momento</p>
            <p className="mt-0.5 text-[11px] text-red-200/80">Novos pedidos estão pausados. Você pode navegar pelo catálogo e voltar assim que reabrirmos.</p>
          </div>
        )}
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-zinc-400">{filteredProducts.length} {filteredProducts.length === 1 ? "produto disponível" : "produtos disponíveis"}</h2>
          {!settings.is_open && <span className="text-xs font-bold text-red-400">Loja temporariamente fechada</span>}
        </div>
        {filteredProducts.length === 0 ? (
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-8 text-center"><p className="text-sm font-bold text-zinc-200">Nenhum produto encontrado</p></div>
        ) : (
          <div className="space-y-3">
            {filteredProducts.map((product) => <ProductCard hasPushDiscount={hasPushDiscount} key={product.id} product={product} quantityInCart={getQty(product.id)} disabledStore={!settings.is_open} onAdd={handleAddProduct} onDecrement={handleDecrementProduct} />)}
          </div>
        )}
</main>

      {totalItemsCount > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-amber-500/30 bg-zinc-950/95 px-4 py-3 backdrop-blur-lg">
          <div className="mx-auto flex max-w-2xl items-center justify-between gap-3">
            <div>
              <p className="text-xs text-zinc-400">{totalItemsCount} {totalItemsCount === 1 ? "item" : "itens"} • Subtotal <strong className="text-white">{formatBRL(subtotalCents)}</strong></p>
              <p className="text-[11px] font-semibold text-amber-400">{remainingForMinOrderCents > 0 ? `Faltam ${formatBRL(remainingForMinOrderCents)} para o pedido mínimo` : validatedAddress?.coverage.eligible ? `Total com frete: ${formatBRL(subtotalCents + deliveryFeeCents)}` : "Pedido mínimo atingido • Calcule o frete"}</p>
            </div>
            <button type="button" onClick={() => setCartOpen(true)} className="flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-black text-zinc-950 transition hover:bg-amber-400 active:scale-95"><ShoppingBag className="h-4 w-4" />Ver Sacola</button>
          </div>
        </div>
      )}

      <AddressModal isOpen={addressModalOpen} initialAddress={validatedAddress} onClose={() => setAddressModalOpen(false)} onConfirmAddress={(addr) => setValidatedAddress(addr)} />
      <CartDrawer hasPushDiscount={hasPushDiscount} isOpen={cartOpen} settings={settings} products={products} productMap={productMap} cart={cart} validatedAddress={validatedAddress} onClose={() => setCartOpen(false)} onAddProduct={handleAddProduct} onDecrementProduct={handleDecrementProduct} onRemoveProduct={handleRemoveProduct} onOpenAddressModal={() => setAddressModalOpen(true)} onOpenCheckout={() => setCheckoutOpen(true)} />
      <CheckoutModal hasPushDiscount={hasPushDiscount} isOpen={checkoutOpen} settings={settings} productMap={productMap} cart={cart} validatedAddress={validatedAddress} onClose={() => setCheckoutOpen(false)} onClearCart={() => setCart([])} />
    </div>
  );
}





