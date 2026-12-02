import { requireOwner } from "@/lib/admin-http";
import { adminFleet, pricing } from "@/lib/fleet";
import AdminNav from "../AdminNav";
import FleetEditor from "./FleetEditor";
export default async function FleetPage() {
  await requireOwner();
  return <section className="admin-card bookings-card"><AdminNav active="fleet"/><h1>Парк техніки</h1>
    <FleetEditor initial={adminFleet()} initialVersion={pricing().version}/></section>;
}
