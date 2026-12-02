import { currentOwner, allowedOrigin } from "@/lib/admin-http";
import { database } from "@/lib/db";
import { pricing, publishRates } from "@/lib/fleet";
import { fleetFailure } from "@/lib/fleet-http";
export async function GET(req: Request) {
  if (!await currentOwner()) return new Response(null,{status:401});
  const version = new URL(req.url).searchParams.get("version");
  if (version===null) return Response.json(pricing());
  if (!/^\d{1,12}$/.test(version)) return new Response(null,{status:400});
  const row = database().prepare("SELECT version,published_at,rates FROM pricing_versions WHERE version=?").get(Number(version));
  return row ? Response.json({version:row.version,published:row.published_at,rates:JSON.parse(String(row.rates))}) : new Response(null,{status:404});
}
export async function POST(req: Request) {
  const owner = await currentOwner();
  if (!owner) return new Response(null,{status:401});
  if (!allowedOrigin(req)) return new Response(null,{status:403});
  const data = await req.json().catch(()=>null);
  if (!data) return new Response(null,{status:400});
  try { return Response.json(publishRates(data.version,data.rates,owner)); } catch (e) { return fleetFailure(e); }
}
