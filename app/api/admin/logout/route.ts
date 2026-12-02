import { NextRequest, NextResponse } from "next/server";
import { revokeSession, sessionCookie } from "@/lib/admin-auth";
import { allowedOrigin, cookieOptions } from "@/lib/admin-http";

export async function POST(req: NextRequest) {
  if (!allowedOrigin(req)) return new Response(null, { status: 403 });
  revokeSession(req.cookies.get(sessionCookie)?.value);
  const res = new NextResponse(null, { status: 303, headers: { Location: "/admin/login" } });
  res.cookies.set(sessionCookie, "", { ...cookieOptions(req), maxAge: 0 });
  return res;
}
