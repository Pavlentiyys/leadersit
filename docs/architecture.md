# Архитектура и структура данных

Краткое описание того, что реализовано (состояние после итерации 12). Исходный замысел и обоснования — `docs/plan.md`, `docs/design/track-arch.md`, решения — `docs/adr/0001-product-decisions.md`. Где реализация разошлась с планом, это отмечено.

## Обзор

Монолит на Next.js 16.5 (App Router) поверх PostgreSQL 17. Один процесс отдаёт страницы (серверные компоненты со стримингом, `cacheComponents`), server actions и несколько route handler’ов (вход, файлы, выгрузки). Почта — SMTP (в разработке Mailpit).

```
браузер ──► proxy.ts (есть ли cookie сессии → иначе /login)
        ──► страницы app/** (RSC в <Suspense>) ──► DAL: requireUser(роль)
        ──► server actions src/actions/** ────────► DAL: assertUser(роль)
                                   │
                                   ▼
                     сервисы src/server/services/** (права + бизнес-правила)
                                   │  чистая логика: src/domain/**, src/content/**
                                   ▼
                     Drizzle ORM ──► PostgreSQL (CHECK, уникальные индексы, триггеры)
```

## Слои кода

| Папка | Что там | Правило |
|---|---|---|
| `src/app/` | маршруты: `(auth)` вход/регистрация/сброс, `(student)` студент, `teacher/`, `admin/`, `privacy/`, `api/auth/[...all]` (Better Auth), `teacher/groups/[groupId]/gradebook` (CSV) | страница только читает через сервисы; динамика — внутри `<Suspense>` |
| `src/actions/` | тонкие server actions | каждая сама проверяет сессию и роль (`assertUser`), id пользователя берёт из сессии, ошибки превращает в `{ ok: false, error }` |
| `src/server/dal/session.ts` | `requireUser` / `assertUser` / `homeFor` | единственная точка авторизации; `proxy.ts` — только оптимистичный редирект |
| `src/server/services/` | attempts, content, achievements, shop, cats, leaderboard, teams, board, teacher, admin, registration, profile | права «кто к чему» проверяются здесь (членство в команде, `group_teachers`, курс студента) |
| `src/domain/` | чистые функции: подсчёт баллов, движок сценария, квизы, экономика XP/монет, правила команд, лидерборд, карта, профиль | без БД и Next; покрыты unit-тестами |
| `src/content/` | zod-схемы контента модулей, валидатор графа сценария, seed-контент M1–M2, тексты ПД | общие для seed и будущих редакторов |
| `src/components/` | UI: `student/`, `team/`, `teacher/`, `admin/`, `three/` (3D), `ebru/` (мраморные текстуры), `ui/` | клиентские компоненты получают только DTO без ключей ответов |
| `src/lib/` | звук (WebAudio), воксельный генератор котов и островов, эбру, auth-client, общие мелочи | |

## Роли и доступ

- Системные роли: `student`, `teacher`, `admin` (`user.role`). Командные роли (лидер и т. п.) — атрибут участия в команде.
- Студент видит свою команду, её доску и чат; чужая команда → отказ (TC-06). Профили — только однокурсников своего курса, без ФИО и оценок.
- Преподаватель видит только группы, закреплённые за ним в `group_teachers`: студентов с ФИО и рейтингом, профили, команды, их доски и чаты (TC-07), журнал. Админ видит всё.
- Для студента «нет доступа» и «нет такого профиля» неотличимы (экран «Здесь ничего нет»), чтобы не раскрывать существование.

## Ключевые потоки

- **Регистрация:** код группы + согласие на ПД → Better Auth создаёт пользователя → письмо → подтверждение → автовход. Публичная регистрация через API закрыта.
- **Модуль:** старт попытки (не больше 3 зачётных и одной незавершённой — уникальные индексы, строка блокируется `FOR UPDATE`) → теория → сценарий → квиз → проверка на сервере → балл 0–100 по весам → XP/монеты через `ledger` (идемпотентно по `dedupe_key`) → достижения.
- **Команда (ТЗ):** создание и заявки → проверка 3–5 участников и среднего рейтинга ≥ порога (настройка `team_threshold`, по умолчанию 50) с объяснением расчёта → Kanban из 5 статусов, каждое изменение — строка `task_events` → чат (опрос раз в 4 с; в плане был SSE) → баллы преподавателя (`score_events`) → пересчёт рейтинга.
- **Блокировка (FR-14):** замок хранится на команде и на задаче (`locked_at`, причина). Любая запись на доску идёт через `writeBoard`/`writeTask`, которые проверяют замок в той же транзакции, под блокировкой строки.
- **Файлы (FR-09):** `POST /api/files` → проверка источника запроса, сессии, членства, типа и квоты → строка `attachments` + байты в `attachment_blobs`; `GET /api/files/[id]` — только команде и её преподавателю.
- **Peer-review (FR-12):** открытие раунда сразу раздаёт пары «кто о ком» (`peer_reviews`), автор заполняет свои строки, закрытие публикует результаты и начисляет баллы одной транзакцией.
- **Аналитика (FR-10/11):** `groupReport` собирает факты одним набором запросов, считает `src/domain/analytics.ts`; из одного отчёта рисуются страница, Excel и PDF.
- **Профиль (FR-02):** студент правит имя, навыки (до 8) и «о себе» (до 280 символов); ввод нормализуется `profileInput` (`src/domain/profile.ts`), сохранение в транзакции с блокировкой строки пользователя, в журнал пишется только список изменённых полей. Ник в лидерборде и в составе команды ведёт в профиль, имя в таблице преподавателя — в полный профиль.

## Структура данных

Схема — `src/server/db/schema/*.ts`, миграции — `drizzle/` (0000–0006).

| Область | Таблицы | Заметки |
|---|---|---|
| Аккаунты (Better Auth) | `user`, `session`, `account`, `verification`, `rate_limit` | в `user` добавлены `role`, `nickname` (уникален), `first_name`, `last_name` |
| Люди и группы | `courses`, `groups`, `group_teachers`, `enrollments`, `invite_codes`, `pd_consents`, `student_profiles` | студент — ровно в одной группе (PK `enrollments.user_id`); `student_profiles`: `skills text[]` (CHECK ≤ 8), `about` (CHECK ≤ 280) |
| Контент | `modules`, `module_versions`, `group_module_schedule`, `settings` | версии неизменяемы (триггер `module_versions_immutable`); расписание открытия и дедлайны — по группе |
| Попытки и баллы | `module_attempts`, `attempt_theory`, `scenario_runs`, `quiz_responses`, `module_results`, `score_events` | `score_events` — и баллы модулей, и баллы преподавателя |
| Экономика и косметика | `ledger`, `profile_stats`, `achievements`, `user_achievements`, `skins`, `user_skins`, `user_equipped`, `user_cats` | `ledger` только дополняется (триггер `ledger_append_only`), `profile_stats` — его проекция; кот хранится как провалидированный `CatSpec` (JSON), картинки рисует клиент |
| Командный этап ТЗ | `teams`, `team_members`, `team_join_requests`, `tasks`, `task_events`, `task_comments`, `messages`, `attachments`, `attachment_blobs`, `peer_rounds`, `peer_reviews`, `audit_log` | `task_events` и `audit_log` только дополняются (триггеры `task_events_append_only`, `audit_log_append_only`) |

Связи в двух словах: `courses 1─* groups 1─* enrollments *─1 user`; `groups *─* user(teacher)` через `group_teachers`; `groups 1─* teams 1─* team_members`; `teams 1─* tasks 1─* task_events / task_comments`; `teams 1─* messages`; `user 1─1 student_profiles / profile_stats / user_cats`; `modules 1─* module_versions`, `user 1─* module_attempts`.

## Целостность и безопасность

- Ключи ответов не покидают сервер: клиентские проекции (`src/domain/dto.ts`) проверяются тестом утечки.
- Инварианты продублированы в БД: CHECK (монеты ≥ 0, лимиты профиля, счётчик инвайта), уникальные индексы (попытки, ники), триггеры только-добавления для журналов и неизменяемости версий.
- Server actions — публичные POST-эндпоинты: роль и id всегда из сессии, ввод — через zod.
- CSV-ведомость экранирует ячейки, начинающиеся с `= + - @`.
- Лимиты запросов к авторизации — встроенный лимитер Better Auth (таблица `rate_limit`).
- Кэш данных (`'use cache'`) пока не используется: все персональные данные читаются на запрос.

## Фронтенд

- Дизайн-мир «Эбру» (`DESIGN.md`): токены в `src/app/globals.css` (Tailwind 4), мраморные текстуры генерируются на клиенте.
- 3D (three.js + React Three Fiber) — только карта островов и коты; уровни производительности T0–T2, 2D-фолбэк, `next/dynamic` без SSR. Холсты `aria-hidden`, источник истины — HTML.
- Анимации — GSAP с `gsap.matchMedia` (reduced motion ничего не двигает); звук — синтез WebAudio после первого жеста.

## Развёртывание

Демо-стенд — Vercel (приложение, регион `fra1`) и Neon (PostgreSQL, Франкфурт). Сборка запускает `vercel-build`: миграции → seed → демо-данные → `next build`. Стенд — для защиты, с вымышленными людьми: для реальных студентов ADR-0001 требует сервер в РФ.

| Переменная | Зачем |
|---|---|
| `DATABASE_URL` | строка подключения Neon |
| `BETTER_AUTH_SECRET` | подпись сессий, случайная строка; на демо-стенде можно не задавать — выводится из `DATABASE_URL` |
| `SEED_ADMIN_PASSWORD` | пароль админа; без неё аккаунт админа не создаётся |
| `DEMO_MODE=1` | демо-стенд: готовые аккаунты на входе, seed при сборке |
| `SMTP_*` | необязательно; без них регистрация и сброс пароля отключены |

## Тесты

Unit (`src/**/*.test.ts`, Vitest), интеграционные на Postgres (`src/**/*.int.test.ts`), e2e Playwright (`e2e/`, десктоп и Pixel 7). Результаты — `docs/test-protocol.md`.
