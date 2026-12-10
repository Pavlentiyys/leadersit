// Demo data for the stand: a group a few weeks into the team stage — two teams with boards, chats and
// files, finished modules, a closed and a running peer-review. Run after `yarn db:seed`; runs once
// (does nothing if the group already exists). All people are made up.
import "dotenv/config";
import { asc, eq } from "drizzle-orm";
import { PD_CONSENT_SHA256, PD_POLICY_VERSION } from "@/content/legal";
import { achievementsForSubmission, type AchievementCode } from "@/domain/cosmetics";
import { levelFor, rewardForGradedResult } from "@/domain/economy";
import { DEMO_PASSWORD } from "@/lib/demo";
import type { BreedId } from "@/lib/voxel/cat";
import { auth } from "@/server/auth";
import { db } from "@/server/db";
import { demoMode } from "@/server/env";
import {
  attachmentBlobs,
  attachments,
  auditLog,
  courses,
  enrollments,
  groups,
  groupTeachers,
  inviteCodes,
  ledger,
  messages,
  moduleAttempts,
  moduleResults,
  modules,
  pdConsents,
  peerReviews,
  peerRounds,
  profileStats,
  scoreEvents,
  sprints,
  studentProfiles,
  taskComments,
  taskEvents,
  tasks,
  teamJoinRequests,
  teamMembers,
  teams,
  user,
  userCats,
} from "@/server/db/schema";
import { award, awardMany } from "@/server/services/achievements";

const GROUP = "ИТ-27";
const HOUR = 3600_000;
const DAY = 24 * HOUR;
const now = new Date();
/** `days` ago at the given Moscow time. */
const ago = (days: number, time = "12:00") => {
  const [h, m] = time.split(":").map(Number);
  const midnight = Math.floor((now.getTime() + 3 * HOUR) / DAY) * DAY - 3 * HOUR;
  return new Date(Math.min(midnight - days * DAY + h * HOUR + m * 60_000, now.getTime() - 60_000));
};
/** A task deadline `days` from today (negative = past): midnight UTC of that day, as the date field stores it. */
const due = (days: number) => new Date(Math.floor((now.getTime() + 3 * HOUR) / DAY) * DAY + days * DAY);

type Person = { key: string; first: string; last: string; nick: string; breed: BreedId; skills: string[]; about: string; scores: number[] };
const PEOPLE: Person[] = [
  { key: "aliya", first: "Алия", last: "Сапарова", nick: "aliya_lead", breed: "bengal", skills: ["Scrum", "Фасилитация", "Figma"], about: "Люблю, когда встреча заканчивается раньше, чем кофе. Беру на себя планирование.", scores: [88, 81] },
  { key: "timur", first: "Тимур", last: "Ким", nick: "timur_dev", breed: "mainecoon", skills: ["TypeScript", "React", "SQL"], about: "Бэкенд и базы. Лучше один раз написать тест, чем три раза объяснять.", scores: [74, 69] },
  { key: "dana", first: "Дана", last: "Орлова", nick: "dana_ux", breed: "siamese", skills: ["Figma", "Исследования"], about: "Рисую экраны и спрашиваю «а зачем?».", scores: [92, 90] },
  { key: "ruslan", first: "Руслан", last: "Ахметов", nick: "rus_qa", breed: "british", skills: ["Тестирование", "Python"], about: "Нахожу то, что вы надеялись не найти.", scores: [63, 58] },
  { key: "marina", first: "Марина", last: "Волкова", nick: "marina_pm", breed: "fold", skills: ["Управление проектами", "Excel"], about: "Дедлайны — мой язык любви.", scores: [79, 72] },
  { key: "askar", first: "Аскар", last: "Нурланов", nick: "askar_ops", breed: "sphynx", skills: ["Docker", "Linux"], about: "Если упало — значит, я уже смотрю.", scores: [70, 55] },
  { key: "polina", first: "Полина", last: "Соколова", nick: "polina_js", breed: "persian", skills: ["JavaScript", "CSS"], about: "", scores: [66, 61] },
  { key: "egor", first: "Егор", last: "Лебедев", nick: "egor_new", breed: "kotlid", skills: [], about: "", scores: [41] },
];

async function main() {
  if (process.env.VERCEL && !demoMode) return console.log("not a demo stand (DEMO_MODE): nothing to seed");
  const [exists] = await db.select({ id: groups.id }).from(groups).where(eq(groups.name, GROUP)).limit(1);
  if (exists) return console.log(`demo group «${GROUP}» is already there`);
  const [course] = await db.select().from(courses).limit(1);
  const [teacher] = await db.select({ id: user.id }).from(user).where(eq(user.email, "teacher@kotlid.local")).limit(1);
  if (!course || !teacher) throw new Error("run `yarn db:seed` first");
  const mods = await db.select().from(modules).orderBy(asc(modules.orderIdx));

  // accounts first (Better Auth hashes the passwords); they are re-used if an earlier run stopped midway
  const id: Record<string, string> = {};
  for (const p of PEOPLE) {
    const email = `${p.key}@kotlid.local`;
    const [had] = await db.select({ id: user.id }).from(user).where(eq(user.email, email)).limit(1);
    id[p.key] = had?.id ?? (await auth.api.signUpEmail({ body: { email, password: DEMO_PASSWORD, name: `${p.first} ${p.last}` } })).user.id;
    await db.update(user).set({ role: "student", emailVerified: true, firstName: p.first, lastName: p.last, nickname: p.nick }).where(eq(user.id, id[p.key]));
  }

  const earned: { userId: string; codes: AchievementCode[]; ref: string }[] = [];
  const formed: { userId: string; teamId: string }[] = [];

  await db.transaction(async (tx) => {
    const [group] = await tx.insert(groups).values({ courseId: course.id, name: GROUP, createdAt: ago(60) }).returning();
    await tx.insert(groupTeachers).values({ groupId: group.id, teacherId: teacher.id });
    await tx.insert(inviteCodes).values({ code: "IT27-DEMO", groupId: group.id, maxUses: 30, uses: PEOPLE.length }).onConflictDoNothing();
    const log = (who: string | null, action: string, entity: string, entityId: string | null, at: Date, meta?: Record<string, unknown>) => tx.insert(auditLog).values({ actorId: who, action, entity, entityId, groupId: group.id, meta, createdAt: at });

    /* ── people, their modules and XP ── */
    for (const [i, p] of PEOPLE.entries()) {
      const userId = id[p.key];
      await tx.insert(enrollments).values({ userId, groupId: group.id, enrolledAt: ago(58) });
      await tx.insert(pdConsents).values({ userId, policyVersion: PD_POLICY_VERSION, textSha256: PD_CONSENT_SHA256, grantedAt: ago(58) });
      await tx.insert(userCats).values({ userId, spec: { breed: p.breed } }).onConflictDoNothing();
      await tx.insert(studentProfiles).values({ userId, skills: p.skills, about: p.about, updatedAt: ago(50) }).onConflictDoNothing();
      let xp = 0;
      let coins = 0;
      let last = ago(58);
      for (const [k, score] of p.scores.entries()) {
        const mod = mods[k];
        if (!mod?.currentVersionId) continue;
        last = ago(48 - k * 14 - i, "18:30");
        const part = (d: number) => Math.max(0, Math.min(100, score + d));
        const [a] = await tx
          .insert(moduleAttempts)
          .values({ userId, moduleId: mod.id, moduleVersionId: mod.currentVersionId, kind: "graded", attemptNo: 1, status: "submitted", seed: i + 1, theoryScore: part(6), scenarioScore: part(-4), quizScore: part(1), totalScore: score, counted: true, startedAt: new Date(last.getTime() - 40 * 60_000), submittedAt: last })
          .returning();
        await tx.insert(moduleResults).values({ userId, moduleId: mod.id, bestAttemptId: a.id, bestScore: score, updatedAt: last });
        const reward = rewardForGradedResult({ previousBest: null, score });
        await tx.insert(ledger).values([
          { userId, currency: "xp", amount: reward.xp, reason: `Модуль «${mod.title}»`, dedupeKey: `attempt:${a.id}:xp`, createdAt: last },
          { userId, currency: "coin", amount: reward.coins, reason: `Модуль «${mod.title}»`, dedupeKey: `attempt:${a.id}:coin`, createdAt: last },
        ]);
        xp += reward.xp;
        coins += reward.coins;
        earned.push({ userId, codes: achievementsForSubmission({ kind: "graded", stars: score >= 88 ? 3 : 2, quiz: { correct: score >= 90 ? 1 : 0, total: 1 }, levelAfter: levelFor(xp).level }), ref: `attempt:${a.id}` });
      }
      await tx.insert(profileStats).values({ userId, xp, coins, xpReachedAt: last });
    }

    /* ── teams ── */
    const team = async (name: string, keys: string[], started: number) => {
      const [t] = await tx.insert(teams).values({ groupId: group.id, name, status: "active", leaderId: id[keys[0]], createdAt: ago(started, "10:00") }).returning();
      for (const [n, k] of keys.entries()) {
        await tx.insert(teamMembers).values({ teamId: t.id, userId: id[k], teamRole: n === 0 ? "лидер" : "участник", joinedAt: ago(started, `${11 + n}:00`) });
        formed.push({ userId: id[k], teamId: t.id });
      }
      await log(id[keys[0]], "team.created", "team", t.id, ago(started, "10:00"), { name });
      await log(null, "team.status.active", "team", t.id, ago(started, "15:00"));
      return t.id;
    };
    const pack = await team("Вожаки", ["aliya", "timur", "dana", "ruslan"], 25);
    const purr = await team("Мурчащий код", ["marina", "askar", "polina"], 23);
    await tx.insert(teamJoinRequests).values({ teamId: purr, userId: id.egor, createdAt: ago(1, "17:40") });

    /* ── tasks: who did what, when ── */
    type Status = "todo" | "in_progress" | "review" | "done";
    type Seed = { title: string; text?: string; who: string | null; by: string; at: number; due?: number; moves: [Status, number][]; notes?: [string, number, string][] };
    const board = async (teamId: string, list: Seed[]) => {
      const made: Record<string, string> = {};
      for (const [n, s] of list.entries()) {
        const status = s.moves.at(-1)?.[0] ?? "backlog";
        const touched = ago(s.moves.at(-1)?.[1] ?? s.at, "16:00");
        const [t] = await tx.insert(tasks).values({ teamId, number: n + 1, title: s.title, description: s.text ?? "", status, assigneeId: s.who ? id[s.who] : null, deadline: s.due === undefined ? null : due(s.due), createdBy: id[s.by], createdAt: ago(s.at, "11:00"), updatedAt: touched }).returning();
        made[s.title] = t.id;
        await tx.insert(taskEvents).values({ taskId: t.id, actorId: id[s.by], action: "created", toStatus: "backlog", meta: { title: s.title }, createdAt: ago(s.at, "11:00") });
        await log(id[s.by], "task.created", "task", t.id, ago(s.at, "11:00"), { number: n + 1, title: s.title });
        let from: "backlog" | Status = "backlog";
        for (const [k, [to, day]] of s.moves.entries()) {
          const at = ago(day, `${12 + k}:20`);
          await tx.insert(taskEvents).values({ taskId: t.id, actorId: id[s.who ?? s.by], action: "moved", fromStatus: from, toStatus: to, createdAt: at });
          await log(id[s.who ?? s.by], "task.moved", "task", t.id, at, { number: n + 1, from, to });
          from = to;
        }
        for (const [who, day, body] of s.notes ?? []) {
          await tx.insert(taskComments).values({ taskId: t.id, authorId: id[who], body, createdAt: ago(day, "17:10") });
          await tx.insert(taskEvents).values({ taskId: t.id, actorId: id[who], action: "commented", createdAt: ago(day, "17:10") });
        }
      }
      await tx.update(teams).set({ taskSeq: list.length }).where(eq(teams.id, teamId));
      return made;
    };
    const a = await board(pack, [
      { title: "Договориться о правилах команды", text: "Когда встречаемся, как принимаем решения, что делаем, если кто-то пропал.", who: "aliya", by: "aliya", at: 24, due: -21, moves: [["in_progress", 24], ["done", 22]], notes: [["dana", 23, "Предлагаю писать в чат, если опаздываем больше чем на день."], ["aliya", 22, "Записала, приложила к задаче."]] },
      { title: "Интервью с тремя тимлидами", text: "Что оказалось самым трудным в первый год? По 20 минут на человека.", who: "dana", by: "aliya", at: 22, due: -14, moves: [["todo", 22], ["in_progress", 20], ["review", 16], ["done", 15]], notes: [["timur", 16, "Второе интервью — золото, давайте сделаем из него кейс."]] },
      { title: "Карта заинтересованных сторон", who: "ruslan", by: "aliya", at: 20, due: -13, moves: [["in_progress", 17], ["review", 12], ["done", 11]], notes: [["aliya", 12, "Немного задержались, в следующий раз начнём раньше."]] },
      { title: "Прототип анкеты для обратной связи", who: "timur", by: "dana", at: 16, due: -7, moves: [["todo", 15], ["in_progress", 13], ["review", 9], ["done", 8]] },
      { title: "Провести пробную ретроспективу", who: "aliya", by: "aliya", at: 12, due: -4, moves: [["in_progress", 8], ["done", 5]], notes: [["ruslan", 5, "Формат «парус и якорь» зашёл всем."]] },
      { title: "Разобрать результаты анкеты", who: "dana", by: "aliya", at: 8, due: 2, moves: [["todo", 7], ["in_progress", 3], ["review", 1]] },
      { title: "Собрать слайды для защиты", text: "10 слайдов: проблема, что делали, что получилось, чему научились.", who: "timur", by: "aliya", at: 6, due: 5, moves: [["todo", 5], ["in_progress", 2]] },
      { title: "Проверить выводы на второй группе", who: "ruslan", by: "dana", at: 6, due: -1, moves: [["todo", 5]] },
      { title: "Репетиция выступления", who: null, by: "aliya", at: 3, due: 9, moves: [] },
    ]);
    await board(purr, [
      { title: "Выбрать тему проекта", who: "marina", by: "marina", at: 22, due: -19, moves: [["in_progress", 22], ["done", 20]] },
      { title: "Описать роли в команде", who: "polina", by: "marina", at: 21, due: -16, moves: [["todo", 20], ["in_progress", 18], ["done", 14]] },
      { title: "План проекта на месяц", who: "marina", by: "marina", at: 18, due: -12, moves: [["in_progress", 17], ["review", 14], ["done", 13]], notes: [["askar", 14, "Заложите день на настройку сервера."]] },
      { title: "Поднять учебный сервер", who: "askar", by: "marina", at: 14, due: -6, moves: [["todo", 13], ["in_progress", 10], ["done", 4]] },
      { title: "Страница проекта", who: "polina", by: "marina", at: 10, due: -2, moves: [["todo", 9], ["in_progress", 6]] },
      { title: "Отчёт по спринту", who: "marina", by: "marina", at: 4, due: 3, moves: [["todo", 3]] },
    ]);

    /* ── sprints (FR-13): «Вожаки» closed one with a review and a retro and run the second; «Мурчащий код» hasn't planned yet ── */
    const sprint1 = ["Договориться о правилах команды", "Интервью с тремя тимлидами", "Карта заинтересованных сторон", "Прототип анкеты для обратной связи"];
    const sprint2 = ["Прототип анкеты для обратной связи", "Провести пробную ретроспективу", "Разобрать результаты анкеты", "Собрать слайды для защиты", "Проверить выводы на второй группе"];
    const [s1] = await tx
      .insert(sprints)
      .values({
        teamId: pack,
        number: 1,
        name: "Спринт 1. Исследование",
        goal: "Понять, что мешает начинающим тимлидам, на трёх живых интервью",
        startsAt: due(-24),
        endsAt: due(-11),
        status: "closed",
        scrumMasterId: id.aliya,
        planningNotes: "Взяли четыре задачи. Правила команды — первым делом, без них не начинаем. Интервью ведёт Дана, Тимур готовит прототип анкеты параллельно. Риск: тимлиды могут не найти время.",
        reviewNotes: "Показали преподавателю карту заинтересованных сторон и выжимку из трёх интервью — принято. Прототип анкеты не успели: ждали выводов из интервью.",
        retroWell: "Интервью по шаблону — быстро и сравнимо.\nПравила команды сняли половину споров.",
        retroImprove: "Анкету начали слишком поздно.\nКарта сторон задержалась на день.",
        retroActions: "Зависимые задачи — в начале спринта (Алия).\nЕжедневный статус в чате до 20:00 (все).",
        committed: 4,
        completed: 3,
        createdBy: id.aliya,
        createdAt: ago(24, "10:30"),
        startedAt: ago(24, "10:45"),
        closedAt: ago(11, "18:00"),
      })
      .returning();
    const [s2] = await tx
      .insert(sprints)
      .values({
        teamId: pack,
        number: 2,
        name: "Спринт 2. К защите",
        goal: "Проверить выводы на данных анкеты и собрать выступление",
        startsAt: due(-10),
        endsAt: due(3),
        status: "active",
        scrumMasterId: id.ruslan,
        planningNotes: "Перенесли прототип анкеты из первого спринта. Scrum Master в этот раз — Руслан. Репетицию оставили на следующий спринт.",
        reviewNotes: "Черновик: анкета собрана, результаты на ревью.",
        createdBy: id.aliya,
        createdAt: ago(10, "10:30"),
        startedAt: ago(10, "11:00"),
      })
      .returning();
    const planned = async (title: string, sprint: typeof s1, day: number) => {
      await tx.insert(taskEvents).values({ taskId: a[title], actorId: id.aliya, action: "planned", meta: { sprint: sprint.number }, createdAt: ago(day, "10:40") });
      await tx.update(tasks).set({ sprintId: sprint.id }).where(eq(tasks.id, a[title]));
    };
    for (const t of sprint1) await planned(t, s1, 24);
    await tx.insert(taskEvents).values({ taskId: a["Прототип анкеты для обратной связи"], actorId: id.aliya, action: "unplanned", meta: { sprint: 1, carried: true }, createdAt: ago(11, "18:00") });
    for (const t of sprint2) await planned(t, s2, 10);
    await log(id.aliya, "sprint.created", "sprint", s1.id, ago(24, "10:30"), { number: 1, name: s1.name, tasks: sprint1.length });
    await log(id.aliya, "sprint.started", "sprint", s1.id, ago(24, "10:45"), { number: 1 });
    await log(id.aliya, "sprint.closed", "sprint", s1.id, ago(11, "18:00"), { number: 1, committed: 4, completed: 3 });
    await log(id.aliya, "sprint.created", "sprint", s2.id, ago(10, "10:30"), { number: 2, name: s2.name, tasks: sprint2.length });
    await log(id.ruslan, "sprint.started", "sprint", s2.id, ago(10, "11:00"), { number: 2 });

    /* ── a file, and a task the teacher has frozen ── */
    const rules = Buffer.from("# Правила команды «Вожаки»\n\n1. Встреча по понедельникам и четвергам, 18:00, полчаса.\n2. Не успеваешь — пиши в чат заранее, а не в день сдачи.\n3. Решаем обсуждением. Не договорились за 10 минут — решает ответственный за задачу.\n4. Спорим об идеях, а не о людях.\n");
    const first = a["Договориться о правилах команды"];
    const [f] = await tx.insert(attachments).values({ teamId: pack, taskId: first, uploaderId: id.aliya, fileName: "Правила команды.md", mime: "text/plain; charset=utf-8", size: rules.length, createdAt: ago(22, "15:00") }).returning();
    await tx.insert(attachmentBlobs).values({ attachmentId: f.id, data: rules });
    await tx.insert(taskEvents).values({ taskId: first, actorId: id.aliya, action: "attached", meta: { file: f.fileName }, createdAt: ago(22, "15:00") });
    const lockedAt = ago(10, "14:00");
    await tx.update(tasks).set({ lockedAt, lockedBy: teacher.id, lockReason: "работа принята и оценена" }).where(eq(tasks.id, first));
    await tx.insert(taskEvents).values({ taskId: first, actorId: teacher.id, action: "locked", createdAt: lockedAt });
    await log(teacher.id, "task.locked", "task", first, lockedAt, { number: 1 });

    /* ── chats ── */
    const chat = async (teamId: string, lines: [string, number, string, string][]) => {
      await tx.insert(messages).values(lines.map(([who, day, time, body]) => ({ teamId, authorId: id[who], body, createdAt: ago(day, time) })));
    };
    await chat(pack, [
      ["aliya", 25, "15:10", "Всем привет! Рада, что собрались. Завтра обсудим правила?"],
      ["timur", 25, "15:14", "Давайте после 18:00"],
      ["dana", 25, "15:20", "+"],
      ["ruslan", 24, "18:02", "Я на связи"],
      ["aliya", 22, "15:05", "Правила записала, они в задаче №1"],
      ["dana", 18, "19:30", "Два интервью готовы, третье в четверг"],
      ["timur", 16, "12:15", "Прочитал второе. Там вся наша тема про доверие"],
      ["ruslan", 13, "20:40", "Я не успеваю с картой к сроку, нужен ещё день"],
      ["aliya", 13, "20:44", "Спасибо, что сказал заранее. Давай завтра посмотрим вместе?"],
      ["ruslan", 13, "20:45", "Да, в 17:00"],
      ["timur", 9, "14:30", "Анкета на проверке, гляньте вопросы 4 и 5"],
      ["dana", 9, "15:02", "Вопрос 5 наводящий, поправила формулировку"],
      ["aliya", 5, "18:50", "Ретро прошло отлично. Берём в работу: начинать задачи раньше"],
      ["dana", 3, "16:20", "42 ответа на анкету!"],
      ["timur", 2, "13:00", "Начал слайды, черновик к пятнице"],
      ["aliya", 1, "10:15", "Руслан, как проверка на второй группе? Нужна помощь?"],
    ]);
    await chat(purr, [
      ["marina", 23, "16:00", "Команда собрана! Тему выбираем до пятницы"],
      ["askar", 22, "11:30", "Я за инфраструктуру"],
      ["polina", 20, "19:10", "Можно про адаптацию новичков?"],
      ["marina", 20, "19:12", "Берём"],
      ["askar", 10, "21:00", "Сервер капризничает, разбираюсь"],
      ["marina", 5, "12:00", "Аскар, что с сервером?"],
      ["askar", 4, "15:45", "Готово, работает"],
      ["polina", 2, "18:20", "Со страницей опаздываю, простите"],
    ]);

    /* ── the teacher's points ── */
    for (const [who, points, reason, day] of [
      ["aliya", 5, "Хорошо провела ретроспективу", 4],
      ["ruslan", 3, "Предупредил о задержке заранее", 12],
      ["askar", -2, "Сервер сдан с опозданием", 3],
    ] as const) {
      await tx.insert(scoreEvents).values({ userId: id[who], points, reason, actorId: teacher.id, createdAt: ago(day, "13:00") });
      await log(teacher.id, "score.added", "user", id[who], ago(day, "13:00"), { points, reason });
    }

    /* ── peer-review: one finished round, one running ── */
    const round = async (title: string, opened: number, closed: number | null, bonusPoints: number) => {
      const [r] = await tx.insert(peerRounds).values({ groupId: group.id, title, scope: "team", anonymous: true, bonusPoints, deadlineAt: closed === null ? new Date(now.getTime() + 14 * DAY) : ago(closed, "09:00"), createdBy: teacher.id, createdAt: ago(opened, "09:00"), closedAt: closed === null ? null : ago(closed, "10:00") }).returning();
      await log(teacher.id, "peer.opened", "peer_round", r.id, ago(opened, "09:00"), { title });
      if (closed !== null) await log(teacher.id, "peer.closed", "peer_round", r.id, ago(closed, "10:00"), { title });
      return r.id;
    };
    const s = (contribution: number, reliability: number, communication: number, support: number) => ({ contribution, reliability, communication, support });
    const done = await round("Первые две недели", 12, 9, 0);
    const written: [string, string, ReturnType<typeof s>, string][] = [
      ["aliya", "timur", s(5, 4, 3, 4), "Код и анкета — отлично. Хочется, чтобы раньше рассказывал о трудностях."],
      ["aliya", "dana", s(5, 5, 5, 4), "Интервью вытащили весь проект. Спасибо за честные вопросы."],
      ["aliya", "ruslan", s(3, 3, 5, 4), "Предупредил о задержке заранее — это ценно. Давай начинать задачи раньше."],
      ["timur", "aliya", s(5, 5, 5, 5), "Встречи короткие и по делу, всегда понятно, кто что делает."],
      ["timur", "dana", s(5, 5, 4, 4), "Сильно помогла с формулировками вопросов."],
      ["timur", "ruslan", s(4, 3, 4, 4), "Карта получилась хорошей, хоть и на день позже."],
      ["dana", "aliya", s(5, 5, 5, 4), "Умеет слушать. Иногда берёт на себя слишком много."],
      ["dana", "timur", s(5, 5, 3, 3), "Надёжный. В чате отвечает редко, бывает непонятно, где мы."],
      ["dana", "ruslan", s(3, 3, 4, 5), "Всегда поддержит. Не бойся просить помощи раньше."],
      ["ruslan", "aliya", s(5, 5, 5, 5), "Помогла, когда я не успевал, и ни разу не упрекнула."],
      ["ruslan", "timur", s(5, 4, 4, 4), "Объяснил мне базы данных за вечер."],
      ["ruslan", "dana", s(5, 5, 5, 5), "Лучшие вопросы в команде."],
      ["marina", "askar", s(4, 2, 2, 3), "Сервер в итоге работает, но неделю было непонятно, что происходит."],
      ["marina", "polina", s(4, 4, 4, 4), "Роли описала быстро и понятно."],
      ["askar", "marina", s(5, 5, 4, 3), "Держит план. Иногда давит сроками."],
      ["askar", "polina", s(4, 4, 4, 4), "С ней легко работать."],
      ["polina", "marina", s(5, 5, 5, 4), "Всё по полочкам, с ней спокойно."],
    ];
    await tx.insert(peerReviews).values([
      ...written.map(([from, to, scores, comment]) => ({ roundId: done, authorId: id[from], targetId: id[to], scores, comment, submittedAt: ago(10, "19:00") })),
      { roundId: done, authorId: id.polina, targetId: id.askar }, // never written
    ]);
    const running = await round("Перед защитой", 2, null, 2);
    const pairs = [["aliya", "timur", "dana", "ruslan"], ["marina", "askar", "polina"]].flatMap((m) => m.flatMap((x) => m.filter((y) => y !== x).map((y) => [x, y] as const)));
    await tx.insert(peerReviews).values(
      pairs.map(([from, to]) => ({
        roundId: running,
        authorId: id[from],
        targetId: id[to],
        ...(from === "dana" ? { scores: s(5, 5, 4, 5), comment: "За две недели стали работать заметно слаженнее.", submittedAt: ago(1, "20:00") } : {}),
      })),
    );
  });

  // achievements come from the same rules as in the app
  for (const e of earned) await awardMany(e.userId, e.codes, e.ref);
  for (const m of formed) await award(m.userId, "team-cat", `team:${m.teamId}`);
  for (const k of ["aliya", "timur", "dana", "ruslan", "marina", "askar"]) await award(id[k], "fair-review", null);
  for (const k of ["aliya", "dana", "marina"]) await award(id[k], "backbone", null);
  console.log(`demo group «${GROUP}» seeded: ${PEOPLE.length} students, 2 teams`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
