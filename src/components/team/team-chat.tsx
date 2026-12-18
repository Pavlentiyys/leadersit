"use client";
import { Eye, PaperPlaneRight } from "@phosphor-icons/react";
import { useEffect, useRef, useState, useTransition } from "react";
import { chatAction, postMessageAction } from "@/actions/team";
import { play } from "@/lib/sound";
import { FileChip, FilePicker, uploadFile, type TeamFile } from "./files";

const MAX = 2000;

type Msg = { id: string; body: string; at: Date | string; authorId: string | null; author: string | null; files: TeamFile[] };
const tf = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Moscow" });

/** Team chat with history. v1 refreshes by polling every 4 s (SSE/LISTEN-NOTIFY is a later upgrade). */
export function TeamChat({ teamId, me, readOnly = false }: { teamId: string; me: string; readOnly?: boolean }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    const pull = async () => {
      if (document.hidden) return; // nobody is looking: don't keep the server and the database busy
      const r = await chatAction(teamId);
      if (alive && r.ok) setMsgs(r.data);
    };
    void pull();
    const t = setInterval(pull, 4000);
    document.addEventListener("visibilitychange", pull);
    return () => {
      alive = false;
      clearInterval(t);
      document.removeEventListener("visibilitychange", pull);
    };
  }, [teamId]);
  useEffect(() => {
    // scrollIntoView returns a Promise in current Chrome — never return it from an effect
    void end.current?.scrollIntoView({ block: "nearest" });
  }, [msgs.length]);

  return (
    <div className="flex max-w-3xl flex-col rounded-[var(--radius-sheet)] bg-paper shadow-sheet">
      <p className="flex items-center gap-2 border-b border-ink-pool/10 px-5 py-3 text-sm text-ink-soft">
        <Eye size={18} weight="bold" className="shrink-0" /> Переписку команды видит преподаватель курса.
      </p>
      <ol className="flex h-[50dvh] flex-col gap-3 overflow-y-auto px-5 py-4" aria-live="polite" aria-label="Сообщения команды">
        {msgs.length === 0 ? <li className="text-ink-soft">{readOnly ? "Сообщений пока нет." : "Сообщений пока нет. Начни обсуждение."}</li> : null}
        {msgs.map((m) => {
          const mine = m.authorId === me;
          return (
            <li key={m.id} className={`max-w-[85%] min-w-0 rounded-2xl px-4 py-2 ${mine ? "self-end bg-ink-pool text-on-ink" : "self-start bg-paper-deep text-ink"}`}>
              <p className={`text-xs ${mine ? "text-on-ink/80" : "text-ink-soft"}`}>
                {mine ? "ты" : m.author} · {tf.format(new Date(m.at))}
              </p>
              {m.body ? <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{m.body}</p> : null}
              {m.files.map((f) => (
                <p key={f.id} className="mt-1">
                  <FileChip file={f} inverse={mine} />
                </p>
              ))}
            </li>
          );
        })}
        <div ref={end} />
      </ol>
      {readOnly ? null : (
        <form
          className="border-t border-ink-pool/10 p-3"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              setError(null);
              const r = file ? await uploadFile(file, { teamId, body: text }) : await postMessageAction(teamId, text);
              if (!r.ok) {
                play("error");
                return setError(r.error);
              }
              play("send");
              setText("");
              setFile(null);
              const fresh = await chatAction(teamId);
              if (fresh.ok) setMsgs(fresh.data);
            });
          }}
        >
          {file ? (
            <p className="mb-2 flex items-center gap-2 text-sm text-ink">
              <span className="min-w-0 truncate">
                Файл к сообщению: <b>{file.name}</b>
              </span>
              <button type="button" className="shrink-0 font-semibold text-danger underline" disabled={pending} onClick={() => setFile(null)}>
                Убрать
              </button>
            </p>
          ) : null}
          <div className="flex gap-2">
            <FilePicker compact label="Прикрепить файл" disabled={pending} onPick={setFile} />
            <label htmlFor="chat-input" className="sr-only">
              Сообщение
            </label>
            <input id="chat-input" className="field min-w-0 flex-1" value={text} onChange={(e) => setText(e.target.value)} placeholder="Сообщение команде" maxLength={MAX} />
            <button type="submit" className="btn-ink shrink-0 max-sm:px-3.5" disabled={pending || (!text.trim() && !file)} aria-label="Отправить">
              <PaperPlaneRight size={20} weight="bold" aria-hidden="true" className="sm:hidden" />
              <span className="max-sm:hidden">Отправить</span>
            </button>
          </div>
          {text.length > MAX - 200 ? (
            <p className={`mt-1.5 text-right text-sm tnum ${text.length >= MAX ? "text-danger" : "text-ink-soft"}`}>
              {text.length} из {MAX} символов
            </p>
          ) : null}
        </form>
      )}
      {error ? <p className="px-5 pb-3 text-danger" role="alert">{error}</p> : null}
    </div>
  );
}
