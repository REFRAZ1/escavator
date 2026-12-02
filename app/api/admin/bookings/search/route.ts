import { currentOwner, allowedOrigin } from "@/lib/admin-http";
import { listBookings, validFilters } from "@/lib/admin-bookings";

export async function POST(req: Request) {
  if (!await currentOwner()) return new Response(null, { status: 401 });
  if (!allowedOrigin(req)) return new Response(null, { status: 403 });
  const data = await req.json().catch(() => null);
  if (!validFilters(data?.filters) || !Number.isSafeInteger(data.page) || data.page < 1)
    return Response.json({ error: "Перевірте фільтри та період надходження." }, { status: 400 });
  return Response.json(listBookings(data.filters, data.page));
}
