import { currentOwner } from "@/lib/admin-http";

export async function GET() {
  const login = await currentOwner();
  return login ? Response.json({ login }) : new Response(null, { status: 401 });
}
