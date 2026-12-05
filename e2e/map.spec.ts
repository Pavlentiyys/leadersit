import { expect, test, type Page } from "@playwright/test";

async function signIn(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Почта").fill(email);
  await page.getByLabel("Пароль").fill("kotlid-demo-123");
  await page.getByRole("button", { name: "Войти" }).click();
  await expect(page).toHaveURL(/\/map$/);
}

const VIEW_KEY = "kotlid.map.view";

test("the course map renders as 3D islands, switches to 2D sheets and opens a module", async ({ page }) => {
  test.skip(test.info().project.name !== "desktop", "the phone run is below");
  await signIn(page, "student2@kotlid.local");
  await page.evaluate((k) => localStorage.removeItem(k), VIEW_KEY);
  await page.reload();

  const map = page.getByRole("region", { name: "Карта островов" });
  await expect(map).toHaveAttribute("data-map-tier", /^[12]$/); // a capable desktop gets 3D by default
  const stage = map.getByTestId("map-3d");
  await expect(stage.locator("canvas")).toBeVisible();
  // the canvas is decoration; the island list is what keyboards and screen readers use
  await expect(stage.locator("[aria-hidden='true'] canvas")).toHaveCount(1);
  const list = map.getByRole("list", { name: "Острова курса" });
  await expect(list.getByRole("listitem")).toHaveCount(8); // every curriculum slot
  await expect(list.locator("li[data-state='soon']").first()).toContainText("Скоро");
  const first = list.getByRole("link", { name: /Модуль 1: Стили лидерства/ });
  await expect(first).toBeVisible();
  // the cat stands on the current island
  await expect(list.locator("li").filter({ hasText: "ты здесь" })).toHaveCount(1);
  await page.waitForTimeout(1200); // let the scene settle for the screenshot
  await page.screenshot({ path: "test-results/map-3d-1440.png" });

  // keyboard: focusing a list item is enough to fly the camera there
  await first.focus();
  await expect(first).toBeFocused();

  // 2D toggle → the sheet grid, and the choice survives a reload
  await map.getByRole("button", { name: "2D-вид" }).click();
  await expect(map).toHaveAttribute("data-map-tier", "0");
  await page.waitForTimeout(800); // the old canvas releases its context after unmount: that's not a «graphics reset»
  await expect(map.getByText("Листы модулей. 3D-карту можно включить в любой момент.")).toBeVisible();
  await expect(map.getByTestId("map-3d")).toHaveCount(0); // (the sheet thumbnails are 2D canvases, not WebGL)
  await expect(map.getByTestId("map-2d").getByRole("link", { name: /Модуль 1: Стили лидерства/ })).toBeVisible();
  expect(await page.evaluate((k) => localStorage.getItem(k), VIEW_KEY)).toBe("2d");
  await page.screenshot({ path: "test-results/map-2d-1440.png" });
  await page.reload();
  await expect(page.getByRole("region", { name: "Карта островов" })).toHaveAttribute("data-map-tier", "0");
  // a fresh page in 2D never loads three.js
  expect(await page.evaluate(() => (window as unknown as { __THREE__?: string }).__THREE__ ?? null)).toBeNull();

  // back to 3D and into a module from the island list
  await page.getByRole("button", { name: "3D-вид" }).click();
  await expect(page.getByTestId("map-3d").locator("canvas")).toBeVisible();
  await page.getByRole("list", { name: "Острова курса" }).getByRole("link", { name: /Модуль 1: Стили лидерства/ }).click();
  await expect(page).toHaveURL(/\/m\/styles$/);
});

test("clicking an open island in the 3D scene opens the module", async ({ page }) => {
  test.skip(test.info().project.name !== "desktop", "pointer test");
  await signIn(page, "student2@kotlid.local");
  await page.evaluate((k) => localStorage.setItem(k, "3d"), VIEW_KEY);
  await page.reload();
  const canvas = page.getByTestId("map-3d").locator("canvas");
  await expect(canvas).toBeVisible();
  await page.waitForTimeout(1500);
  // the camera frames the cat's island (module 1 for a fresh student) in the middle of the free area
  const box = (await canvas.boundingBox())!;
  const x = box.x + 368 + (box.width - 368) / 2;
  const y = box.y + box.height * 0.55;
  await page.mouse.move(x, y);
  await expect(page.getByTestId("island-tooltip")).toBeVisible();
  await page.mouse.click(x, y);
  await expect(page).toHaveURL(/\/m\/styles$/);
});

test("without WebGL the map falls back to 2D sheets and never loads three.js", async ({ page }) => {
  test.skip(test.info().project.name !== "desktop", "one run is enough");
  await page.addInitScript(() => {
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      if (type === "webgl2" || type === "webgl") return null;
      return (orig as (...a: unknown[]) => RenderingContext | null).call(this, type, ...rest);
    } as typeof orig;
  });
  await signIn(page, "student2@kotlid.local");
  await page.evaluate((k) => localStorage.removeItem(k), VIEW_KEY);
  await page.reload();
  const map = page.getByRole("region", { name: "Карта островов" });
  await expect(map).toHaveAttribute("data-map-tier", "0");
  await expect(map.getByRole("button", { name: "3D-вид" })).toBeDisabled();
  await expect(map.getByTestId("map-2d").getByRole("link", { name: /Модуль 1: Стили лидерства/ })).toBeVisible();
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => (window as unknown as { __THREE__?: string }).__THREE__ ?? null)).toBeNull();
});

test("the map works on a 390px phone", async ({ page }) => {
  test.skip(test.info().project.name !== "mobile", "phone layout");
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, "student3@kotlid.local");
  await page.evaluate((k) => localStorage.removeItem(k), VIEW_KEY);
  await page.reload();
  const map = page.getByRole("region", { name: "Карта островов" });
  await expect(map.getByTestId("map-3d").locator("canvas")).toBeVisible();
  // touch screens get no orbit drag (a finger on the map still scrolls the page) and a touch hint
  await expect(map).toHaveAttribute("data-touch", "true");
  await expect(map.getByText("Коснись острова, чтобы открыть модуль.", { exact: false })).toBeVisible();
  const list = map.getByRole("list", { name: "Острова курса" });
  await expect(list.getByRole("listitem")).toHaveCount(8);
  // the camera arrows are real buttons within thumb reach
  await map.getByRole("button", { name: "Камера: к следующему острову" }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: "test-results/map-3d-390.png", fullPage: true });

  await map.getByRole("button", { name: "2D-вид" }).click();
  await expect(map.getByTestId("map-3d")).toHaveCount(0);
  await expect(map.getByTestId("map-2d")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: "test-results/map-2d-390.png", fullPage: true });
  await map.getByRole("button", { name: "3D-вид" }).click();

  await list.getByRole("link", { name: /Модуль 1: Стили лидерства/ }).click();
  await expect(page).toHaveURL(/\/m\/styles$/);
});

test("reduced motion caps the map at the light tier (no idle animation)", async ({ browser }) => {
  test.skip(test.info().project.name !== "desktop", "one run is enough");
  const ctx = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await signIn(page, "student2@kotlid.local");
  const map = page.getByRole("region", { name: "Карта островов" });
  await expect(map).toHaveAttribute("data-map-tier", "1");
  await expect(map.getByTestId("map-3d").locator("canvas")).toBeVisible();
  await ctx.close();
});
