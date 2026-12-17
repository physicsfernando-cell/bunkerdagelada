"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

export function RegisterSW() {
  const pathname = usePathname();

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!("serviceWorker" in navigator)) return;
    if (pathname?.startsWith("/admin")) return;

    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, [pathname]);

  return null;
}
