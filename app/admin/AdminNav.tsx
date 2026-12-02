import Link from "next/link";
export default function AdminNav({active}: {active: string}) {
  return <nav className="owner-nav" aria-label="Розділи кабінету">
    {[["bookings","Заявки"],["fleet","Парк техніки"],["pricing","Тарифи"],["analytics","Аналітика"]].map(([key,label])=>
      <Link key={key} aria-current={active===key ? "page" : undefined} href={"/admin/"+key}>{label}</Link>)}
  </nav>;
}
