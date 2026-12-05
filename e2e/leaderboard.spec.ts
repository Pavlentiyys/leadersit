import { expect, test, type Page } from "@playwright/test";

async function signIn(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Почта").fill(email);
  await page.getByLabel("Пароль").fill("kotlid-demo-123");
  await page.getByRole("button", { name: "Войти" }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

test("student opens the leaderboard from the nav and sees their own row highlighted", async ({ page }, info) => {
  const mobile = info.project.name === "mobile";
  // desktop → student2 (boris_dev), mobile → student3 (vera_qa): both own a cat after global setup
  const [email, nickname] = mobile ? ["student3@kotlid.local", "vera_qa"] : ["student2@kotlid.local", "boris_dev"];
  await signIn(page, email);
  await expect(page).toHaveURL(/\/map$/);

  // the top nav on desktop; the bottom tab bar on phones
  const nav = page.getByRole("navigation", { name: "Разделы" });
  await expect(nav).toBeVisible();
  if (mobile) expect((await nav.boundingBox())!.y).toBeGreaterThan(page.viewportSize()!.height / 2);
  await expect(nav.getByRole("link", { name: "Курс" })).toHaveAttribute("aria-current", "page");
  await nav.getByRole("link", { name: "Рейтинг" }).click();
  await expect(page).toHaveURL(/\/leaderboard$/);
  await expect(page.getByRole("heading", { name: "Рейтинг", level: 1 })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Рейтинг" })).toHaveAttribute("aria-current", "page");

  const group = page.getByRole("region", { name: "Моя группа" });
  const mine = group.locator("li[aria-current='true']");
  await expect(mine).toHaveCount(1);
  await expect(mine).toContainText(nickname);
  await expect(mine).toContainText("ты");
  await expect(mine).toContainText(/уровень \d+/);
  await expect(mine.locator("svg[data-breed='british']")).toBeVisible(); // the cat badge, not a canvas
  await expect(group.locator("canvas")).toHaveCount(0); // (the previous route may stay mounted hidden, so scope to the board)

  // privacy: nicknames only — no real names or emails of anyone
  const text = await page.getByRole("main").innerText();
  for (const leak of ["Анна Иванова", "Борис Петров", "Вера Сидорова", "@kotlid.local"]) expect(text).not.toContain(leak);

  const groups = page.getByRole("region", { name: "Группы курса" });
  await expect(groups.locator("li[aria-current='true']")).toContainText("Демо-группа");

  // no sideways scrolling, nothing hidden under the tab bar
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  if (mobile) {
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: "test-results/leaderboard-390.png", fullPage: true });
  } else {
    await page.screenshot({ path: "test-results/leaderboard-1440.png", fullPage: true });
  }
});

test("teacher sees the group's XP leaderboard with real names", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "one run is enough");
  await signIn(page, "teacher@kotlid.local");
  const board = page.getByRole("region", { name: "Рейтинг по опыту: Демо-группа" });
  await expect(board.getByRole("heading", { name: "Рейтинг по опыту (XP)" })).toBeVisible();
  const rows = board.locator("tbody tr");
  await expect(rows).toHaveCount(3);
  await expect(board.getByRole("row", { name: /Борис Петров/ })).toContainText("boris_dev");
  await expect(board.getByRole("row", { name: /Анна Иванова/ })).toBeVisible();
  await board.scrollIntoViewIfNeeded();
  await board.screenshot({ path: "test-results/teacher-xp-board.png" });
});
