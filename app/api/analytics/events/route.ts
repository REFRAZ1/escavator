import { allowedOrigin } from "@/lib/admin-http";
import { collectPacket,isPacket } from "@/lib/analytics-store";
export async function POST(req: Request) {
  if (!allowedOrigin(req)) return new Response(null,{status:403});
  if (!req.headers.get("content-type")?.startsWith("application/json")) return new Response(null,{status:415});
  const reader=req.body?.getReader();
  if(!reader) return new Response(null,{status:400});
  const parts:Uint8Array[]=[];
  let size=0;
  while(true) {
    const chunk=await reader.read();
    if(chunk.done) break;
    size+=chunk.value.length;
    if(size>3072) { await reader.cancel(); return new Response(null,{status:413}); }
    parts.push(chunk.value);
  }
  let packet;
  try {packet=JSON.parse(Buffer.concat(parts).toString("utf8"));} catch {return new Response(null,{status:400});}
  if(!isPacket(packet)) return new Response(null,{status:400});
  return new Response(null,{status:collectPacket(packet,new URL(req.headers.get("origin")!).hostname)});
}
