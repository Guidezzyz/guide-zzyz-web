import { randomUUID } from 'crypto';
import type { Pool, PoolClient } from 'pg';

type Queryable = Pick<Pool | PoolClient, 'query'>;

export async function createNotification(
  db: Queryable,
  input: {
    recipientId: string | null | undefined;
    actorId?: string | null;
    type: string;
    title: string;
    body?: string;
    targetPath?: string;
    sourceKey?: string;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  if (!input.recipientId || input.recipientId === input.actorId) return;
  await db.query(
    `INSERT INTO notifications
     (id, recipient_id, actor_id, type, title, body, target_path, source_key, metadata)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     ON CONFLICT (source_key) DO NOTHING`,
    [
      randomUUID(), input.recipientId, input.actorId ?? null, input.type,
      input.title, input.body ?? '', input.targetPath ?? '', input.sourceKey ?? null,
      JSON.stringify(input.metadata ?? {}),
    ],
  );
}
