import { Router } from 'express';
import pool from '../db';
import { authenticate, type AuthRequest } from '../middleware/auth';

const router = Router();
router.use(authenticate);

const eligibleAnnouncements = `
  announcement.status = 'published'
  AND (announcement.publish_at IS NULL OR announcement.publish_at <= NOW())
  AND (announcement.expires_at IS NULL OR announcement.expires_at > NOW())
  AND (announcement.audience = 'all' OR announcement.enrollment_year = user_account.enrollment_year)`;

router.get('/', async (req: AuthRequest, res) => {
  try {
    const [notifications, announcements] = await Promise.all([
      pool.query(
        `SELECT id, type, title, body, target_path, metadata, read_at, created_at
         FROM notifications WHERE recipient_id = $1 ORDER BY created_at DESC LIMIT 100`,
        [req.userId],
      ),
      pool.query(
        `SELECT announcement.id, announcement.title, announcement.content, announcement.is_pinned,
                announcement.publish_at, announcement.created_at, reads.read_at
         FROM announcements announcement
         JOIN users user_account ON user_account.id = $1
         LEFT JOIN announcement_reads reads ON reads.announcement_id = announcement.id AND reads.user_id = $1
         WHERE ${eligibleAnnouncements}
         ORDER BY announcement.is_pinned DESC, COALESCE(announcement.publish_at, announcement.created_at) DESC
         LIMIT 100`,
        [req.userId],
      ),
    ]);
    const items = [
      ...notifications.rows.map((row) => ({
        id: row.id, kind: 'notification', type: row.type, title: row.title, body: row.body,
        targetPath: row.target_path, metadata: row.metadata, read: Boolean(row.read_at),
        pinned: false, createdAt: row.created_at,
      })),
      ...announcements.rows.map((row) => ({
        id: row.id, kind: 'announcement', type: 'announcement', title: row.title, body: row.content,
        targetPath: '/notifications', metadata: {}, read: Boolean(row.read_at),
        pinned: row.is_pinned, createdAt: row.publish_at ?? row.created_at,
      })),
    ].sort((a, b) => Number(b.pinned) - Number(a.pinned) || new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return res.json({ items: items.slice(0, 100), unreadCount: items.filter((item) => !item.read).length });
  } catch (error) {
    console.error('list notifications error:', error);
    return res.status(500).json({ message: '服务器内部错误' });
  }
});

router.get('/unread-count', async (req: AuthRequest, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT
         (SELECT COUNT(*)::int FROM notifications WHERE recipient_id = $1 AND read_at IS NULL)
         +
         (SELECT COUNT(*)::int FROM announcements announcement
            JOIN users user_account ON user_account.id = $1
            LEFT JOIN announcement_reads reads ON reads.announcement_id = announcement.id AND reads.user_id = $1
           WHERE ${eligibleAnnouncements} AND reads.user_id IS NULL) AS count`,
      [req.userId],
    );
    return res.json({ count: Number(rows[0].count) });
  } catch (error) {
    console.error('notification count error:', error);
    return res.status(500).json({ message: '服务器内部错误' });
  }
});

router.patch('/:kind/:id/read', async (req: AuthRequest, res) => {
  const kind = String(req.params.kind);
  try {
    if (kind === 'notification') {
      const result = await pool.query(`UPDATE notifications SET read_at = COALESCE(read_at, NOW()) WHERE id = $1 AND recipient_id = $2 RETURNING id`, [req.params.id, req.userId]);
      if (result.rows.length === 0) return res.status(404).json({ message: '通知不存在' });
    } else if (kind === 'announcement') {
      const result = await pool.query(
        `INSERT INTO announcement_reads (announcement_id, user_id)
         SELECT announcement.id, $2 FROM announcements announcement
         JOIN users user_account ON user_account.id = $2
         WHERE announcement.id = $1 AND ${eligibleAnnouncements}
         ON CONFLICT (announcement_id, user_id) DO UPDATE SET read_at = NOW()
         RETURNING announcement_id`,
        [req.params.id, req.userId],
      );
      if (result.rows.length === 0) return res.status(404).json({ message: '公告不存在' });
    } else return res.status(400).json({ message: '通知类型无效' });
    return res.json({ success: true });
  } catch (error) {
    console.error('read notification error:', error);
    return res.status(500).json({ message: '服务器内部错误' });
  }
});

router.post('/read-all', async (req: AuthRequest, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`UPDATE notifications SET read_at = NOW() WHERE recipient_id = $1 AND read_at IS NULL`, [req.userId]);
    await client.query(
      `INSERT INTO announcement_reads (announcement_id, user_id)
       SELECT announcement.id, $1 FROM announcements announcement
       JOIN users user_account ON user_account.id = $1
       WHERE ${eligibleAnnouncements}
       ON CONFLICT (announcement_id, user_id) DO NOTHING`,
      [req.userId],
    );
    await client.query('COMMIT');
    return res.json({ success: true });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('read all notifications error:', error);
    return res.status(500).json({ message: '服务器内部错误' });
  } finally { client.release(); }
});

export default router;
