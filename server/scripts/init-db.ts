import 'dotenv/config';
import { readFileSync } from 'fs';
import { join } from 'path';
import pool from '../db';
import { backfillAnonymousIdentities } from '../services/forum-identity';

async function main(): Promise<void> {
  const schema = readFileSync(join(process.cwd(), 'server', 'schema.sql'), 'utf8');
  await pool.query(schema);
  const { rows } = await pool.query(
    `SELECT column_name
     FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'posts'
       AND column_name IN ('storage_key', 'mime_type', 'reviewed_by', 'reviewed_at', 'review_note')
     ORDER BY column_name`,
  );
  if (rows.length !== 5) throw new Error('投稿审核字段初始化不完整');
  const backfilledIdentities = await backfillAnonymousIdentities();
  if (backfilledIdentities > 0) {
    console.log(`已补全 ${backfilledIdentities} 条按日匿名身份记录`);
  }
  console.log('PostgreSQL 数据库结构初始化完成');
}

main()
  .catch((error) => {
    console.error('数据库结构初始化失败:', error);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
