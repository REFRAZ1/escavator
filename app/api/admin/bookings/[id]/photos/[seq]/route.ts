import { currentOwner } from "@/lib/admin-http";
import { database } from "@/lib/db";

export async function GET(_req: Request, ctx: RouteContext<"/api/admin/bookings/[id]/photos/[seq]">) {
  if (!await currentOwner()) return new Response(null, { status: 401 });
  const { id, seq } = await ctx.params;
  if (!/^\d{1,6}$/.test(seq)) return new Response(null, { status: 404 });
  const row = database().prepare("SELECT mime, bytes FROM photos WHERE booking_id=? AND seq=?").get(id, Number(seq));
  if (!row || !["image/jpeg", "image/png", "image/webp"].includes(String(row.mime))) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(row.bytes as Uint8Array), { headers: {
    "Content-Type": String(row.mime), "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
  } });
}
