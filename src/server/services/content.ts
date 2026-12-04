import "server-only";
import { createHash } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { moduleContent, type ModuleContent, type ModuleContentInput } from "@/content/schema";
import { validateModule, type Issue } from "@/content/validate";
import { db } from "@/server/db";
import { modules, moduleVersions } from "@/server/db/schema";

export class ContentValidationError extends Error {
  constructor(public issues: Issue[]) {
    super(`Контент модуля не прошёл проверку: ${issues.map((i) => `${i.path}: ${i.message}`).join("; ")}`);
  }
}

/** Canonical JSON (sorted keys) so the hash only changes when the content does. */
function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  if (v && typeof v === "object") {
    return `{${Object.keys(v as object)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(v);
}

export function parseModule(input: ModuleContentInput): ModuleContent {
  const parsed = moduleContent.safeParse(input);
  if (!parsed.success) throw new ContentValidationError(parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })));
  const issues = validateModule(parsed.data);
  if (issues.length) throw new ContentValidationError(issues);
  return parsed.data;
}

/**
 * Publish a module: validate, then append an immutable version and point the module at it.
 * Idempotent — publishing identical content again returns the current version unchanged.
 * In-progress attempts keep their pinned version; only new attempts see the new one.
 */
export async function publishModule(input: ModuleContentInput, actorId: string | null) {
  const content = parseModule(input);
  const sha = createHash("sha256").update(canonical(content)).digest("hex");

  return db.transaction(async (tx) => {
    let [mod] = await tx.select().from(modules).where(eq(modules.slug, content.slug)).for("update").limit(1);
    if (!mod) {
      [mod] = await tx.insert(modules).values({ slug: content.slug, orderIdx: content.order, title: content.title }).returning();
    }
    const [latest] = await tx
      .select({ id: moduleVersions.id, versionNo: moduleVersions.versionNo, sha: moduleVersions.contentSha256 })
      .from(moduleVersions)
      .where(eq(moduleVersions.moduleId, mod.id))
      .orderBy(desc(moduleVersions.versionNo))
      .limit(1);
    if (latest && latest.sha === sha && mod.currentVersionId === latest.id) {
      return { moduleId: mod.id, versionId: latest.id, versionNo: latest.versionNo, changed: false };
    }
    const [version] = await tx
      .insert(moduleVersions)
      .values({ moduleId: mod.id, versionNo: (latest?.versionNo ?? 0) + 1, content, contentSha256: sha, publishedBy: actorId })
      .returning();
    await tx
      .update(modules)
      .set({ currentVersionId: version.id, title: content.title, orderIdx: content.order })
      .where(and(eq(modules.id, mod.id)));
    return { moduleId: mod.id, versionId: version.id, versionNo: version.versionNo, changed: true };
  });
}
