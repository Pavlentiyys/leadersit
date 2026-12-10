import { CRITERIA } from "@/domain/peer";
import type { PeerResult } from "@/server/services/peer";

const df = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", timeZone: "Europe/Moscow" });
const n1 = (n: number) => n.toLocaleString("ru-RU", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** FR-12: what others wrote about a student, round by round (closed rounds only — see the service). */
export function PeerResults({ results, empty }: { results: PeerResult[]; empty: string }) {
  if (!results.length) return <p className="mt-2 text-ink-soft">{empty}</p>;
  return (
    <ul className="mt-3 flex flex-col gap-4">
      {results.map((r) => (
        <li key={r.id} className="rounded-[var(--radius-sheet)] bg-paper p-5 shadow-sheet">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4">
            <h3 className="font-display text-xl font-bold text-ink">{r.title}</h3>
            <p className="text-sm text-ink-soft">{df.format(r.closedAt)}</p>
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
            <div className="col-span-2 rounded-2xl bg-ink-pool px-4 py-2.5 text-on-ink sm:col-span-1">
              <dt className="text-sm">Средняя</dt>
              <dd className="text-xl font-bold">{n1(r.summary.average)}</dd>
            </div>
            {CRITERIA.map((c) => (
              <div key={c.key} className="rounded-2xl bg-bath/70 px-4 py-2.5">
                <dt className="text-sm text-ink-soft">{c.title}</dt>
                <dd className="text-xl font-bold text-ink">{n1(r.summary.byCriterion[c.key])}</dd>
              </div>
            ))}
          </dl>
          <ul className="mt-3 flex flex-col gap-2">
            {r.comments.map((c, i) => (
              <li key={i} className="rounded-2xl bg-paper-deep/60 px-4 py-2 whitespace-pre-line text-ink">
                {c.author ? <span className="text-sm text-ink-soft">{c.author}: </span> : null}
                {c.text}
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}
