import { readFileSync } from 'fs';
import { join } from 'path';
import { randomUUID } from 'crypto';
import matter from 'gray-matter';
import pool from '../db';
import { normalizeEmail } from '../security/verification';
import { getOrCreateAnonymousCode } from '../services/forum-identity';

interface LegacyPost {
  title: string;
  slug: string;
}

async function main(): Promise<void> {
  const authorEmail = normalizeEmail(process.env.FORUM_IMPORT_AUTHOR_EMAIL ?? '');
  if (!authorEmail) throw new Error('Set FORUM_IMPORT_AUTHOR_EMAIL to an existing user or admin email');

  const author = await pool.query(
    `SELECT id FROM users WHERE email = $1 AND status = 'active'`,
    [authorEmail],
  );
  if (author.rows.length === 0) throw new Error(`Active import author not found: ${authorEmail}`);

  const postsDirectory = join(process.cwd(), 'public', 'posts');
  const legacyPosts = JSON.parse(
    readFileSync(join(postsDirectory, 'posts.json'), 'utf8'),
  ) as LegacyPost[];

  let imported = 0;
  for (const legacy of legacyPosts) {
    const sourceKey = `legacy:${legacy.slug}`;
    const exists = await pool.query(`SELECT 1 FROM forum_posts WHERE source_key = $1`, [sourceKey]);
    if (exists.rows.length > 0) continue;

    const raw = readFileSync(join(postsDirectory, `${legacy.slug}.md`), 'utf8');
    const parsed = matter(raw);
    const title = String(parsed.data.title ?? legacy.title).trim();
    const content = parsed.content.trim();
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const counter = await client.query(
        `SELECT next_value FROM forum_counters WHERE counter_name = 'post_number' FOR UPDATE`,
      );
      const number = Number(counter.rows[0].next_value);
      if (number > 99_999_999) throw new Error('Forum post number space is exhausted');
      const id = randomUUID();
      await client.query(
        `INSERT INTO forum_posts
         (id, public_number, author_id, title, content, is_anonymous, status, source_key)
         VALUES ($1, $2, $3, $4, $5, TRUE, 'published', $6)`,
        [id, number, author.rows[0].id, title, content, sourceKey],
      );
      await client.query(
        `INSERT INTO forum_post_counters (post_id, next_floor) VALUES ($1, 1)`,
        [id],
      );
      await getOrCreateAnonymousCode(client, id, author.rows[0].id);
      await client.query(
        `UPDATE forum_counters SET next_value = next_value + 1 WHERE counter_name = 'post_number'`,
      );
      await client.query('COMMIT');
      imported += 1;
      console.log(`Imported ${legacy.slug} as #${String(number).padStart(8, '0')}`);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
  console.log(`Static forum migration complete. Imported ${imported} post(s).`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
