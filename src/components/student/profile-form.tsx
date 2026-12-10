"use client";
import { WarningCircle, X } from "@phosphor-icons/react";
import { useId, useState, useTransition, type KeyboardEvent } from "react";
import { saveProfileAction } from "@/actions/profile";
import { Field, FormAlert } from "@/components/ui/form";
import { ABOUT_MAX, MAX_SKILLS, NAME_MAX, normalizeSkills, SKILL_MAX, SKILL_SUGGESTIONS, type ProfileInput } from "@/domain/profile";
import { play } from "@/lib/sound";

type Errors = Partial<Record<keyof ProfileInput, string>>;

/** TC-01: the student edits name, skills and «о себе». The server validates again and decides. */
export function ProfileForm({ initial }: { initial: ProfileInput }) {
  const [firstName, setFirstName] = useState(initial.firstName);
  const [lastName, setLastName] = useState(initial.lastName);
  const [skills, setSkills] = useState<string[]>(initial.skills);
  const [draft, setDraft] = useState("");
  const [about, setAbout] = useState(initial.about);
  const [errors, setErrors] = useState<Errors>({});
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [saved, setSaved] = useState<ProfileInput>(initial);
  const [pending, start] = useTransition();
  const skillsId = useId();

  const current: ProfileInput = { firstName, lastName, skills, about };
  const dirty = JSON.stringify(current) !== JSON.stringify(saved) || draft.trim() !== "";
  const full = skills.length >= MAX_SKILLS;
  const lower = new Set(skills.map((s) => s.toLocaleLowerCase("ru-RU")));

  function addSkill(raw: string) {
    const parts = raw.split(/[,;\n]/);
    const next = normalizeSkills([...skills, ...parts]);
    const tooLong = next.find((s) => s.length > SKILL_MAX);
    if (tooLong) return setErrors((e) => ({ ...e, skills: `Навык — не длиннее ${SKILL_MAX} символов` }));
    if (next.length > MAX_SKILLS) return setErrors((e) => ({ ...e, skills: `Не больше ${MAX_SKILLS} навыков` }));
    setErrors((e) => ({ ...e, skills: undefined }));
    setSkills(next);
    setDraft("");
    setStatus(null);
  }

  function removeSkill(s: string) {
    setSkills((list) => list.filter((x) => x !== s));
    setErrors((e) => ({ ...e, skills: undefined }));
    setStatus(null);
    play("choice");
  }

  function onDraftKey(e: KeyboardEvent<HTMLInputElement>) {
    if ((e.key === "Enter" || e.key === ",") && draft.trim()) {
      e.preventDefault();
      addSkill(draft);
      play("choice");
    } else if (e.key === "Backspace" && !draft && skills.length) {
      setSkills((list) => list.slice(0, -1));
    }
  }

  return (
    <form
      noValidate
      aria-label="Редактирование профиля"
      className="flex flex-col gap-5 rounded-[var(--radius-sheet)] bg-paper p-5 shadow-sheet sm:p-7"
      onSubmit={(e) => {
        e.preventDefault();
        // a typed-but-not-added skill is still the student's intent — keep it
        const withDraft = draft.trim() ? normalizeSkills([...skills, ...draft.split(/[,;\n]/)]) : skills;
        setErrors({});
        setStatus(null);
        start(async () => {
          const r = await saveProfileAction({ firstName, lastName, skills: withDraft, about });
          if (r.ok) {
            setFirstName(r.saved.firstName);
            setLastName(r.saved.lastName);
            setSkills(r.saved.skills);
            setAbout(r.saved.about);
            setDraft("");
            setSaved(r.saved);
            setStatus({ ok: true, text: "Сохранено. Однокурсники уже видят обновлённый профиль." });
            play("correct");
          } else {
            if (r.field) setErrors({ [r.field]: r.error });
            setStatus({ ok: false, text: r.error });
            play("error");
          }
        });
      }}
    >
      <div>
        <h2 className="font-display text-2xl font-bold text-ink-pool">Редактировать</h2>
        <p className="mt-1 text-ink-soft">Имя и фамилию видят только преподаватель и ты. Однокурсникам — ник, кот, навыки и «о себе».</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Имя" name="firstName" value={firstName} maxLength={NAME_MAX} autoComplete="given-name" error={errors.firstName} onChange={(e) => (setFirstName(e.target.value), setStatus(null))} required />
        <Field label="Фамилия" name="lastName" value={lastName} maxLength={NAME_MAX} autoComplete="family-name" error={errors.lastName} onChange={(e) => (setLastName(e.target.value), setStatus(null))} required />
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-semibold text-ink">
          Навыки <span className="font-normal text-ink-soft tnum">· {skills.length} из {MAX_SKILLS}</span>
        </legend>
        {skills.length ? (
          <ul className="flex flex-wrap gap-2" aria-label="Выбранные навыки">
            {skills.map((s) => (
              <li key={s} className="flex items-center gap-1 rounded-full bg-tide/14 py-1 pr-1 pl-3 font-semibold text-ink">
                {s}
                <button type="button" className="press grid size-7 place-items-center rounded-full hover:bg-ink-pool/10" aria-label={`Убрать навык «${s}»`} onClick={() => removeSkill(s)}>
                  <X size={14} weight="bold" />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        <div className="flex gap-2">
          <label htmlFor={`${skillsId}-new`} className="sr-only">
            Новый навык
          </label>
          <input
            id={`${skillsId}-new`}
            className="field h-11"
            value={draft}
            maxLength={SKILL_MAX * 3}
            placeholder={full ? "Достаточно навыков — убери один, чтобы добавить" : "Например, React"}
            disabled={full}
            aria-invalid={errors.skills ? true : undefined}
            aria-describedby={errors.skills ? `${skillsId}-err` : `${skillsId}-hint`}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onDraftKey}
          />
          <button type="button" className="btn-line h-11 shrink-0 px-4" disabled={full || !draft.trim()} onClick={() => (addSkill(draft), play("choice"))}>
            Добавить
          </button>
        </div>
        {errors.skills ? (
          <p id={`${skillsId}-err`} className="flex items-center gap-1.5 text-sm font-medium text-danger">
            <WarningCircle size={16} weight="fill" className="shrink-0" />
            {errors.skills}
          </p>
        ) : (
          <p id={`${skillsId}-hint`} className="text-sm text-ink-soft">
            До {MAX_SKILLS} навыков, каждый до {SKILL_MAX} символов. Можно через запятую.
          </p>
        )}
        {!full ? (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Быстро добавить">
            {SKILL_SUGGESTIONS.filter((s) => !lower.has(s.toLocaleLowerCase("ru-RU"))).map((s) => (
              <button key={s} type="button" className="press rounded-full border-[1.5px] border-dashed border-ink-pool/30 px-3 py-1 text-sm font-semibold text-ink-soft hover:border-ink-pool/60 hover:text-ink" onClick={() => (addSkill(s), play("choice"))}>
                + {s}
              </button>
            ))}
          </div>
        ) : null}
      </fieldset>

      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${skillsId}-about`} className="text-sm font-semibold text-ink">
          О себе
        </label>
        <textarea
          id={`${skillsId}-about`}
          name="about"
          rows={4}
          className="field h-auto min-h-28 resize-y py-3 leading-relaxed"
          value={about}
          maxLength={ABOUT_MAX + 40}
          placeholder="Чем хочешь заниматься в команде, что уже умеешь"
          aria-invalid={errors.about || about.length > ABOUT_MAX ? true : undefined}
          aria-describedby={`${skillsId}-about-count`}
          onChange={(e) => (setAbout(e.target.value), setStatus(null))}
        />
        <p id={`${skillsId}-about-count`} className={`text-right text-sm tnum ${about.length > ABOUT_MAX ? "font-semibold text-danger" : "text-ink-soft"}`}>
          {errors.about ?? `${about.length} / ${ABOUT_MAX}`}
        </p>
      </div>

      {status ? <FormAlert tone={status.ok ? "ok" : "error"}>{status.text}</FormAlert> : null}

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className="btn-ink" disabled={pending || !dirty} aria-busy={pending || undefined}>
          {pending ? "Сохраняем…" : "Сохранить профиль"}
        </button>
        {dirty && !pending ? <span className="text-sm text-ink-soft">Есть несохранённые изменения</span> : null}
      </div>
    </form>
  );
}
