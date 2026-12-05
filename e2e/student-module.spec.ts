import { expect, test } from "@playwright/test";

// Plays module 1 end to end as a seeded student. Each project uses its own student so the
// graded-attempt counters don't collide: desktop → student2, mobile → student3.
test("student plays module 1: theory → scene → quiz → result", async ({ page }, info) => {
  const email = info.project.name === "mobile" ? "student3@kotlid.local" : "student2@kotlid.local";
  const shot = (name: string) => page.screenshot({ path: `test-results/flow-${info.project.name}-${name}.png` });
  // opt into the sound log: the app appends every sound it actually plays (sound is on by default)
  await page.addInitScript(() => void ((window as Window & { __kotlidSounds?: string[] }).__kotlidSounds = []));
  const sounds = () => page.evaluate(() => (window as Window & { __kotlidSounds?: string[] }).__kotlidSounds ?? []);

  await page.goto("/login");
  await page.getByLabel("Почта").fill(email);
  await page.getByLabel("Пароль").fill("kotlid-demo-123");
  await page.getByRole("button", { name: "Войти" }).click();
  await expect(page).toHaveURL(/\/map$/);
  await expect(page.getByRole("heading", { name: "Курс «Лидерство в IT»" })).toBeVisible();
  await shot("1-map");

  await page.getByRole("link", { name: /Стили лидерства/ }).click();
  await page.getByRole("button", { name: /(Начать зачётную|Продолжить|Пройти для тренировки)/ }).click();
  await expect(page).toHaveURL(/\/m\/styles\/a\//);

  // theory: answer the first mini question and solve the compass
  await page.getByRole("button", { name: "Договориться с командой о слотах для ревью" }).click();
  await expect(page.getByText("Слоты защищают")).toBeVisible();
  expect(await sounds()).toContain("correct");
  const compass = { "Уровень развития: Тим": "D1", "Стиль: Тим": "S1", "Уровень развития: Рыжик": "D2", "Стиль: Рыжик": "S2", "Уровень развития: Сима": "D3", "Стиль: Сима": "S3", "Уровень развития: Борис": "D4", "Стиль: Борис": "S4" };
  for (const [group, value] of Object.entries(compass)) await page.getByRole("group", { name: group }).getByRole("button", { name: value }).click();
  await page.getByRole("button", { name: "Проверить" }).click();
  await expect(page.getByText("Всё верно!")).toBeVisible();
  await shot("2-theory");
  await page.getByRole("button", { name: "К сцене с командой" }).click();

  // scene: the best path
  const path = ["Проведу 1:1 с каждым за два дня", "Дальше", "Чёткие шаги, пример и короткий созвон каждый день", "Обсудить опасения", "Отдать ему архитектуру", "«Цель — запуск в пятницу, путь выбираем вместе»", "Провести ретро без поиска виноватых"];
  const morale = page.getByRole("list", { name: "Состояние команды" }).locator("[data-meter-value=morale]");
  for (const label of path) {
    // the last two decisions are made muted: the scene must stay fully playable without sound
    if (label === path[5]) {
      await page.getByRole("button", { name: "Звук включён" }).click();
      await expect(page.getByRole("button", { name: "Звук выключен" })).toHaveAttribute("aria-pressed", "false");
    }
    const before = (await sounds()).length;
    await page.getByRole("button", { name: label }).first().click();
    if (label === path[0]) {
      // a decision drops ink, then the team reacts on the meters
      await expect.poll(sounds).toContain("drop"); // played on the click, before the server answers
      // the reaction plays when the answer arrives: wait for the next step first (slow dev server)
      await expect(page.getByRole("button", { name: path[1] })).toBeVisible({ timeout: 90_000 });
      await expect.poll(sounds).toEqual(expect.arrayContaining([expect.stringMatching(/^meter(Up|Down)$/)]));
    }
    if (label === path[1]) {
      await page.waitForTimeout(900); // let the entrance motion finish
      await shot("3-scene");
    }
    if (label === path[5]) {
      await page.waitForTimeout(400);
      expect((await sounds()).length).toBe(before);
    }
  }
  await expect(morale).toHaveText(/^\d+$/); // the meter eases to a plain number
  await page.getByRole("button", { name: "Звук выключен" }).click(); // sound back on for the result
  await expect(page.getByRole("heading", { name: "Вожак стаи" })).toBeVisible();
  await shot("4-ending");
  await page.getByRole("button", { name: "К квизу" }).click();

  // quiz: answer the first option of everything (score doesn't matter here), then submit
  const questions = page.locator("ol > li");
  const n = await questions.count();
  for (let i = 0; i < n; i++) {
    const q = questions.nth(i);
    const tf = q.getByRole("radio", { name: "Верно", exact: true });
    if (await tf.count()) await tf.click();
    else if (await q.getByRole("checkbox").count()) await q.getByRole("checkbox").first().click();
    else {
      const groups = q.getByRole("radiogroup");
      for (let g = 0; g < (await groups.count()); g++) await groups.nth(g).getByRole("radio").first().click();
    }
  }
  await shot("5-quiz");
  await page.getByRole("button", { name: /(Сдать попытку|Завершить тренировку)/ }).click();
  await expect(page.getByText(/\/100/)).toBeVisible();
  await expect(page.getByText("Финал сцены: «Вожак стаи»")).toBeVisible();
  // a first graded attempt with a three-star ending unlocks two achievements (setup cleared them)
  const unlocked = page.getByRole("region", { name: /Нов(ое|ые) достижени/ });
  await expect(unlocked.getByRole("heading", { name: "Первая сцена" })).toBeVisible();
  await expect(unlocked.getByRole("heading", { name: "Вожак стаи" })).toBeVisible();
  await expect(unlocked.getByText("Корона вожака")).toBeVisible();
  // the reward counts up with coin ticks, the achievements get a fanfare
  await expect.poll(sounds).toEqual(expect.arrayContaining(["coin", "fanfare"]));
  await page.waitForTimeout(1500); // let the count-up settle for the screenshot
  await shot("6-result");
});
