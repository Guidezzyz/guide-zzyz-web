import { randomUUID } from 'crypto';
import { Router } from 'express';
import type { PoolClient } from 'pg';
import pool from '../db';
import {
  authenticate,
  optionalAuthenticate,
  type AuthRequest,
} from '../middleware/auth';
import { getOrCreateAnonymousCode } from '../services/forum-identity';

const router = Router();

function publicNumber(value: number | string): string {
  return String(value).padStart(8, '0');
}

function parsePublicNumber(value: string): number | null {
  return /^\d{8}$/.test(value) ? Number(value) : null;
}

async function assertActiveUser(client: PoolClient, userId: string): Promise<boolean> {
  const result = await client.query(
    `SELECT 1 FROM users WHERE id = $1 AND status = 'active'`,
    [userId],
  );
  return result.rows.length > 0;
}

router.get('/posts', async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const pageSize = Math.min(50, Math.max(1, Number(req.query.pageSize) || 20));
  const keyword = String(req.query.keyword ?? '').trim();
  const offset = (page - 1) * pageSize;
  try {
    const values: unknown[] = [];
    let condition = `p.status = 'published'`;
    if (keyword) {
      values.push(`%${keyword}%`);
      condition += ` AND (p.title ILIKE $1 OR p.content ILIKE $1)`;
    }
    const limitIndex = values.length + 1;
    values.push(pageSize, offset);
    const [posts, count] = await Promise.all([
      pool.query(
        `SELECT p.public_number, p.title, p.created_at, p.updated_at, p.is_anonymous,
                CASE WHEN p.is_anonymous THEN COALESCE('匿名 ' || identity.anonymous_code, '匿名用户')
                     ELSE u.nickname END AS author_label,
                CASE WHEN p.is_anonymous THEN identity.anonymous_code ELSE u.avatar END AS author_avatar
         FROM forum_posts p
         JOIN users u ON u.id = p.author_id
         LEFT JOIN forum_post_identities identity
           ON identity.post_id = p.id AND identity.user_id = p.author_id
         WHERE ${condition}
         ORDER BY public_number DESC LIMIT $${limitIndex} OFFSET $${limitIndex + 1}`,
        values,
      ),
      pool.query(
        `SELECT COUNT(*)::int AS total FROM forum_posts p WHERE ${condition}`,
        keyword ? [`%${keyword}%`] : [],
      ),
    ]);
    return res.json({
      items: posts.rows.map((post) => ({
        number: publicNumber(post.public_number),
        title: post.title,
        authorLabel: post.author_label,
        authorAvatar: post.author_avatar ?? '',
        isAnonymous: post.is_anonymous,
        createdAt: post.created_at,
        updatedAt: post.updated_at,
      })),
      page,
      pageSize,
      total: count.rows[0].total,
    });
  } catch (error) {
    console.error('list forum posts error:', error);
    return res.status(500).json({ message: '服务器内部错误' });
  }
});

router.get('/posts/:number', optionalAuthenticate, async (req: AuthRequest, res) => {
  const number = parsePublicNumber(String(req.params.number));
  if (number === null) return res.status(400).json({ message: '帖子编号格式错误' });
  try {
    const { rows } = await pool.query(
      `SELECT p.public_number, p.title, p.content, p.created_at, p.updated_at, p.is_anonymous,
              CASE WHEN p.is_anonymous THEN COALESCE('匿名 ' || identity.anonymous_code, '匿名用户')
                   ELSE u.nickname END AS author_label,
              CASE WHEN p.is_anonymous THEN identity.anonymous_code ELSE u.avatar END AS author_avatar,
              ($2::varchar IS NOT NULL AND p.author_id = $2) AS can_edit
       FROM forum_posts p
       JOIN users u ON u.id = p.author_id
       LEFT JOIN forum_post_identities identity
         ON identity.post_id = p.id AND identity.user_id = p.author_id
       WHERE p.public_number = $1 AND p.status = 'published'`,
      [number, req.userId ?? null],
    );
    if (rows.length === 0) return res.status(404).json({ message: '帖子不存在或已删除' });
    const post = rows[0];
    return res.json({
      number: publicNumber(post.public_number),
      title: post.title,
      content: post.content,
      authorLabel: post.author_label,
      authorAvatar: post.author_avatar ?? '',
      isAnonymous: post.is_anonymous,
      canEdit: post.can_edit,
      createdAt: post.created_at,
      updatedAt: post.updated_at,
    });
  } catch (error) {
    console.error('get forum post error:', error);
    return res.status(500).json({ message: '服务器内部错误' });
  }
});

router.post('/posts', authenticate, async (req: AuthRequest, res) => {
  const title = String(req.body?.title ?? '').trim();
  const content = String(req.body?.content ?? '').trim();
  const isAnonymous = req.body?.isAnonymous !== false;
  if (title.length < 2 || title.length > 200 || content.length < 1 || content.length > 100_000) {
    return res.status(400).json({ message: '标题需为 2–200 字，正文不能为空且不能超过 100000 字' });
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    if (!(await assertActiveUser(client, req.userId!))) {
      await client.query('ROLLBACK');
      return res.status(403).json({ message: '账号不可用' });
    }
    const counter = await client.query(
      `SELECT next_value FROM forum_counters WHERE counter_name = 'post_number' FOR UPDATE`,
    );
    const number = Number(counter.rows[0].next_value);
    if (number > 99_999_999) {
      await client.query('ROLLBACK');
      return res.status(507).json({ message: '帖子编号空间已用完' });
    }
    const id = randomUUID();
    const now = new Date();
    await client.query(
      `INSERT INTO forum_posts
       (id, public_number, author_id, title, content, is_anonymous, status, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, 'published', $7, $7)`,
      [id, number, req.userId, title, content, isAnonymous, now],
    );
    await client.query(
      `INSERT INTO forum_post_counters (post_id, next_floor) VALUES ($1, 1)`,
      [id],
    );
    await client.query(
      `UPDATE forum_counters SET next_value = next_value + 1 WHERE counter_name = 'post_number'`,
    );
    let authorLabel = req.username ?? '';
    let authorAvatar = '';
    if (isAnonymous) {
      authorAvatar = await getOrCreateAnonymousCode(client, id, req.userId!);
      authorLabel = `匿名 ${authorAvatar}`;
    } else {
      const author = await client.query(`SELECT nickname, avatar FROM users WHERE id = $1`, [req.userId]);
      authorLabel = author.rows[0].nickname;
      authorAvatar = author.rows[0].avatar ?? '';
    }
    await client.query('COMMIT');
    return res.status(201).json({
      number: publicNumber(number),
      title,
      content,
      authorLabel,
      authorAvatar,
      isAnonymous,
      canEdit: true,
      createdAt: now,
      updatedAt: now,
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('create forum post error:', error);
    return res.status(500).json({ message: '服务器内部错误' });
  } finally {
    client.release();
  }
});

router.patch('/posts/:number', authenticate, async (req: AuthRequest, res) => {
  const number = parsePublicNumber(String(req.params.number));
  const title = String(req.body?.title ?? '').trim();
  const content = String(req.body?.content ?? '').trim();
  if (number === null || title.length < 2 || title.length > 200 || !content || content.length > 100_000) {
    return res.status(400).json({ message: '参数无效' });
  }
  try {
    const result = await pool.query(
      `UPDATE forum_posts SET title = $1, content = $2, updated_at = NOW()
       WHERE public_number = $3 AND author_id = $4 AND status = 'published'
       RETURNING updated_at`,
      [title, content, number, req.userId],
    );
    if (result.rows.length === 0) return res.status(404).json({ message: '帖子不存在或无权修改' });
    return res.json({ success: true, updatedAt: result.rows[0].updated_at });
  } catch (error) {
    console.error('update forum post error:', error);
    return res.status(500).json({ message: '服务器内部错误' });
  }
});

router.delete('/posts/:number', authenticate, async (req: AuthRequest, res) => {
  const number = parsePublicNumber(String(req.params.number));
  if (number === null) return res.status(400).json({ message: '帖子编号格式错误' });
  try {
    const result = await pool.query(
      `UPDATE forum_posts
       SET status = 'deleted_by_author', deleted_by = $1, deleted_at = NOW(), updated_at = NOW()
       WHERE public_number = $2 AND author_id = $1 AND status = 'published'
       RETURNING id`,
      [req.userId, number],
    );
    if (result.rows.length === 0) return res.status(404).json({ message: '帖子不存在或无权删除' });
    return res.json({ success: true });
  } catch (error) {
    console.error('delete forum post error:', error);
    return res.status(500).json({ message: '服务器内部错误' });
  }
});

router.get('/posts/:number/comments', optionalAuthenticate, async (req: AuthRequest, res) => {
  const number = parsePublicNumber(String(req.params.number));
  if (number === null) return res.status(400).json({ message: '帖子编号格式错误' });
  try {
    const { rows } = await pool.query(
      `SELECT c.id, c.floor_number, c.parent_comment_id, parent.floor_number AS parent_floor,
              c.content, c.status, c.created_at, c.updated_at,
              c.is_anonymous,
              CASE WHEN c.is_anonymous THEN COALESCE('匿名 ' || identity.anonymous_code, '匿名用户')
                   ELSE author.nickname END AS author_label,
              CASE WHEN c.is_anonymous THEN identity.anonymous_code ELSE author.avatar END AS author_avatar,
              (c.author_id = p.author_id AND c.is_anonymous = p.is_anonymous) AS is_original_poster,
              ($2::varchar IS NOT NULL AND c.author_id = $2) AS can_edit
       FROM forum_comments c
       JOIN forum_posts p ON p.id = c.post_id
       JOIN users author ON author.id = c.author_id
       LEFT JOIN forum_comments parent ON parent.id = c.parent_comment_id
       LEFT JOIN forum_post_identities identity
         ON identity.post_id = c.post_id AND identity.user_id = c.author_id
       WHERE p.public_number = $1 AND p.status = 'published'
       ORDER BY c.floor_number ASC`,
      [number, req.userId ?? null],
    );
    return res.json(rows.map((comment) => ({
      id: comment.id,
      floor: Number(comment.floor_number),
      parentId: comment.parent_comment_id,
      parentFloor: comment.parent_floor ? Number(comment.parent_floor) : null,
      authorLabel: comment.author_label,
      authorAvatar: comment.author_avatar ?? '',
      isAnonymous: comment.is_anonymous,
      isOriginalPoster: comment.is_original_poster,
      content: comment.status === 'published' ? comment.content : null,
      deleted: comment.status !== 'published',
      canEdit: comment.status === 'published' && comment.can_edit,
      createdAt: comment.created_at,
      updatedAt: comment.updated_at,
    })));
  } catch (error) {
    console.error('list forum comments error:', error);
    return res.status(500).json({ message: '服务器内部错误' });
  }
});

router.post('/posts/:number/comments', authenticate, async (req: AuthRequest, res) => {
  const number = parsePublicNumber(String(req.params.number));
  const content = String(req.body?.content ?? '').trim();
  const parentId = req.body?.parentId ? String(req.body.parentId) : null;
  const isAnonymous = req.body?.isAnonymous !== false;
  if (number === null || !content || content.length > 10_000) {
    return res.status(400).json({ message: '回复不能为空且不能超过 10000 字' });
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    if (!(await assertActiveUser(client, req.userId!))) {
      await client.query('ROLLBACK');
      return res.status(403).json({ message: '账号不可用' });
    }
    const postResult = await client.query(
      `SELECT id, author_id, is_anonymous FROM forum_posts
       WHERE public_number = $1 AND status = 'published' FOR UPDATE`,
      [number],
    );
    if (postResult.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ message: '帖子不存在或已删除' });
    }
    const post = postResult.rows[0];
    let parentFloor: number | null = null;
    if (parentId) {
      const parent = await client.query(
        `SELECT floor_number FROM forum_comments WHERE id = $1 AND post_id = $2`,
        [parentId, post.id],
      );
      if (parent.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(400).json({ message: '被回复的楼层不存在' });
      }
      parentFloor = Number(parent.rows[0].floor_number);
    }
    let authorLabel = req.username ?? '';
    let authorAvatar = '';
    if (isAnonymous) {
      authorAvatar = await getOrCreateAnonymousCode(client, post.id, req.userId!);
      authorLabel = `匿名 ${authorAvatar}`;
    } else {
      const author = await client.query(`SELECT nickname, avatar FROM users WHERE id = $1`, [req.userId]);
      authorLabel = author.rows[0].nickname;
      authorAvatar = author.rows[0].avatar ?? '';
    }
    const counter = await client.query(
      `SELECT next_floor FROM forum_post_counters WHERE post_id = $1 FOR UPDATE`,
      [post.id],
    );
    const floor = Number(counter.rows[0].next_floor);
    const id = randomUUID();
    const now = new Date();
    await client.query(
      `INSERT INTO forum_comments
       (id, post_id, author_id, parent_comment_id, floor_number, content, is_anonymous, status, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'published', $8, $8)`,
      [id, post.id, req.userId, parentId, floor, content, isAnonymous, now],
    );
    await client.query(
      `UPDATE forum_post_counters SET next_floor = next_floor + 1 WHERE post_id = $1`,
      [post.id],
    );
    await client.query('COMMIT');
    return res.status(201).json({
      id,
      floor,
      parentId,
      parentFloor,
      authorLabel,
      authorAvatar,
      isAnonymous,
      isOriginalPoster: req.userId === post.author_id && isAnonymous === post.is_anonymous,
      content,
      deleted: false,
      canEdit: true,
      createdAt: now,
      updatedAt: now,
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('create forum comment error:', error);
    return res.status(500).json({ message: '服务器内部错误' });
  } finally {
    client.release();
  }
});

router.patch('/comments/:id', authenticate, async (req: AuthRequest, res) => {
  const content = String(req.body?.content ?? '').trim();
  if (!content || content.length > 10_000) return res.status(400).json({ message: '回复内容无效' });
  try {
    const result = await pool.query(
      `UPDATE forum_comments SET content = $1, updated_at = NOW()
       WHERE id = $2 AND author_id = $3 AND status = 'published'
       RETURNING updated_at`,
      [content, req.params.id, req.userId],
    );
    if (result.rows.length === 0) return res.status(404).json({ message: '回复不存在或无权修改' });
    return res.json({ success: true, updatedAt: result.rows[0].updated_at });
  } catch (error) {
    console.error('update forum comment error:', error);
    return res.status(500).json({ message: '服务器内部错误' });
  }
});

router.delete('/comments/:id', authenticate, async (req: AuthRequest, res) => {
  try {
    const result = await pool.query(
      `UPDATE forum_comments
       SET status = 'deleted_by_author', deleted_by = $1, deleted_at = NOW(), updated_at = NOW()
       WHERE id = $2 AND author_id = $1 AND status = 'published'
       RETURNING id`,
      [req.userId, req.params.id],
    );
    if (result.rows.length === 0) return res.status(404).json({ message: '回复不存在或无权删除' });
    return res.json({ success: true });
  } catch (error) {
    console.error('delete forum comment error:', error);
    return res.status(500).json({ message: '服务器内部错误' });
  }
});

export default router;
