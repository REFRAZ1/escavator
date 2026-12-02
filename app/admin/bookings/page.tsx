import { requireOwner } from "@/lib/admin-http";
import { emptyFilters, listBookings } from "@/lib/admin-bookings";
import AdminNav from "../AdminNav";
import BookingSearch from "./BookingSearch";

export default async function BookingsPage() {
  const owner = await requireOwner();
  return <section className="admin-card bookings-card">
    <AdminNav active="bookings" /><div className="admin-title"><div><span>{owner}</span><h1>Заявки</h1></div>
      <form action="/api/admin/logout" method="post"><button className="admin-exit">Вийти</button></form>
    </div>
    <BookingSearch initial={listBookings(emptyFilters)} defaults={emptyFilters} />
  </section>;
}
