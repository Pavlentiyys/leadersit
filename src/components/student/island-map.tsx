"use client";
import { CaretLeft, CaretRight, CheckCircle, Cube, LockSimple, SquaresFour } from "@phosphor-icons/react/dist/ssr";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore, type ReactNode } from "react";
import { CatBadge } from "@/components/cat-badge";
import { viewTier, type Island, type Tier } from "@/domain/map";
import { getMapEnv, setViewPref, subscribeMapEnv } from "@/lib/map-env";
import type { Loadout } from "@/lib/voxel/accessories";
import type { CatSpec } from "@/lib/voxel/cat";

// three.js only downloads when the map actually renders in 3D (never on T0)
const IslandScene = dynamic(() => import("@/components/three/island-scene"), {
  ssr: false,
  loading: () => <div className="size-full animate-pulse bg-bath" />,
});

/** Width the floating list covers on wide screens (22rem + 1rem inset). */
const LIST_SHIFT_PX = 368;

export function IslandMap({
  islands,
  catIndex,
  cat,
  loadout,
  grid,
}: {
  islands: Island[];
  catIndex: number;
  cat: CatSpec;
  loadout: Loadout;
  /** the 2D sheet grid (T0 and the «2D-вид» toggle), rendered on the server */
  grid: ReactNode;
}) {
  const env = useSyncExternalStore(subscribeMapEnv, getMapEnv, () => null);
  const router = useRouter();
  const [lost, setLost] = useState(false);
  const [degraded, setDegraded] = useState(false);
  const [focus, setFocus] = useState(catIndex);
  const [hot, setHot] = useState<number | null>(null);

  if (!env) return <div className="mt-8 h-[clamp(22rem,62vh,40rem)] animate-pulse rounded-[var(--radius-sheet)] bg-bath" aria-hidden="true" />;

  let tier: Tier = viewTier(env.choice, env.pref);
  if (lost) tier = 0;
  if (tier === 2 && degraded) tier = 1;
  const no3d = env.choice.ceiling === 0;
  const last = islands.length - 1;
  const live = islands.findLastIndex((i) => i.state !== "soon");

  const choose = (view: "2d" | "3d") => {
    if (view === "3d") setLost(false);
    setViewPref(view);
  };
  const pick = (i: number) => {
    const isl = islands[i];
    setFocus(i);
    if (isl.slug && (isl.state === "open" || isl.state === "done")) router.push(`/m/${isl.slug}`);
    else setHot(i);
  };

  return (
    <section aria-label="Карта островов" className="mt-8" data-map-tier={tier} data-touch={env.touch}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-soft" aria-live="polite">
          {lost
            ? "3D-вид отключился: браузер сбросил графику. Показываем листы модулей."
            : no3d
              ? "Это устройство не тянет 3D — показываем листы модулей."
              : tier === 0
                ? "Листы модулей. 3D-карту можно включить в любой момент."
                : env.touch
                  ? "Коснись острова, чтобы открыть модуль. Стрелки двигают камеру по тропе."
                  : "Потяни, чтобы осмотреться. Нажми на открытый остров, чтобы начать."}
        </p>
        <div role="group" aria-label="Вид карты" className="flex rounded-full bg-paper-deep p-1 shadow-sheet">
          <ViewButton pressed={tier === 0} onClick={() => choose("2d")} icon={<SquaresFour size={18} weight="bold" />} label="2D-вид" />
          <ViewButton
            pressed={tier !== 0}
            onClick={() => choose("3d")}
            icon={<Cube size={18} weight="bold" />}
            label="3D-вид"
            disabled={no3d}
            title={no3d ? "Нет поддержки WebGL 2 на этом устройстве" : undefined}
          />
        </div>
      </div>

      {tier === 0 ? (
        <div className="mt-6" data-testid="map-2d">
          {grid}
        </div>
      ) : (
        <div className="relative mt-5 grid grid-cols-1 gap-5 lg:block" data-testid="map-3d">
          <div className="relative h-[clamp(22rem,56vh,34rem)] overflow-hidden rounded-[var(--radius-sheet)] bg-bath shadow-sheet lg:h-[clamp(34rem,62vh,44rem)]">
            <div className="absolute inset-0" aria-hidden="true">
              <IslandScene
                islands={islands}
                catIndex={catIndex}
                cat={cat}
                loadout={loadout}
                tier={tier}
                focus={focus}
                hot={hot}
                onHover={setHot}
                onPick={pick}
                shiftPx={env.wide ? LIST_SHIFT_PX : 0}
                touch={env.touch}
                onContextLost={() => setLost(true)}
                onDecline={() => setDegraded(true)}
              />
            </div>
            <div className="absolute right-3 bottom-3 flex gap-2">
              <CameraButton label="Камера: к предыдущему острову" onClick={() => setFocus((f) => Math.max(0, f - 1))} disabled={focus <= 0}>
                <CaretLeft size={18} weight="bold" />
              </CameraButton>
              <CameraButton label="Камера: к следующему острову" onClick={() => setFocus((f) => Math.min(last, f + 1))} disabled={focus >= last}>
                <CaretRight size={18} weight="bold" />
              </CameraButton>
            </div>
          </div>

          <ol
            aria-label="Острова курса"
            className="flex flex-col gap-1.5 rounded-[var(--radius-sheet)] bg-paper p-2 shadow-sheet lg:absolute lg:top-4 lg:bottom-4 lg:left-4 lg:w-[22rem] lg:overflow-y-auto lg:bg-paper/94 lg:backdrop-blur-[3px]"
            onMouseLeave={() => setHot(null)}
          >
            {islands.map((isl, i) => (
              <IslandItem
                key={isl.slot}
                island={isl}
                here={i === catIndex}
                hot={hot === i}
                faded={isl.state === "soon" && i > live + 1}
                cat={cat}
                onActivate={() => {
                  setHot(i);
                  setFocus(i);
                }}
                onLeave={() => setHot((h) => (h === i ? null : h))}
                onPick={() => pick(i)}
              />
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}

function ViewButton({ pressed, onClick, icon, label, disabled, title }: { pressed: boolean; onClick: () => void; icon: ReactNode; label: string; disabled?: boolean; title?: string }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`flex min-h-10 items-center gap-1.5 rounded-full px-4 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
        pressed ? "bg-ink-pool text-on-ink" : "text-ink hover:bg-ink-pool/8"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

function CameraButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="grid size-11 place-items-center rounded-full bg-paper text-ink-pool shadow-sheet transition-transform hover:-translate-y-0.5 disabled:opacity-40 disabled:hover:translate-y-0"
    >
      {children}
    </button>
  );
}

function IslandItem({
  island: isl,
  here,
  hot,
  faded,
  cat,
  onActivate,
  onLeave,
  onPick,
}: {
  island: Island;
  here: boolean;
  hot: boolean;
  faded: boolean;
  cat: CatSpec;
  onActivate: () => void;
  onLeave: () => void;
  onPick: () => void;
}) {
  const statusId = `island-${isl.slot}-status`;
  const name = `Модуль ${isl.slot}: ${isl.title}`;
  const body = (
    <>
      <span
        className={`grid size-9 shrink-0 place-items-center rounded-full font-display text-lg font-extrabold tnum ${
          isl.state === "done" ? "bg-ink-pool text-on-ink" : isl.state === "open" ? "bg-coral text-on-ink" : "bg-paper-deep text-ink-soft"
        }`}
      >
        {isl.state === "done" ? <CheckCircle size={20} weight="fill" aria-hidden="true" /> : isl.slot}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-display text-[1.05rem] leading-tight font-bold text-ink">{isl.title}</span>
        <span id={statusId} className="mt-0.5 flex items-center gap-1 text-[0.8rem] leading-snug text-ink-soft">
          {isl.state === "locked" ? <LockSimple size={12} weight="bold" aria-hidden="true" className="shrink-0" /> : null}
          {isl.status}
        </span>
      </span>
      {here ? (
        <span className="flex shrink-0 flex-col items-center text-[0.7rem] font-semibold text-ink-pool">
          <CatBadge spec={cat} size={28} />
          ты здесь
        </span>
      ) : null}
    </>
  );
  const row = `flex w-full items-center gap-3 rounded-[12px] px-2.5 py-2 text-left transition-colors ${hot ? "bg-bath" : ""}`;
  return (
    <li className={faded ? "opacity-70" : ""} data-island={isl.slot} data-state={isl.state}>
      {isl.slug && (isl.state === "open" || isl.state === "done") ? (
        <Link
          href={`/m/${isl.slug}`}
          aria-label={name}
          aria-describedby={statusId}
          aria-current={here ? "step" : undefined}
          className={`${row} hover:bg-bath`}
          onMouseEnter={onActivate}
          onMouseLeave={onLeave}
          onFocus={onActivate}
        >
          {body}
        </Link>
      ) : isl.state === "locked" || isl.state === "soon" ? (
        <button
          type="button"
          aria-label={`${name} — ${isl.state === "soon" ? "скоро" : "закрыт"}`}
          aria-describedby={statusId}
          className={`${row} cursor-help hover:bg-bath`}
          onMouseEnter={onActivate}
          onMouseLeave={onLeave}
          onFocus={onActivate}
          onClick={onPick}
        >
          {body}
        </button>
      ) : (
        <div className={row}>{body}</div>
      )}
    </li>
  );
}
