import { after } from "next/server";
import { currentOwner, allowedOrigin } from "@/lib/admin-http";
import { decideBooking } from "@/lib/booking-decisions";
import { syncDecision } from "@/lib/telegram";

export async function POST(req: Request, ctx: RouteContext<"/api/admin/bookings/[id]/decision">) {
  const owner = await currentOwner();
  if (!owner) return new Response(null, { status: 401 });
  if (!allowedOrigin(req)) return new Response(null, { status: 403 });
  const decision = (await req.json().catch(() => null))?.status;
  if (decision !== "ok" && decision !== "busy") return new Response(null, { status: 400 });
  const { id } = await ctx.params;
  const result = decideBooking(id, decision, "web", owner);
  if (!result) return new Response(null, { status: 404 });
  after(() => syncDecision(id));
  return Response.json(result, { status: result.conflict ? 409 : 200 });
}
