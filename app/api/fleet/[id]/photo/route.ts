import { database } from "@/lib/db";
import { currentOwner } from "@/lib/admin-http";
export async function GET(_req: Request, ctx: RouteContext<"/api/fleet/[id]/photo">) {
  const {id} = await ctx.params;
  const owner = await currentOwner();
  const row = database().prepare("SELECT photo,mime FROM fleet_units WHERE id=? AND photo IS NOT NULL AND (state='published' OR ?=1)").get(id,owner ? 1 : 0);
  if (!row) return new Response(null,{status:404});
  return new Response(new Uint8Array(row.photo as Uint8Array), {headers:{
    "Content-Type":String(row.mime),"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
}
