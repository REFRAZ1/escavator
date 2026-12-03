import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource/inter/cyrillic-400.css";
import "@fontsource/inter/cyrillic-600.css";
import "@fontsource/inter/cyrillic-700.css";
import "@fontsource/inter/cyrillic-800.css";
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/inter/latin-700.css";
import "@fontsource/inter/latin-800.css";
import "./globals.css";
export const metadata: Metadata = {
  title: "ҐРУНТ — оренда екскаватора з оператором",
  description:
    "Земляні роботи у Тернополі та області. Підберіть техніку, розрахуйте подачу й оформіть заявку онлайн.",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: { url: "/excavator-icon.png", type: "image/png", sizes: "96x96" },
    apple: "/icon-192.png",
  },
  appleWebApp: { capable: true, title: "ҐРУНТ" },
};
export const viewport: Viewport = {
  themeColor: "#1c201e",
  width: "device-width",
  initialScale: 1,
};
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="uk">
      <body>{children}</body>
    </html>
  );
}
