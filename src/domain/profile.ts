import { z } from "zod";

/**
 * FR-02 / TC-01: what a student may change in their own profile, and how it is normalised.
 * Pure — shared by the server action, the service and the form (live counters, suggestions).
 * The DB checks in `student_profiles` mirror MAX_SKILLS and ABOUT_MAX.
 */

export const MAX_SKILLS = 8;
export const SKILL_MAX = 32;
export const ABOUT_MAX = 280;
export const NAME_MAX = 60;

/** Offered as one-tap chips; any other skill can be typed. */
export const SKILL_SUGGESTIONS = [
  "Frontend",
  "Backend",
  "Дизайн",
  "Аналитика",
  "Тестирование",
  "DevOps",
  "Python",
  "JavaScript",
  "SQL",
  "Figma",
  "Презентации",
  "Тайм-менеджмент",
] as const;

/** Trim, collapse inner whitespace. */
export const cleanText = (s: string) => s.replace(/\s+/g, " ").trim();

/**
 * Skills: cleaned, empty ones dropped, duplicates removed case-insensitively (the first spelling
 * wins), order kept. Limits are checked after normalisation so "React", " react " count once.
 */
export function normalizeSkills(raw: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const r of raw) {
    const s = cleanText(r);
    const key = s.toLocaleLowerCase("ru-RU");
    if (!s || seen.has(key)) continue;
    seen.add(key);
    out.push(s);
  }
  return out;
}

// letters of any script, spaces, hyphens and apostrophes: «Анна-Мария», «д'Артаньян»
const NAME_RE = /^[\p{L}][\p{L}\p{M} '’-]*$/u;

const name = (missing: string) =>
  z
    .string()
    .transform(cleanText)
    .pipe(
      z
        .string()
        .min(1, { error: missing })
        .max(NAME_MAX, { error: `Не длиннее ${NAME_MAX} символов` })
        .regex(NAME_RE, { error: "Только буквы, пробел, дефис или апостроф" }),
    );

export const profileInput = z.object({
  firstName: name("Нужно имя"),
  lastName: name("Нужна фамилия"),
  skills: z
    .array(z.string().max(200))
    .max(50)
    .transform(normalizeSkills)
    .pipe(
      z
        .array(z.string().max(SKILL_MAX, { error: `Навык — не длиннее ${SKILL_MAX} символов` }))
        .max(MAX_SKILLS, { error: `Не больше ${MAX_SKILLS} навыков` }),
    ),
  about: z
    .string()
    .transform((s) => s.replace(/\r\n?/g, "\n").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim())
    .pipe(z.string().max(ABOUT_MAX, { error: `«О себе» — не длиннее ${ABOUT_MAX} символов` })),
});

export type ProfileInput = z.infer<typeof profileInput>;

/** Which fields actually changed — for the audit log (values themselves are not logged). */
export function changedFields(before: ProfileInput, after: ProfileInput): (keyof ProfileInput)[] {
  const out: (keyof ProfileInput)[] = [];
  if (before.firstName !== after.firstName) out.push("firstName");
  if (before.lastName !== after.lastName) out.push("lastName");
  if (before.skills.join("\u0000") !== after.skills.join("\u0000")) out.push("skills");
  if (before.about !== after.about) out.push("about");
  return out;
}
