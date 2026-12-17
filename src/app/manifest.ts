import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Bunker da Gelada",
    short_name: "Bunker Gelada",
    description: "Bebidas geladas com entrega rápida.",
    start_url: "/",
    display: "standalone",
    background_color: "#1E2A3A",
    theme_color: "#1E2A3A",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
