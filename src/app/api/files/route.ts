import { headers } from "next/headers";
import { z } from "zod";
import { MAX_FILE_BYTES } from "@/domain/files";
import { auth, type Role } from "@/server/auth";
import { attachToTask, postMessageWithFile } from "@/server/services/files";
import { TeamError } from "@/server/services/teams";

const STATUS: Record<TeamError["code"], number> = { FORBIDDEN: 403, NOT_FOUND: 404, CONFLICT: 409, RULES: 400, LOCKED: 423 };
const fail = (error: string, status: number) => Response.json({ ok: false, error }, { status });

/** FR-09 upload: a form with `file` and either `taskId`, or `teamId` (a chat message, with optional `body`). */
export async function POST(req: Request) {
  const h = await headers();
  // a route handler has no built-in cross-site check (server actions do), so compare the origin ourselves
  const origin = h.get("origin");
  if (!origin || URL.parse(origin)?.host !== (h.get("x-forwarded-host") ?? h.get("host"))) return fail("Запрос с другого сайта", 403);
  const session = await auth.api.getSession({ headers: h });
  if (!session) return fail("Сессия истекла — войди заново", 401);
  // refuse a huge body before reading it; the exact limit is checked on the file itself
  if (Number(h.get("content-length") ?? 0) > MAX_FILE_BYTES + 64 * 1024) return fail("Файл больше 4 МБ", 413);

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!form || !(file instanceof File)) return fail("Выбери файл", 400);
  const actor = { id: session.user.id, role: session.user.role as Role };
  const taskId = z.uuid().safeParse(form.get("taskId"));
  const teamId = z.uuid().safeParse(form.get("teamId"));
  try {
    const upload = { name: file.name, data: Buffer.from(await file.arrayBuffer()) };
    if (taskId.success) await attachToTask(actor, taskId.data, upload);
    else if (teamId.success) await postMessageWithFile(actor, teamId.data, String(form.get("body") ?? ""), upload);
    else return fail("Не указано, куда прикрепить файл", 400);
    return Response.json({ ok: true });
  } catch (e) {
    if (e instanceof TeamError) return fail(e.message, STATUS[e.code]);
    throw e;
  }
}
