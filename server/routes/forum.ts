import { randomUUID } from 'crypto';
import { Router, type Response } from 'express';
import type { PoolClient } from 'pg';
import pool from '../db';
import {
  authenticate,
  optionalAuthenticate,
  type AuthRequest,
} from '../middleware/auth';
import { getOrCreateAnonymousCode } from '../services/forum-identity';
import { createNotification } from '../services/notifications';

const router = Router();
export const FORUM_TAGS = [
  '校园生活',
  '学习交流',
  '升学规划',
  '社团活动',
  '失物招领',
  '问答求助',
  '闲聊',
] as const;

function publicNumber(value: number | string): string {
  return String(value).padStart(8, '0');
}

function parsePublicNumber(value: string): number | null {
  return /^\d{8}$/.test(value) ? Number(value) : null;
}

function normalizeTags(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const tags = [...new Set(value.map((item) => String(item).trim()).filter(Boolean))];
  if (tags.length < 1 || tags.length > 5 || tags.some((tag) => !FORUM_TAGS.includes(tag as typeof FORUM_TAGS[number]))) return null;
  return tags;
}

function normalizeImages(value: unknown): string[] | null {
  if (!Array.isArray(value)) return [];
  const images = value.map((item) => String(item));
  const validImage = /^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/;
  if (
    images.length > 9 ||
    images.some((image) => !validImage.test(image) || image.length > 1_400_000) ||
    images.reduce((total, image) => total + image.length, 0) > 8_500_000
  ) return null;
  return images;
}

async function assertActiveUser(client: PoolClient, userId: string): Promise<boolean> {
  const result = await client.query(
    `SELECT 1 FROM users WHERE id = $1 AND status = 'active'`,
    [userId],
  );
  return result.rows.length > 0;
}

async function setPostReaction(
  req: AuthRequest,
  res: Response,
  table: 'forum_post_likes' | 'forum_post_bookmarks',
  active: boolean,
) {
  const number = parsePublicNumber(String(req.params.number));
  if (number === null) return res.status(400).json({ message: '帖子编号格式错误' });
  try {
    const post = await pool.query(
      `SELECT p.id FROM forum_posts p
       JOIN users u ON u.id = $2 AND u.status = 'active'
       WHERE p.public_number = $1 AND p.status = 'published'`,
      [number, req.userId],
    );
    if (post.rows.length === 0) return res.status(404).json({ message: '帖子不存在或账号不可用' });
    if (active) {
      await pool.query(
        `INSERT INTO ${table} (post_id, user_id) VALUES ($1, $2)
         ON CONFLICT (post_id, user_id) DO NOTHING`,
        [post.rows[0].id, req.userId],
      );
    } else {
      await pool.query(`DELETE FROM ${table} WHERE post_id = $1 AND user_id = $2`, [post.rows[0].id, req.userId]);
    }
    const count = await pool.query(`SELECT COUNT(*)::int AS count FROM ${table} WHERE post_id = $1`, [post.rows[0].id]);
    return res.json({ active, count: count.rows[0].count });
  } catch (error) {
    console.error('update forum reaction error:', error);
    return res.status(500).json({ message: '服务器内部错误' });
  }
}

router.get('/tags', (_req, res) => res.json({ tags: FORUM_TAGS }));

const REPORT_REASONS = ['spam', 'abuse', 'privacy', 'misinformation', 'other'];

router.post('/reports', authenticate, async (req: AuthRequest, res) => {
  const targetType = String(req.body?.targetType ?? '');
  const targetId = String(req.body?.targetId ?? '');
  const reason = String(req.body?.reason ?? '');
  const details = String(req.body?.details ?? '').trim();
  if (!['post', 'comment'].includes(targetType) || !targetId || !REPORT_REASONS.includes(reason) || details.length > 1000) {
    return res.status(400).json({ message: '举报参数无效' });
  }
  try {
    let postId: string | null = null;
    let commentId: string | null = null;
    if (targetType === 'post') {
      const number = parsePublicNumber(targetId);
      if (number === null) return res.status(400).json({ message: '帖子编号格式错误' });
      const target = await pool.query(`SELECT id FROM forum_posts WHERE public_number = $1 AND status = 'published'`, [number]);
      if (target.rows.length === 0) return res.status(404).json({ message: '帖子不存在或已删除' });
      postId = target.rows[0].id;
    } else {
      const target = await pool.query(`SELECT id FROM forum_comments WHERE id = $1 AND status = 'published'`, [targetId]);
      if (target.rows.length === 0) return res.status(404).json({ message: '回复不存在或已删除' });
      commentId = target.rows[0].id;
    }
    await pool.query(
      `INSERT INTO forum_reports (id, reporter_id, post_id, comment_id, reason, details)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [randomUUID(), req.userId, postId, commentId, reason, details],
    );
    return res.status(201).json({ success: true, message: '举报已提交，管理员会尽快处理' });
  } catch (error: unknown) {
    const dbError = error as { code?: string };
    if (dbError.code === '23505') return res.status(409).json({ message: '你已经举报过这条内容' });
    console.error('create forum report error:', error);
    return res.status(500).json({ message: '服务器内部错误' });
  }
});

router.get('/posts', optionalAuthenticate, async (req: AuthRequest, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const pageSize = Math.min(50, Math.max(1, Number(req.query.pageSize) || 20));
  const keyword = String(req.query.keyword ?? '').trim();
  const offset = (page - 1) * pageSize;
  try {
    const [posts, count] = await Promise.all([
      pool.query(
        `SELECT p.public_number, p.title, p.content, p.tags, p.images,
                p.created_at, p.updated_at, p.is_anonymous, u.enrollment_year,
                CASE WHEN p.is_anonymous THEN COALESCE('匿名 ' || identity.anonymous_code, '匿名用户')
                     ELSE u.nickname END AS author_label,
                CASE WHEN p.is_anonymous THEN identity.anonymous_code ELSE u.avatar END AS author_avatar,
                GREATEST(counters.next_floor - 1, 0)::int AS floor_count,
                (SELECT COUNT(*)::int FROM forum_post_likes likes WHERE likes.post_id = p.id) AS like_count,
                (SELECT COUNT(*)::int FROM forum_post_bookmarks bookmarks WHERE bookmarks.post_id = p.id) AS bookmark_count,
                ($1::varchar IS NOT NULL AND p.author_id = $1) AS can_edit,
                ($1::varchar IS NOT NULL AND EXISTS (
                  SELECT 1 FROM forum_post_likes likes WHERE likes.post_id = p.id AND likes.user_id = $1
                )) AS liked,
                ($1::varchar IS NOT NULL AND EXISTS (
                  SELECT 1 FROM forum_post_bookmarks bookmarks WHERE bookmarks.post_id = p.id AND bookmarks.user_id = $1
                )) AS bookmarked
         FROM forum_posts p
         JOIN users u ON u.id = p.author_id
         JOIN forum_post_counters counters ON counters.post_id = p.id
         LEFT JOIN forum_post_identities identity
           ON identity.post_id = p.id AND identity.user_id = p.author_id
          AND identity.identity_date = (p.created_at AT TIME ZONE 'Asia/Shanghai')::date
         WHERE p.status = 'published'
           AND ($2::text = '' OR p.title ILIKE '%' || $2 || '%' OR p.content ILIKE '%' || $2 || '%')
         ORDER BY p.created_at DESC, p.public_number DESC LIMIT $3 OFFSET $4`,
        [req.userId ?? null, keyword, pageSize, offset],
      ),
      pool.query(
        `SELECT COUNT(*)::int AS total FROM forum_posts p
         WHERE p.status = 'published'
           AND ($1::text = '' OR p.title ILIKE '%' || $1 || '%' OR p.content ILIKE '%' || $1 || '%')`,
        [keyword],
      ),
    ]);
    return res.json({
      items: posts.rows.map((post) => ({
        number: publicNumber(post.public_number),
        title: post.title,
        content: post.content,
        tags: post.tags,
        images: post.images,
        authorLabel: post.author_label,
        authorAvatar: post.author_avatar ?? '',
        enrollmentYear: post.enrollment_year,
        isAnonymous: post.is_anonymous,
        canEdit: post.can_edit,
        likeCount: post.like_count,
        bookmarkCount: post.bookmark_count,
        floorCount: post.floor_count,
        liked: post.liked,
        bookmarked: post.bookmarked,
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
      `SELECT p.public_number, p.title, p.content, p.tags, p.images,
              p.created_at, p.updated_at, p.is_anonymous, u.enrollment_year,
              CASE WHEN p.is_anonymous THEN COALESCE('匿名 ' || identity.anonymous_code, '匿名用户')
                   ELSE u.nickname END AS author_label,
              CASE WHEN p.is_anonymous THEN identity.anonymous_code ELSE u.avatar END AS author_avatar,
              ($2::varchar IS NOT NULL AND p.author_id = $2) AS can_edit,
              GREATEST(counters.next_floor - 1, 0)::int AS floor_count,
              (SELECT COUNT(*)::int FROM forum_post_likes likes WHERE likes.post_id = p.id) AS like_count,
              (SELECT COUNT(*)::int FROM forum_post_bookmarks bookmarks WHERE bookmarks.post_id = p.id) AS bookmark_count,
              ($2::varchar IS NOT NULL AND EXISTS (
                SELECT 1 FROM forum_post_likes likes WHERE likes.post_id = p.id AND likes.user_id = $2
              )) AS liked,
              ($2::varchar IS NOT NULL AND EXISTS (
                SELECT 1 FROM forum_post_bookmarks bookmarks WHERE bookmarks.post_id = p.id AND bookmarks.user_id = $2
              )) AS bookmarked
       FROM forum_posts p
       JOIN users u ON u.id = p.author_id
       JOIN forum_post_counters counters ON counters.post_id = p.id
       LEFT JOIN forum_post_identities identity
         ON identity.post_id = p.id AND identity.user_id = p.author_id
        AND identity.identity_date = (p.created_at AT TIME ZONE 'Asia/Shanghai')::date
       WHERE p.public_number = $1 AND p.status = 'published'`,
      [number, req.userId ?? null],
    );
    if (rows.length === 0) return res.status(404).json({ message: '帖子不存在或已删除' });
    const post = rows[0];
    return res.json({
      number: publicNumber(post.public_number),
      title: post.title,
      content: post.content,
      tags: post.tags,
      images: post.images,
      authorLabel: post.author_label,
      authorAvatar: post.author_avatar ?? '',
      enrollmentYear: post.enrollment_year,
      isAnonymous: post.is_anonymous,
      canEdit: post.can_edit,
      likeCount: post.like_count,
      bookmarkCount: post.bookmark_count,
      floorCount: post.floor_count,
      liked: post.liked,
      bookmarked: post.bookmarked,
      createdAt: post.created_at,
      updatedAt: post.updated_at,
    });
  } catch (error) {
    console.error('get forum post error:', error);
    return res.status(500).json({ message: '服务器内部错误' });
  }
});

router.put('/posts/:number/like', authenticate, (req: AuthRequest, res) =>
  setPostReaction(req, res, 'forum_post_likes', true));
router.delete('/posts/:number/like', authenticate, (req: AuthRequest, res) =>
  setPostReaction(req, res, 'forum_post_likes', false));
router.put('/posts/:number/bookmark', authenticate, (req: AuthRequest, res) =>
  setPostReaction(req, res, 'forum_post_bookmarks', true));
router.delete('/posts/:number/bookmark', authenticate, (req: AuthRequest, res) =>
  setPostReaction(req, res, 'forum_post_bookmarks', false));

router.post('/posts', authenticate, async (req: AuthRequest, res) => {
  const title = String(req.body?.title ?? '').trim();
  const content = String(req.body?.content ?? '').trim();
  const tags = normalizeTags(req.body?.tags);
  const images = normalizeImages(req.body?.images);
  const isAnonymous = req.body?.isAnonymous !== false;
  if (title.length < 2 || title.length > 200 || content.length < 1 || content.length > 100_000 || !tags || !images) {
    return res.status(400).json({ message: '标题、正文、标签或图片不符合要求' });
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
       (id, public_number, author_id, title, content, tags, images, is_anonymous, status, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'published', $9, $9)`,
      [id, number, req.userId, title, content, tags, images, isAnonymous, now],
    );
    await client.query(
      `INSERT INTO forum_post_counters (post_id, next_floor) VALUES ($1, 1)`,
      [id],
    );
    await client.query(
      `UPDATE forum_counters SET next_value = next_value + 1 WHERE counter_name = 'post_number'`,
    );
    const author = await client.query(
      `SELECT nickname, avatar, enrollment_year FROM users WHERE id = $1`,
      [req.userId],
    );
    let authorLabel = author.rows[0].nickname;
    let authorAvatar = author.rows[0].avatar ?? '';
    if (isAnonymous) {
      authorAvatar = await getOrCreateAnonymousCode(client, id, req.userId!);
      authorLabel = `匿名 ${authorAvatar}`;
    }
    await client.query('COMMIT');
    return res.status(201).json({
      number: publicNumber(number),
      title,
      content,
      tags,
      images,
      authorLabel,
      authorAvatar,
      enrollmentYear: author.rows[0].enrollment_year,
      isAnonymous,
      canEdit: true,
      likeCount: 0,
      bookmarkCount: 0,
      floorCount: 0,
      liked: false,
      bookmarked: false,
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
  const tags = normalizeTags(req.body?.tags);
  const images = normalizeImages(req.body?.images);
  if (number === null || title.length < 2 || title.length > 200 || !content || content.length > 100_000 || !tags || !images) {
    return res.status(400).json({ message: '参数无效' });
  }
  try {
    const result = await pool.query(
      `UPDATE forum_posts SET title = $1, content = $2, tags = $3, images = $4, updated_at = NOW()
       WHERE public_number = $5 AND author_id = $6 AND status = 'published'
       RETURNING updated_at`,
      [title, content, tags, images, number, req.userId],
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
        AND identity.identity_date = (c.created_at AT TIME ZONE 'Asia/Shanghai')::date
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
    let parentAuthorId: string | null = null;
    if (parentId) {
      const parent = await client.query(
        `SELECT floor_number, author_id FROM forum_comments WHERE id = $1 AND post_id = $2`,
        [parentId, post.id],
      );
      if (parent.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(400).json({ message: '被回复的楼层不存在' });
      }
      parentFloor = Number(parent.rows[0].floor_number);
      parentAuthorId = parent.rows[0].author_id;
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
    const recipientId = parentAuthorId ?? post.author_id;
    await createNotification(client, {
      recipientId,
      actorId: req.userId,
      type: parentAuthorId ? 'comment_reply' : 'post_reply',
      title: parentAuthorId ? '有人回复了你的评论' : '你的帖子收到新回复',
      body: `${authorLabel}：${content.slice(0, 120)}`,
      targetPath: `/community/${publicNumber(number)}#floor-${floor}`,
      sourceKey: `comment:${id}:reply:${recipientId}`,
      metadata: { postNumber: publicNumber(number), floor, parentFloor },
    });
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
