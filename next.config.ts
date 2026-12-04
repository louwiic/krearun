import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Clicker Studio assets are already compressed as WebP files.
  images: { unoptimized: true },
  outputFileTracingIncludes: {
    "/api/admin/doc/cartes-remerciement": ["./public/fonts/DejaVuSansCondensed-Bold.ttf", "./public/brand/krearun-wordmark.webp", "./public/brand/krearun-nozzle.webp"],
    "/api/admin/doc/*": ["./assets/admin-docs/**"],
    "/api/porte-boisson/demandes/*/export": ["./assets/holder-manufacturing/**", "./scripts/holder-export-worker.mjs", "./lib/holder-manufacturing*.mjs", "./lib/holder-text.mjs", "./public/fonts/DejaVuSansCondensed-Bold.ttf", "./node_modules/manifold-3d/**"],
    "/api/admin/keychains": ["./public/fonts/Chewy-Regular.ttf", "./public/fonts/LilitaOne-Regular.ttf", "./public/fonts/Pacifico-Regular.ttf"],
    "/api/admin/keychains/**": ["./public/fonts/Chewy-Regular.ttf", "./public/fonts/LilitaOne-Regular.ttf", "./public/fonts/Pacifico-Regular.ttf"],
    "/api/checkout": ["./public/fonts/Chewy-Regular.ttf", "./public/fonts/LilitaOne-Regular.ttf", "./public/fonts/Pacifico-Regular.ttf"],
    "/api/stripe/webhook": ["./public/fonts/Chewy-Regular.ttf", "./public/fonts/LilitaOne-Regular.ttf", "./public/fonts/Pacifico-Regular.ttf"],
    "/api/custom-letter/*": ["./public/fonts/LibreBaskerville.ttf", "./public/fonts/Lobster-Regular.ttf"],
  },
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
};

export default nextConfig;
