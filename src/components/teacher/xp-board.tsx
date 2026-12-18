import { CatBadge } from "@/components/cat-badge";
import type { TeacherLeaderRow } from "@/server/services/leaderboard";

const num = new Intl.NumberFormat("ru-RU");

/** The group's XP leaderboard as the teacher sees it: same order as the students', plus real names. */
export function XpBoard({ groupName, rows }: { groupName: string; rows: TeacherLeaderRow[] }) {
  return (
    <section aria-label={`Рейтинг по опыту: ${groupName}`}>
      <h3 className="font-display text-2xl font-bold text-ink-pool">Рейтинг по опыту (XP)</h3>
      <p className="mt-1 max-w-3xl text-sm text-ink-soft">
        Так же, как видят студенты: больше XP — выше, при равенстве выше тот, кто набрал раньше. Студенты видят только ники и котов; имена видны только вам. XP — игровой опыт, он не входит в учебный рейтинг.
      </p>
      {rows.length === 0 ? (
        <p className="mt-3 text-ink-soft">В группе пока нет студентов.</p>
      ) : (
        <div className="relative mt-3 overflow-x-auto rounded-[var(--radius-sheet)] bg-paper shadow-sheet">
          <table className="w-full text-left text-[0.95rem]">
            <caption className="sr-only">Рейтинг по опыту, группа {groupName}</caption>
            <thead className="border-b border-ink-pool/10 text-sm text-ink-soft">
              <tr>
                <th className="w-14 px-4 py-3 text-center font-semibold">Место</th>
                <th className="px-4 py-3 font-semibold">Студент</th>
                <th className="px-4 py-3 font-semibold">Ник</th>
                <th className="px-4 py-3 text-right font-semibold">Уровень</th>
                <th className="px-4 py-3 text-right font-semibold">XP</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.studentId} className="border-b border-ink-pool/6 last:border-0">
                  <td className={`px-4 py-2 text-center font-display text-xl font-bold tnum ${r.xp > 0 ? "text-coral" : "text-ink-soft"}`}>{r.rank}</td>
                  <td className="px-4 py-2 text-ink">
                    <span className="flex items-center gap-3">
                      <CatBadge spec={r.cat} size={32} />
                      {r.name}
                    </span>
                  </td>
                  <td className="px-4 py-2 text-ink-soft">{r.nickname}</td>
                  <td className="px-4 py-2 text-right text-ink tnum">{r.level}</td>
                  <td className="px-4 py-2 text-right font-semibold text-ink tnum">{num.format(r.xp)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
