/**
 * The course plan: one module per week of the individual stage (weeks 1–8). A published module
 * shows its own title from the database; until then the map, the 2D grid and the landing page
 * show the planned title from here, so a student sees every topic ahead — locked or not.
 * Weeks 3–8 cover software-development methodologies: the team stage (week 9+) runs on Kanban/Scrum.
 */
export type PlannedModule = { order: number; title: string };

export const CURRICULUM: readonly PlannedModule[] = [
  { order: 1, title: "Стили и ситуационное лидерство" },
  { order: 2, title: "1:1 и обратная связь" },
  { order: 3, title: "Agile и методологии разработки ПО" },
  { order: 4, title: "Scrum: роли, события, артефакты" },
  { order: 5, title: "Как быть Scrum-мастером" },
  { order: 6, title: "Kanban: поток, WIP-лимиты, метрики" },
  { order: 7, title: "Product Owner и бэклог продукта" },
  { order: 8, title: "Ретроспективы и конфликты в команде" },
];

export function plannedTitle(order: number): string | null {
  return CURRICULUM.find((m) => m.order === order)?.title ?? null;
}
