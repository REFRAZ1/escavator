import { currentOwner } from "@/lib/admin-http";
import { adminFleet, pricing } from "@/lib/fleet";
import { fleetWrite } from "@/lib/fleet-http";
export async function GET() {
  if (!await currentOwner()) return new Response(null,{status:401});
  return Response.json({units:adminFleet(),version:pricing().version});
}
export function POST(req: Request) { return fleetWrite(req,null); }
