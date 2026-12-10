import { headers } from "next/headers";
import { parsePeriod } from "@/domain/analytics";
import { auth, type Role } from "@/server/auth";
import { reportName, reportPdf, reportXlsx } from "@/server/report-files";
import { groupReport } from "@/server/services/analytics";
import { audit, TeamError } from "@/server/services/teams";

/** FR-11: the analytics page's current view as a file — ?format=xlsx|pdf plus the page's own filters. */
export async function GET(req: Request, ctx: RouteContext<"/teacher/groups/[groupId]/report">) {
  const { groupId } = await ctx.params;
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return new Response("Нужно войти", { status: 401 });
  const role = session.user.role as Role;
  if (role !== "teacher" && role !== "admin") return new Response("Нет доступа", { status: 403 });

  const q = new URL(req.url).searchParams;
  const format = q.get("format");
  if (format !== "xlsx" && format !== "pdf") return new Response("Формат: xlsx или pdf", { status: 400 });
  const period = parsePeriod({ days: q.get("days") ?? undefined, from: q.get("from") ?? undefined, to: q.get("to") ?? undefined });
  try {
    const report = await groupReport({ id: session.user.id, role }, groupId, q.get("team") || null, period);
    const file = format === "xlsx" ? await reportXlsx(report) : await reportPdf(report);
    await audit(session.user.id, "report.exported", "group", groupId, groupId, { format, period: period.label, team: report.team?.name ?? null });
    return new Response(new Uint8Array(file), {
      headers: {
        "content-type": format === "xlsx" ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : "application/pdf",
        "content-disposition": `attachment; filename="${reportName(report, format)}"`,
        "cache-control": "no-store",
      },
    });
  } catch (e) {
    if (e instanceof TeamError) return new Response(e.message, { status: e.code === "FORBIDDEN" ? 403 : 404 });
    throw e;
  }
}
