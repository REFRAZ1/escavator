import { addresses } from "@/lib/geo";
export async function GET(req: Request) {
  const query = (new URL(req.url).searchParams.get("q") || "")
    .trim()
    .slice(0, 140);
  return Response.json(
    { places: await addresses(query) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
