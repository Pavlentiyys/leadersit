import { RingArrow } from "@/components/brand";

/** Working primary action: the invite code goes straight into registration (prefilled). */
export function InviteForm({ id = "code", tone = "paper" }: { id?: string; tone?: "paper" | "ink" }) {
  const onInk = tone === "ink";
  return (
    <form action="/register" method="get" className="@container flex w-full max-w-[30rem] flex-col gap-2">
      <label htmlFor={id} className={`text-sm font-semibold ${onInk ? "text-on-ink" : "text-ink"}`}>
        Код группы от преподавателя
      </label>
      {/* side by side only when the form itself is wide enough for the whole placeholder */}
      <div className="flex flex-col gap-2.5 @[26rem]:flex-row">
        <span className="field-wrap flex-1">
        <input
          id={id}
          name="code"
          required
          minLength={4}
          maxLength={32}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder="Например, IT-21-LEAD"
          className="field font-semibold tracking-[0.08em] uppercase placeholder:font-normal placeholder:tracking-normal placeholder:normal-case"
        />
          <span className="field-ring" aria-hidden="true" />
        </span>
        <button type="submit" className={onInk ? "btn-line border-on-ink bg-paper text-ink-pool hover:bg-paper/90" : "btn-ink shrink-0"}>
          Вступить <RingArrow size={22} />
        </button>
      </div>
    </form>
  );
}
