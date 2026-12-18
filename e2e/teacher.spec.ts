import { expect, test } from "@playwright/test";

test("teacher: invite code, module schedule, gradebook CSV", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "one run is enough");
  await page.goto("/login");
  await page.getByLabel("Почта").fill("teacher@kotlid.local");
  await page.getByLabel("Пароль").fill("kotlid-demo-123");
  await page.getByRole("button", { name: "Войти" }).click();
  await expect(page.getByRole("heading", { name: "Кабинет преподавателя" })).toBeVisible();

  // a teacher may run several groups (the demo seed adds two more): work inside the base one
  const group = page.getByRole("region", { name: "Демо-группа" });
  await expect(group.locator("code", { hasText: "DEMO-2027" })).toBeAttached(); // list streamed in (older codes fold away)
  const before = await group.locator("code").count();
  await group.getByRole("button", { name: "Создать код" }).click();
  await expect(group.locator("code")).toHaveCount(before + 1);
  await expect(group.locator("code").first()).toHaveText(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);

  const m2 = group.locator("form").filter({ hasText: "1:1 и обратная связь" });
  await m2.getByLabel("Открыть").fill("2027-02-16T09:00");
  await m2.getByRole("button", { name: "Сохранить" }).click();
  await page.reload();
  await expect(group.locator("form").filter({ hasText: "1:1 и обратная связь" }).getByLabel("Открыть")).toHaveValue("2027-02-16T09:00");

  const href = await group.getByRole("link", { name: "Скачать ведомость (CSV)" }).getAttribute("href");
  const res = await page.request.get(href!);
  expect(res.headers()["content-type"]).toContain("text/csv");
  const csv = await res.text();
  expect(csv).toContain('"Фамилия Имя";"Ник";"Email"');
  expect(csv).toContain("Анна Иванова");
  await page.screenshot({ path: "test-results/teacher-tools.png", fullPage: true });

  // leave the demo schedule as it was
  await m2.getByLabel("Открыть").fill("");
  await group.locator("form").filter({ hasText: "1:1 и обратная связь" }).getByRole("button", { name: "Сохранить" }).click();
});
