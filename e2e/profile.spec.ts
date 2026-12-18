import { expect, test, type Browser, type Page } from "@playwright/test";

/**
 * FR-02 profile — ТЗ TC-01 (student edits the profile, changes are saved) and TC-10 (after
 * signing in again the data is still there), plus who sees what: a classmate gets skills and
 * «о себе» without the real name, the group's teacher gets everything.
 * Global setup empties the demo students' profiles and restores their seed names.
 */

async function signIn(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Почта").fill(email);
  await page.getByLabel("Пароль").fill("kotlid-demo-123");
  await page.getByRole("button", { name: "Войти" }).click();
  await page.waitForURL(/\/(map|teacher|onboarding\/cat)$/);
}

async function freshPage(browser: Browser, email: string) {
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  await signIn(page, email);
  return page;
}

const ABOUT = "Хочу делать бэкенд и разбираться в данных.\nВ команде могу взять SQL и отчёты.";

test("TC-01 / TC-10: a student edits the profile; it survives a reload and a new sign-in; classmates and the teacher see it", async ({ page, browser }, info) => {
  test.skip(info.project.name !== "desktop", "the phone run is below");
  test.slow();
  await signIn(page, "student2@kotlid.local");
  await page.getByRole("navigation", { name: "Разделы" }).getByRole("link", { name: "Профиль" }).click();
  await expect(page).toHaveURL(/\/profile$/);
  await expect(page.getByRole("heading", { name: "Профиль", level: 1 })).toBeVisible();

  const form = page.getByRole("form", { name: "Редактирование профиля" });
  await expect(form.getByLabel("Имя")).toHaveValue("Борис");
  await expect(form.getByLabel("Фамилия")).toHaveValue("Петров");
  const save = form.getByRole("button", { name: "Сохранить профиль" });
  await expect(save).toBeDisabled(); // nothing to save yet

  // validation: an empty name is refused with the reason, and nothing is stored
  await form.getByLabel("Имя").fill("   ");
  await save.click();
  await expect(form.getByRole("alert")).toContainText("Нужно имя");
  await expect(form.getByLabel("Имя")).toHaveAttribute("aria-invalid", "true");
  await form.getByLabel("Имя").fill("Борис");

  // skills: typed with Enter, a duplicate in another case is ignored, one from the suggestions
  const newSkill = form.getByLabel("Новый навык");
  await newSkill.fill("SQL");
  await newSkill.press("Enter");
  await newSkill.fill("sql");
  await newSkill.press("Enter");
  await form.getByRole("group", { name: "Быстро добавить" }).getByRole("button", { name: "+ Backend" }).click();
  const chosen = form.getByRole("list", { name: "Выбранные навыки" });
  await expect(chosen.getByRole("listitem")).toHaveText(["SQL", "Backend"]);
  await form.getByRole("button", { name: "Убрать навык «Backend»" }).click();
  await form.getByRole("group", { name: "Быстро добавить" }).getByRole("button", { name: "+ Python" }).click();
  await form.getByLabel("О себе").fill(ABOUT);
  await expect(form.getByText(`${ABOUT.length} / 280`)).toBeVisible();
  await save.click();
  await expect(form.getByRole("status")).toContainText("Сохранено");
  await expect(save).toBeDisabled();

  // the preview is what classmates get: skills and «о себе», no real name
  const preview = page.getByRole("region", { name: "Так тебя видят однокурсники" });
  await expect(preview.getByTestId("profile-skills").getByRole("listitem")).toHaveText(["SQL", "Python"]);
  await expect(preview.getByTestId("profile-about")).toHaveText(ABOUT);
  await expect(preview).not.toContainText("Петров");

  // TC-01: saved — a reload shows the same
  await page.reload();
  await expect(form.getByRole("list", { name: "Выбранные навыки" }).getByRole("listitem")).toHaveText(["SQL", "Python"]);
  await expect(form.getByLabel("О себе")).toHaveValue(ABOUT);
  await page.screenshot({ path: "test-results/profile-1440.png", fullPage: true });

  // TC-10: sign out, sign in again — still there
  await page.getByRole("button", { name: "Выйти" }).click();
  await page.waitForURL(/\/login$/);
  await signIn(page, "student2@kotlid.local");
  await page.goto("/profile");
  await expect(form.getByRole("list", { name: "Выбранные навыки" }).getByRole("listitem")).toHaveText(["SQL", "Python"]);
  await expect(form.getByLabel("О себе")).toHaveValue(ABOUT);

  // a classmate opens it from the leaderboard: skills yes, real name and rating no
  const mate = await freshPage(browser, "student3@kotlid.local");
  await mate.goto("/leaderboard");
  await mate.getByRole("region", { name: "Моя группа" }).getByRole("link", { name: "boris_dev" }).click();
  await expect(mate).toHaveURL(/\/u\/boris_dev$/);
  const card = mate.getByTestId("profile-card");
  await expect(card.getByRole("heading", { name: "boris_dev", level: 1 })).toBeVisible();
  await expect(card.getByTestId("profile-skills").getByRole("listitem")).toHaveText(["SQL", "Python"]);
  await expect(card.getByTestId("profile-about")).toHaveText(ABOUT);
  const mateText = await mate.getByRole("main").innerText();
  for (const leak of ["Борис", "Петров", "@kotlid.local", "Учебный рейтинг"]) expect(mateText).not.toContain(leak);
  // a nickname that doesn't exist (or isn't on the course) gets the not-found screen; the page is
  // streamed, so Next keeps HTTP 200 and marks it noindex (node_modules/next/dist/docs/.../not-found.md)
  await mate.goto("/u/no_such_cat");
  await expect(mate.getByTestId("not-found")).toBeVisible();
  await expect(mate.getByTestId("profile-card")).toHaveCount(0);
  await expect(mate.locator('meta[name="robots"][content="noindex"]').first()).toBeAttached();

  // the group's teacher opens it from the student table and sees the name and rating too
  const teacher = await freshPage(browser, "teacher@kotlid.local");
  await teacher.getByRole("link", { name: "Борис Петров" }).first().click();
  await expect(teacher).toHaveURL(/\/teacher\/students\/boris_dev$/);
  const tcard = teacher.getByTestId("profile-card");
  await expect(tcard.getByTestId("profile-name")).toHaveText("Борис Петров");
  await expect(tcard.getByTestId("profile-skills").getByRole("listitem")).toHaveText(["SQL", "Python"]);
  await expect(tcard).toContainText("Учебный рейтинг");

  // the change is in the teacher's action log
  await teacher.goto("/teacher");
  await expect(teacher.getByText(/Борис Петров обновил\(а\) профиль/).first()).toBeVisible();
});

test("phone: the profile tab, adding a skill and saving, without sideways scroll", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile", "the desktop run is above");
  await signIn(page, "student3@kotlid.local");
  const nav = page.getByRole("navigation", { name: "Разделы" });
  expect((await nav.boundingBox())!.y).toBeGreaterThan(page.viewportSize()!.height / 2); // bottom tab bar
  // three tabs in the bar, the rest behind the burger
  await expect(nav.getByRole("link")).toHaveText(["Курс", "Команда", "Рейтинг"]);
  await nav.getByRole("button", { name: "Меню" }).click();
  await nav.getByRole("link", { name: "Профиль" }).click();
  await expect(page).toHaveURL(/\/profile$/);
  await expect(nav.getByRole("link", { name: "Профиль" })).toBeHidden(); // the sheet closes on the way
  await nav.getByRole("button", { name: "Меню" }).click();
  await expect(nav.getByRole("link", { name: "Профиль" })).toHaveAttribute("aria-current", "page");
  await page.keyboard.press("Escape");

  const form = page.getByRole("form", { name: "Редактирование профиля" });
  await form.getByRole("group", { name: "Быстро добавить" }).getByRole("button", { name: "+ Тестирование" }).click();
  await form.getByLabel("Новый навык").fill("Playwright, Postman");
  await form.getByRole("button", { name: "Добавить", exact: true }).click();
  await expect(form.getByRole("list", { name: "Выбранные навыки" }).getByRole("listitem")).toHaveText(["Тестирование", "Playwright", "Postman"]);
  await form.getByRole("button", { name: "Сохранить профиль" }).click();
  await expect(form.getByRole("status")).toContainText("Сохранено");

  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.reload();
  await expect(form.getByRole("list", { name: "Выбранные навыки" }).getByRole("listitem")).toHaveText(["Тестирование", "Playwright", "Postman"]);
  await page.screenshot({ path: "test-results/profile-390.png", fullPage: true });
});
