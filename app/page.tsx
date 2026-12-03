import type { Metadata } from "next";
import Home from "@/components/Home";
import { catalog } from "@/lib/fleet";
export const dynamic = "force-dynamic";

export function generateMetadata(): Metadata {
  const domain = process.env.RAILWAY_PUBLIC_DOMAIN;
  const origin = process.env.SITE_URL || (domain ? `https://${domain}` : `http://localhost:${process.env.PORT || 3000}`);
  const image = {
    url: new URL("/images/excavator-preview.jpg", origin).href,
    width: 1200,
    height: 675,
    alt: "Гусеничний екскаватор із ковшем на ділянці",
  };

  return {
    openGraph: { type: "website", siteName: "ҐРУНТ", locale: "uk_UA", images: [image] },
    twitter: { card: "summary_large_image", images: [image] },
    robots: { "max-image-preview": "large" },
  };
}

export default function Page() { return <Home catalog={catalog()} />; }
