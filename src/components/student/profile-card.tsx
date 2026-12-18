import { CatBadge, catBadgeLabel } from "@/components/cat-badge";
import { AchievementMedal } from "@/components/cosmetics";
import type { ProfileView } from "@/server/services/profile";

const date = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", timeZone: "Europe/Moscow" });

/**
 * FR-02: a student's profile as `view.audience` may see it. The service already strips the name
 * and rating for classmates; this component only renders what it was given.
 */
export function ProfileCard({
  view,
  headingLevel = 2,
  emptyHint,
  viewer = "self",
}: {
  view: ProfileView;
  headingLevel?: 1 | 2;
  emptyHint?: string;
  /** who is looking: the hint under the private rating speaks to them */
  viewer?: "self" | "teacher";
}) {
  const H = headingLevel === 1 ? "h1" : "h2";
  const fullName = view.name ? `${view.name.firstName} ${view.name.lastName}`.trim() : null;
  return (
    <article aria-labelledby="profile-nick" className="rounded-[var(--radius-sheet)] bg-paper p-5 shadow-sheet sm:p-7" data-testid="profile-card">
      <header className="flex items-center gap-4 sm:gap-5">
        <CatBadge spec={view.cat} size={88} label={catBadgeLabel(view.cat)} className="rounded-2xl" />
        <div className="min-w-0">
          <H id="profile-nick" className="font-display text-[clamp(1.8rem,3.2vw,2.4rem)] leading-[1.05] font-bold tracking-[-0.01em] break-words text-ink-pool">
            {view.nickname}
          </H>
          {fullName ? (
            <p className="mt-0.5 text-lg font-semibold text-ink" data-testid="profile-name">
              {fullName}
            </p>
          ) : null}
          <p className="mt-1 text-ink-soft">
            {view.group} · {view.course}
          </p>
        </div>
      </header>

      <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Уровень" value={String(view.level)} />
        <Stat label="XP" value={view.xp.toLocaleString("ru-RU")} />
        <Stat label="Команда" value={view.team ?? "—"} wide />
        {view.rating !== null ? <Stat label="Учебный рейтинг" value={view.rating.toLocaleString("ru-RU")} hint={viewer === "teacher" ? "видят только студент и преподаватель" : "видят только ты и преподаватель"} /> : null}
      </dl>

      <section aria-labelledby="profile-skills" className="mt-7">
        <h3 id="profile-skills" className="font-display text-xl font-bold text-ink-pool">
          Навыки
        </h3>
        {view.skills.length ? (
          <ul className="mt-2 flex flex-wrap gap-2" data-testid="profile-skills">
            {view.skills.map((s) => (
              <li key={s} className="rounded-full bg-tide/14 px-3 py-1 text-[0.95rem] font-semibold text-ink">
                {s}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-ink-soft">{emptyHint ?? "Пока не указаны."}</p>
        )}
      </section>

      <section aria-labelledby="profile-about" className="mt-6">
        <h3 id="profile-about" className="font-display text-xl font-bold text-ink-pool">
          О себе
        </h3>
        {view.about ? (
          <p className="mt-2 max-w-prose leading-relaxed whitespace-pre-line text-ink" data-testid="profile-about">
            {view.about}
          </p>
        ) : (
          <p className="mt-2 text-ink-soft">{emptyHint ?? "Пока пусто."}</p>
        )}
      </section>

      <section aria-labelledby="profile-achievements" className="mt-6">
        <h3 id="profile-achievements" className="font-display text-xl font-bold text-ink-pool">
          Достижения <span className="font-sans text-base font-semibold text-ink-soft tnum">· {view.achievements.length}</span>
        </h3>
        {view.achievements.length ? (
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {view.achievements.map((a) => (
              <li key={a.code} className="flex items-center gap-3 rounded-2xl bg-paper-deep/60 px-3 py-2">
                <AchievementMedal rarity={a.rarity} earned size={36} className="shrink-0" />
                <span className="min-w-0">
                  <span className="block leading-tight font-semibold text-ink">{a.title}</span>
                  <span className="text-sm text-ink-soft">{date.format(a.at)}</span>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-ink-soft">Пока ни одного — первое даётся за первый модуль.</p>
        )}
      </section>
    </article>
  );
}

function Stat({ label, value, hint, wide }: { label: string; value: string; hint?: string; wide?: boolean }) {
  return (
    <div className={`rounded-2xl bg-bath/70 px-3.5 py-2.5 ${wide ? "col-span-2 sm:col-span-1" : ""}`}>
      <dt className="text-sm text-ink-soft">{label}</dt>
      <dd className="truncate font-display text-xl font-bold text-ink tnum" title={value}>
        {value}
      </dd>
      {hint ? <dd className="text-xs text-ink-soft">{hint}</dd> : null}
    </div>
  );
}
