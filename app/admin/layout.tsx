import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./admin.css";

export const metadata: Metadata = {
  title: "Кабінет власника · ҐРУНТ",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default function AdminLayout({ children }: { children: ReactNode }) {
  return <main className="admin-shell">
    <header className="admin-brand"><a href="/" className="brand">
      <img src="/brand.svg" alt="" width="36" height="36" /><strong>ҐРУНТ<span>.</span></strong>
    </a><span>Кабінет власника</span></header>
    {children}
  </main>;
}
