"use client";
import { useId, useState, useTransition } from "react";
import { addPointsAction } from "@/actions/team";

export function PointsForm({ studentId, name }: { studentId: string; name: string }) {
  const [points, setPoints] = useState("");
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const uid = useId(); // the cabinet renders a form per student twice (phone cards, table): ids must not repeat
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await addPointsAction(studentId, Number(points), reason);
          setMsg(r.ok ? { ok: true, text: `Рейтинг: ${r.data.rating}` } : { ok: false, text: r.error });
          if (r.ok) {
            setPoints("");
            setReason("");
          }
        });
      }}
    >
      <label className="sr-only" htmlFor={`${uid}-p`}>
        Баллы для {name}
      </label>
      <input id={`${uid}-p`} type="number" min={-100} max={100} step={1} className="field h-9 w-20 px-2" value={points} onChange={(e) => setPoints(e.target.value)} placeholder="±" />
      <label className="sr-only" htmlFor={`${uid}-r`}>
        Причина
      </label>
      <input id={`${uid}-r`} className="field h-9 min-w-36 flex-1 px-2" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Причина" maxLength={200} />
      <button type="submit" className="btn-line h-9 px-3 text-sm" disabled={pending || !points || reason.trim().length < 3}>
        Начислить
      </button>
      {msg ? <span className={`text-sm ${msg.ok ? "text-ok" : "text-danger"}`} role="status">{msg.text}</span> : null}
    </form>
  );
}
