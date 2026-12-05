import { AccessoryIcon, AchievementMedal, RarityChip } from "@/components/cosmetics";
import { isAccessoryKey } from "@/lib/voxel/accessories";
import type { GalleryItem } from "@/server/services/achievements";

const date = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", timeZone: "Europe/Moscow" });

export function AchievementGallery({ items }: { items: GalleryItem[] }) {
  const earned = items.filter((i) => i.earned).length;
  return (
    <section aria-labelledby="achievements" className="mt-14">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="achievements" className="font-display text-3xl font-bold text-ink-pool">
          Достижения
        </h2>
        <p className="font-semibold text-ink-soft tnum">
          {earned} из {items.length}
        </p>
      </div>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((a) => (
          <li
            key={a.code}
            aria-label={`${a.title}${a.earned ? " — получено" : " — пока закрыто"}`}
            data-earned={a.earned ? "" : undefined}
            className={`flex gap-4 rounded-[var(--radius-sheet)] p-4 ${a.earned ? "bg-paper shadow-sheet" : "border-[1.5px] border-dashed border-ink-pool/20 bg-paper-deep/50"}`}
          >
            <AchievementMedal rarity={a.rarity} earned={!!a.earned} size={56} className="shrink-0" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <h3 className={`font-display text-lg leading-tight font-bold ${a.earned ? "text-ink" : "text-ink-soft"}`}>{a.title}</h3>
                <RarityChip rarity={a.rarity} />
              </div>
              <p className={`mt-1 text-sm ${a.earned ? "text-ink" : "text-ink-soft"}`}>{a.description}</p>
              {a.earned ? (
                <p className="mt-1 text-sm font-semibold text-ok">
                  Получено {date.format(a.earned.at)}
                  {a.earned.source ? ` · ${a.earned.source}` : ""}
                </p>
              ) : null}
              {a.reward ? (
                <p className={`mt-2 flex items-center gap-2 text-sm ${a.earned ? "text-ink" : "text-ink-soft"}`}>
                  {isAccessoryKey(a.reward.code) ? (
                    <span className={`grid size-8 shrink-0 place-items-center rounded-lg bg-bath ${a.earned ? "" : "opacity-50 grayscale"}`}>
                      <AccessoryIcon code={a.reward.code} size={26} />
                    </span>
                  ) : null}
                  <span>
                    {a.earned ? "Награда в гардеробе: " : "Награда: "}
                    <span className="font-semibold">{a.reward.title}</span>
                  </span>
                </p>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
