import { randomInt } from 'crypto';
import type { PoolClient } from 'pg';
import pool from '../db';

const ANONYMOUS_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const IDENTITY_TIME_ZONE = 'Asia/Shanghai';

function identityDateFor(value = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: IDENTITY_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(value);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

function createAnonymousCode(): string {
  return Array.from({ length: 4 }, () =>
    ANONYMOUS_ALPHABET[randomInt(ANONYMOUS_ALPHABET.length)],
  ).join('');
}

async function allocateAnonymousCode(
  client: PoolClient,
  postId: string,
  userId: string,
  identityDate: string,
): Promise<string> {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const code = createAnonymousCode();
    const collision = await client.query(
      `SELECT 1 FROM forum_post_identities
       WHERE anonymous_code = $3 AND identity_date = $4
         AND (post_id = $1 OR user_id = $2)`,
      [postId, userId, code, identityDate],
    );
    if (collision.rows.length === 0) return code;
  }
  throw new Error('Unable to allocate a unique anonymous code');
}

export async function getOrCreateAnonymousCode(
  client: PoolClient,
  postId: string,
  userId: string,
  identityDate = identityDateFor(),
): Promise<string> {
  const existing = await client.query(
    `SELECT anonymous_code FROM forum_post_identities
     WHERE post_id = $1 AND user_id = $2 AND identity_date = $3`,
    [postId, userId, identityDate],
  );
  if (existing.rows.length > 0) return existing.rows[0].anonymous_code;

  // A user row lock serializes allocations across different posts, ensuring the
  // same user never receives the same anonymous code in two threads.
  await client.query(`SELECT 1 FROM users WHERE id = $1 FOR UPDATE`, [userId]);
  const concurrentExisting = await client.query(
    `SELECT anonymous_code FROM forum_post_identities
     WHERE post_id = $1 AND user_id = $2 AND identity_date = $3`,
    [postId, userId, identityDate],
  );
  if (concurrentExisting.rows.length > 0) return concurrentExisting.rows[0].anonymous_code;

  const code = await allocateAnonymousCode(client, postId, userId, identityDate);
  await client.query(
    `INSERT INTO forum_post_identities (post_id, user_id, identity_date, anonymous_code)
     VALUES ($1, $2, $3, $4)`,
    [postId, userId, identityDate, code],
  );
  return code;
}

export async function backfillAnonymousIdentities(): Promise<number> {
  const duplicates = await pool.query(
    `SELECT post_id, user_id, identity_date
     FROM (
       SELECT post_id, user_id, identity_date,
              ROW_NUMBER() OVER (
                PARTITION BY user_id, identity_date, anonymous_code
                ORDER BY created_at, post_id
              ) AS occurrence
       FROM forum_post_identities
     ) ranked
     WHERE occurrence > 1`,
  );

  let changed = 0;
  for (const row of duplicates.rows) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SELECT 1 FROM forum_posts WHERE id = $1 FOR UPDATE`, [row.post_id]);
      await client.query(`SELECT 1 FROM users WHERE id = $1 FOR UPDATE`, [row.user_id]);
      const code = await allocateAnonymousCode(client, row.post_id, row.user_id, row.identity_date);
      await client.query(
        `UPDATE forum_post_identities SET anonymous_code = $3
         WHERE post_id = $1 AND user_id = $2 AND identity_date = $4`,
        [row.post_id, row.user_id, code, row.identity_date],
      );
      await client.query('COMMIT');
      changed += 1;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  const missing = await pool.query(
    `SELECT DISTINCT anonymous_content.post_id, anonymous_content.user_id,
                     anonymous_content.identity_date
     FROM (
       SELECT id AS post_id, author_id AS user_id,
              (created_at AT TIME ZONE 'Asia/Shanghai')::date AS identity_date
       FROM forum_posts
       WHERE is_anonymous = TRUE
       UNION
       SELECT post_id, author_id AS user_id,
              (created_at AT TIME ZONE 'Asia/Shanghai')::date AS identity_date
       FROM forum_comments
       WHERE is_anonymous = TRUE
     ) anonymous_content
     LEFT JOIN forum_post_identities identity
       ON identity.post_id = anonymous_content.post_id
      AND identity.user_id = anonymous_content.user_id
      AND identity.identity_date = anonymous_content.identity_date
     WHERE identity.user_id IS NULL`,
  );

  for (const row of missing.rows) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SELECT 1 FROM forum_posts WHERE id = $1 FOR UPDATE`, [row.post_id]);
      const existed = await client.query(
        `SELECT 1 FROM forum_post_identities
         WHERE post_id = $1 AND user_id = $2 AND identity_date = $3`,
        [row.post_id, row.user_id, row.identity_date],
      );
      if (existed.rows.length === 0) {
        await getOrCreateAnonymousCode(client, row.post_id, row.user_id, row.identity_date);
        changed += 1;
      }
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  return changed;
}
