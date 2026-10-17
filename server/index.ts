import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { readFileSync } from 'fs';
import { join } from 'path';
import pool from './db';
import authRouter from './routes/auth';
import postsRouter from './routes/posts';
import adminRouter from './routes/admin';
import forumRouter from './routes/forum';
import profileRouter from './routes/profile';
import notificationsRouter from './routes/notifications';
import { backfillAnonymousIdentities } from './services/forum-identity';

dotenv.config();

const app  = express();
const PORT = Number(process.env.PORT ?? 4000);

if (process.env.NODE_ENV === 'production') {
  const requiredSecrets = ['JWT_SECRET', 'VERIFICATION_SECRET', 'RESEND_API_KEY', 'EMAIL_FROM'];
  const missingSecrets = requiredSecrets.filter((name) => !process.env[name]);
  if (missingSecrets.length > 0) {
    throw new Error(`Missing required production settings: ${missingSecrets.join(', ')}`);
  }
}

// ── 中间件 ──────────────────────────────────────────────────────────────────
app.use(
  cors({
    origin:      ['http://localhost:3000', 'http://localhost:5173'],
    credentials: true,
  }),
);
app.use(express.json({ limit: '10mb' })); // 支持大 base64 头像

// ── 路由 ─────────────────────────────────────────────────────────────────────
app.use('/api/auth',  authRouter);
app.use('/api/posts', postsRouter);
app.use('/api/admin', adminRouter);
app.use('/api/forum', forumRouter);
app.use('/api/profile', profileRouter);
app.use('/api/notifications', notificationsRouter);

// ── 健康检查 ─────────────────────────────────────────────────────────────────
app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));

// ── 初始化数据库表 ────────────────────────────────────────────────────────────
async function initDb(): Promise<void> {
  const schema = readFileSync(join(__dirname, 'schema.sql'), 'utf-8');
  await pool.query(schema);
  const backfilledIdentities = await backfillAnonymousIdentities();
  if (backfilledIdentities > 0) {
    console.log(`Backfilled or repaired ${backfilledIdentities} forum anonymous identity record(s).`);
  }
  console.log('✓ 数据库表初始化完成');
}

// ── 启动服务器 ────────────────────────────────────────────────────────────────
app.listen(PORT, async () => {
  try {
    await initDb();
    console.log(`✓ 后端服务运行在 http://localhost:${PORT}`);
  } catch (err) {
    console.error('数据库初始化失败:', err);
    process.exit(1);
  }
});
