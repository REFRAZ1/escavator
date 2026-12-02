import { allowedOrigin, currentOwner } from "./admin-http";
import { changeUnit, FleetError, type Photo } from "./fleet";
import { imageType } from "./image-type";

export function fleetFailure(error: unknown) {
  if (error instanceof FleetError) return Response.json({error:error.message,field:error.field},{status:error.status});
  throw error;
}
async function fleetForm(req: Request) {
  const limit = 4 * 1024 * 1024 + 65536;
  const reader = req.body?.getReader();
  if (!reader) throw new FleetError("Порожній запит.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const part = await reader.read();
    if (part.done) break;
    size += part.value.length;
    if (size > limit) { await reader.cancel(); throw new FleetError("Фото завелике.",413); }
    chunks.push(part.value);
  }
  try { return await new Response(Buffer.concat(chunks),{headers:req.headers}).formData(); }
  catch { throw new FleetError("Перевірте формат форми."); }
}
export async function fleetWrite(req: Request, id: string | null) {
  const owner = await currentOwner();
  if (!owner) return new Response(null,{status:401});
  if (!allowedOrigin(req)) return new Response(null,{status:403});
  try {
    const form = await fleetForm(req);
    let data;
    try { data = JSON.parse(String(form.get("data"))); } catch { throw new FleetError("Невірні дані форми."); }
    if (!data || typeof data !== "object") throw new FleetError("Порожня картка.");
    const file = form.get("photo");
    let photo: Photo | null = null;
    if (file !== null) {
      if (typeof file==="string" || file.size>4194304) throw new FleetError("Фото має бути до 4 МБ.");
      const bytes=Buffer.from(await file.arrayBuffer()), mime=imageType(bytes);
      if (!mime) throw new FleetError("Потрібне фото JPG, PNG або WebP.");
      photo={bytes,mime};
    }
    const action = req.method==="DELETE" ? "delete" : id ? data.action : "create";
    if (req.method==="PATCH" && action==="delete") throw new FleetError("Невірний метод.",405);
    const key = changeUnit(id,action,data.revision,data.input,photo,owner,data.version,data.upcoming);
    return Response.json({id:key},{status:id ? 200 : 201});
  } catch (e) { return fleetFailure(e); }
}
