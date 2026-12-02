import { requireOwner } from "@/lib/admin-http";
import { adminFleet, pricing } from "@/lib/fleet";
import AdminNav from "../AdminNav";
import PricingEditor from "./PricingEditor";
export default async function PricingPage() {
  await requireOwner();
  const names=Object.fromEntries(adminFleet().map(u=>[u.id,u.name+" · "+u.code]));
  return <section className="admin-card bookings-card"><AdminNav active="pricing"/><h1>Тарифи</h1>
    <PricingEditor initial={pricing()} names={names}/></section>;
}
