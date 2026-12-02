import { fleetWrite } from "@/lib/fleet-http";
export async function PATCH(req: Request, ctx: RouteContext<"/api/admin/fleet/[id]">) {
  return fleetWrite(req,(await ctx.params).id);
}
export const DELETE = PATCH;
