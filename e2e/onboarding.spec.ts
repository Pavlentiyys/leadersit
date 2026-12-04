import { expect, test } from "@playwright/test";

test("a student without a cat builds one before seeing the map", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "one run is enough");
  await page.goto("/login");
  await page.getByLabel("Почта").fill("student1@kotlid.local");
  await page.getByLabel("Пароль").fill("kotlid-demo-123");
  await page.getByRole("button", { name: "Войти" }).click();
  await expect(page).toHaveURL(/\/onboarding\/cat$/);
  await page.getByRole("button", { name: "Бенгал" }).click();
  await page.getByRole("button", { name: "Голубые" }).click();
  await page.getByRole("button", { name: "Это мой кот" }).click();
  await expect(page).toHaveURL(/\/map$/);
  // the choice persists
  await page.goto("/onboarding/cat");
  await expect(page.getByRole("button", { name: "Бенгал" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Голубые" })).toHaveAttribute("aria-pressed", "true");
});
