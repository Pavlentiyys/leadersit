/**
 * FR-09: what may be attached. The type is decided here, by extension plus the file's first bytes —
 * never by the content type the browser claims.
 */

const MB = 1024 * 1024;
/** Vercel rejects request bodies over 4.5 MB; 4 MB leaves room for the rest of the form. */
export const MAX_FILE_BYTES = 4 * MB;
/** All files of one team together. */
export const TEAM_QUOTA_BYTES = 20 * MB;
export const MAX_NAME_LENGTH = 120;

type Signature = (head: Uint8Array) => boolean;
const starts =
  (...bytes: number[]): Signature =>
  (h) =>
    bytes.every((b, i) => h[i] === b);
const zip = starts(0x50, 0x4b);
/** Plain text: no NUL bytes in what we look at. */
const text: Signature = (h) => !h.includes(0);

const TYPES: Record<string, { mime: string; ok: Signature }> = {
  pdf: { mime: "application/pdf", ok: starts(0x25, 0x50, 0x44, 0x46) },
  png: { mime: "image/png", ok: starts(0x89, 0x50, 0x4e, 0x47) },
  jpg: { mime: "image/jpeg", ok: starts(0xff, 0xd8, 0xff) },
  jpeg: { mime: "image/jpeg", ok: starts(0xff, 0xd8, 0xff) },
  gif: { mime: "image/gif", ok: starts(0x47, 0x49, 0x46, 0x38) },
  webp: { mime: "image/webp", ok: (h) => starts(0x52, 0x49, 0x46, 0x46)(h) && h[8] === 0x57 && h[9] === 0x45 && h[10] === 0x42 && h[11] === 0x50 },
  docx: { mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", ok: zip },
  xlsx: { mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", ok: zip },
  pptx: { mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation", ok: zip },
  zip: { mime: "application/zip", ok: zip },
  txt: { mime: "text/plain; charset=utf-8", ok: text },
  md: { mime: "text/plain; charset=utf-8", ok: text },
  csv: { mime: "text/csv; charset=utf-8", ok: text },
};

/** For `<input accept>` and the hint under it. */
export const ACCEPT = Object.keys(TYPES)
  .map((e) => `.${e}`)
  .join(",");
export const ALLOWED_HINT = "PDF, картинки, Word, Excel, PowerPoint, текст, ZIP";

/** The bare name, without a path or control characters, short enough to show. Null if nothing is left. */
export function cleanFileName(raw: string): string | null {
  const base = raw.split(/[\\/]/).pop() ?? "";
  // control characters, bidi overrides (they disguise «exe» as «txt») and quotes
  const name = base
    .normalize("NFC")
    .replace(/[\u0000-\u001f\u007f‎‏‪-‮⁦-⁩"]/g, "")
    .trim();
  const dot = name.lastIndexOf(".");
  if (dot <= 0) return null;
  const ext = name.slice(dot);
  return name.slice(0, dot).slice(0, MAX_NAME_LENGTH - ext.length) + ext;
}

export type FileCheck = { ok: true; name: string; mime: string } | { ok: false; error: string };

export function checkFile(f: { name: string; size: number; head: Uint8Array }): FileCheck {
  if (f.size === 0) return { ok: false, error: "Файл пустой" };
  if (f.size > MAX_FILE_BYTES) return { ok: false, error: `Файл больше ${MAX_FILE_BYTES / MB} МБ` };
  const name = cleanFileName(f.name);
  const type = name ? TYPES[name.slice(name.lastIndexOf(".") + 1).toLowerCase()] : undefined;
  if (!name || !type) return { ok: false, error: `Такой тип файла нельзя прикрепить. Подойдут: ${ALLOWED_HINT}` };
  if (!type.ok(f.head)) return { ok: false, error: "Содержимое файла не совпадает с его расширением" };
  return { ok: true, name, mime: type.mime };
}

/** 1 536 → «1,5 КБ». */
export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} Б`;
  const [v, unit] = bytes < MB ? [bytes / 1024, "КБ"] : [bytes / MB, "МБ"];
  return `${v.toLocaleString("ru-RU", { maximumFractionDigits: v < 10 ? 1 : 0 })} ${unit}`;
}
