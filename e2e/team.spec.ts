import { expect, test, type Browser, type Page } from "@playwright/test";

async function login(browser: Browser, email: string): Promise<Page> {
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  await page.goto("/login");
  await page.getByLabel("Почта").fill(email);
  await page.getByLabel("Пароль").fill("kotlid-demo-123");
  await page.getByRole("button", { name: "Войти" }).click();
  await page.waitForURL(/\/(map|teacher|onboarding\/cat)$/);
  return page;
}

test("ТЗ demo: team, request, Kanban to Review, chat, teacher points", async ({ browser }, info) => {
  test.skip(info.project.name !== "desktop", "one run is enough");
  test.slow(); // three accounts and ~40 steps: on a loaded dev machine it sat right at the 3-minute limit
  const lead = await login(browser, "student2@kotlid.local");
  await lead.goto("/team");
  await lead.getByLabel("Название новой команды").fill("Котострой");
  await lead.getByRole("button", { name: "Создать и стать лидером" }).click();
  await expect(lead.getByRole("heading", { name: "Котострой" })).toBeVisible();

  const mate = await login(browser, "student3@kotlid.local");
  await mate.goto("/team");
  await mate.getByRole("listitem").filter({ hasText: "Котострой" }).getByRole("button", { name: "Подать заявку" }).click();
  await expect(mate.getByText("Заявка отправлена")).toBeVisible();

  await lead.reload();
  await lead.getByRole("tab", { name: /Состав/ }).click();
  await lead.getByRole("button", { name: "Принять" }).click();
  await expect(lead.getByText("vera_qa")).toBeVisible();
  await expect(lead.getByText(/нужно минимум 3/)).toBeVisible(); // TC-02: two people → still forming, with the reason

  // Kanban: create, move to Review (TC-05), check history
  await lead.getByRole("tab", { name: "Доска" }).click();
  await lead.getByLabel("Новая задача").fill("Сверстать карту курса");
  await lead.getByRole("button", { name: "Добавить" }).click();
  const card = lead.getByRole("article").filter({ hasText: "Сверстать карту курса" });
  await expect(card).toBeVisible();
  await card.getByLabel("Статус").selectOption("review");
  await expect(lead.getByRole("region", { name: "Review" }).getByText("Сверстать карту курса")).toBeVisible();
  await lead.getByRole("region", { name: "Review" }).getByRole("button", { name: /Сверстать карту курса/ }).click();
  await expect(lead.getByText(/перенёс\(ла\): Backlog → Review/)).toBeVisible();
  await lead.getByRole("button", { name: "Закрыть" }).click();

  // chat
  await lead.getByRole("tab", { name: "Чат" }).click();
  await lead.getByLabel("Сообщение").fill("Коты, стендап в 10:00");
  await lead.getByRole("button", { name: "Отправить" }).click();
  await expect(lead.getByText("Коты, стендап в 10:00")).toBeVisible();

  // teacher: sees the team and its chat (TC-07), awards points (TC-09), journal shows it (FR-08)
  const teacher = await login(browser, "teacher@kotlid.local");
  await teacher.getByRole("link", { name: "Котострой" }).click();
  await expect(teacher.getByText("Коты, стендап в 10:00")).toBeVisible();
  const teamUrl = teacher.url();

  // TC-06: a student outside the team who knows the team's address doesn't get its chat or board
  const outsider = await login(browser, "student1@kotlid.local");
  await outsider.goto(teamUrl);
  await expect(outsider).toHaveURL(/\/map$/); // sent home, the team page never renders
  const lobby = await outsider.context().newPage(); // the redirect above may still be settling in that tab
  await lobby.goto("/team");
  await expect(lobby.getByRole("heading", { name: "Своя команда", level: 1 })).toBeVisible(); // the lobby, not a team space
  await expect(lobby.getByRole("listitem").filter({ hasText: "Котострой" }).getByRole("button", { name: "Подать заявку" })).toBeVisible();
  await expect(lobby.getByRole("heading", { name: "Котострой" })).toHaveCount(0);
  await expect(lobby.getByText("Коты, стендап в 10:00")).toHaveCount(0);
  await expect(lobby.getByText("Сверстать карту курса")).toHaveCount(0);
  await outsider.context().close();
  await expect(teacher.getByText("Сверстать карту курса")).toBeVisible();
  await teacher.goto("/teacher");
  const row = teacher.getByRole("row", { name: /Вера Сидорова/ });
  await row.getByLabel("Баллы для Вера Сидорова").fill("5");
  await row.getByLabel("Причина").fill("Помогла с картой");
  await row.getByRole("button", { name: "Начислить" }).click();
  await expect(teacher.getByText(/Рейтинг: \d+/)).toBeVisible();
  await teacher.reload();
  await expect(teacher.getByText(/начислил\(а\) баллы \+5 \(«Помогла с картой»\)/).first()).toBeVisible();
  await teacher.screenshot({ path: "test-results/teacher.png", fullPage: true });
  await lead.screenshot({ path: "test-results/team-chat.png" });
});
