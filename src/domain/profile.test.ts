import { describe, expect, it } from "vitest";
import { ABOUT_MAX, changedFields, MAX_SKILLS, normalizeSkills, profileInput, SKILL_MAX } from "./profile";

const base = { firstName: "Анна", lastName: "Петрова", skills: [] as string[], about: "" };
const errorOf = (v: unknown) => {
  const r = profileInput.safeParse(v);
  return r.success ? null : r.error.issues[0]?.message;
};

describe("profile input (FR-02)", () => {
  it("cleans names and accepts hyphens, apostrophes and other scripts", () => {
    expect(profileInput.parse({ ...base, firstName: "  Анна-Мария ", lastName: "д'Артаньян" })).toMatchObject({ firstName: "Анна-Мария", lastName: "д'Артаньян" });
    expect(profileInput.parse({ ...base, firstName: "Zoë", lastName: "O’Neil" }).firstName).toBe("Zoë");
    expect(profileInput.parse({ ...base, firstName: "Анна   Мария" }).firstName).toBe("Анна Мария");
  });

  it("rejects empty names, digits and markup with a readable reason", () => {
    expect(errorOf({ ...base, firstName: "   " })).toBe("Нужно имя");
    expect(errorOf({ ...base, lastName: "" })).toBe("Нужна фамилия");
    expect(errorOf({ ...base, firstName: "Анна1" })).toMatch(/Только буквы/);
    expect(errorOf({ ...base, firstName: "<b>Анна</b>" })).toMatch(/Только буквы/);
    expect(errorOf({ ...base, firstName: "-Анна" })).toMatch(/Только буквы/);
    expect(errorOf({ ...base, firstName: "А".repeat(61) })).toMatch(/60/);
  });

  it("normalises skills: trims, collapses spaces, dedupes case-insensitively, keeps order", () => {
    expect(normalizeSkills([" React ", "react", "", "  ", "Дизайн  интерфейсов", "ДИЗАЙН интерфейсов", "SQL"])).toEqual(["React", "Дизайн интерфейсов", "SQL"]);
    expect(profileInput.parse({ ...base, skills: ["SQL", " sql", "Figma"] }).skills).toEqual(["SQL", "Figma"]);
  });

  it("limits skill count and length after normalisation", () => {
    const eight = Array.from({ length: MAX_SKILLS }, (_, i) => `Навык ${i}`);
    expect(profileInput.parse({ ...base, skills: [...eight, "навык 0", " "] }).skills).toHaveLength(MAX_SKILLS);
    expect(errorOf({ ...base, skills: [...eight, "Ещё один"] })).toMatch(/Не больше 8/);
    expect(errorOf({ ...base, skills: ["я".repeat(SKILL_MAX + 1)] })).toMatch(/32/);
    expect(profileInput.parse({ ...base, skills: ["я".repeat(SKILL_MAX)] }).skills).toHaveLength(1);
  });

  it("about: line endings and blank runs are tidied, the limit counts the cleaned text", () => {
    expect(profileInput.parse({ ...base, about: "  Привет\r\n\r\n\r\n\r\nЛюблю SQL   \n " }).about).toBe("Привет\n\nЛюблю SQL");
    expect(profileInput.parse({ ...base, about: `${"а".repeat(ABOUT_MAX)}   ` }).about).toHaveLength(ABOUT_MAX);
    expect(errorOf({ ...base, about: "а".repeat(ABOUT_MAX + 1) })).toMatch(/280/);
  });

  it("rejects wrong shapes", () => {
    expect(profileInput.safeParse({ ...base, skills: "SQL" }).success).toBe(false);
    expect(profileInput.safeParse({ ...base, about: null }).success).toBe(false);
    expect(profileInput.safeParse({ firstName: "Анна" }).success).toBe(false);
  });

  it("reports only the fields that changed", () => {
    const a = profileInput.parse({ ...base, skills: ["SQL"] });
    expect(changedFields(a, a)).toEqual([]);
    expect(changedFields(a, { ...a, skills: ["SQL", "Figma"], about: "Привет" })).toEqual(["skills", "about"]);
    expect(changedFields(a, { ...a, firstName: "Аня" })).toEqual(["firstName"]);
  });
});
