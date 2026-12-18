import "dotenv/config";
import { readFile } from "node:fs/promises";
import { expect, test, type Browser, type Page } from "@playwright/test";
import postgres from "postgres";

/** ТЗ P1 through the interface: FR-09 files, FR-14 / TC-08 edit lock, FR-12 peer-review, FR-10/11 analytics and export. */

async function login(browser: Browser, email: string, viewport = { width: 1440, height: 900 }): Promise<Page> {
  const page = await (await browser.newContext({ viewport })).newPage();
  await page.goto("/login");
  await page.getByLabel("Почта").fill(email);
  await page.getByLabel("Пароль").fill("kotlid-demo-123");
  await page.getByRole("button", { name: "Войти" }).click();
  await page.waitForURL(/\/(map|teacher|onboarding\/cat)$/);
  return page;
}

const noSidewaysScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
const PDF = Buffer.concat([Buffer.from("%PDF-1.7\n"), Buffer.alloc(2000, 7)]);
const TEAM = "Котозавод";

// the demo students are free again for team.spec.ts (one team per student)
test.afterAll(async () => {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
  await sql`delete from peer_rounds where title = 'Проверка раунда'`;
  await sql`delete from teams where name = ${TEAM}`;
  await sql.end();
});

test("ТЗ P1: files, edit lock (TC-08), peer-review, analytics and export", async ({ browser }, info) => {
  test.skip(info.project.name !== "desktop", "one run is enough; it checks the phone layout itself");
  test.slow();

  // a team of two
  const lead = await login(browser, "student2@kotlid.local");
  await lead.goto("/team");
  await lead.getByLabel("Название новой команды").fill(TEAM);
  await lead.getByRole("button", { name: "Создать и стать лидером" }).click();
  await expect(lead.getByRole("heading", { name: TEAM })).toBeVisible();
  const mate = await login(browser, "student3@kotlid.local");
  await mate.goto("/team");
  await mate.getByRole("listitem").filter({ hasText: TEAM }).getByRole("button", { name: "Подать заявку" }).click();
  await expect(mate.getByText("Заявка отправлена")).toBeVisible();
  await lead.reload();
  await lead.getByRole("tab", { name: /Состав/ }).click();
  await lead.getByRole("button", { name: "Принять" }).click();
  await expect(lead.getByRole("link", { name: "vera_qa", exact: true })).toBeVisible();
  await lead.getByRole("tab", { name: "Доска" }).click();
  await lead.getByLabel("Новая задача").fill("Собрать отчёт");
  await lead.getByRole("button", { name: "Добавить" }).click();
  const card = lead.getByRole("article").filter({ hasText: "Собрать отчёт" });
  await expect(card).toBeVisible();

  /* ── FR-09 ── */
  await card.getByRole("button", { name: /Собрать отчёт/ }).click();
  const dialog = lead.getByRole("dialog");
  await dialog.getByLabel("Прикрепить файл").setInputFiles({ name: "virus.exe", mimeType: "application/octet-stream", buffer: PDF });
  await expect(dialog.getByRole("alert")).toContainText("нельзя прикрепить");
  await dialog.getByLabel("Прикрепить файл").setInputFiles({ name: "План проекта.pdf", mimeType: "application/pdf", buffer: PDF });
  const link = dialog.getByRole("link", { name: "План проекта.pdf" });
  await expect(link).toBeVisible();
  await expect(dialog.getByText("прикрепил(а) файл «План проекта.pdf»")).toBeVisible();
  const [download] = await Promise.all([lead.waitForEvent("download"), link.click()]);
  expect(download.suggestedFilename()).toBe("План проекта.pdf");
  expect(Buffer.compare(await readFile((await download.path())!), PDF)).toBe(0);
  const fileUrl = (await link.getAttribute("href"))!;
  await dialog.getByRole("button", { name: "Закрыть" }).click();

  const outsider = await login(browser, "student1@kotlid.local");
  expect((await outsider.request.get(fileUrl)).status()).toBe(404); // another student, by direct link
  expect((await (await browser.newContext()).request.get(fileUrl)).status()).toBe(401); // nobody at all
  const own = await mate.request.get(fileUrl);
  expect([own.status(), own.headers()["content-disposition"]?.startsWith("attachment"), own.headers()["x-content-type-options"]]).toEqual([200, true, "nosniff"]);
  // a form on another site can't upload on the student's behalf
  const forged = await lead.request.post("/api/files", { headers: { origin: "https://evil.example" }, multipart: { teamId: crypto.randomUUID(), file: { name: "a.pdf", mimeType: "application/pdf", buffer: PDF } } });
  expect(forged.status()).toBe(403);

  await lead.getByRole("tab", { name: "Чат" }).click();
  await lead.getByLabel("Прикрепить файл").setInputFiles({ name: "схема.pdf", mimeType: "application/pdf", buffer: PDF });
  await expect(lead.getByText("Файл к сообщению: схема.pdf")).toBeVisible();
  await lead.getByRole("button", { name: "Отправить" }).click();
  await expect(lead.getByRole("link", { name: "схема.pdf" })).toBeVisible();
  await lead.getByRole("tab", { name: "Доска" }).click();

  /* ── FR-14 / TC-08: the teacher locks while the student has the board open ── */
  const teacher = await login(browser, "teacher@kotlid.local");
  await teacher.getByRole("link", { name: TEAM }).click();
  await expect(teacher.getByRole("heading", { name: TEAM })).toBeVisible();
  const lock = teacher.getByRole("region", { name: "Блокировка редактирования" });
  await lock.getByLabel("Причина, необязательно").fill("идёт проверка");
  await lock.getByRole("button", { name: /Заблокировать/ }).click();
  await expect(lock.getByText(/Доска и состав заблокированы/)).toBeVisible();

  await card.getByLabel("Статус").selectOption("done"); // the student's page doesn't know yet — the server refuses
  await expect(lead.getByRole("alert").filter({ hasText: "Преподаватель заблокировал изменения в команде: идёт проверка" })).toBeVisible();
  await lead.reload();
  await expect(lead.getByText("Причина: идёт проверка")).toBeVisible();
  await expect(lead.getByRole("region", { name: "Backlog" }).getByText("Собрать отчёт")).toBeVisible(); // it didn't move
  await expect(lead.getByLabel("Новая задача")).toHaveCount(0);
  await expect(card.getByLabel("Статус")).toBeDisabled();
  await lead.screenshot({ path: "test-results/lock-student.png" });

  await lock.getByRole("button", { name: "Разблокировать" }).click();
  await expect(lock.getByRole("button", { name: /Заблокировать/ })).toBeVisible();
  // one task: its card is frozen, the rest of the board isn't
  await teacher.getByRole("button", { name: /Собрать отчёт/ }).click();
  await teacher.getByRole("dialog").getByRole("button", { name: "Заблокировать задачу" }).click();
  await expect(teacher.getByRole("dialog").getByText("Задача заблокирована.")).toBeVisible();
  await lead.reload();
  await expect(card.getByText("заблокирована")).toBeVisible();
  await expect(card.getByLabel("Статус")).toBeDisabled();
  await lead.getByLabel("Новая задача").fill("Ещё одна задача");
  await lead.getByRole("button", { name: "Добавить" }).click();
  await expect(lead.getByRole("article").filter({ hasText: "Ещё одна задача" })).toBeVisible();
  await teacher.getByRole("dialog").getByRole("button", { name: "Разблокировать" }).click();
  await expect(teacher.getByRole("dialog").getByText("снял(а) блокировку")).toBeVisible();
  await teacher.screenshot({ path: "test-results/lock-teacher.png" });
  await lead.reload();
  await card.getByLabel("Статус").selectOption("done");
  await expect(lead.getByRole("region", { name: "Done" }).getByText("Собрать отчёт")).toBeVisible();

  /* ── FR-12 ── */
  await teacher.goto("/teacher");
  await teacher.getByRole("region", { name: "Демо-группа" }).getByRole("link", { name: "Peer-review" }).click();
  await teacher.getByLabel("Название").fill("Проверка раунда");
  await teacher.getByRole("button", { name: "Начать peer-review" }).click();
  await expect(teacher.getByText("Сдано 0 из 2")).toBeVisible();

  await lead.goto("/team");
  await expect(lead.getByText("Осталось написать 1 отзыв.")).toBeVisible();
  await lead.getByRole("link", { name: "Написать" }).click();
  const review = lead.getByRole("form", { name: "vera_qa" });
  await review.getByRole("button", { name: "Сдать отзыв" }).click();
  await expect(review.getByRole("alert")).toBeVisible(); // scores are required
  for (const [c, n] of [["Вклад", 5], ["Надёжность", 4], ["Общение", 5], ["Поддержка", 4]] as const) await review.getByLabel(`${c}: ${n} из 5`).check({ force: true });
  await review.getByLabel("Что получается хорошо").fill("Всегда находит ошибки раньше всех");
  await review.getByRole("button", { name: "Сдать отзыв" }).click();
  await expect(review.getByText("Отзыв сдан")).toBeVisible();
  await lead.setViewportSize({ width: 390, height: 844 });
  expect(await noSidewaysScroll(lead)).toBe(true);
  await lead.screenshot({ path: "test-results/reviews-390.png", fullPage: true });

  await mate.goto("/reviews");
  await expect(mate.getByText("Пока пусто: отзывы видны после завершения раунда.")).toBeVisible();
  await teacher.reload();
  teacher.once("dialog", (d) => void d.accept());
  await teacher.getByRole("button", { name: "Завершить и показать результаты" }).click();
  await expect(teacher.getByRole("heading", { name: "Завершённые" })).toBeVisible();
  await teacher.getByText("Прочитать отзывы").click();
  await expect(teacher.getByText("Борис Петров:")).toBeVisible(); // the teacher sees who wrote it
  await teacher.screenshot({ path: "test-results/peer-teacher.png", fullPage: true });
  await mate.reload();
  await expect(mate.getByText("Всегда находит ошибки раньше всех")).toBeVisible();
  await expect(mate.getByText("4,5", { exact: true }).first()).toBeVisible();
  await expect(mate.getByText("boris_dev")).toHaveCount(0); // the student doesn't

  /* ── FR-10, FR-11 ── */
  await teacher.getByRole("link", { name: "Аналитика и отчёты" }).click();
  await expect(teacher.getByRole("heading", { name: "Студенты" })).toBeVisible();
  const row = teacher.getByRole("row", { name: new RegExp(TEAM) }).first();
  await expect(row).toBeVisible();
  await teacher.getByLabel("Команда").selectOption({ label: TEAM });
  await teacher.getByRole("button", { name: "Показать" }).click();
  await expect(teacher.getByText(`Команда «${TEAM}», последние 30 дней`)).toBeVisible();
  const tiles = teacher.getByRole("region", { name: "Главные показатели" });
  await expect(tiles.locator("div").filter({ hasText: /^Создано задач2$/ })).toBeVisible();
  await expect(tiles.locator("div").filter({ hasText: /^Завершено задач1$/ })).toBeVisible();
  await expect(teacher.getByRole("cell", { name: "Анна Иванова" })).toHaveCount(0); // not in the team
  await teacher.screenshot({ path: "test-results/analytics-1440.png", fullPage: true });
  for (const [name, type, magic] of [["Excel", "spreadsheetml", "PK"], ["PDF", "application/pdf", "%PDF"]] as const) {
    const href = (await teacher.getByRole("link", { name }).getAttribute("href"))!;
    expect(href).toContain("team="); // the export follows the filter
    const res = await teacher.request.get(href);
    expect([res.status(), res.headers()["content-type"].includes(type), (await res.body()).subarray(0, magic.length).toString()]).toEqual([200, true, magic]);
    expect((await lead.request.get(href)).status()).toBe(403);
  }
  await teacher.setViewportSize({ width: 390, height: 844 });
  expect(await noSidewaysScroll(teacher)).toBe(true);
  await teacher.screenshot({ path: "test-results/analytics-390.png", fullPage: true });

  // FR-08: all of it is in the journal
  await teacher.goto("/teacher");
  for (const line of ["заблокировал(а) команду", "прикрепил(а) файл", "начал(а) peer-review", "завершил(а) peer-review", "выгрузил(а) отчёт"]) await expect(teacher.getByText(line).first()).toBeVisible();
});
