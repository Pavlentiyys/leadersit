// Pure admin rules: input contracts for admin commands and the wording of the admin journal.
import { z } from "zod";

export const groupName = z
  .string()
  .trim()
  .min(2, "Название — от 2 до 60 символов")
  .max(60, "Название — от 2 до 60 символов");

export const teacherInput = z.object({
  name: z.string().trim().min(3, "Укажите имя и фамилию").max(80, "Слишком длинное имя"),
  email: z.string().trim().toLowerCase().pipe(z.email("Проверьте почту")),
});

const THRESHOLD_MSG = "Порог — целое число от 0 до 100";
export const thresholdInput = z.number({ error: THRESHOLD_MSG }).int(THRESHOLD_MSG).min(0, THRESHOLD_MSG).max(100, THRESHOLD_MSG);

/** Human-readable line for an `admin.*` audit entry (actor name is rendered separately). */
export function describeAdminAction(action: string, meta: Record<string, unknown>): string {
  const s = (k: string) => String(meta[k] ?? "");
  switch (action) {
    case "admin.group.created":
      return `создал(а) группу «${s("name")}»`;
    case "admin.group.renamed":
      return `переименовал(а) группу «${s("from")}» в «${s("to")}»`;
    case "admin.teacher.created":
      return `создал(а) преподавателя ${s("name")} (${s("email")})${meta.emailSent === false ? " — письмо не ушло" : ""}`;
    case "admin.teacher.invite_resent":
      return `повторно отправил(а) приглашение на ${s("email")}${meta.emailSent === false ? " — письмо не ушло" : ""}`;
    case "admin.teacher.assigned":
      return `закрепил(а) ${s("teacher")} за группой «${s("group")}»`;
    case "admin.teacher.unassigned":
      return `открепил(а) ${s("teacher")} от группы «${s("group")}»`;
    case "admin.modules.published": {
      const rs = Array.isArray(meta.results) ? (meta.results as { slug: string; versionNo: number; changed: boolean }[]) : [];
      const changed = rs.filter((r) => r.changed);
      return changed.length ? `опубликовал(а) модули: ${changed.map((r) => `${r.slug} v${r.versionNo}`).join(", ")}` : "запустил(а) публикацию — изменений нет";
    }
    case "admin.settings.team_threshold":
      return `изменил(а) порог команды: ${s("from")} → ${s("to")}`;
    default:
      return action;
  }
}
