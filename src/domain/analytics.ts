/**
 * FR-10: the teacher's figures, computed from plain facts (no database) so they can be checked
 * against hand-made events. What each figure means is spelled out here and nowhere else.
 */

/** Moscow has no daylight saving time, so a fixed offset is exact. */
const MSK = 3 * 3600_000;
const DAY = 24 * 3600_000;

/** Half-open [from, to); null = unbounded. */
export type Period = { from: Date | null; to: Date | null };
export type PeriodChoice = { preset: "7" | "30" | "all" | "custom"; period: Period; label: string; fromInput: string; toInput: string };

export const within = (p: Period, at: Date) => (!p.from || at >= p.from) && (!p.to || at < p.to);

/** The Moscow calendar day of a moment, as YYYY-MM-DD. */
export const mskDay = (at: Date) => new Date(at.getTime() + MSK).toISOString().slice(0, 10);
const dayStart = (day: string) => new Date(`${day}T00:00:00+03:00`);

/** A real date of this century written YYYY-MM-DD, else null ("2026-02-31" and junk from the address bar). */
function parseDay(s: string | undefined): string | null {
  if (!s || !/^20\d{2}-\d{2}-\d{2}$/.test(s)) return null;
  const d = dayStart(s);
  return !Number.isNaN(d.getTime()) && mskDay(d) === s ? s : null;
}

const fmt = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Moscow" });
const human = (day: string) => fmt.format(dayStart(day));

/** ?days=7|30|all or ?from=…&to=… (both inclusive, Moscow days). Defaults to the last 30 days. */
export function parsePeriod(q: { days?: string; from?: string; to?: string }, now = new Date()): PeriodChoice {
  let from = parseDay(q.from);
  let to = parseDay(q.to);
  if (from && to && from > to) [from, to] = [to, from];
  if (from || to) {
    const label = from && to ? `${human(from)} — ${human(to)}` : from ? `с ${human(from)}` : `по ${human(to!)}`;
    return { preset: "custom", label, fromInput: from ?? "", toInput: to ?? "", period: { from: from ? dayStart(from) : null, to: to ? new Date(dayStart(to).getTime() + DAY) : null } };
  }
  if (q.days === "all") return { preset: "all", label: "за всё время", fromInput: "", toInput: "", period: { from: null, to: null } };
  const days = q.days === "7" ? 7 : 30;
  const start = mskDay(new Date(now.getTime() - (days - 1) * DAY));
  return { preset: days === 7 ? "7" : "30", label: `последние ${days} дней`, fromInput: "", toInput: "", period: { from: dayStart(start), to: new Date(dayStart(mskDay(now)).getTime() + DAY) } };
}

export type TaskFact = {
  id: string;
  teamId: string;
  assigneeId: string | null;
  createdAt: Date;
  /** a date picked in a date field: midnight UTC of that day */
  deadline: Date | null;
  /** when it last entered Done, if it is in Done now */
  doneAt: Date | null;
};
export type ActFact = { teamId: string; userId: string | null; at: Date };

/** The deadline day itself still counts: a task is due by its end, Moscow time. */
export const dueBy = (deadline: Date) => new Date(dayStart(deadline.toISOString().slice(0, 10)).getTime() + DAY);

export type Figures = {
  /** created in the period */
  created: number;
  /** moved to Done in the period and still there */
  completed: number;
  /** of `completed`: had a deadline / met it */
  withDeadline: number;
  onTime: number;
  /** onTime ÷ withDeadline in percent; null when nothing had a deadline */
  onTimePct: number | null;
  /** not done right now — whatever the period */
  open: number;
  /** of `open`: past the deadline right now */
  overdue: number;
  messages: number;
  comments: number;
};

export type Facts = { tasks: readonly TaskFact[]; messages: readonly ActFact[]; comments: readonly ActFact[] };

export function figures(f: Facts, period: Period, now: Date): Figures {
  const done = f.tasks.filter((t) => t.doneAt && within(period, t.doneAt));
  const dated = done.filter((t) => t.deadline);
  const onTime = dated.filter((t) => t.doneAt! < dueBy(t.deadline!)).length;
  const open = f.tasks.filter((t) => !t.doneAt);
  return {
    created: f.tasks.filter((t) => within(period, t.createdAt)).length,
    completed: done.length,
    withDeadline: dated.length,
    onTime,
    onTimePct: dated.length ? Math.round((onTime / dated.length) * 100) : null,
    open: open.length,
    overdue: open.filter((t) => t.deadline && now >= dueBy(t.deadline)).length,
    messages: f.messages.filter((m) => within(period, m.at)).length,
    comments: f.comments.filter((c) => within(period, c.at)).length,
  };
}

export const ofTeam = (f: Facts, teamId: string): Facts => ({
  tasks: f.tasks.filter((t) => t.teamId === teamId),
  messages: f.messages.filter((m) => m.teamId === teamId),
  comments: f.comments.filter((c) => c.teamId === teamId),
});

/** A student's own figures: tasks assigned to them, messages and comments they wrote. */
export const ofStudent = (f: Facts, userId: string): Facts => ({
  tasks: f.tasks.filter((t) => t.assigneeId === userId),
  messages: f.messages.filter((m) => m.userId === userId),
  comments: f.comments.filter((c) => c.userId === userId),
});

export type Bucket = { key: string; label: string; completed: number; messages: number };
const short = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short", timeZone: "Europe/Moscow" });

/** Activity over time: days for up to 31 days, else weeks starting on Monday. Empty ones are kept. */
export function timeline(f: Facts, period: Period, now: Date): { unit: "day" | "week"; buckets: Bucket[] } {
  const done = f.tasks.flatMap((t) => (t.doneAt && within(period, t.doneAt) ? [t.doneAt] : []));
  const said = f.messages.filter((m) => within(period, m.at)).map((m) => m.at);
  const all = [...done, ...said];
  const first = period.from ?? (all.length ? new Date(Math.min(...all.map(Number))) : now);
  const limit = period.to && period.to <= now ? new Date(period.to.getTime() - 1) : now; // no empty future
  const last = limit < first ? first : limit;
  let start = dayStart(mskDay(first)).getTime();
  const end = dayStart(mskDay(last)).getTime();
  const unit = (end - start) / DAY < 31 ? "day" : "week";
  const step = unit === "day" ? DAY : 7 * DAY;
  if (unit === "week") start -= ((new Date(start + MSK).getUTCDay() + 6) % 7) * DAY;

  const buckets: Bucket[] = [];
  for (let t = start; t <= end; t += step) {
    const label = unit === "day" ? short.format(t) : `${short.format(t)} – ${short.format(t + 6 * DAY)}`;
    buckets.push({ key: mskDay(new Date(t)), label, completed: 0, messages: 0 });
  }
  const put = (at: Date, k: "completed" | "messages") => {
    const b = buckets[Math.floor((at.getTime() - start) / step)];
    if (b) b[k]++;
  };
  done.forEach((d) => put(d, "completed"));
  said.forEach((d) => put(d, "messages"));
  return { unit, buckets };
}
