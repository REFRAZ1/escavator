import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { sessionCookie, sessionOwner } from "./admin-auth";

export async function currentOwner() {
  return sessionOwner((await cookies()).get(sessionCookie)?.value);
}

export async function requireOwner() {
  const owner = await currentOwner();
  if (!owner) redirect("/admin/login");
  return owner;
}

export function allowedOrigin(req: Request) {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  try {
    const url = new URL(origin);
    return ["https:", "http:"].includes(url.protocol) && url.host === req.headers.get("host");
  } catch { return false; }
}

export function cookieOptions(req: Request) {
  const origin = new URL(req.headers.get("origin")!);
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname);
  return { httpOnly: true, secure: origin.protocol === "https:" || !loopback,
    sameSite: "lax" as const, path: "/" };
}
