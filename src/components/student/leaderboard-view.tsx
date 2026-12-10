import Link from "next/link";
import { CatBadge } from "@/components/cat-badge";
import { plural } from "@/lib/plural";
import type { GroupLeaderRow, StudentLeaderRow } from "@/server/services/leaderboard";

const num = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 1 });

function StudentRow({ row }: { row: StudentLeaderRow }) {
  const me = row.isMe;
  return (
    <li
      aria-current={me ? "true" : undefined}
      data-me={me ? "" : undefined}
      className={`grid grid-cols-[2.25rem_auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl px-3 py-2 sm:gap-4 sm:px-4 ${me ? "bg-ink-pool text-on-ink shadow-sheet" : "text-ink"}`}
    >
      <span className={`text-center font-display text-2xl leading-none font-bold tnum ${me ? "text-saffron" : row.xp > 0 ? "text-coral" : "text-ink-soft"}`}>
        <span className="sr-only">Место </span>
        {row.rank}
      </span>
      <CatBadge spec={row.cat} size={40} />
      <span className="flex min-w-0 items-center gap-2">
        <Link href={me ? "/profile" : `/u/${encodeURIComponent(row.nickname)}`} className="truncate font-semibold underline decoration-current/30 underline-offset-4 hover:decoration-current">
          {row.nickname}
        </Link>
        {me ? (
          <span className="shrink-0 rounded-full bg-on-ink/15 px-2 py-0.5 text-xs font-semibold">
            ты<span className="sr-only">, это твоя строка</span>
          </span>
        ) : null}
      </span>
      <span className="text-right leading-tight">
        <span className="block font-display text-xl font-bold tnum">
          {num.format(row.xp)} <span className="text-sm font-semibold">XP</span>
        </span>
        <span className={`block text-xs font-semibold ${me ? "text-on-ink/80" : "text-ink-soft"}`}>уровень {row.level}</span>
      </span>
    </li>
  );
}

export function GroupBoard({ top, pinned, total }: { top: StudentLeaderRow[]; pinned: StudentLeaderRow | null; total: number }) {
  const earned = top.filter((r) => r.xp > 0);
  const zero = top.filter((r) => r.xp === 0);
  return (
    <div className="flex flex-col gap-2 rounded-[var(--radius-sheet)] bg-paper p-2 shadow-sheet sm:p-3">
      {earned.length ? (
        <ol className="flex flex-col gap-1" aria-label="С опытом">
          {earned.map((r) => (
            <StudentRow key={r.rank} row={r} />
          ))}
        </ol>
      ) : (
        <p className="px-3 py-3 text-ink-soft">Опыт пока никто не набрал. Пройди модуль первым — и окажешься на вершине.</p>
      )}
      {zero.length ? (
        <>
          <p className="px-3 pt-3 text-sm font-semibold text-ink-soft">Пока без опыта — по алфавиту</p>
          <ol className="flex flex-col gap-1" aria-label="Пока без опыта">
            {zero.map((r) => (
              <StudentRow key={r.rank} row={r} />
            ))}
          </ol>
        </>
      ) : null}
      {pinned ? (
        <>
          <p className="px-3 pt-2 text-sm font-semibold text-ink-soft">
            … ещё {total - top.length - 1 > 0 ? `${total - top.length - 1} ${plural(total - top.length - 1, "студент", "студента", "студентов")} и ` : ""}твоё место
          </p>
          <ol aria-label="Твоё место">
            <StudentRow row={pinned} />
          </ol>
        </>
      ) : null}
    </div>
  );
}

export function CourseGroups({ groups }: { groups: GroupLeaderRow[] }) {
  if (!groups.length) return <p className="mt-4 text-ink-soft">Других групп на курсе пока нет.</p>;
  return (
    <ol className="flex flex-col gap-1 rounded-[var(--radius-sheet)] bg-paper p-2 shadow-sheet sm:p-3">
      {groups.map((g) => (
        <li
          key={g.rank}
          aria-current={g.isMine ? "true" : undefined}
          className={`grid grid-cols-[2.25rem_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl px-3 py-2.5 sm:gap-4 sm:px-4 ${g.isMine ? "bg-ink-pool text-on-ink shadow-sheet" : "text-ink"}`}
        >
          <span className={`text-center font-display text-2xl leading-none font-bold tnum ${g.isMine ? "text-saffron" : "text-coral"}`}>
            <span className="sr-only">Место </span>
            {g.rank}
          </span>
          <span className="min-w-0">
            <span className="block truncate font-semibold">
              {g.name}
              {g.isMine ? <span className="sr-only"> — твоя группа</span> : null}
            </span>
            <span className={`block text-xs font-semibold ${g.isMine ? "text-on-ink/80" : "text-ink-soft"}`}>
              {g.isMine ? "твоя группа · " : ""}
              <span className="tnum">{g.students}</span> {plural(g.students, "студент", "студента", "студентов")}
            </span>
          </span>
          <span className="text-right leading-tight">
            <span className="block font-display text-xl font-bold tnum">{num.format(g.averageXp)}</span>
            <span className={`block text-xs font-semibold ${g.isMine ? "text-on-ink/80" : "text-ink-soft"}`}>XP в среднем</span>
          </span>
        </li>
      ))}
    </ol>
  );
}
