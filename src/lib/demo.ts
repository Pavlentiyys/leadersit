/** Accounts of the demo stand (scripts/seed.ts and scripts/seed-demo.ts create them). Public on purpose. */
export const DEMO_PASSWORD = "kotlid-demo-123";
export const DEMO_LOGINS = [
  { label: "Студент в команде", email: "aliya@kotlid.local" },
  { label: "Студент без команды", email: "student2@kotlid.local" },
  { label: "Преподаватель", email: "teacher@kotlid.local" },
] as const;
