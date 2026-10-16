import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'crypto';
import pool from '../db';
import { authenticate, requireAdmin, type AuthRequest } from '../middleware/auth';
import { hashDirectorName, normalizeEmail } from '../security/verification';

const router = Router();
router.use(authenticate, requireAdmin);

function validYear(value: number): boolean {
  return Number.isInteger(value) && value >= 1950 && value <= new Date().getFullYear() + 1;
}

async function audit(
  adminUserId: string,
  action: string,
  targetType: string,
  targetId: string | null,
  metadata: Record<string, unknown> = {},
): Promise<void> {
  await pool.query(
    `INSERT INTO admin_audit_logs
     (id, admin_user_id, action, target_type, target_id, metadata)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [randomUUID(), adminUserId, action, targetType, targetId, JSON.stringify(metadata)],
  );
}

router.get('/cohort-rules', async (_req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, enrollment_year, status, created_by, created_at, updated_at
       FROM cohort_verification_rules ORDER BY enrollment_year DESC`,
    );
    return res.json(rows.map((row) => ({
      id: row.id,
      enrollmentYear: row.enrollment_year,
      status: row.status,
      createdBy: row.created_by,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    })));
  } catch (error) {
    console.error('list cohort rules error:', error);
    return res.status(500).json({ message: '服务器内部错误' });
  }
});

router.put('/cohort-rules/:year', async (req: AuthRequest, res) => {
  const enrollmentYear = Number(req.params.year);
  const directorName = String(req.body?.directorName ?? '');
  if (!validYear(enrollmentYear) || !directorName.trim()) {
    return res.status(400).json({ message: '入学年份或段长姓名无效' });
  }
  try {
    const id = randomUUID();
    const { rows } = await pool.query(
      `INSERT INTO cohort_verification_rules
       (id, enrollment_year, director_name_hash, status, created_by)
       VALUES ($1, $2, $3, 'active', $4)
       ON CONFLICT (enrollment_year) DO UPDATE SET
         director_name_hash = EXCLUDED.director_name_hash,
         status = 'active',
         updated_at = NOW()
       RETURNING id, enrollment_year, status, created_at, updated_at`,
      [id, enrollmentYear, hashDirectorName(directorName), req.userId],
    );
    await audit(req.userId!, 'upsert_cohort_rule', 'cohort_rule', rows[0].id, { enrollmentYear });
    return res.json({
      id: rows[0].id,
      enrollmentYear: rows[0].enrollment_year,
      status: rows[0].status,
      createdAt: rows[0].created_at,
      updatedAt: rows[0].updated_at,
    });
  } catch (error) {
    console.error('upsert cohort rule error:', error);
    return res.status(500).json({ message: '服务器内部错误' });
  }
});

router.post('/cohort-rules/import', async (req: AuthRequest, res) => {
  const rules = Array.isArray(req.body?.rules) ? req.body.rules : [];
  if (rules.length === 0 || rules.length > 200) {
    return res.status(400).json({ message: '请提供 1 到 200 条规则' });
  }
  for (const rule of rules) {
    if (!validYear(Number(rule.enrollmentYear)) || !String(rule.directorName ?? '').trim()) {
      return res.status(400).json({ message: '名单中存在无效的入学年份或段长姓名' });
    }
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const rule of rules) {
      await client.query(
        `INSERT INTO cohort_verification_rules
         (id, enrollment_year, director_name_hash, status, created_by)
         VALUES ($1, $2, $3, 'active', $4)
         ON CONFLICT (enrollment_year) DO UPDATE SET
           director_name_hash = EXCLUDED.director_name_hash,
           status = 'active',
           updated_at = NOW()`,
        [
          randomUUID(),
          Number(rule.enrollmentYear),
          hashDirectorName(String(rule.directorName)),
          req.userId,
        ],
      );
    }
    await client.query(
      `INSERT INTO admin_audit_logs
       (id, admin_user_id, action, target_type, metadata)
       VALUES ($1, $2, 'import_cohort_rules', 'cohort_rule', $3)`,
      [randomUUID(), req.userId, JSON.stringify({ count: rules.length })],
    );
    await client.query('COMMIT');
    return res.json({ success: true, imported: rules.length });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('import cohort rules error:', error);
    return res.status(500).json({ message: '服务器内部错误' });
  } finally {
    client.release();
  }
});

router.patch('/cohort-rules/:year/status', async (req: AuthRequest, res) => {
  const enrollmentYear = Number(req.params.year);
  const status = String(req.body?.status ?? '');
  if (!validYear(enrollmentYear) || !['active', 'disabled'].includes(status)) {
    return res.status(400).json({ message: '参数无效' });
  }
  try {
    const result = await pool.query(
      `UPDATE cohort_verification_rules SET status = $1, updated_at = NOW()
       WHERE enrollment_year = $2 RETURNING id`,
      [status, enrollmentYear],
    );
    if (result.rows.length === 0) return res.status(404).json({ message: '规则不存在' });
    await audit(req.userId!, 'change_cohort_rule_status', 'cohort_rule', result.rows[0].id, {
      enrollmentYear,
      status,
    });
    return res.json({ success: true });
  } catch (error) {
    console.error('update cohort rule status error:', error);
    return res.status(500).json({ message: '服务器内部错误' });
  }
});

router.post('/users/admin', async (req: AuthRequest, res) => {
  const email = normalizeEmail(String(req.body?.email ?? ''));
  const nickname = String(req.body?.nickname ?? '').trim();
  const realName = String(req.body?.realName ?? '').trim();
  const password = String(req.body?.temporaryPassword ?? '');
  if (!/^\S+@\S+\.\S+$/.test(email) || nickname.length < 2 || !realName || password.length < 12) {
    return res.status(400).json({ message: '管理员资料无效，临时密码至少需要 12 位' });
  }
  try {
    const id = randomUUID();
    const passwordHash = await bcrypt.hash(password, 12);
    await pool.query(
      `INSERT INTO users
       (id, username, nickname, email, password_hash, role, real_name, gender,
        email_verified_at, identity_verified_at, status)
       VALUES ($1, $2, $2, $3, $4, 'admin', $5, 'undisclosed', NOW(), NOW(), 'active')`,
      [id, nickname, email, passwordHash, realName],
    );
    await audit(req.userId!, 'create_admin', 'user', id, { email });
    return res.status(201).json({ id, email, nickname, realName, role: 'admin' });
  } catch (error: unknown) {
    const dbError = error as { code?: string };
    if (dbError.code === '23505') return res.status(409).json({ message: '邮箱已存在' });
    console.error('create admin error:', error);
    return res.status(500).json({ message: '服务器内部错误' });
  }
});

router.get('/forum/posts', async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 30));
  try {
    const { rows } = await pool.query(
      `SELECT p.public_number, p.title, p.content, p.is_anonymous, p.status, p.created_at, p.updated_at,
              u.id AS author_id, u.nickname, u.real_name, u.email, u.enrollment_year
       FROM forum_posts p JOIN users u ON u.id = p.author_id
       ORDER BY p.public_number DESC LIMIT $1 OFFSET $2`,
      [pageSize, (page - 1) * pageSize],
    );
    return res.json(rows.map((row) => ({
      number: String(row.public_number).padStart(8, '0'),
      title: row.title,
      content: row.content,
      isAnonymous: row.is_anonymous,
      status: row.status,
      author: {
        id: row.author_id,
        nickname: row.nickname,
        realName: row.real_name,
        email: row.email,
        enrollmentYear: row.enrollment_year,
      },
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    })));
  } catch (error) {
    console.error('admin list forum posts error:', error);
    return res.status(500).json({ message: '服务器内部错误' });
  }
});

router.get('/forum/posts/:number/comments', async (req, res) => {
  if (!/^\d{8}$/.test(String(req.params.number))) return res.status(400).json({ message: '帖子编号格式错误' });
  try {
    const { rows } = await pool.query(
      `SELECT c.id, c.floor_number, c.content, c.is_anonymous, c.status, c.created_at,
              CASE WHEN c.is_anonymous THEN COALESCE('匿名 ' || identity.anonymous_code, '匿名用户')
                   ELSE u.nickname END AS public_label,
              u.id AS author_id, u.nickname, u.real_name, u.email, u.enrollment_year
       FROM forum_comments c
       JOIN forum_posts p ON p.id = c.post_id
       JOIN users u ON u.id = c.author_id
       LEFT JOIN forum_post_identities identity
         ON identity.post_id = c.post_id AND identity.user_id = c.author_id
       WHERE p.public_number = $1 ORDER BY c.floor_number`,
      [Number(req.params.number)],
    );
    return res.json(rows.map((row) => ({
      id: row.id,
      floor: Number(row.floor_number),
      publicLabel: row.public_label,
      content: row.content,
      isAnonymous: row.is_anonymous,
      status: row.status,
      author: {
        id: row.author_id,
        nickname: row.nickname,
        realName: row.real_name,
        email: row.email,
        enrollmentYear: row.enrollment_year,
      },
      createdAt: row.created_at,
    })));
  } catch (error) {
    console.error('admin list forum comments error:', error);
    return res.status(500).json({ message: '服务器内部错误' });
  }
});

router.patch('/forum/posts/:number/status', async (req: AuthRequest, res) => {
  const status = String(req.body?.status ?? '');
  if (!/^\d{8}$/.test(String(req.params.number)) || !['published', 'hidden', 'deleted_by_admin'].includes(status)) {
    return res.status(400).json({ message: '参数无效' });
  }
  try {
    const deleted = status === 'deleted_by_admin';
    const { rows } = await pool.query(
      `UPDATE forum_posts SET status = $1, deleted_by = $2, deleted_at = $3, updated_at = NOW()
       WHERE public_number = $4 RETURNING id`,
      [status, deleted ? req.userId : null, deleted ? new Date() : null, Number(req.params.number)],
    );
    if (rows.length === 0) return res.status(404).json({ message: '帖子不存在' });
    await audit(req.userId!, 'change_forum_post_status', 'forum_post', rows[0].id, {
      number: req.params.number,
      status,
    });
    return res.json({ success: true });
  } catch (error) {
    console.error('admin change forum post status error:', error);
    return res.status(500).json({ message: '服务器内部错误' });
  }
});

router.patch('/forum/comments/:id/status', async (req: AuthRequest, res) => {
  const status = String(req.body?.status ?? '');
  if (!['published', 'hidden', 'deleted_by_admin'].includes(status)) {
    return res.status(400).json({ message: '参数无效' });
  }
  try {
    const deleted = status === 'deleted_by_admin';
    const { rows } = await pool.query(
      `UPDATE forum_comments SET status = $1, deleted_by = $2, deleted_at = $3, updated_at = NOW()
       WHERE id = $4 RETURNING id`,
      [status, deleted ? req.userId : null, deleted ? new Date() : null, req.params.id],
    );
    if (rows.length === 0) return res.status(404).json({ message: '回复不存在' });
    await audit(req.userId!, 'change_forum_comment_status', 'forum_comment', rows[0].id, { status });
    return res.json({ success: true });
  } catch (error) {
    console.error('admin change forum comment status error:', error);
    return res.status(500).json({ message: '服务器内部错误' });
  }
});

export default router;
