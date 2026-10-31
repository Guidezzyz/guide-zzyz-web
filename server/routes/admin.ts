import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'crypto';
import { existsSync } from 'fs';
import pool from '../db';
import { authenticate, requireAdmin, type AuthRequest } from '../middleware/auth';
import { hashDirectorName, normalizeEmail } from '../security/verification';
import { createNotification } from '../services/notifications';
import { resolveSubmissionPath } from '../services/submission-storage';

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

router.get('/users', async (req, res) => {
  const keyword = String(req.query.keyword ?? '').trim();
  try {
    const { rows } = await pool.query(
      `SELECT id, nickname, email, role, real_name, gender, enrollment_year, status, created_at, updated_at
       FROM users
       WHERE ($1::text = '' OR nickname ILIKE '%' || $1 || '%' OR real_name ILIKE '%' || $1 || '%' OR email ILIKE '%' || $1 || '%')
       ORDER BY created_at DESC LIMIT 200`,
      [keyword],
    );
    return res.json(rows.map((row) => ({
      id: row.id,
      nickname: row.nickname,
      email: row.email,
      role: row.role,
      realName: row.real_name,
      gender: row.gender,
      enrollmentYear: row.enrollment_year,
      status: row.status,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    })));
  } catch (error) {
    console.error('list users error:', error);
    return res.status(500).json({ message: '服务器内部错误' });
  }
});

router.patch('/users/:id/status', async (req: AuthRequest, res) => {
  const status = String(req.body?.status ?? '');
  if (!['active', 'disabled'].includes(status)) return res.status(400).json({ message: '状态无效' });
  if (req.params.id === req.userId) return res.status(400).json({ message: '不能修改当前管理员自己的状态' });
  try {
    const { rows } = await pool.query(`UPDATE users SET status = $1, updated_at = NOW() WHERE id = $2 AND status <> 'deleted' RETURNING id`, [status, req.params.id]);
    if (rows.length === 0) return res.status(404).json({ message: '用户不存在或已注销' });
    await audit(req.userId!, 'change_user_status', 'user', rows[0].id, { status });
    await createNotification(pool, {
      recipientId: rows[0].id, type: 'account_status',
      title: status === 'active' ? '你的账号已恢复使用' : '你的账号已被管理员停用',
      body: status === 'active' ? '现在可以重新登录并使用社区功能。' : '如有疑问，请联系管理员。',
      targetPath: '/profile',
    });
    return res.json({ success: true });
  } catch (error) {
    console.error('change user status error:', error);
    return res.status(500).json({ message: '服务器内部错误' });
  }
});

router.get('/audit-logs', async (_req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT log.id, log.action, log.target_type, log.target_id, log.metadata, log.created_at,
              admin.nickname, admin.real_name
       FROM admin_audit_logs log
       LEFT JOIN users admin ON admin.id = log.admin_user_id
       ORDER BY log.created_at DESC LIMIT 300`,
    );
    return res.json(rows.map((row) => ({
      id: row.id,
      action: row.action,
      targetType: row.target_type,
      targetId: row.target_id,
      metadata: row.metadata,
      admin: { nickname: row.nickname ?? '未知管理员', realName: row.real_name ?? '未知管理员' },
      createdAt: row.created_at,
    })));
  } catch (error) {
    console.error('list audit logs error:', error);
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

router.get('/contact-messages', async (_req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT m.id, m.subject, m.message, m.status, m.admin_response, m.responded_at, m.created_at, m.updated_at,
              u.id AS user_id, u.nickname, u.real_name, u.email, u.enrollment_year
       FROM admin_contact_messages m
       JOIN users u ON u.id = m.user_id
       ORDER BY CASE WHEN m.status = 'open' THEN 0 ELSE 1 END, m.created_at DESC`,
    );
    return res.json(rows.map((row) => ({
      id: row.id,
      subject: row.subject,
      message: row.message,
      status: row.status,
      adminResponse: row.admin_response,
      respondedAt: row.responded_at,
      user: {
        id: row.user_id,
        nickname: row.nickname,
        realName: row.real_name,
        email: row.email,
        enrollmentYear: row.enrollment_year,
      },
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    })));
  } catch (error) {
    console.error('list contact messages error:', error);
    return res.status(500).json({ message: '服务器内部错误' });
  }
});

router.patch('/contact-messages/:id/status', async (req: AuthRequest, res) => {
  const status = String(req.body?.status ?? '');
  const response = String(req.body?.response ?? '').trim();
  if (!['open', 'resolved'].includes(status)) return res.status(400).json({ message: '状态无效' });
  if (response.length > 3000) return res.status(400).json({ message: '回复不能超过 3000 字' });
  try {
    const { rows } = await pool.query(
      `UPDATE admin_contact_messages
       SET status = $1, admin_response = CASE WHEN $2::text = '' THEN admin_response ELSE $2 END,
           responded_by = CASE WHEN $2::text = '' THEN responded_by ELSE $3 END,
           responded_at = CASE WHEN $2::text = '' THEN responded_at ELSE NOW() END,
           updated_at = NOW()
       WHERE id = $4 RETURNING id, user_id`,
      [status, response, req.userId, req.params.id],
    );
    if (rows.length === 0) return res.status(404).json({ message: '留言不存在' });
    await audit(req.userId!, 'change_contact_message_status', 'contact_message', rows[0].id, { status, responded: Boolean(response) });
    if (response) await createNotification(pool, {
      recipientId: rows[0].user_id, actorId: req.userId, type: 'admin_message_reply',
      title: '管理员回复了你的留言', body: response.slice(0, 200), targetPath: '/profile',
      sourceKey: `contact-response:${rows[0].id}`,
    });
    return res.json({ success: true });
  } catch (error) {
    console.error('update contact message status error:', error);
    return res.status(500).json({ message: '服务器内部错误' });
  }
});

function announcementInput(body: Record<string, unknown>) {
  const title = String(body.title ?? '').trim();
  const content = String(body.content ?? '').trim();
  const audience = String(body.audience ?? 'all');
  const enrollmentYear = audience === 'cohort' ? Number(body.enrollmentYear) : null;
  const status = String(body.status ?? 'draft');
  const isPinned = body.isPinned === true;
  const publishAt = body.publishAt ? new Date(String(body.publishAt)) : null;
  const expiresAt = body.expiresAt ? new Date(String(body.expiresAt)) : null;
  const valid = title.length >= 2 && title.length <= 150 && content.length >= 2 && content.length <= 20_000
    && ['all', 'cohort'].includes(audience) && ['draft', 'published', 'withdrawn'].includes(status)
    && (audience === 'all' || validYear(enrollmentYear!))
    && (!publishAt || !Number.isNaN(publishAt.getTime())) && (!expiresAt || !Number.isNaN(expiresAt.getTime()))
    && (!publishAt || !expiresAt || expiresAt > publishAt);
  return { valid, title, content, audience, enrollmentYear, status, isPinned, publishAt, expiresAt };
}

router.get('/announcements', async (_req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT announcement.*, author.nickname AS author_nickname, author.real_name AS author_real_name,
              (SELECT COUNT(*)::int FROM announcement_reads reads WHERE reads.announcement_id = announcement.id) AS read_count
       FROM announcements announcement LEFT JOIN users author ON author.id = announcement.author_id
       ORDER BY announcement.created_at DESC`,
    );
    return res.json(rows.map((row) => ({
      id: row.id, title: row.title, content: row.content, audience: row.audience,
      enrollmentYear: row.enrollment_year, status: row.status, isPinned: row.is_pinned,
      publishAt: row.publish_at, expiresAt: row.expires_at, readCount: Number(row.read_count),
      author: { nickname: row.author_nickname, realName: row.author_real_name },
      createdAt: row.created_at, updatedAt: row.updated_at,
    })));
  } catch (error) {
    console.error('list announcements error:', error);
    return res.status(500).json({ message: '服务器内部错误' });
  }
});

router.post('/announcements', async (req: AuthRequest, res) => {
  const value = announcementInput(req.body ?? {});
  if (!value.valid) return res.status(400).json({ message: '公告内容、范围或时间无效' });
  try {
    const id = randomUUID();
    await pool.query(
      `INSERT INTO announcements
       (id, author_id, title, content, audience, enrollment_year, status, is_pinned, publish_at, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [id, req.userId, value.title, value.content, value.audience, value.enrollmentYear, value.status, value.isPinned,
        value.status === 'published' ? (value.publishAt ?? new Date()) : value.publishAt, value.expiresAt],
    );
    await audit(req.userId!, 'create_announcement', 'announcement', id, { status: value.status, audience: value.audience, enrollmentYear: value.enrollmentYear });
    return res.status(201).json({ id, success: true });
  } catch (error) {
    console.error('create announcement error:', error);
    return res.status(500).json({ message: '服务器内部错误' });
  }
});

router.patch('/announcements/:id', async (req: AuthRequest, res) => {
  const value = announcementInput(req.body ?? {});
  if (!value.valid) return res.status(400).json({ message: '公告内容、范围或时间无效' });
  try {
    const { rows } = await pool.query(
      `UPDATE announcements SET title = $1, content = $2, audience = $3, enrollment_year = $4,
              status = $5, is_pinned = $6,
              publish_at = CASE WHEN $5 = 'published' THEN COALESCE($7, publish_at, NOW()) ELSE $7 END,
              expires_at = $8, updated_at = NOW()
       WHERE id = $9 RETURNING id`,
      [value.title, value.content, value.audience, value.enrollmentYear, value.status, value.isPinned,
        value.publishAt, value.expiresAt, req.params.id],
    );
    if (rows.length === 0) return res.status(404).json({ message: '公告不存在' });
    await audit(req.userId!, 'update_announcement', 'announcement', rows[0].id, { status: value.status, audience: value.audience });
    return res.json({ success: true });
  } catch (error) {
    console.error('update announcement error:', error);
    return res.status(500).json({ message: '服务器内部错误' });
  }
});

router.get('/submissions', async (_req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT post.id, post.category, post.file_name, post.file_size, post.mime_type,
              post.submitted_at, post.status, post.reviewed_at, post.review_note,
              author.id AS author_id, author.nickname, author.real_name, author.email, author.enrollment_year,
              reviewer.nickname AS reviewer_nickname, reviewer.real_name AS reviewer_real_name
       FROM posts post
       JOIN users author ON author.id = post.user_id
       LEFT JOIN users reviewer ON reviewer.id = post.reviewed_by
       ORDER BY CASE WHEN post.status = 'pending' THEN 0 ELSE 1 END, post.submitted_at DESC`,
    );
    return res.json(rows.map((row) => ({
      id: row.id,
      category: row.category,
      fileName: row.file_name,
      fileSize: Number(row.file_size),
      mimeType: row.mime_type,
      submittedAt: row.submitted_at,
      status: row.status,
      reviewedAt: row.reviewed_at,
      reviewNote: row.review_note,
      author: {
        id: row.author_id,
        nickname: row.nickname,
        realName: row.real_name,
        email: row.email,
        enrollmentYear: row.enrollment_year,
      },
      reviewer: row.reviewer_real_name ? {
        nickname: row.reviewer_nickname,
        realName: row.reviewer_real_name,
      } : null,
    })));
  } catch (error) {
    console.error('list submissions error:', error);
    return res.status(500).json({ message: '服务器内部错误' });
  }
});

router.get('/submissions/:id/file', async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT file_name, storage_key FROM posts WHERE id = $1`,
      [req.params.id],
    );
    if (rows.length === 0) return res.status(404).json({ message: '投稿不存在' });
    const filePath = resolveSubmissionPath(rows[0].storage_key ?? '');
    if (!filePath || !existsSync(filePath)) return res.status(404).json({ message: '投稿文件不存在，可能是旧投稿记录' });
    return res.download(filePath, rows[0].file_name);
  } catch (error) {
    console.error('download submission error:', error);
    return res.status(500).json({ message: '文件下载失败' });
  }
});

router.patch('/submissions/:id/status', async (req: AuthRequest, res) => {
  const status = String(req.body?.status ?? '');
  const reviewNote = String(req.body?.reviewNote ?? '').trim();
  if (!['pending', 'approved', 'rejected'].includes(status)) return res.status(400).json({ message: '审核状态无效' });
  if (reviewNote.length > 3000) return res.status(400).json({ message: '审核意见不能超过 3000 字' });
  if (status === 'rejected' && !reviewNote) return res.status(400).json({ message: '驳回投稿时请填写审核意见' });

  try {
    const { rows } = await pool.query(
      `UPDATE posts
       SET status = $1, review_note = $2,
           reviewed_by = CASE WHEN $1 = 'pending' THEN NULL ELSE $3 END,
           reviewed_at = CASE WHEN $1 = 'pending' THEN NULL ELSE NOW() END
       WHERE id = $4
       RETURNING id, user_id, file_name, reviewed_at`,
      [status, reviewNote, req.userId, req.params.id],
    );
    if (rows.length === 0) return res.status(404).json({ message: '投稿不存在' });
    await audit(req.userId!, 'review_submission', 'submission', rows[0].id, { status, reviewNote });
    await createNotification(pool, {
      recipientId: rows[0].user_id,
      actorId: req.userId,
      type: 'submission_reviewed',
      title: status === 'approved' ? '你的投稿已通过审核' : status === 'rejected' ? '你的投稿未通过审核' : '你的投稿已重新进入审核',
      body: reviewNote || `${rows[0].file_name} 的审核状态已更新。`,
      targetPath: '/profile',
      sourceKey: `submission-review:${rows[0].id}:${status}:${Date.now()}`,
      metadata: { submissionId: rows[0].id, status },
    });
    return res.json({ success: true, status, reviewedAt: rows[0].reviewed_at, reviewNote });
  } catch (error) {
    console.error('review submission error:', error);
    return res.status(500).json({
      message: '投稿审核失败',
      ...(process.env.NODE_ENV !== 'production' ? { detail: error instanceof Error ? error.message : String(error) } : {}),
    });
  }
});

router.get('/forum/reports', async (_req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT report.id, report.reason, report.details, report.status, report.created_at,
              reporter.nickname AS reporter_nickname, reporter.real_name AS reporter_real_name,
              CASE WHEN report.post_id IS NOT NULL THEN 'post' ELSE 'comment' END AS target_type,
              COALESCE(post.public_number, comment_post.public_number) AS public_number,
              comment.id AS comment_id, comment.floor_number,
              COALESCE(post.title, comment_post.title) AS post_title,
              COALESCE(post.content, comment.content) AS target_content,
              COALESCE(post_author.nickname, comment_author.nickname) AS author_nickname,
              COALESCE(post_author.real_name, comment_author.real_name) AS author_real_name
       FROM forum_reports report
       JOIN users reporter ON reporter.id = report.reporter_id
       LEFT JOIN forum_posts post ON post.id = report.post_id
       LEFT JOIN users post_author ON post_author.id = post.author_id
       LEFT JOIN forum_comments comment ON comment.id = report.comment_id
       LEFT JOIN forum_posts comment_post ON comment_post.id = comment.post_id
       LEFT JOIN users comment_author ON comment_author.id = comment.author_id
       ORDER BY CASE WHEN report.status = 'open' THEN 0 ELSE 1 END, report.created_at DESC`,
    );
    return res.json(rows.map((row) => ({
      id: row.id,
      reason: row.reason,
      details: row.details,
      status: row.status,
      targetType: row.target_type,
      postNumber: String(row.public_number).padStart(8, '0'),
      commentId: row.comment_id,
      floor: row.floor_number === null ? null : Number(row.floor_number),
      postTitle: row.post_title,
      targetContent: row.target_content,
      reporter: { nickname: row.reporter_nickname, realName: row.reporter_real_name },
      author: { nickname: row.author_nickname, realName: row.author_real_name },
      createdAt: row.created_at,
    })));
  } catch (error) {
    console.error('list forum reports error:', error);
    return res.status(500).json({ message: '服务器内部错误' });
  }
});

router.patch('/forum/reports/:id/status', async (req: AuthRequest, res) => {
  const status = String(req.body?.status ?? '');
  if (!['open', 'resolved', 'dismissed'].includes(status)) return res.status(400).json({ message: '状态无效' });
  try {
    const closed = status !== 'open';
    const { rows } = await pool.query(
      `UPDATE forum_reports
       SET status = $1, resolved_by = $2, resolved_at = $3, updated_at = NOW()
       WHERE id = $4 RETURNING id, reporter_id, post_id, comment_id`,
      [status, closed ? req.userId : null, closed ? new Date() : null, req.params.id],
    );
    if (rows.length === 0) return res.status(404).json({ message: '举报不存在' });
    await audit(req.userId!, 'change_forum_report_status', 'forum_report', rows[0].id, { status });
    if (status !== 'open') {
      const target = rows[0].post_id
        ? await pool.query(`SELECT public_number, NULL::bigint AS floor_number FROM forum_posts WHERE id = $1`, [rows[0].post_id])
        : await pool.query(`SELECT post.public_number, comment.floor_number FROM forum_comments comment JOIN forum_posts post ON post.id = comment.post_id WHERE comment.id = $1`, [rows[0].comment_id]);
      const path = target.rows[0] ? `/community/${String(target.rows[0].public_number).padStart(8, '0')}${target.rows[0].floor_number ? `#floor-${target.rows[0].floor_number}` : ''}` : '/profile';
      await createNotification(pool, {
        recipientId: rows[0].reporter_id, actorId: req.userId, type: 'report_result',
        title: status === 'resolved' ? '你的举报已处理' : '你的举报已审核',
        body: status === 'resolved' ? '管理员已处理你举报的内容。' : '管理员审核后未对该内容采取处理。',
        targetPath: path, sourceKey: `report-status:${rows[0].id}:${status}`,
      });
    }
    return res.json({ success: true });
  } catch (error) {
    console.error('update forum report status error:', error);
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
        AND identity.identity_date = (c.created_at AT TIME ZONE 'Asia/Shanghai')::date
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
       WHERE public_number = $4 RETURNING id, author_id`,
      [status, deleted ? req.userId : null, deleted ? new Date() : null, Number(req.params.number)],
    );
    if (rows.length === 0) return res.status(404).json({ message: '帖子不存在' });
    await audit(req.userId!, 'change_forum_post_status', 'forum_post', rows[0].id, {
      number: req.params.number,
      status,
    });
    await createNotification(pool, {
      recipientId: rows[0].author_id, actorId: req.userId, type: 'content_moderation',
      title: status === 'published' ? '你的帖子已恢复' : status === 'hidden' ? '你的帖子已被隐藏' : '你的帖子已被管理员删除',
      body: `帖子 #${req.params.number} 的状态已更新。`, targetPath: `/community/${req.params.number}`,
      sourceKey: `post-status:${rows[0].id}:${status}`,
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
       WHERE id = $4 RETURNING id, author_id, post_id, floor_number`,
      [status, deleted ? req.userId : null, deleted ? new Date() : null, req.params.id],
    );
    if (rows.length === 0) return res.status(404).json({ message: '回复不存在' });
    await audit(req.userId!, 'change_forum_comment_status', 'forum_comment', rows[0].id, { status });
    const post = await pool.query(`SELECT public_number FROM forum_posts WHERE id = $1`, [rows[0].post_id]);
    await createNotification(pool, {
      recipientId: rows[0].author_id, actorId: req.userId, type: 'content_moderation',
      title: status === 'published' ? '你的回复已恢复' : status === 'hidden' ? '你的回复已被隐藏' : '你的回复已被管理员删除',
      body: `${rows[0].floor_number} 楼回复的状态已更新。`,
      targetPath: post.rows[0] ? `/community/${String(post.rows[0].public_number).padStart(8, '0')}#floor-${rows[0].floor_number}` : '/profile',
      sourceKey: `comment-status:${rows[0].id}:${status}`,
    });
    return res.json({ success: true });
  } catch (error) {
    console.error('admin change forum comment status error:', error);
    return res.status(500).json({ message: '服务器内部错误' });
  }
});

export default router;
