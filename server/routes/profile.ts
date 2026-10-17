import { randomUUID } from 'crypto';
import { Router } from 'express';
import pool from '../db';
import { authenticate, type AuthRequest } from '../middleware/auth';

const router = Router();
router.use(authenticate);

function publicNumber(value: number | string): string {
  return String(value).padStart(8, '0');
}

function mapForumPost(row: Record<string, any>) {
  return {
    number: publicNumber(row.public_number),
    title: row.title,
    content: row.content,
    tags: row.tags,
    images: row.images,
    authorLabel: row.is_anonymous ? '楼主' : row.nickname,
    authorAvatar: row.is_anonymous ? '' : (row.avatar ?? ''),
    enrollmentYear: row.enrollment_year,
    isAnonymous: row.is_anonymous,
    canEdit: Boolean(row.can_edit),
    likeCount: Number(row.like_count),
    bookmarkCount: Number(row.bookmark_count),
    floorCount: Number(row.floor_count),
    liked: Boolean(row.liked),
    bookmarked: Boolean(row.bookmarked),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const forumPostSelect = `
  SELECT p.public_number, p.title, p.content, p.tags, p.images, p.is_anonymous,
         p.created_at, p.updated_at, u.nickname, u.avatar, u.enrollment_year,
         GREATEST(counters.next_floor - 1, 0)::int AS floor_count,
         (SELECT COUNT(*)::int FROM forum_post_likes likes WHERE likes.post_id = p.id) AS like_count,
         (SELECT COUNT(*)::int FROM forum_post_bookmarks marks WHERE marks.post_id = p.id) AS bookmark_count,
         (p.author_id = $1) AS can_edit,
         EXISTS (SELECT 1 FROM forum_post_likes likes WHERE likes.post_id = p.id AND likes.user_id = $1) AS liked,
         EXISTS (SELECT 1 FROM forum_post_bookmarks marks WHERE marks.post_id = p.id AND marks.user_id = $1) AS bookmarked
  FROM forum_posts p
  JOIN users u ON u.id = p.author_id
  JOIN forum_post_counters counters ON counters.post_id = p.id`;

router.get('/overview', async (req: AuthRequest, res) => {
  try {
    const [stats, ownPosts, bookmarks] = await Promise.all([
      pool.query(
        `SELECT
           (SELECT COUNT(*)::int FROM posts WHERE user_id = $1) AS submission_count,
           (SELECT COUNT(*)::int FROM forum_posts WHERE author_id = $1 AND status = 'published') AS forum_post_count,
           (SELECT COUNT(*)::int FROM forum_post_bookmarks WHERE user_id = $1) AS bookmark_count,
           (SELECT COUNT(*)::int FROM forum_post_likes likes
              JOIN forum_posts p ON p.id = likes.post_id
             WHERE p.author_id = $1 AND p.status = 'published') AS likes_received`,
        [req.userId],
      ),
      pool.query(
        `${forumPostSelect}
         WHERE p.author_id = $1 AND p.status = 'published'
         ORDER BY p.created_at DESC, p.public_number DESC`,
        [req.userId],
      ),
      pool.query(
        `${forumPostSelect}
         JOIN forum_post_bookmarks mine ON mine.post_id = p.id AND mine.user_id = $1
         WHERE p.status = 'published'
         ORDER BY mine.created_at DESC`,
        [req.userId],
      ),
    ]);
    const value = stats.rows[0];
    return res.json({
      stats: {
        submissionCount: Number(value.submission_count),
        forumPostCount: Number(value.forum_post_count),
        bookmarkCount: Number(value.bookmark_count),
        likesReceived: Number(value.likes_received),
      },
      forumPosts: ownPosts.rows.map(mapForumPost),
      bookmarks: bookmarks.rows.map(mapForumPost),
    });
  } catch (error) {
    console.error('profile overview error:', error);
    return res.status(500).json({ message: '服务器内部错误' });
  }
});

router.post('/contact-admin', async (req: AuthRequest, res) => {
  const subject = String(req.body?.subject ?? '').trim();
  const message = String(req.body?.message ?? '').trim();
  if (subject.length < 2 || subject.length > 100 || message.length < 5 || message.length > 3000) {
    return res.status(400).json({ message: '主题需为 2–100 字，留言需为 5–3000 字' });
  }
  try {
    await pool.query(
      `INSERT INTO admin_contact_messages (id, user_id, subject, message)
       VALUES ($1, $2, $3, $4)`,
      [randomUUID(), req.userId, subject, message],
    );
    return res.status(201).json({ success: true, message: '留言已提交，管理员会在后台查看' });
  } catch (error) {
    console.error('contact admin error:', error);
    return res.status(500).json({ message: '服务器内部错误' });
  }
});

router.get('/activity', async (req: AuthRequest, res) => {
  try {
    const [messages, reports] = await Promise.all([
      pool.query(
        `SELECT id, subject, message, status, admin_response, responded_at, created_at
         FROM admin_contact_messages WHERE user_id = $1 ORDER BY created_at DESC`,
        [req.userId],
      ),
      pool.query(
        `SELECT report.id, report.reason, report.details, report.status, report.created_at,
                CASE WHEN report.post_id IS NOT NULL THEN 'post' ELSE 'comment' END AS target_type,
                COALESCE(post.public_number, comment_post.public_number) AS public_number,
                comment.floor_number
         FROM forum_reports report
         LEFT JOIN forum_posts post ON post.id = report.post_id
         LEFT JOIN forum_comments comment ON comment.id = report.comment_id
         LEFT JOIN forum_posts comment_post ON comment_post.id = comment.post_id
         WHERE report.reporter_id = $1 ORDER BY report.created_at DESC`,
        [req.userId],
      ),
    ]);
    return res.json({
      messages: messages.rows.map((row) => ({
        id: row.id, subject: row.subject, message: row.message, status: row.status,
        adminResponse: row.admin_response, respondedAt: row.responded_at, createdAt: row.created_at,
      })),
      reports: reports.rows.map((row) => ({
        id: row.id, reason: row.reason, details: row.details, status: row.status,
        targetType: row.target_type, postNumber: String(row.public_number).padStart(8, '0'),
        floor: row.floor_number === null ? null : Number(row.floor_number), createdAt: row.created_at,
      })),
    });
  } catch (error) {
    console.error('profile activity error:', error);
    return res.status(500).json({ message: '服务器内部错误' });
  }
});

export default router;
