import { expect, test, type Page } from "@playwright/test";

async function signIn(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Почта").fill(email);
  await page.getByLabel("Пароль").fill("kotlid-demo-123");
  await page.getByRole("button", { name: "Войти" }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

const noSideScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

// Global setup cleared student2's skins, outfit and achievements and set the balance to 100 coins.
test("student buys a cap, puts it on, and sees it in the wardrobe", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "one run is enough; the 390px layout is checked below");
  await signIn(page, "student2@kotlid.local");
  await expect(page).toHaveURL(/\/map$/);

  const nav = page.getByRole("navigation", { name: "Разделы" });
  await nav.getByRole("link", { name: "Магазин" }).click();
  await expect(page).toHaveURL(/\/shop$/);
  await expect(page.getByRole("heading", { name: "Магазин", level: 1 })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Магазин" })).toHaveAttribute("aria-current", "page");

  const hudCoins = page.getByTestId("hud-coins");
  const before = Number(await hudCoins.innerText());
  expect(before).toBeGreaterThanOrEqual(40);

  // what is not for sale says how to get it; what is too expensive says how much is missing
  const crown = page.getByRole("listitem", { name: "Корона вожака" });
  await expect(crown).toContainText("Выдаётся за достижение «Вожак стаи»");
  await expect(crown.getByRole("button", { name: /Купить/ })).toHaveCount(0);
  const cape = page.getByRole("listitem", { name: "Плащ" });
  if (before < 150) {
    await expect(cape).toContainText(`Не хватает ${150 - before}`);
    await expect(cape.getByRole("button", { name: /Купить «Плащ»/ })).toBeDisabled();
  }

  // try it on first: the preview cat wears it
  const fitting = page.getByRole("region", { name: "Примерочная" });
  await page.getByRole("button", { name: "Примерить «Кепка»" }).click();
  await expect(fitting.getByRole("img", { name: /в вещах: Кепка/ })).toBeAttached();
  await expect(fitting).toContainText("Примеряешь: Кепка");

  // buy (with a confirmation step), then the balance and the card update
  const cap = page.getByRole("listitem", { name: "Кепка" });
  await cap.getByRole("button", { name: "Купить «Кепка» за 40 монет" }).click();
  await cap.getByRole("button", { name: "Да, купить" }).click();
  await expect(fitting.getByRole("status")).toContainText("«Кепка» теперь твоя вещь");
  await expect(hudCoins).toHaveText(String(before - 40));
  await expect(cap).toContainText("Твоё");

  await cap.getByRole("button", { name: "Надеть «Кепка»" }).click();
  await expect(fitting.getByRole("status")).toContainText("Надето: «Кепка»");
  await expect(cap).toContainText("Надето");
  await page.waitForTimeout(800);
  await page.screenshot({ path: "test-results/shop-1440.png", fullPage: true });

  // the wardrobe shows it worn, live on the 3D cat
  await nav.getByRole("link", { name: "Гардероб" }).click();
  await expect(page).toHaveURL(/\/wardrobe$/);
  await expect(page.getByRole("heading", { name: "Гардероб", level: 1 })).toBeVisible();
  const head = page.getByRole("group", { name: "Голова" });
  await expect(head.getByRole("button", { name: "Кепка" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("img", { name: /в вещах: Кепка/ })).toBeAttached();

  // take it off and put it back on, then add the badge everyone owns
  await head.getByRole("button", { name: "Ничего" }).click();
  await expect(page.getByRole("img", { name: /без вещей/ })).toBeAttached();
  await expect(head.getByRole("button", { name: "Ничего" })).toHaveAttribute("aria-pressed", "true");
  await head.getByRole("button", { name: "Кепка" }).click();
  await page.getByRole("group", { name: "Шея" }).getByRole("button", { name: "Бейдж участника" }).click();
  await expect(page.getByRole("img", { name: /в вещах: Кепка, Бейдж участника/ })).toBeAttached();
  await expect(page.getByRole("main").getByRole("status")).toHaveText(/Сохранено/);

  // the achievements gallery: locked ones explain how to earn them
  const gallery = page.getByRole("region", { name: "Достижения" });
  await expect(gallery.getByRole("listitem", { name: /Командный кот/ })).toContainText("Стань участником сформированной команды");

  // a reload keeps the outfit (it is saved, not just shown)
  await page.reload();
  await expect(page.getByRole("img", { name: /в вещах: Кепка, Бейдж участника/ })).toBeAttached();
  await page.waitForTimeout(800);
  await page.screenshot({ path: "test-results/wardrobe-1440.png", fullPage: true });
  expect(await noSideScroll(page)).toBe(true);

  // phones: no sideways scrolling on either screen
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(500);
  expect(await noSideScroll(page)).toBe(true);
  await page.screenshot({ path: "test-results/wardrobe-390.png", fullPage: true });
  await page.goto("/shop");
  await expect(page.getByRole("heading", { name: "Магазин", level: 1 })).toBeVisible();
  await page.waitForTimeout(800);
  expect(await noSideScroll(page)).toBe(true);
  await page.screenshot({ path: "test-results/shop-390.png", fullPage: true });
});
