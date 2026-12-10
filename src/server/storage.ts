import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/server/db";
import { attachmentBlobs } from "@/server/db/schema";

/**
 * File storage (ТЗ §8: a subsystem of its own). Contents live in Postgres, so a file appears and
 * disappears in the same transaction as its row and needs no extra service; the limits in
 * src/domain/files.ts keep that affordable. To move to S3, reimplement these functions.
 */
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function putBlob(tx: Tx, attachmentId: string, data: Buffer) {
  await tx.insert(attachmentBlobs).values({ attachmentId, data });
}

export async function readBlob(attachmentId: string): Promise<Buffer | null> {
  const [row] = await db.select({ data: attachmentBlobs.data }).from(attachmentBlobs).where(eq(attachmentBlobs.attachmentId, attachmentId));
  return row?.data ?? null;
}
// Removing the `attachments` row removes its blob (ON DELETE CASCADE).
