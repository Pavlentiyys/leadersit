import { describe, expect, it } from "vitest";
import { describeAdminAction, groupName, teacherInput, thresholdInput } from "./admin";

describe("admin input contracts", () => {
  it("team threshold: integers 0..100 only", () => {
    for (const ok of [0, 1, 50, 100]) expect(thresholdInput.safeParse(ok).success).toBe(true);
    for (const bad of [-1, 101, 50.5, Number.NaN, Infinity, "50", null, undefined]) {
      const r = thresholdInput.safeParse(bad);
      expect(r.success, String(bad)).toBe(false);
      expect(r.error?.issues[0]?.message).toBe("Порог — целое число от 0 до 100");
    }
  });

  it("teacher: trims the name, normalises the email, rejects junk", () => {
    expect(teacherInput.parse({ name: "  Ольга Новикова ", email: " Olga@Uni.RU " })).toEqual({ name: "Ольга Новикова", email: "olga@uni.ru" });
    expect(teacherInput.safeParse({ name: "Ол", email: "olga@uni.ru" }).success).toBe(false);
    expect(teacherInput.safeParse({ name: "Ольга Новикова", email: "olga" }).error?.issues[0]?.message).toBe("Проверьте почту");
  });

  it("group name: 2..60 characters after trimming", () => {
    expect(groupName.parse("  ИТ-21  ")).toBe("ИТ-21");
    expect(groupName.safeParse(" x ").success).toBe(false);
    expect(groupName.safeParse("я".repeat(61)).success).toBe(false);
  });
});

describe("admin journal wording", () => {
  it("describes each admin action and falls back to the raw code", () => {
    expect(describeAdminAction("admin.settings.team_threshold", { from: 50, to: 60 })).toBe("изменил(а) порог команды: 50 → 60");
    expect(describeAdminAction("admin.group.renamed", { from: "А", to: "Б" })).toBe("переименовал(а) группу «А» в «Б»");
    expect(describeAdminAction("admin.teacher.created", { name: "Ольга", email: "o@u.ru", emailSent: false })).toContain("письмо не ушло");
    expect(
      describeAdminAction("admin.modules.published", {
        results: [
          { slug: "styles", versionNo: 2, changed: true },
          { slug: "one-on-one", versionNo: 1, changed: false },
        ],
      }),
    ).toBe("опубликовал(а) модули: styles v2");
    expect(describeAdminAction("admin.modules.published", { results: [{ slug: "styles", versionNo: 1, changed: false }] })).toBe("запустил(а) публикацию — изменений нет");
    expect(describeAdminAction("admin.unknown", {})).toBe("admin.unknown");
  });
});
