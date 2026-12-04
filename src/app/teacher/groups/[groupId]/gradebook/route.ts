import { headers } from "next/headers";
import { auth, type Role } from "@/server/auth";
import { gradebookCsv } from "@/server/services/teacher";
import { audit, TeamError } from "@/server/services/teams";

export async function GET(_req: Request, ctx: RouteContext<"/teacher/groups/[groupId]/gradebook">) {
  const { groupId } = await ctx.params;
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return new Response("Нужно войти", { status: 401 });
  const role = session.user.role as Role;
  if (role !== "teacher" && role !== "admin") return new Response("Нет доступа", { status: 403 });
  try {
    const csv = await gradebookCsv({ id: session.user.id, role }, groupId);
    await audit(session.user.id, "gradebook.exported", "group", groupId, groupId);
    const date = new Date().toISOString().slice(0, 10);
    return new Response(csv, {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="gradebook-${date}.csv"`,
        "cache-control": "no-store",
      },
    });
  } catch (e) {
    if (e instanceof TeamError) return new Response(e.message, { status: e.code === "FORBIDDEN" ? 403 : 404 });
    throw e;
  }
}
