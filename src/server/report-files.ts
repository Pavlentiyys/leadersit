import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import PDFDocument from "pdfkit";
import writeExcelFile from "write-excel-file/node";
import { mskDay, type Figures } from "@/domain/analytics";
import { DUE_LABEL, type Report } from "@/server/services/analytics";

/** FR-11: the analytics report as Excel and PDF files. Both only lay out a `Report`; they compute nothing. */

const TEAM_STATUS: Record<string, string> = { forming: "собирается", active: "работает", needs_adjustment: "нужна корректировка" };
const stamp = new Intl.DateTimeFormat("ru-RU", { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Moscow" });
const day = new Intl.DateTimeFormat("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Moscow" });
const pct = (n: number | null) => (n === null ? "—" : `${n}%`);
const num = (n: number | null) => (n === null ? "—" : n.toLocaleString("ru-RU"));
const CAVEAT = "Активность в чате — количественный показатель: сама по себе она не доказывает качество работы. Оценку подтверждает преподаватель.";

const scopeLine = (r: Report) => (r.team ? `Группа «${r.group.name}», команда «${r.team.name}»` : `Группа «${r.group.name}», все команды`);

const SUMMARY: [string, (f: Figures) => string | number][] = [
  ["Создано задач", (f) => f.created],
  ["Завершено задач", (f) => f.completed],
  ["Завершено в срок", (f) => (f.onTimePct === null ? "—" : `${f.onTimePct}% (${f.onTime} из ${f.withDeadline})`)],
  ["Сейчас в работе", (f) => f.open],
  ["Сейчас просрочено", (f) => f.overdue],
  ["Сообщений в чате", (f) => f.messages],
  ["Комментариев к задачам", (f) => f.comments],
];

/** File name: cathead-<scope>-<date>; ASCII only, so every browser keeps it. */
export const reportName = (r: Report, ext: "xlsx" | "pdf") => `cathead-${r.team ? "team" : "group"}-report-${mskDay(r.generatedAt)}.${ext}`;

/* ───────── Excel ───────── */

type Cell = { value?: string | number | Date | null; fontWeight?: "bold"; backgroundColor?: string; textColor?: string; format?: string; wrap?: boolean; align?: "left" | "right"; fontSize?: number };

export async function reportXlsx(r: Report): Promise<Buffer> {
  const head = (labels: string[]): Cell[] => labels.map((value) => ({ value, fontWeight: "bold", backgroundColor: "#E9E4D8", wrap: true }));
  // dates go in as Moscow wall-clock days: a spreadsheet has no time zones
  const date = (d: Date | null): Cell => (d ? { value: new Date(`${mskDay(d)}T00:00:00Z`), format: "dd.mm.yyyy", align: "left" } : { value: "—" });
  const text = (value: string): Cell => ({ value });
  const n = (value: number): Cell => ({ value });

  const summary: Cell[][] = [
    [{ value: "CatHead — отчёт о работе команд", fontWeight: "bold", fontSize: 14 }],
    [text(scopeLine(r))],
    [text(`Период: ${r.period.label}`)],
    [text(`Сформирован: ${stamp.format(r.generatedAt)} (МСК)`)],
    [],
    head(["Показатель", "Значение"]),
    ...SUMMARY.map(([label, f]): Cell[] => [text(label), { value: f(r.total), align: "left" }]),
    [],
    head(["Команда", "Состояние", "Участников", "Средний рейтинг", "Создано", "Завершено", "В срок", "В работе", "Просрочено", "Сообщений"]),
    ...r.teams.map((t): Cell[] => [text(t.name), text(TEAM_STATUS[t.status] ?? t.status), n(t.members), t.rating === null ? text("—") : n(t.rating), n(t.figures.created), n(t.figures.completed), text(pct(t.figures.onTimePct)), n(t.figures.open), n(t.figures.overdue), n(t.figures.messages)]),
    [],
    [text(CAVEAT)],
  ];
  const students: Cell[][] = [
    head(["Студент", "Ник", "Команда", "Рейтинг", "Завершено задач", "В срок", "В работе", "Просрочено", "Сообщений", "Комментариев"]),
    ...r.students.map((s): Cell[] => [text(s.name), text(s.nickname), text(s.team), n(s.rating), n(s.figures.completed), text(pct(s.figures.onTimePct)), n(s.figures.open), n(s.figures.overdue), n(s.figures.messages), n(s.figures.comments)]),
  ];
  const tasks: Cell[][] = [
    head(["Команда", "№", "Задача", "Статус", "Ответственный", "Создана", "Срок", "Завершена", "Соблюдение срока"]),
    ...r.tasks.map((t): Cell[] => [text(t.team), n(t.number), { value: t.title, wrap: true }, text(t.status), text(t.assignee), date(t.createdAt), date(t.deadline), date(t.doneAt), text(DUE_LABEL[t.due])]),
  ];
  const widths = (...w: number[]) => w.map((width) => ({ width }));
  const out = await writeExcelFile([
    { sheet: "Сводка", data: summary, columns: widths(30, 22, 12, 12, 11, 11, 11, 11, 12, 12) },
    { sheet: "Студенты", data: students, columns: widths(26, 18, 20, 10, 12, 10, 11, 12, 12, 14), stickyRowsCount: 1 },
    { sheet: "Задачи", data: tasks, columns: widths(20, 6, 46, 14, 24, 12, 12, 12, 16), stickyRowsCount: 1 },
  ]).toBuffer();
  return Buffer.from(out);
}

/* ───────── PDF ───────── */

const INK = "#1b2445";
const SOFT = "#525a78";
const RULE = "#d9d4c8";
const HEAD = "#f1ede3";

// traced into the deployment by `outputFileTracingIncludes` in next.config.ts
const font = (file: string) => readFile(path.join(process.cwd(), "src/assets/fonts", file));

export async function reportPdf(r: Report): Promise<Buffer> {
  const [regular, bold] = await Promise.all([font("Onest-Regular.ttf"), font("Onest-Bold.ttf")]);
  const doc = new PDFDocument({ size: "A4", layout: "landscape", margins: { top: 40, bottom: 48, left: 40, right: 40 }, bufferPages: true, font: regular as unknown as string, info: { Title: "CatHead — отчёт о работе команд", Author: "CatHead" } });
  const chunks: Buffer[] = [];
  const finished = new Promise<Buffer>((resolve, reject) => {
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
  doc.registerFont("r", regular).registerFont("b", bold);
  const { left, right, bottom } = doc.page.margins;
  const width = doc.page.width - left - right;

  doc.font("b").fontSize(20).fillColor(INK).text("Отчёт о работе команд");
  doc.font("r").fontSize(10.5).fillColor(SOFT).text(`${scopeLine(r)} · период: ${r.period.label}`).text(`Сформирован ${stamp.format(r.generatedAt)} (МСК)`);
  doc.moveDown(1);

  // headline figures in one row
  const top = doc.y;
  const cell = width / SUMMARY.length;
  SUMMARY.forEach(([label, f], i) => {
    const x = left + i * cell;
    const [big, small] = String(f(r.total)).split(" ("); // «67% (2 из 3)» → the share large, the count under it
    doc.font("b").fontSize(18).fillColor(INK).text(big, x, top, { width: cell - 8, lineBreak: false });
    doc.font("r").fontSize(8.5).fillColor(SOFT).text(small ? `${label}, ${small.replace(")", "")}` : label, x, top + 24, { width: cell - 14 });
  });
  doc.x = left;
  doc.y = top + 58;

  const table = (title: string, head: string[], widths: number[], rows: string[][], rightFrom: number, empty: string) => {
    // a heading never stays alone at the foot of a page
    if (doc.y > doc.page.height - bottom - 90) doc.addPage();
    doc.font("b").fontSize(13).fillColor(INK).text(title, left, doc.y);
    doc.moveDown(0.4);
    if (!rows.length) {
      doc.font("r").fontSize(9.5).fillColor(SOFT).text(empty);
      doc.moveDown(1);
      return;
    }
    const sum = widths.reduce((a, b) => a + b, 0);
    const cols = widths.map((w) => (w / sum) * width);
    const pad = 5;
    const inner = (i: number) => cols[i] - pad * 2;
    const row = (cells: string[], header: boolean) => {
      doc.font(header ? "b" : "r").fontSize(header ? 8.5 : 9);
      const h = Math.max(...cells.map((c, i) => doc.heightOfString(c, { width: inner(i) }))) + pad * 2;
      if (doc.y + h > doc.page.height - bottom) {
        doc.addPage();
        if (!header) row(head, true);
        doc.font(header ? "b" : "r").fontSize(header ? 8.5 : 9);
      }
      const y = doc.y;
      if (header) doc.rect(left, y, width, h).fill(HEAD);
      let x = left;
      cells.forEach((c, i) => {
        doc.fillColor(header ? SOFT : INK).text(c, x + pad, y + pad, { width: inner(i), align: i >= rightFrom ? "right" : "left" });
        x += cols[i];
      });
      doc.moveTo(left, y + h).lineTo(left + width, y + h).lineWidth(0.5).strokeColor(RULE).stroke();
      doc.x = left;
      doc.y = y + h;
    };
    row(head, true);
    rows.forEach((c) => row(c, false));
    doc.moveDown(1.2);
  };

  table(
    "Команды",
    ["Команда", "Состояние", "Участников", "Ср. рейтинг", "Создано", "Завершено", "В срок", "В работе", "Просрочено", "Сообщений"],
    [20, 18, 11, 11, 9, 10, 9, 9, 11, 11],
    r.teams.map((t) => [t.name, TEAM_STATUS[t.status] ?? t.status, String(t.members), num(t.rating), String(t.figures.created), String(t.figures.completed), pct(t.figures.onTimePct), String(t.figures.open), String(t.figures.overdue), String(t.figures.messages)]),
    2,
    "В группе пока нет команд.",
  );
  table(
    "Студенты",
    ["Студент", "Команда", "Рейтинг", "Завершено", "В срок", "В работе", "Просрочено", "Сообщений", "Комментариев"],
    [24, 18, 9, 10, 9, 9, 11, 11, 13],
    r.students.map((s) => [s.name, s.team, String(s.rating), String(s.figures.completed), pct(s.figures.onTimePct), String(s.figures.open), String(s.figures.overdue), String(s.figures.messages), String(s.figures.comments)]),
    2,
    "Студентов пока нет.",
  );
  table(
    "Задачи",
    ["Команда", "Задача", "Статус", "Ответственный", "Создана", "Срок", "Завершена", "Соблюдение срока"],
    [14, 34, 11, 17, 10, 10, 10, 13],
    r.tasks.map((t) => [t.team, `#${t.number} ${t.title}`, t.status, t.assignee, day.format(t.createdAt), t.deadline ? day.format(t.deadline) : "—", t.doneAt ? day.format(t.doneAt) : "—", DUE_LABEL[t.due]]),
    99,
    "За этот период задач не было.",
  );
  doc.font("r").fontSize(8.5).fillColor(SOFT);
  if (doc.y + doc.heightOfString(CAVEAT, { width }) > doc.page.height - bottom) doc.addPage();
  doc.text(CAVEAT, left, doc.y, { width });

  const pages = doc.bufferedPageRange();
  for (let i = 0; i < pages.count; i++) {
    doc.switchToPage(i);
    doc.page.margins.bottom = 0; // the footer sits inside the bottom margin; without this pdfkit starts a new page
    doc.font("r").fontSize(8).fillColor(SOFT).text(`CatHead · ${i + 1} из ${pages.count}`, left, doc.page.height - 32, { width, align: "right", lineBreak: false });
  }
  doc.end();
  return finished;
}
