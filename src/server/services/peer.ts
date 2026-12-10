import "server-only";
import { randomInt } from "node:crypto";
import { and, asc, desc, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { earnsBackbone, groupPairs, reviewInput, roundInput, summarize, teamPairs, type PeerScores, type PeerSummary } from "@/domain/peer";
import { catSpec, type CatSpec } from "@/lib/voxel/cat";
import { db } from "@/server/db";
import { enrollments, peerReviews, peerRounds, scoreEvents, teamMembers, teams, user, userCats } from "@/server/db/schema";
import { award } from "./achievements";
import { assertTeachesGroup } from "./teacher";
import { audit, TeamError, type Actor } from "./teams";

export type Round = typeof peerRounds.$inferSelect;

function shuffled<T>(list: readonly T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const isUnique = (e: unknown) => [e, (e as { cause?: unknown })?.cause].some((x) => (x as { code?: string })?.code === "23505");

/* ───────── teacher ───────── */

/** Opens a round under the teacher's rules and hands out who reviews whom. */
export async function openRound(actor: Actor, groupId: string, raw: unknown) {
  await assertTeachesGroup(actor, groupId);
  const rules = roundInput.parse(raw);
  if (rules.deadlineAt && rules.deadlineAt.getTime() <= Date.now()) throw new TeamError("RULES", "Срок сдачи уже прошёл");

  let pairs;
  if (rules.scope === "team") {
    const rows = await db.select({ teamId: teamMembers.teamId, userId: teamMembers.userId }).from(teamMembers).innerJoin(teams, eq(teams.id, teamMembers.teamId)).where(eq(teams.groupId, groupId));
    pairs = teamPairs([...new Set(rows.map((r) => r.teamId))].map((t) => rows.filter((r) => r.teamId === t).map((r) => r.userId)));
    if (!pairs.length) throw new TeamError("RULES", "В группе пока нет команд, где есть кого оценивать");
  } else {
    const rows = await db.select({ id: enrollments.userId }).from(enrollments).where(eq(enrollments.groupId, groupId));
    pairs = groupPairs(shuffled(rows.map((r) => r.id)), rules.perStudent);
    if (!pairs.length) throw new TeamError("RULES", "В группе должно быть хотя бы два студента");
  }

  const round = await db
    .transaction(async (tx) => {
      const [r] = await tx.insert(peerRounds).values({ groupId, ...rules, createdBy: actor.id }).returning();
      await tx.insert(peerReviews).values(pairs.map((p) => ({ roundId: r.id, ...p })));
      return r;
    })
    .catch((e) => {
      if (isUnique(e)) throw new TeamError("CONFLICT", "В группе уже идёт peer-review — сначала завершите его");
      throw e;
    });
  await audit(actor.id, "peer.opened", "peer_round", round.id, groupId, { title: round.title });
  return { ...round, reviews: pairs.length };
}

async function roundFor(actor: Actor, roundId: string) {
  const [r] = await db.select().from(peerRounds).where(eq(peerRounds.id, roundId));
  if (!r) throw new TeamError("NOT_FOUND", "Раунд не найден");
  await assertTeachesGroup(actor, r.groupId);
  return r;
}

/** Closes the round: results become visible, the bonus (if any) is paid, achievements are handed out. */
export async function closeRound(actor: Actor, roundId: string) {
  const round = await roundFor(actor, roundId);
  const reviews = await db.transaction(async (tx) => {
    // the condition makes a second click (or a second teacher) a no-op: the bonus is paid once
    const [closed] = await tx.update(peerRounds).set({ closedAt: new Date() }).where(and(eq(peerRounds.id, roundId), isNull(peerRounds.closedAt))).returning();
    if (!closed) throw new TeamError("CONFLICT", "Этот раунд уже завершён");
    const all = await tx.select().from(peerReviews).where(eq(peerReviews.roundId, roundId));
    if (closed.bonusPoints > 0) {
      const finished = [...new Set(all.map((r) => r.authorId))].filter((a) => all.every((r) => r.authorId !== a || r.submittedAt));
      if (finished.length) await tx.insert(scoreEvents).values(finished.map((userId) => ({ userId, points: closed.bonusPoints, reason: `Peer-review «${closed.title}»: все отзывы сданы`, actorId: actor.id })));
    }
    return all;
  });
  for (const targetId of new Set(reviews.map((r) => r.targetId))) {
    const got = reviews.flatMap((r) => (r.targetId === targetId && r.scores ? [r.scores as PeerScores] : []));
    if (earnsBackbone(summarize(got))) await award(targetId, "backbone", null);
  }
  await audit(actor.id, "peer.closed", "peer_round", roundId, round.groupId, { title: round.title });
}

export type RoundReport = {
  round: Round;
  assigned: number;
  submitted: number;
  students: { id: string; name: string; written: number; toWrite: number; summary: PeerSummary | null; received: { author: string; scores: PeerScores; comment: string }[] }[];
};

/** Everything, with real names: anonymity is between students, never from the teacher. */
export async function groupRounds(actor: Actor, groupId: string): Promise<RoundReport[]> {
  await assertTeachesGroup(actor, groupId);
  const rounds = await db.select().from(peerRounds).where(eq(peerRounds.groupId, groupId)).orderBy(desc(peerRounds.createdAt));
  if (!rounds.length) return [];
  const reviews = await db.select().from(peerReviews).where(inArray(peerReviews.roundId, rounds.map((r) => r.id)));
  const people = reviews.length ? await db.select({ id: user.id, name: user.name }).from(user).where(inArray(user.id, [...new Set(reviews.flatMap((r) => [r.authorId, r.targetId]))])) : [];
  const nameOf = new Map(people.map((p) => [p.id, p.name]));
  return rounds.map((round) => {
    const rs = reviews.filter((r) => r.roundId === round.id);
    const students = [...new Set(rs.flatMap((r) => [r.authorId, r.targetId]))]
      .map((id) => {
        const mine = rs.filter((r) => r.authorId === id);
        const received = rs.flatMap((r) => (r.targetId === id && r.submittedAt ? [{ author: nameOf.get(r.authorId) ?? "—", scores: r.scores as PeerScores, comment: r.comment ?? "" }] : []));
        return { id, name: nameOf.get(id) ?? "—", written: mine.filter((r) => r.submittedAt).length, toWrite: mine.length, summary: summarize(received.map((r) => r.scores)), received };
      })
      .sort((a, b) => a.name.localeCompare(b.name, "ru"));
    return { round, assigned: rs.length, submitted: rs.filter((r) => r.submittedAt).length, students };
  });
}

/* ───────── student ───────── */

export type MyReview = { id: string; nickname: string; cat: CatSpec | null; scores: PeerScores | null; comment: string };
export type MyRound = { id: string; title: string; anonymous: boolean; bonusPoints: number; deadlineAt: Date | null; overdue: boolean; reviews: MyReview[] };

/** The open round of my group, if I have reviews to write in it. */
export async function myOpenRound(actor: Actor): Promise<MyRound | null> {
  const rows = await db
    .select({ round: peerRounds, id: peerReviews.id, scores: peerReviews.scores, comment: peerReviews.comment, nickname: user.nickname, cat: userCats.spec })
    .from(peerReviews)
    .innerJoin(peerRounds, eq(peerRounds.id, peerReviews.roundId))
    .innerJoin(user, eq(user.id, peerReviews.targetId))
    .leftJoin(userCats, eq(userCats.userId, peerReviews.targetId))
    .where(and(eq(peerReviews.authorId, actor.id), isNull(peerRounds.closedAt)))
    .orderBy(asc(user.nickname));
  if (!rows.length) return null;
  const { round } = rows[0];
  return {
    id: round.id,
    title: round.title,
    anonymous: round.anonymous,
    bonusPoints: round.bonusPoints,
    deadlineAt: round.deadlineAt,
    overdue: !!round.deadlineAt && round.deadlineAt.getTime() <= Date.now(),
    reviews: rows.map((r) => {
      const cat = catSpec.safeParse(r.cat);
      return { id: r.id, nickname: r.nickname ?? "—", cat: cat.success ? cat.data : null, scores: r.scores as PeerScores | null, comment: r.comment ?? "" };
    }),
  };
}

/** How many reviews I still owe — for the reminder on the team page. */
export async function reviewsOwed(userId: string): Promise<number> {
  const rows = await db
    .select({ deadlineAt: peerRounds.deadlineAt })
    .from(peerReviews)
    .innerJoin(peerRounds, eq(peerRounds.id, peerReviews.roundId))
    .where(and(eq(peerReviews.authorId, userId), isNull(peerRounds.closedAt), isNull(peerReviews.submittedAt)));
  return rows.filter((r) => !r.deadlineAt || r.deadlineAt.getTime() > Date.now()).length;
}

/** Write or rewrite one of my assigned reviews while the round is open. */
export async function submitReview(actor: Actor, reviewId: string, raw: unknown) {
  if (actor.role !== "student") throw new TeamError("FORBIDDEN", "Отзывы пишут студенты");
  const input = reviewInput.parse(raw);
  const { groupId, allDone } = await db.transaction(async (tx) => {
    const [row] = await tx.select({ review: peerReviews, round: peerRounds }).from(peerReviews).innerJoin(peerRounds, eq(peerRounds.id, peerReviews.roundId)).where(eq(peerReviews.id, reviewId)).for("update");
    // someone else's review looks exactly like a missing one
    if (!row || row.review.authorId !== actor.id) throw new TeamError("NOT_FOUND", "Отзыв не найден");
    if (row.round.closedAt) throw new TeamError("RULES", "Раунд завершён — отзывы больше не меняются");
    if (row.round.deadlineAt && row.round.deadlineAt.getTime() <= Date.now()) throw new TeamError("RULES", "Срок сдачи отзывов прошёл");
    await tx.update(peerReviews).set({ scores: input.scores, comment: input.comment, submittedAt: new Date() }).where(eq(peerReviews.id, reviewId));
    const left = await tx.select({ id: peerReviews.id }).from(peerReviews).where(and(eq(peerReviews.roundId, row.round.id), eq(peerReviews.authorId, actor.id), isNull(peerReviews.submittedAt)));
    return { groupId: row.round.groupId, allDone: left.length === 0 };
  });
  // the journal says that a review was written, not about whom: rounds may be anonymous
  await audit(actor.id, "peer.reviewed", "peer_review", null, groupId);
  if (allDone) await award(actor.id, "fair-review", null);
  return { allDone };
}

export type PeerResult = { id: string; title: string; closedAt: Date; summary: PeerSummary; comments: { text: string; author: string | null }[] };

/** What others wrote about a student, in closed rounds only. `withAuthors` is for the teacher. */
export async function peerResultsFor(userId: string, withAuthors: boolean): Promise<PeerResult[]> {
  const rows = await db
    .select({ round: peerRounds, id: peerReviews.id, scores: peerReviews.scores, comment: peerReviews.comment, author: user.nickname })
    .from(peerReviews)
    .innerJoin(peerRounds, eq(peerRounds.id, peerReviews.roundId))
    .innerJoin(user, eq(user.id, peerReviews.authorId))
    .where(and(eq(peerReviews.targetId, userId), isNotNull(peerRounds.closedAt), isNotNull(peerReviews.submittedAt)))
    .orderBy(desc(peerRounds.closedAt), asc(peerReviews.id)); // random ids: the order doesn't give authors away
  return [...new Map(rows.map((r) => [r.round.id, r.round])).values()].map((round) => {
    const rs = rows.filter((r) => r.round.id === round.id);
    return {
      id: round.id,
      title: round.title,
      closedAt: round.closedAt!,
      summary: summarize(rs.map((r) => r.scores as PeerScores))!,
      comments: rs.map((r) => ({ text: r.comment ?? "", author: withAuthors || !round.anonymous ? r.author : null })),
    };
  });
}
