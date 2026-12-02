import { redirect } from "next/navigation";
import { requireOwner } from "@/lib/admin-http";

export default async function AdminPage() {
  await requireOwner();
  redirect("/admin/bookings");
}
