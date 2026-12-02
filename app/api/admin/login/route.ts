import { NextResponse } from "next/server";
import { loginOwner, sessionCookie, sessionSeconds } from "@/lib/admin-auth";
import { allowedOrigin, cookieOptions } from "@/lib/admin-http";

export async function POST(req: Request) {
  if (!allowedOrigin(req)) return new Response(null, { status: 403 });
  if (!req.headers.get("content-type")?.startsWith("application/json"))
    return new Response(null, { status: 415 });
  const data = await req.json().catch(() => null);
  if (typeof data?.login !== "string" || typeof data?.password !== "string" ||
      data.login.length > 80 || data.password.length > 256)
    return new Response(null, { status: 400 });
  const result = await loginOwner(data.login, data.password);
  if (result.status !== 200) return new Response(null, { status: result.status });
  const res = NextResponse.json({ ok: true });
  res.cookies.set(sessionCookie, result.token, { ...cookieOptions(req), maxAge: sessionSeconds });
  return res;
}
