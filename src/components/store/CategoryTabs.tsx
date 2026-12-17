"use client";

import { Search, X } from "lucide-react";
import { CATEGORY_LABELS, CATEGORY_ORDER } from "@/lib/format";
import type { ProductCategory } from "@/types/database";

interface CategoryTabsProps {
  selectedCategory: ProductCategory | "todas";
  searchQuery: string;
  onSelectCategory: (category: ProductCategory | "todas") => void;
  onSearchChange: (query: string) => void;
}

export function CategoryTabs({
  selectedCategory,
  searchQuery,
  onSelectCategory,
  onSearchChange,
}: CategoryTabsProps) {
  return (
    <div className="border-b border-zinc-800/80 bg-zinc-950/95 py-3">
      <div className="mx-auto max-w-2xl px-4">
        <div className="relative mb-3">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Buscar cerveja, whisky, combo, gelo..."
            className="w-full rounded-xl border border-zinc-800 bg-zinc-900 py-2.5 pr-9 pl-9 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500 focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              aria-label="Limpar busca"
              className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1 text-zinc-400 hover:text-zinc-200"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <nav
          aria-label="Categorias de bebidas"
          className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5"
        >
          <button
            type="button"
            onClick={() => onSelectCategory("todas")}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
              selectedCategory === "todas"
                ? "bg-amber-500 text-zinc-950 shadow-amberGlow"
                : "border border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700"
            }`}
          >
            Todas
          </button>

          {CATEGORY_ORDER.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => onSelectCategory(cat)}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                  active
                    ? "bg-amber-500 text-zinc-950 shadow-amberGlow"
                    : "border border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700"
                }`}
              >
                {CATEGORY_LABELS[cat]}
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
