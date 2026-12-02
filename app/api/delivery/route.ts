import { verified } from "@/lib/db";
import { routeTo, type Point } from "@/lib/geo";
export async function POST(req: Request) {
  const data = await req.json().catch(() => null);
  const point = verified<Point>("ternopil:place", data?.token);
  if (!point)
    return Response.json(
      { error: "Повторно виберіть адресу зі списку." },
      { status: 400 },
    );
  return Response.json(await routeTo(point));
}
