import Link from "next/link";
export default function NotFound() {
  return <section className="admin-card"><h1>Заявку не знайдено</h1><Link className="text-link" href="/admin/bookings">Повернутися до заявок</Link></section>;
}
