"use client";
import { File as FileIcon, Paperclip, X } from "@phosphor-icons/react";
import { ACCEPT, ALLOWED_HINT, checkFile, formatSize } from "@/domain/files";

export type TeamFile = { id: string; name: string; size: number };
type Result = { ok: true } | { ok: false; error: string };

/** Checks the file here first (no upload wasted on a refusal), then sends it; the server checks again. */
export async function uploadFile(file: File, to: { taskId: string } | { teamId: string; body: string }): Promise<Result> {
  const check = checkFile({ name: file.name, size: file.size, head: new Uint8Array(await file.slice(0, 512).arrayBuffer()) });
  if (!check.ok) return check;
  const form = new FormData();
  for (const [k, v] of Object.entries(to)) form.set(k, v);
  form.set("file", file);
  try {
    const res = await fetch("/api/files", { method: "POST", body: form });
    return (await res.json()) as Result;
  } catch {
    return { ok: false, error: "Не удалось загрузить файл — проверь интернет и попробуй ещё раз" };
  }
}

/** A file to download. `onRemove` adds the cross. */
export function FileChip({ file, onRemove, inverse = false, disabled = false }: { file: TeamFile; onRemove?: () => void; inverse?: boolean; disabled?: boolean }) {
  return (
    <span className={`inline-flex max-w-full items-center gap-2 rounded-full py-1 pr-3 pl-2.5 text-sm ${inverse ? "bg-on-ink/15 text-on-ink" : "bg-bath text-ink"}`}>
      <FileIcon size={18} weight="bold" className="shrink-0" aria-hidden="true" />
      <a href={`/api/files/${file.id}`} download={file.name} className="min-w-0 truncate font-semibold underline decoration-current/40 hover:decoration-current">
        {file.name}
      </a>
      <span className={`shrink-0 text-xs tnum ${inverse ? "text-on-ink/80" : "text-ink-soft"}`}>{formatSize(file.size)}</span>
      {onRemove ? (
        <button type="button" onClick={onRemove} disabled={disabled} className="-mr-1.5 grid size-7 shrink-0 place-items-center rounded-full hover:bg-ink-pool/10" aria-label={`Удалить файл ${file.name}`}>
          <X size={14} weight="bold" />
        </button>
      ) : null}
    </span>
  );
}

/** A button that opens the file dialog. */
export function FilePicker({ onPick, disabled, label, compact = false }: { onPick: (f: File) => void; disabled?: boolean; label: string; compact?: boolean }) {
  return (
    <label
      title={`До 4 МБ: ${ALLOWED_HINT}`}
      className={`relative cursor-pointer focus-within:outline-3 focus-within:outline-offset-3 focus-within:outline-coral ${compact ? "grid size-[3.25rem] shrink-0 place-items-center rounded-full border-[1.5px] border-ink-pool text-ink-pool hover:bg-ink-pool/6" : "btn-line btn-sm self-start"} ${disabled ? "pointer-events-none opacity-55" : ""}`}
    >
      <Paperclip size={compact ? 22 : 18} weight="bold" aria-hidden="true" />
      <span className={compact ? "sr-only" : undefined}>{label}</span>
      <input
        type="file"
        className="absolute inset-0 cursor-pointer opacity-0"
        accept={ACCEPT}
        disabled={disabled}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = ""; // picking the same file again must fire again
          if (f) onPick(f);
        }}
      />
    </label>
  );
}
