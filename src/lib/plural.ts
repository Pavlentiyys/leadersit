/** Russian plural form: plural(3, "студент", "студента", "студентов") → "студента". */
export function plural(n: number, one: string, few: string, many: string) {
  const a = Math.abs(Math.trunc(n));
  const m10 = a % 10;
  const m100 = a % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}
