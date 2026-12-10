import { headers } from "next/headers";
import { z } from "zod";
import { auth, type Role } from "@/server/auth";
import { openFile } from "@/server/services/files";
import { TeamError } from "@/server/services/teams";

/** FR-09 download: the team's members and its teacher only. Always saved, never opened on our origin. */
export async function GET(_req: Request, ctx: RouteContext<"/api/files/[id]">) {
  const id = z.uuid().safeParse((await ctx.params).id);
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return new Response("Нужно войти", { status: 401 });
  if (!id.success) return new Response("Файл не найден", { status: 404 });
  try {
    const f = await openFile({ id: session.user.id, role: session.user.role as Role }, id.data);
    return new Response(new Uint8Array(f.data), {
      headers: {
        "content-type": f.mime,
        "content-disposition": `attachment; filename="file${f.name.slice(f.name.lastIndexOf("."))}"; filename*=UTF-8''${encodeURIComponent(f.name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)}`,
        "x-content-type-options": "nosniff",
        "content-security-policy": "sandbox; default-src 'none'",
        "cache-control": "private, no-store",
      },
    });
  } catch (e) {
    // another team's file looks exactly like a missing one
    if (e instanceof TeamError) return new Response("Файл не найден", { status: 404 });
    throw e;
  }
}
