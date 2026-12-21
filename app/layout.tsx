import type { Metadata } from "next";
import { siteOrigin } from "@/lib/seo";
import localFont from "next/font/local";
import { CartProvider } from "@/components/cart/CartContext";
import "./globals.css";

const bricolage = localFont({ src: "./fonts/BricolageGrotesque.ttf", weight: "700 800", variable: "--font-bricolage" });
const manrope = localFont({ src: "./fonts/Manrope.ttf", weight: "200 800", variable: "--font-manrope" });
const archivo = localFont({ src: "./fonts/Archivo.ttf", weight: "100 900", variable: "--font-archivo" });
const spaceMono = localFont({
  src: [
    { path: "./fonts/SpaceMono-Regular.ttf", weight: "400" },
    { path: "./fonts/SpaceMono-Bold.ttf", weight: "700" },
  ],
  variable: "--font-space-mono",
});

const siteUrl = siteOrigin();

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Objets personnalisés à La Réunion · Kréarun",
    template: "%s · Kréarun",
  },
  description:
    "Découvrez nos produits personnalisés : vos idées, vos couleurs et vos prénoms prennent forme dans notre atelier à La Réunion.",
  openGraph: {
    type: "website",
    siteName: "Kréarun",
    locale: "fr_FR",
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "Krearun Studio" }],
  },
  twitter: {
    card: "summary_large_image",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="fr"
      data-scroll-behavior="smooth"
      className={`${bricolage.variable} ${manrope.variable} ${archivo.variable} ${spaceMono.variable} h-full antialiased`}
    >
      <body className="grain min-h-full flex flex-col">
        <CartProvider>{children}</CartProvider>

      </body>
    </html>
  );
}
