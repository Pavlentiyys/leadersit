import { describe, expect, it } from "vitest";
import { checkFile, cleanFileName, formatSize, MAX_FILE_BYTES } from "./files";

const bytes = (...b: number[]) => Uint8Array.from(b);
const PDF = bytes(0x25, 0x50, 0x44, 0x46, 0x2d);
const ZIP = bytes(0x50, 0x4b, 3, 4);
const TXT = new TextEncoder().encode("Привет, коты");

describe("attachments: what may be uploaded", () => {
  it("takes the type from the extension and the content together", () => {
    expect(checkFile({ name: "План.PDF", size: 10, head: PDF })).toEqual({ ok: true, name: "План.PDF", mime: "application/pdf" });
    expect(checkFile({ name: "отчёт.docx", size: 10, head: ZIP })).toMatchObject({ ok: true });
    expect(checkFile({ name: "заметки.md", size: 10, head: TXT })).toMatchObject({ ok: true, mime: "text/plain; charset=utf-8" });
  });

  it("refuses a file whose content doesn't match its extension", () => {
    expect(checkFile({ name: "фото.png", size: 10, head: PDF })).toMatchObject({ ok: false, error: expect.stringMatching(/не совпадает/) });
    expect(checkFile({ name: "вирус.txt", size: 10, head: bytes(0x4d, 0x5a, 0, 0) })).toMatchObject({ ok: false }); // a Windows program
  });

  it.each(["script.html", "page.svg", "run.exe", "a.js", "без расширения", ".env", ""])("refuses %j", (name) => {
    expect(checkFile({ name, size: 10, head: TXT }).ok).toBe(false);
  });

  it("limits the size, inclusive", () => {
    expect(checkFile({ name: "a.pdf", size: 0, head: PDF })).toMatchObject({ ok: false, error: "Файл пустой" });
    expect(checkFile({ name: "a.pdf", size: MAX_FILE_BYTES, head: PDF }).ok).toBe(true);
    expect(checkFile({ name: "a.pdf", size: MAX_FILE_BYTES + 1, head: PDF })).toMatchObject({ ok: false, error: "Файл больше 4 МБ" });
  });

  it("keeps only a safe name", () => {
    expect(cleanFileName("../../etc/отчёт.pdf")).toBe("отчёт.pdf");
    expect(cleanFileName("C:\\temp\\a.pdf")).toBe("a.pdf");
    expect(cleanFileName('a"\r\nSet-Cookie: x.pdf')).toBe("aSet-Cookie: x.pdf");
    expect(cleanFileName("счёт\u202efdp.exe.pdf")).toBe("счётfdp.exe.pdf"); // bidi override removed
    expect(cleanFileName(`${"я".repeat(300)}.pdf`)).toHaveLength(120);
  });

  it("formats sizes for people", () => {
    expect([512, 1536, 20 * 1024, 4 * 1024 * 1024].map(formatSize)).toEqual(["512 Б", "1,5 КБ", "20 КБ", "4 МБ"]);
  });
});
