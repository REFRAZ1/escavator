import { currentOwner } from "@/lib/admin-http";
import { analyticsReport, reportPeriod } from "@/lib/analytics-report";
export async function GET(req:Request) {
  if(!await currentOwner()) return new Response(null,{status:401});
  const period=reportPeriod(new URL(req.url).searchParams);
  if(!period)return Response.json({error:"Перевірте період і режим заявок."},{status:400});
  return Response.json(analyticsReport(period),{headers:{"Cache-Control":"private, no-store"}});
}
