# Котлид

Учебная платформа курса «Лидерство в IT»: студенты проходят модули (теория → сценарий с командой котов → квиз), собирают воксельного кота, получают XP, монеты и достижения, а затем работают в командах по ТЗ — Kanban, чат, баллы преподавателя, журнал действий.

Требования — техническое задание курса (FR-xx, TC-xx; файл `tz.pdf` в репозиторий не входит). Решения — [`docs/adr/0001-product-decisions.md`](docs/adr/0001-product-decisions.md). Бэклог и итерации — [`docs/backlog.md`](docs/backlog.md), [`docs/iterations.md`](docs/iterations.md). Архитектура и данные — [`docs/architecture.md`](docs/architecture.md). Протокол тестирования — [`docs/test-protocol.md`](docs/test-protocol.md). Дизайн-система — [`DESIGN.md`](DESIGN.md), продукт — [`PRODUCT.md`](PRODUCT.md).

## Что нужно

- Node.js 20+ (проверено на 26) и Yarn 1 (`corepack enable` или `npm i -g yarn`).
- Docker с Compose v2 — для Postgres 17 и Mailpit (тестовая почта).
- Google Chrome — только для e2e (Playwright запускает системный Chrome).

## Запуск локально

```bash
cp .env.example .env
```

В `.env` замените `BETTER_AUTH_SECRET` (например, `openssl rand -base64 32`) и при желании `SEED_ADMIN_PASSWORD`.

```bash
yarn install
```

```bash
docker compose --profile dev up -d postgres mailpit
```

```bash
yarn db:migrate
```

```bash
yarn db:seed
```

```bash
yarn dev
```

Приложение — http://localhost:3100, письма (подтверждение email, сброс пароля) — http://localhost:8025. Seed идемпотентен: его можно запускать повторно.

## Тестовые аккаунты (после `yarn db:seed`)

| Роль | Почта | Пароль | Ник |
|---|---|---|---|
| Админ | admin@kotlid.local | значение `SEED_ADMIN_PASSWORD` | — |
| Преподаватель | teacher@kotlid.local | kotlid-demo-123 | — |
| Студент | student1@kotlid.local | kotlid-demo-123 | анна_лид |
| Студент | student2@kotlid.local | kotlid-demo-123 | boris_dev |
| Студент | student3@kotlid.local | kotlid-demo-123 | vera_qa |

Код группы для регистрации нового студента: `DEMO-2027` (страница `/register`, письмо придёт в Mailpit).

## Демонстрация по ТЗ (раздел 12)

1. **Вход студента и профиль** — student2 → «Профиль»: имя, навыки, «о себе» → «Сохранить профиль»; выйти и войти снова — данные на месте (TC-01, TC-10). Рядом — как профиль видят однокурсники (без ФИО и оценок).
2. **Формирование команды** — «Команда» → создать; student3 подаёт заявку, лидер принимает (ник заявителя ведёт в его профиль с навыками). При двух участниках команда «собирается» с объяснением (TC-02); порог среднего рейтинга (50) объясняется расчётом (TC-03/TC-04).
3. **Kanban** — задача Backlog → … → Review, в карточке история «кто и когда» (TC-05), комментарии.
4. **Чат** — вкладка «Чат»; преподаватель видит переписку любой команды своей группы (TC-07).
5. **Баллы** — преподаватель в кабинете начисляет баллы с причиной, рейтинг пересчитан (TC-09).
6. **Журнал действий** — внизу кабинета преподавателя (команды, задачи, баллы, правки профиля).
7. **Блокировка** — преподаватель открывает команду → «Заблокировать доску и состав»; студент пробует перенести задачу и видит отказ с причиной (TC-08).
8. **Файлы** — прикрепить файл к задаче или сообщению; скачать его может только команда и преподаватель.
9. **Peer-review** — кабинет преподавателя → «Peer-review» → начать раунд; студенты пишут отзывы на `/reviews`; после завершения каждый видит отзывы о себе.
10. **Аналитика и отчёты** — кабинет преподавателя → «Аналитика и отчёты»: период, команда, Excel и PDF.
11. **Запрет доступа к чужой команде** — студент не открывает чужую команду и её чат: по адресу её страницы его возвращает на карту (TC-06; `e2e/team.spec.ts` и интеграционный тест).
12. **Спринты (FR-13)** — Алия (aliya@kotlid.local, группа «ИТ-27», пароль kotlid-demo-123) → «Команда» → «Спринты»: закрытый «Спринт 1» с обзором и ретроспективой и идущий «Спринт 2». У «Мурчащего кода» (marina@kotlid.local) спринтов нет: запланировать спринт → начать → записать обзор и ретро → завершить. Преподаватель видит спринты на странице команды.

## Команды

| Команда | Что делает |
|---|---|
| `yarn dev` | dev-сервер на порту 3100 |
| `yarn build` / `yarn start` | production-сборка и запуск |
| `yarn typecheck` | `tsc --noEmit` |
| `yarn lint` | ESLint |
| `yarn test` | unit-тесты (Vitest), без БД |
| `yarn test:int` | интеграционные тесты на Postgres из compose |
| `npx playwright test` | e2e (десктоп 1440 и Pixel 7) против запущенного `yarn dev` и засеянной БД |
| `yarn db:generate` | новая миграция из схемы Drizzle |
| `yarn db:migrate` | применить миграции |
| `yarn db:seed` | демо-данные и тестовые аккаунты |
| `yarn db:seed:demo` | группа «ИТ-27» с командами, задачами, чатами и отзывами — чтобы было что показать |
| `yarn db:studio` | Drizzle Studio |

Перед `yarn test:int` и e2e нужны `docker compose --profile dev up -d postgres mailpit` и `yarn db:migrate && yarn db:seed`. E2E сами готовят демо-аккаунты (`e2e/global-setup.ts`): сбрасывают попытки, покупки, команды и профили студентов; `auth.spec.ts` регистрирует временного студента (письма читает из Mailpit) и удаляет его после себя.

## Основные зависимости

Next.js 16.5 (App Router, `cacheComponents`, Turbopack), React 19.3, TypeScript 5, Tailwind CSS 4.3; Better Auth 1.7 (email + пароль, подтверждение почты, сброс пароля); Drizzle ORM 0.45 + postgres.js, PostgreSQL 17; zod 4; three.js 0.187 + React Three Fiber 9 + drei (3D-карта и воксельные коты); GSAP 3.15 (анимации); Nodemailer (SMTP); PDFKit и write-excel-file (отчёты); Phosphor Icons. Шрифт отчётов — Onest (SIL OFL, `src/assets/fonts/OFL.txt`). Тесты — Vitest 5 и Playwright 1.65. Полный список — `package.json`.

## Известные ограничения

- Профиль `prod` в `docker-compose.yml` ссылается на `Dockerfile`, которого ещё нет. Демо-стенд разворачивается на Vercel и Neon — см. [`docs/architecture.md`](docs/architecture.md#развёртывание).
- Не сделаны: визуальные редакторы контента, модули M3–M8 — в курсе опубликованы M1–M2.
- Подробнее — в [`docs/test-protocol.md`](docs/test-protocol.md#известные-ограничения).
