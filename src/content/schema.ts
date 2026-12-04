/**
 * Content contracts for a module version. Shared by the seed, the publish step, the future
 * admin editors (v1.1) and the domain engine. Answer keys live INSIDE this content and must
 * never be sent to the browser — see src/domain/dto.ts for the client projections.
 */
import { z } from "zod";

const id = z.string().regex(/^[a-z0-9][a-z0-9_-]{0,47}$/i, "id: латиница, цифры, _ или -");
const text = z.string().trim().min(1).max(2000);

export const METERS = ["morale", "trust", "deadline"] as const;
export const meterId = z.enum(METERS);
export type MeterId = z.infer<typeof meterId>;
export const meters = z.object({ morale: z.number().int().min(0).max(100), trust: z.number().int().min(0).max(100), deadline: z.number().int().min(0).max(100) });
export type Meters = z.infer<typeof meters>;
const effects = z.partialRecord(meterId, z.number().int().min(-50).max(50)).default({});

/* ───────────────────────── Theory ───────────────────────── */

const choiceOption = z.object({ id, text });

export const theoryBlock = z.discriminatedUnion("type", [
  z.object({ type: z.literal("text"), id, title: z.string().max(160).optional(), body: z.string().min(1).max(6000) }),
  z.object({ type: z.literal("tip"), id, body: text }), // «Совет кота»
  z.object({
    type: z.literal("question"),
    id,
    prompt: text,
    options: z.array(choiceOption).min(2).max(6),
    correct: id,
    explanation: text,
  }),
  z.object({
    type: z.literal("widget"),
    id,
    kind: z.enum(["situational-compass", "sbi-builder", "quadrant-sort"]),
    title: z.string().max(160),
    // widget-specific configuration incl. answer keys (server-only)
    config: z.record(z.string(), z.unknown()),
  }),
]);
export type TheoryBlock = z.infer<typeof theoryBlock>;
export const theoryDoc = z.object({ blocks: z.array(theoryBlock).min(1) });
export type TheoryDoc = z.infer<typeof theoryDoc>;

/* ───────────────────────── Scenario ───────────────────────── */

export const CAST = ["kotlid", "boris", "sima", "tim", "ryzhik", "osya", "frosya", "arkady"] as const;
export const castId = z.enum(CAST);

const condition = z.object({
  meter: meterId,
  op: z.enum([">=", "<="]),
  value: z.number().int().min(0).max(100),
});

export const scenarioNode = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("choice"),
    id,
    speaker: castId.optional(),
    text,
    choices: z.array(z.object({ id, text, effects, next: id })).min(2).max(4),
  }),
  z.object({ type: z.literal("narration"), id, speaker: castId.optional(), text, next: id }),
  z.object({
    type: z.literal("router"),
    id,
    // checked top to bottom; all conditions of a branch must hold
    branches: z.array(z.object({ when: z.array(condition).min(1), next: id })).min(1),
    otherwise: id,
  }),
  z.object({
    type: z.literal("ending"),
    id,
    title: z.string().min(1).max(120),
    text,
    stars: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  }),
]);
export type ScenarioNode = z.infer<typeof scenarioNode>;

export const scenarioGraph = z.object({
  title: z.string().min(1).max(160),
  start: id,
  startMeters: meters,
  nodes: z.array(scenarioNode).min(2),
});
export type ScenarioGraph = z.infer<typeof scenarioGraph>;

/* ───────────────────────── Quiz ───────────────────────── */

const quizBase = { id, topic: z.string().min(1).max(80), prompt: text, explanation: text };
export const quizQuestion = z.discriminatedUnion("type", [
  z.object({ ...quizBase, type: z.literal("single"), options: z.array(choiceOption).min(2).max(6), correct: id }),
  z.object({ ...quizBase, type: z.literal("multi"), options: z.array(choiceOption).min(3).max(7), correct: z.array(id).min(2) }),
  z.object({ ...quizBase, type: z.literal("truefalse"), correct: z.boolean() }),
  z.object({
    ...quizBase,
    type: z.literal("match"),
    left: z.array(choiceOption).min(2).max(6),
    right: z.array(choiceOption).min(2).max(6),
    pairs: z.record(id, id), // leftId → rightId
  }),
]);
export type QuizQuestion = z.infer<typeof quizQuestion>;

export const quizSpec = z.object({
  /** How many questions each attempt draws from the pool. */
  perAttempt: z.number().int().min(1).max(30),
  pool: z.array(quizQuestion).min(1),
});
export type QuizSpec = z.infer<typeof quizSpec>;

/* ───────────────────────── Module ───────────────────────── */

export const weights = z
  .object({ quiz: z.number().int().min(0).max(100), scenario: z.number().int().min(0).max(100), theory: z.number().int().min(0).max(100) })
  .refine((w) => w.quiz + w.scenario + w.theory === 100, "Сумма весов должна быть 100");
export type Weights = z.infer<typeof weights>;
export const DEFAULT_WEIGHTS: Weights = { quiz: 40, scenario: 40, theory: 20 };

export const moduleContent = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/),
  order: z.number().int().min(1).max(50),
  title: z.string().min(1).max(160),
  summary: z.string().min(1).max(400),
  theory: theoryDoc,
  scenario: scenarioGraph,
  quiz: quizSpec,
  weights: weights.default(DEFAULT_WEIGHTS),
});
export type ModuleContent = z.infer<typeof moduleContent>;
export type ModuleContentInput = z.input<typeof moduleContent>;
