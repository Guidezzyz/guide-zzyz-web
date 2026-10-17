import { randomUUID } from 'crypto';
import { basename } from 'path';
import { Router, type NextFunction, type Response } from 'express';
import multer from 'multer';
import pool from '../db';
import { authenticate, type AuthRequest } from '../middleware/auth';
import { sendSubmissionReviewEmail } from '../services/email';
import { createNotification } from '../services/notifications';
import {
  ALLOWED_SUBMISSION_EXTENSIONS,
  ensureSubmissionDirectory,
  hasValidArchiveSignature,
  removeSubmissionFile,
  submissionDirectory,
  submissionExtension,
  submissionMaxBytes,
} from '../services/submission-storage';

const router = Router();
const VALID_CATEGORIES = new Set(['study', 'exam', 'college', 'application', 'career', 'other']);

ensureSubmissionDirectory();

const upload = multer({
  storage: multer.diskStorage({
    destination: submissionDirectory,
    filename: (_req, file, callback) => callback(null, `${randomUUID()}${submissionExtension(file.originalname)}`),
  }),
  limits: { fileSize: submissionMaxBytes, files: 1 },
  fileFilter: (_req, file, callback) => {
    const extension = submissionExtension(file.originalname);
    callback(null, ALLOWED_SUBMISSION_EXTENSIONS.has(extension));
  },
});

function uploadSingle(req: AuthRequest, res: Response, next: NextFunction): void {
  upload.single('file')(req, res, (error: unknown) => {
    if (!error) return next();
    if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
      res.status(413).json({ message: `文件不能超过 ${Math.round(submissionMaxBytes / 1024 / 1024)} MB` });
      return;
    }
    console.error('submission upload middleware error:', error);
    res.status(400).json({ message: '文件上传失败，请检查文件格式和大小' });
  });
}

function safeOriginalName(value: string): string {
  return basename(value).replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 255) || 'submission';
}

function mapPost(row: Record<string, unknown>) {
  return {
    id: row.id,
    userId: row.user_id,
    username: row.username,
    category: row.category,
    fileName: row.file_name,
    fileSize: Number(row.file_size),
    submittedAt: row.submitted_at,
    status: row.status,
    reviewedAt: row.reviewed_at,
    reviewNote: row.review_note ?? '',
  };
}

router.get('/', authenticate, async (req: AuthRequest, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, user_id, username, category, file_name, file_size, submitted_at,
              status, reviewed_at, review_note
       FROM posts WHERE user_id = $1 ORDER BY submitted_at DESC`,
      [req.userId],
    );
    return res.json(rows.map(mapPost));
  } catch (error) {
    console.error('get submissions error:', error);
    return res.status(500).json({ message: '服务器内部错误' });
  }
});

router.post('/', authenticate, uploadSingle, async (req: AuthRequest, res) => {
  const file = req.file;
  const category = String(req.body?.category ?? '');
  if (!file) return res.status(400).json({ message: '请选择支持的压缩文件' });

  const storageKey = file.filename;
  const extension = submissionExtension(file.originalname);
  if (!VALID_CATEGORIES.has(category)) {
    await removeSubmissionFile(storageKey);
    return res.status(400).json({ message: '投稿分类无效' });
  }

  try {
    if (!(await hasValidArchiveSignature(file.path, extension))) {
      await removeSubmissionFile(storageKey);
      return res.status(400).json({ message: '文件内容与扩展名不符，或压缩文件无效' });
    }

    const id = randomUUID();
    const originalName = safeOriginalName(file.originalname);
    const client = await pool.connect();
    let submitter: { real_name: string; nickname: string; enrollment_year: number | null } | undefined;
    let administrators: Array<{ id: string; email: string }> = [];
    try {
      await client.query('BEGIN');
      const userResult = await client.query(
        `SELECT real_name, nickname, enrollment_year FROM users WHERE id = $1 AND status = 'active'`,
        [req.userId],
      );
      submitter = userResult.rows[0];
      if (!submitter) throw new Error('Active submitter not found');

      await client.query(
        `INSERT INTO posts
         (id, user_id, username, category, file_name, file_size, storage_key, mime_type, submitted_at, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW(), 'pending')`,
        [id, req.userId, req.username, category, originalName, file.size, storageKey, file.mimetype],
      );

      const adminResult = await client.query(
        `SELECT id, email FROM users WHERE role = 'admin' AND status = 'active'`,
      );
      administrators = adminResult.rows;
      for (const administrator of administrators) {
        await createNotification(client, {
          recipientId: administrator.id,
          actorId: req.userId,
          type: 'submission_pending',
          title: '有新的投稿等待审核',
          body: `${submitter.real_name} 上传了 ${originalName}`,
          targetPath: '/admin?tab=submissions',
          sourceKey: `submission-pending:${id}:${administrator.id}`,
          metadata: { submissionId: id },
        });
      }
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }

    const emailResults = await Promise.allSettled(administrators.map((administrator) => sendSubmissionReviewEmail({
      to: administrator.email,
      submitterRealName: submitter!.real_name,
      submitterNickname: submitter!.nickname,
      enrollmentYear: submitter!.enrollment_year,
      category,
      fileName: originalName,
      fileSize: file.size,
    })));
    emailResults.forEach((result, index) => {
      if (result.status === 'rejected') {
        console.error(`submission review email failed for ${administrators[index].email}:`, result.reason);
      }
    });

    return res.status(201).json({
      id,
      userId: req.userId,
      username: req.username,
      category,
      fileName: originalName,
      fileSize: file.size,
      submittedAt: new Date().toISOString(),
      status: 'pending',
      reviewedAt: null,
      reviewNote: '',
    });
  } catch (error) {
    await removeSubmissionFile(storageKey).catch((cleanupError) => console.error('submission cleanup error:', cleanupError));
    console.error('add submission error:', error);
    return res.status(500).json({ message: '投稿保存失败，请稍后重试' });
  }
});

export default router;
