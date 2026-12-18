import "dotenv/config";
import { expect, test, type Page } from "@playwright/test";

const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL ?? "admin@kotlid.local";
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? "admin-password-123";

async function signInAdmin(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Почта").fill(ADMIN_EMAIL);
  await page.getByLabel("Пароль").fill(ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Войти" }).click();
  await expect(page.getByRole("heading", { name: "Мини-админка" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Журнал администратора" })).toBeVisible(); // body streamed in
}

test("admin: creates a group, invites a teacher, assigns them, changes the threshold", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "one run is enough");
  const run = Date.now().toString(36);
  const group = `E2E ${run}`;
  const email = `e2e-teacher-${run}@test.local`;
  const teacherName = "Елена Тестовая";

  await signInAdmin(page);

  // 1) group
  await page.getByLabel("Название новой группы").fill(group);
  await page.getByRole("button", { name: "Создать группу" }).click();
  await expect(page.getByRole("status").filter({ hasText: `Группа «${group}» создана` })).toBeVisible();
  const groupRow = page.locator("#groups li").filter({ hasText: group });
  await expect(groupRow).toContainText("нет преподавателя");

  // 2) teacher + invitation email
  await page.getByLabel("Имя и фамилия").fill(teacherName);
  await page.locator("#teachers").getByLabel("Почта").fill(email);
  await page.getByRole("button", { name: "Создать и пригласить" }).click();
  await expect(page.getByRole("status").filter({ hasText: `отправлено на ${email}` })).toBeVisible();
  const teacherRow = page.locator("#teachers li").filter({ hasText: email });
  await expect(teacherRow).toContainText("ещё не задал(а) пароль");

  await expect
    .poll(async () => {
      const res = await page.request.get(`http://localhost:8025/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`);
      const body = (await res.json()) as { messages: { Subject: string }[] };
      return body.messages[0]?.Subject ?? null;
    })
    .toBe("CatHead: вас пригласили преподавателем");

  // 3) assign
  await teacherRow.getByLabel(`Группа для ${teacherName}`).selectOption({ label: group });
  await teacherRow.getByRole("button", { name: `Закрепить ${teacherName} за группой` }).click();
  await expect(teacherRow.getByRole("button", { name: `Открепить ${teacherName} от группы ${group}` })).toBeVisible();
  await expect(groupRow).toContainText(`преподаватели: ${teacherName}`);

  // 4) threshold
  const threshold = page.getByLabel("Порог среднего рейтинга команды (0–100)");
  const original = await threshold.inputValue();
  const next = original === "55" ? "60" : "55";
  await threshold.fill("101");
  // the browser blocks out-of-range values before they reach the server (which validates again — int tests)
  expect(await threshold.evaluate((el: HTMLInputElement) => el.checkValidity())).toBe(false);
  await threshold.fill(next);
  await page.getByRole("button", { name: "Сохранить порог" }).click();
  await expect(page.getByRole("status").filter({ hasText: `Порог теперь ${next}` })).toBeVisible();

  // 5) idempotent publish
  await page.getByRole("button", { name: "Опубликовать из исходников" }).click();
  await expect(page.getByRole("status", { name: "Результат публикации" })).toContainText("без изменений");

  await page.reload();
  await expect(page.getByLabel("Порог среднего рейтинга команды (0–100)")).toHaveValue(next);
  const journal = page.locator("#journal");
  await expect(journal).toContainText(`изменил(а) порог команды: ${original} → ${next}`);
  await expect(journal).toContainText(`закрепил(а) ${teacherName} за группой «${group}»`);
  await expect(journal).toContainText(`создал(а) преподавателя ${teacherName} (${email})`);
  await expect(journal).toContainText(`создал(а) группу «${group}»`);
  await page.locator("#modules details").first().locator("summary").click();
  await page.screenshot({ path: "test-results/admin-desktop.png", fullPage: true });

  // leave the demo threshold as it was
  await page.getByLabel("Порог среднего рейтинга команды (0–100)").fill(original);
  await page.getByRole("button", { name: "Сохранить порог" }).click();
  await expect(page.getByRole("status").filter({ hasText: `Порог теперь ${original}` })).toBeVisible();
});

test("admin page at 390 px; non-admins are turned away", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "viewport is set explicitly");
  await page.setViewportSize({ width: 390, height: 844 });
  await signInAdmin(page);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await page.screenshot({ path: "test-results/admin-mobile.png", fullPage: true });

  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByLabel("Почта").fill("teacher@kotlid.local");
  await page.getByLabel("Пароль").fill("kotlid-demo-123");
  await page.getByRole("button", { name: "Войти" }).click();
  await expect(page.getByRole("heading", { name: "Кабинет преподавателя" })).toBeVisible();
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/teacher$/);
});
