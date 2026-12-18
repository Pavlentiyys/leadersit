import "dotenv/config";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import postgres from "postgres";

/**
 * Accounts end to end: sign-up with the group code and PD consent → confirmation email (Mailpit)
 * → auto sign-in; wrong password; forgotten password → reset email → new password; who gets
 * turned away where. The `e2e-student-*@test.local` account it creates is deleted after the file.
 */

const MAILPIT = "http://localhost:8025/api/v1";

// the sign-up joins «Демо-группа»; take the account out again so later specs (the teacher's
// leaderboard counts the group) see the seed group. Global setup does the same as a fallback.
test.afterAll(async () => {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
  try {
    const gone = await sql`delete from "user" where email like 'e2e-student-%@test.local' returning id`;
    if (gone.length) await sql`update invite_codes set uses = greatest(uses - ${gone.length}, 0) where code = 'DEMO-2027'`;
  } finally {
    await sql.end();
  }
});
const DEMO_PASSWORD = "kotlid-demo-123";

/** The first link to our app in the newest email to `to` with this subject. */
async function mailLink(request: APIRequestContext, to: string, subject: string): Promise<string> {
  let id: string | undefined;
  await expect
    .poll(async () => {
      const res = await request.get(`${MAILPIT}/search?query=${encodeURIComponent(`to:"${to}" subject:"${subject}"`)}`);
      const body = (await res.json()) as { messages: { ID: string; Subject: string }[] };
      id = body.messages.find((m) => m.Subject === subject)?.ID;
      return id ?? null;
    })
    .not.toBeNull();
  const msg = (await (await request.get(`${MAILPIT}/message/${id}`)).json()) as { Text: string; HTML: string };
  const url = `${msg.Text}\n${msg.HTML}`.match(/http:\/\/localhost:3100\/[^\s"'<>]+/)?.[0];
  expect(url, `link in «${subject}»`).toBeTruthy();
  return url!.replaceAll("&amp;", "&");
}

async function signIn(page: Page, email: string, password = DEMO_PASSWORD) {
  await page.goto("/login");
  await page.getByLabel("Почта").fill(email);
  await page.getByLabel("Пароль", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Войти" }).click();
}

test("sign-up by group code: checks, confirmation email, auto sign-in; then a password reset", async ({ page, request }, info) => {
  test.skip(info.project.name !== "desktop", "one run is enough");
  test.slow();
  const stamp = Date.now().toString(36);
  const email = `e2e-student-${stamp}@test.local`;
  const nickname = `e2e_${stamp}`;

  await page.goto("/register?code=DEMO-2027");
  await expect(page.getByLabel("Код группы")).toHaveValue("DEMO-2027");
  await page.getByLabel("Имя", { exact: true }).fill("Тест");
  await page.getByLabel("Фамилия").fill("Регистрация");
  await page.getByLabel("Ник для рейтинга").fill(nickname);
  await page.getByLabel("Почта").fill(email);
  await page.getByLabel("Пароль", { exact: true }).fill("short");

  // no consent, short password → both refused with reasons, nothing created
  await page.getByRole("button", { name: "Создать аккаунт" }).click();
  await expect(page.getByLabel("Пароль", { exact: true })).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByText("Минимум 8 символов").first()).toBeVisible();

  // a wrong code and a taken nickname
  await page.getByLabel("Код группы").fill("NO-SUCH-CODE");
  await page.getByLabel("Пароль", { exact: true }).fill("e2e-password-1");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Создать аккаунт" }).click();
  await expect(page.getByLabel("Код группы")).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByText("Код группы не найден")).toBeVisible();
  // a refused submit keeps what was typed — the wrong code included, so the student sees what to fix
  await expect(page.getByLabel("Код группы")).toHaveValue("NO-SUCH-CODE");
  await expect(page.getByLabel("Имя", { exact: true })).toHaveValue("Тест");
  await expect(page.getByLabel("Почта")).toHaveValue(email);
  await expect(page.getByLabel("Пароль", { exact: true })).toHaveValue("e2e-password-1");
  await expect(page.getByRole("checkbox")).toBeChecked();
  await page.getByLabel("Код группы").fill("DEMO-2027");
  await page.getByLabel("Ник для рейтинга").fill("boris_dev");
  await page.getByRole("button", { name: "Создать аккаунт" }).click();
  await expect(page.getByText("Этот ник уже занят")).toBeVisible();

  // all good
  await page.getByLabel("Ник для рейтинга").fill(nickname);
  await page.getByRole("button", { name: "Создать аккаунт" }).click();
  await expect(page.getByText("Мы отправили письмо для подтверждения почты")).toBeVisible();

  // can't sign in before confirming
  await signIn(page, email, "e2e-password-1");
  await expect(page.getByText("Почта ещё не подтверждена")).toBeVisible();
  await expect(page).toHaveURL(/\/login/);

  // the confirmation link signs in and leads to building a cat
  await page.goto(await mailLink(request, email, "CatHead: подтверди почту"));
  await page.waitForURL(/\/onboarding\/cat$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  // forgotten password: same answer for anyone, the email sets a new password, the old one stops working
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByRole("link", { name: "Забыл пароль?" }).click();
  await page.waitForURL(/\/forgot-password$/);
  await page.getByLabel("Почта").fill(email);
  await page.getByRole("button", { name: "Отправить ссылку" }).click();
  await expect(page.getByText("Если такой аккаунт есть, письмо уже в пути.")).toBeVisible();
  await page.goto(await mailLink(request, email, "CatHead: сброс пароля"));
  await page.waitForURL(/\/reset-password\?token=/);
  await page.getByLabel("Новый пароль").fill("e2e-password-2");
  await page.getByLabel("Повтори пароль").fill("e2e-password-X");
  await page.getByRole("button", { name: "Сохранить" }).click();
  await expect(page.getByText("Пароли не совпадают")).toBeVisible();
  await page.getByLabel("Повтори пароль").fill("e2e-password-2");
  await page.getByRole("button", { name: "Сохранить" }).click();
  await page.waitForURL(/\/login\?reset=1$/);
  await expect(page.getByText("Пароль изменён")).toBeVisible();

  await signIn(page, email, "e2e-password-1");
  await expect(page.getByText("Неверная почта или пароль")).toBeVisible();
  await signIn(page, email, "e2e-password-2");
  await page.waitForURL(/\/onboarding\/cat$/);

  // a reset link without a token is refused
  await page.goto("/reset-password");
  await expect(page.getByText("Ссылка недействительна или устарела.")).toBeVisible();
});

test("wrong password, signed-out redirects with ?next, and roles turned away from other cabinets", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "one run is enough");

  // signed out: every private section sends to the login page and comes back after it
  for (const path of ["/map", "/profile", "/u/boris_dev", "/team", "/teacher", "/admin"]) {
    await page.goto(path);
    await expect(page, path).toHaveURL((url) => url.pathname === "/login" && url.searchParams.get("next") === path);
  }

  await page.goto("/login?next=/leaderboard");
  await page.getByLabel("Почта").fill("student2@kotlid.local");
  await page.getByLabel("Пароль", { exact: true }).fill("wrong-password");
  await page.getByRole("button", { name: "Войти" }).click();
  await expect(page.getByText("Неверная почта или пароль")).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
  await page.getByLabel("Пароль", { exact: true }).fill(DEMO_PASSWORD);
  await page.getByRole("button", { name: "Войти" }).click();
  await page.waitForURL((url) => url.pathname === "/leaderboard");

  // a student is sent home from the teacher's and admin's cabinets and a teacher's student page
  for (const path of ["/teacher", "/admin", "/teacher/students/vera_qa"]) {
    await page.goto(path);
    await expect(page, path).toHaveURL(/\/map$/);
  }
  // a teacher is sent home from the admin's cabinet and the student's pages; a ?next pointing to
  // another site is not followed after sign-in
  await page.context().clearCookies();
  await page.goto("/login?next=//evil.example/steal");
  await page.getByLabel("Почта").fill("teacher@kotlid.local");
  await page.getByLabel("Пароль", { exact: true }).fill(DEMO_PASSWORD);
  await page.getByRole("button", { name: "Войти" }).click();
  await page.waitForURL(/localhost:3100\/teacher$/);
  for (const path of ["/admin", "/profile"]) {
    await page.goto(path);
    await expect(page, path).toHaveURL(/\/teacher$/);
  }
});

test("before the page's JS runs, sign-in and reset can't be sent — and would never put the password into the address", async ({ browser }, info) => {
  test.skip(info.project.name !== "desktop", "one run is enough");
  // JS off = the page as it is before hydration (a slow phone): a click then used to make the browser
  // submit the form itself as GET /login?email=…&password=…, and the sign-in silently did nothing
  const page = await (await browser.newContext({ javaScriptEnabled: false })).newPage();
  for (const [path, button] of [["/login", "Войти"], ["/forgot-password", "Отправить ссылку"]] as const) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 }), path).toBeVisible();
    // the production build prerenders /login without its form (it reads the address), the dev server with it
    if ((await page.locator("form").count()) === 0) continue;
    await expect(page.getByRole("button", { name: button }), path).toBeDisabled();
    await expect(page.locator("form"), path).toHaveAttribute("method", "post");
  }
  await page.context().close();
});
