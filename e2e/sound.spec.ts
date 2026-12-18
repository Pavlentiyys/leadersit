import { expect, test, type Page } from "@playwright/test";

// The HUD sound toggle: default on, silent until the first gesture, the choice survives a reload.
// (The scene with sound on and muted is covered in student-module.spec.ts.)

async function signIn(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Почта").fill(email);
  await page.getByLabel("Пароль").fill("kotlid-demo-123");
  await page.getByRole("button", { name: "Войти" }).click();
  await expect(page).toHaveURL(/\/map$/);
}

const sounds = (page: Page) => page.evaluate(() => (window as Window & { __kotlidSounds?: string[] }).__kotlidSounds ?? []);

test("mute toggle in the HUD persists across reload", async ({ page }, info) => {
  test.skip(info.project.name === "mobile", "same HUD control on phones; persistence is viewport-independent");
  // opt into the sound log (the app only appends to it if a test defined it)
  await page.addInitScript(() => void ((window as Window & { __kotlidSounds?: string[] }).__kotlidSounds = []));
  await signIn(page, "student2@kotlid.local");

  const on = page.getByRole("button", { name: "Звук включён" });
  await expect(on).toBeVisible();
  await expect(on).toHaveAttribute("aria-pressed", "true");
  expect(await page.evaluate(() => localStorage.getItem("kotlid.sound"))).toBeNull(); // default, nothing stored

  // a fresh document plays nothing on load — even with sound on (autoplay policy)
  await page.reload();
  await expect(page.getByRole("heading", { name: "Курс «Лидерство в IT»" })).toBeVisible();
  await page.waitForTimeout(500);
  expect(await sounds(page)).toEqual([]);

  // mute with the keyboard: reachable and operable without a pointer
  await expect(page.locator("[data-testid=sound-toggle][data-ready]")).toBeVisible();
  await page.getByRole("button", { name: "Звук включён" }).focus();
  await page.keyboard.press("Enter");
  const off = page.getByRole("button", { name: "Звук выключен" });
  await expect(off).toHaveAttribute("aria-pressed", "false");
  expect(await page.evaluate(() => localStorage.getItem("kotlid.sound"))).toBe("off");
  expect(await sounds(page)).toEqual([]); // muting is silent

  await page.reload();
  await expect(page.getByRole("button", { name: "Звук выключен" })).toHaveAttribute("aria-pressed", "false");

  // muted survives navigation too, and clicks stay silent
  await page.getByRole("navigation", { name: "Разделы" }).getByRole("link", { name: "Рейтинг" }).click();
  await expect(page).toHaveURL(/\/leaderboard$/);
  await expect(page.getByRole("button", { name: "Звук выключен" })).toBeVisible();

  // unmuting confirms itself with a click sound (the toggle press is the unlocking gesture)
  await page.getByRole("button", { name: "Звук выключен" }).click();
  await expect(page.getByRole("button", { name: "Звук включён" })).toHaveAttribute("aria-pressed", "true");
  expect(await page.evaluate(() => localStorage.getItem("kotlid.sound"))).toBe("on");
  await expect.poll(() => sounds(page)).toEqual(["click"]);

  await page.reload();
  await expect(page.getByRole("button", { name: "Звук включён" })).toHaveAttribute("aria-pressed", "true");
});

test("HUD with the toggle fits a 390px phone; reduced motion skips entrances", async ({ page }, info) => {
  test.skip(info.project.name === "mobile", "the desktop project resizes itself to 390px");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await signIn(page, "student2@kotlid.local");
  await page.screenshot({ path: "test-results/hud-1440.png", clip: { x: 0, y: 0, width: 1440, height: 80 } });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  const toggle = page.locator("[data-testid=sound-toggle][data-ready]");
  await expect(toggle).toBeVisible();
  await expect(page.getByTestId("hud-avatar")).toBeVisible(); // the cat avatar leads to the profile, where the sign-out lives
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(await overflow()).toBe(0);
  const box = (await toggle.boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(390);
  expect(box.width).toBeGreaterThanOrEqual(40); // comfortable touch target
  await page.screenshot({ path: "test-results/hud-390.png" });

  // client-side navigation would normally ease the sections in; with reduced motion nothing moves
  await page.getByRole("navigation", { name: "Разделы" }).getByRole("link", { name: "Рейтинг" }).click();
  await expect(page).toHaveURL(/\/leaderboard$/);
  const section = page.getByRole("region", { name: "Моя группа" });
  await expect(section).toBeVisible();
  expect(await section.evaluate((el) => (el as HTMLElement).style.opacity + (el as HTMLElement).style.transform)).toBe("");
  expect(await overflow()).toBe(0);
});
