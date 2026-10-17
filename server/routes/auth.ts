import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { randomUUID } from 'crypto';
import pool from '../db';
import { authenticate, type AuthRequest, type UserRole } from '../middleware/auth';
import { sendVerificationEmail } from '../services/email';
import {
  createEmailCode,
  createRegistrationTicket,
  hashDirectorName,
  hashEmailCode,
  hashRegistrationTicket,
  normalizeEmail,
  safeEqualHex,
} from '../security/verification';
import { gradeFromEnrollmentYear } from '../utils/grade';
import { createNotification } from '../services/notifications';

const router = Router();
const JWT_SECRET = process.env.JWT_SECRET ?? 'guide-zzyz-dev-secret-change-in-prod';
const EMAIL_CODE_PURPOSE = 'register';
const PASSWORD_RESET_PURPOSE = 'password_reset';
const EMAIL_CODE_MINUTES = 10;
const REGISTRATION_TICKET_MINUTES = 20;
const MAX_CODE_ATTEMPTS = 5;

function validEnrollmentYear(value: number): boolean {
  return Number.isInteger(value) && value >= 1950 && value <= new Date().getFullYear() + 1;
}

function validGender(value: string): boolean {
  return ['male', 'female', 'other', 'undisclosed'].includes(value);
}

function issueToken(user: { id: string; nickname: string; role: UserRole }): string {
  return jwt.sign(
    { userId: user.id, username: user.nickname, role: user.role },
    JWT_SECRET,
    { expiresIn: '30d' },
  );
}

function publicUser(user: Record<string, unknown>) {
  return {
    id: user.id,
    username: user.nickname || user.username,
    nickname: user.nickname || user.username,
    email: user.email,
    role: user.role,
    realName: user.real_name,
    gender: user.gender,
    enrollmentYear: user.enrollment_year,
    avatar: user.avatar ?? '',
    grade: gradeFromEnrollmentYear(Number(user.enrollment_year) || null),
    bio: user.bio ?? '',
    identityVerifiedAt: user.identity_verified_at,
    createdAt: user.created_at,
  };
}

// Sends an email code. The response is deliberately generic to avoid account enumeration.
router.post('/email-code', async (req, res) => {
  const email = normalizeEmail(String(req.body?.email ?? ''));
  if (!/^\S+@\S+\.\S+$/.test(email)) {
    return res.status(400).json({ success: false, message: '请输入有效邮箱' });
  }

  try {
    const recent = await pool.query(
      `SELECT created_at FROM email_verification_codes
       WHERE email = $1 AND purpose = $2
       ORDER BY created_at DESC LIMIT 1`,
      [email, EMAIL_CODE_PURPOSE],
    );
    if (recent.rows.length > 0) {
      const elapsed = Date.now() - new Date(recent.rows[0].created_at).getTime();
      if (elapsed < 60_000) {
        return res.status(429).json({ success: false, message: '验证码发送过于频繁，请稍后再试' });
      }
    }

    const code = createEmailCode();
    const expiresAt = new Date(Date.now() + EMAIL_CODE_MINUTES * 60_000);
    const id = randomUUID();
    await pool.query(
      `INSERT INTO email_verification_codes
       (id, email, purpose, code_hash, expires_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [id, email, EMAIL_CODE_PURPOSE, hashEmailCode(email, EMAIL_CODE_PURPOSE, code), expiresAt],
    );

    try {
      await sendVerificationEmail({ to: email, code, expiresInMinutes: EMAIL_CODE_MINUTES });
    } catch (error) {
      await pool.query('DELETE FROM email_verification_codes WHERE id = $1', [id]);
      throw error;
    }

    return res.json({ success: true, message: '如果邮箱可用，验证码将很快送达' });
  } catch (error) {
    console.error('send email code error:', error);
    return res.status(500).json({ success: false, message: '验证码发送失败，请稍后重试' });
  }
});

router.post('/password-reset-code', async (req, res) => {
  const email = normalizeEmail(String(req.body?.email ?? ''));
  if (!/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ success: false, message: '请输入有效邮箱' });
  try {
    const account = await pool.query(`SELECT 1 FROM users WHERE email = $1 AND status = 'active'`, [email]);
    if (account.rows.length > 0) {
      const recent = await pool.query(
        `SELECT created_at FROM email_verification_codes WHERE email = $1 AND purpose = $2 ORDER BY created_at DESC LIMIT 1`,
        [email, PASSWORD_RESET_PURPOSE],
      );
      if (recent.rows.length === 0 || Date.now() - new Date(recent.rows[0].created_at).getTime() >= 60_000) {
        const code = createEmailCode();
        const id = randomUUID();
        await pool.query(
          `INSERT INTO email_verification_codes (id, email, purpose, code_hash, expires_at)
           VALUES ($1, $2, $3, $4, $5)`,
          [id, email, PASSWORD_RESET_PURPOSE, hashEmailCode(email, PASSWORD_RESET_PURPOSE, code), new Date(Date.now() + EMAIL_CODE_MINUTES * 60_000)],
        );
        try {
          await sendVerificationEmail({ to: email, code, expiresInMinutes: EMAIL_CODE_MINUTES, purpose: 'password_reset' });
        } catch (error) {
          await pool.query('DELETE FROM email_verification_codes WHERE id = $1', [id]);
          throw error;
        }
      }
    }
    return res.json({ success: true, message: '如果该邮箱已注册，验证码将很快送达' });
  } catch (error) {
    console.error('send password reset code error:', error);
    return res.status(500).json({ success: false, message: '验证码发送失败，请稍后重试' });
  }
});

router.post('/reset-password', async (req, res) => {
  const email = normalizeEmail(String(req.body?.email ?? ''));
  const code = String(req.body?.code ?? '').trim();
  const password = String(req.body?.password ?? '');
  if (!/^\d{6}$/.test(code) || password.length < 8) return res.status(400).json({ success: false, message: '验证码或新密码格式无效' });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query(
      `SELECT * FROM email_verification_codes
       WHERE email = $1 AND purpose = $2 AND consumed_at IS NULL
       ORDER BY created_at DESC LIMIT 1 FOR UPDATE`,
      [email, PASSWORD_RESET_PURPOSE],
    );
    const row = result.rows[0];
    const valid = row && row.attempt_count < MAX_CODE_ATTEMPTS && new Date(row.expires_at).getTime() > Date.now()
      && safeEqualHex(row.code_hash, hashEmailCode(email, PASSWORD_RESET_PURPOSE, code));
    if (!valid) {
      if (row) await client.query(`UPDATE email_verification_codes SET attempt_count = attempt_count + 1 WHERE id = $1`, [row.id]);
      await client.query('COMMIT');
      return res.status(400).json({ success: false, message: '验证码无效或已过期' });
    }
    const passwordHash = await bcrypt.hash(password, 12);
    const updated = await client.query(`UPDATE users SET password_hash = $1, updated_at = NOW() WHERE email = $2 AND status = 'active' RETURNING id`, [passwordHash, email]);
    if (updated.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(400).json({ success: false, message: '账号不存在或不可用' });
    }
    await createNotification(client, {
      recipientId: updated.rows[0].id, type: 'security', title: '密码已通过邮箱重置',
      body: '如果这不是你的操作，请立即联系管理员。', targetPath: '/profile',
    });
    await client.query(`UPDATE email_verification_codes SET consumed_at = NOW() WHERE id = $1`, [row.id]);
    await client.query('COMMIT');
    return res.json({ success: true, message: '密码已重置，请使用新密码登录' });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('reset password error:', error);
    return res.status(500).json({ success: false, message: '服务器内部错误' });
  } finally {
    client.release();
  }
});

// Verifies both email ownership and the protected cohort/director rule.
router.post('/verify-registration', async (req, res) => {
  const email = normalizeEmail(String(req.body?.email ?? ''));
  const code = String(req.body?.code ?? '').trim();
  const directorName = String(req.body?.directorName ?? '');
  const enrollmentYear = Number(req.body?.enrollmentYear);
  const genericFailure = { success: false, message: '注册核验信息不匹配或已过期' };

  if (!/^\d{6}$/.test(code) || !directorName || !validEnrollmentYear(enrollmentYear)) {
    return res.status(400).json(genericFailure);
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const codeResult = await client.query(
      `SELECT * FROM email_verification_codes
       WHERE email = $1 AND purpose = $2 AND consumed_at IS NULL
       ORDER BY created_at DESC LIMIT 1 FOR UPDATE`,
      [email, EMAIL_CODE_PURPOSE],
    );
    const row = codeResult.rows[0];
    const submittedCodeHash = hashEmailCode(email, EMAIL_CODE_PURPOSE, code);
    const codeValid = row &&
      row.attempt_count < MAX_CODE_ATTEMPTS &&
      new Date(row.expires_at).getTime() > Date.now() &&
      safeEqualHex(row.code_hash, submittedCodeHash);

    const cohortResult = await client.query(
      `SELECT id, director_name_hash FROM cohort_verification_rules
       WHERE enrollment_year = $1 AND status = 'active'`,
      [enrollmentYear],
    );
    const cohort = cohortResult.rows[0];
    const directorHash = hashDirectorName(directorName);
    const directorValid = cohort && safeEqualHex(cohort.director_name_hash, directorHash);

    if (!codeValid || !directorValid) {
      if (row) {
        await client.query(
          'UPDATE email_verification_codes SET attempt_count = attempt_count + 1 WHERE id = $1',
          [row.id],
        );
      }
      await client.query('COMMIT');
      return res.status(400).json(genericFailure);
    }

    const ticket = createRegistrationTicket();
    const now = new Date();
    await client.query(
      'UPDATE email_verification_codes SET consumed_at = $1 WHERE id = $2',
      [now, row.id],
    );
    await client.query(
      `INSERT INTO registration_verifications
       (id, email, enrollment_year, email_verified_at, director_verified_at,
        verification_ticket_hash, expires_at)
       VALUES ($1, $2, $3, $4, $4, $5, $6)`,
      [
        randomUUID(),
        email,
        enrollmentYear,
        now,
        hashRegistrationTicket(ticket),
        new Date(Date.now() + REGISTRATION_TICKET_MINUTES * 60_000),
      ],
    );
    await client.query('COMMIT');
    return res.json({ success: true, message: '身份核验成功', registrationTicket: ticket });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('registration verification error:', error);
    return res.status(500).json({ success: false, message: '服务器内部错误' });
  } finally {
    client.release();
  }
});

router.post('/register', async (req, res) => {
  const email = normalizeEmail(String(req.body?.email ?? ''));
  const nickname = String(req.body?.nickname ?? req.body?.username ?? '').trim();
  const password = String(req.body?.password ?? '');
  const realName = String(req.body?.realName ?? '').trim();
  const gender = String(req.body?.gender ?? 'undisclosed');
  const enrollmentYear = Number(req.body?.enrollmentYear);
  const registrationTicket = String(req.body?.registrationTicket ?? '');

  if (nickname.length < 2 || nickname.length > 100)
    return res.status(400).json({ success: false, message: '昵称长度需要在 2 到 100 个字符之间' });
  if (password.length < 8)
    return res.status(400).json({ success: false, message: '密码至少需要 8 位' });
  if (!realName || realName.length > 100)
    return res.status(400).json({ success: false, message: '请输入真实姓名' });
  if (!validGender(gender) || !validEnrollmentYear(enrollmentYear) || !registrationTicket)
    return res.status(400).json({ success: false, message: '注册信息不完整' });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const verification = await client.query(
      `SELECT * FROM registration_verifications
       WHERE verification_ticket_hash = $1 AND email = $2 AND enrollment_year = $3
         AND consumed_at IS NULL AND expires_at > NOW()
       FOR UPDATE`,
      [hashRegistrationTicket(registrationTicket), email, enrollmentYear],
    );
    if (verification.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(400).json({ success: false, message: '注册凭证无效或已过期，请重新核验' });
    }

    const duplicate = await client.query('SELECT id FROM users WHERE email = $1', [email]);
    if (duplicate.rows.length > 0) {
      await client.query('ROLLBACK');
      return res.status(400).json({ success: false, message: '该邮箱已注册' });
    }

    const id = randomUUID();
    const now = new Date();
    const passwordHash = await bcrypt.hash(password, 12);
    await client.query(
      `INSERT INTO users
       (id, username, nickname, email, password_hash, role, real_name, gender,
        enrollment_year, email_verified_at, identity_verified_at, status, created_at, updated_at)
       VALUES ($1, $2, $2, $3, $4, 'user', $5, $6, $7, $8, $8, 'active', $8, $8)`,
      [id, nickname, email, passwordHash, realName, gender, enrollmentYear, now],
    );
    await client.query(
      'UPDATE registration_verifications SET consumed_at = $1 WHERE id = $2',
      [now, verification.rows[0].id],
    );
    await createNotification(client, {
      recipientId: id, type: 'welcome', title: '欢迎加入求学指南酱',
      body: '你可以在论坛参与讨论，也可以在个人中心管理资料和查看通知。', targetPath: '/profile',
      sourceKey: `welcome:${id}`,
    });
    await client.query('COMMIT');

    const user = {
      id,
      username: nickname,
      nickname,
      email,
      role: 'user' as UserRole,
      real_name: realName,
      gender,
      enrollment_year: enrollmentYear,
      avatar: '',
      grade: '',
      bio: '',
      identity_verified_at: now,
      created_at: now,
    };
    return res.status(201).json({
      success: true,
      message: '注册成功',
      token: issueToken({ id, nickname, role: 'user' }),
      user: publicUser(user),
    });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('register error:', error);
    return res.status(500).json({ success: false, message: '服务器内部错误' });
  } finally {
    client.release();
  }
});

router.post('/login', async (req, res) => {
  const email = normalizeEmail(String(req.body?.email ?? ''));
  const password = String(req.body?.password ?? '');
  try {
    const { rows } = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
    const user = rows[0];
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(400).json({ success: false, message: '邮箱或密码错误' });
    }
    if (user.status !== 'active') {
      return res.status(403).json({ success: false, message: '账号已被停用' });
    }
    const role: UserRole = user.role === 'admin' ? 'admin' : 'user';
    return res.json({
      success: true,
      message: '登录成功',
      token: issueToken({ id: user.id, nickname: user.nickname || user.username, role }),
      user: publicUser(user),
    });
  } catch (error) {
    console.error('login error:', error);
    return res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

router.get('/me', authenticate, async (req: AuthRequest, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM users WHERE id = $1', [req.userId]);
    if (rows.length === 0) return res.status(404).json({ message: '用户不存在' });
    return res.json(publicUser(rows[0]));
  } catch (error) {
    console.error('me error:', error);
    return res.status(500).json({ message: '服务器内部错误' });
  }
});

router.put('/me', authenticate, async (req: AuthRequest, res) => {
  const data = req.body as { nickname?: string; username?: string; avatar?: string; bio?: string };
  const nickname = data.nickname ?? data.username;
  if (nickname !== undefined && (nickname.trim().length < 2 || nickname.trim().length > 100))
    return res.status(400).json({ success: false, message: '昵称长度需要在 2 到 100 个字符之间' });

  const clauses: string[] = [];
  const values: unknown[] = [];
  const add = (sql: string, value: unknown) => {
    values.push(value);
    clauses.push(`${sql} = $${values.length}`);
  };
  if (nickname !== undefined) {
    add('nickname', nickname.trim());
    add('username', nickname.trim());
  }
  if (data.avatar !== undefined) add('avatar', data.avatar);
  if (data.bio !== undefined) add('bio', data.bio);
  if (clauses.length === 0)
    return res.status(400).json({ success: false, message: '没有要更新的字段' });

  values.push(req.userId);
  try {
    const { rows } = await pool.query(
      `UPDATE users SET ${clauses.join(', ')}, updated_at = NOW()
       WHERE id = $${values.length} RETURNING *`,
      values,
    );
    return res.json({ success: true, message: '资料更新成功', user: publicUser(rows[0]) });
  } catch (error) {
    console.error('update profile error:', error);
    return res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

router.put('/password', authenticate, async (req: AuthRequest, res) => {
  const currentPassword = String(req.body?.currentPassword ?? '');
  const newPassword = String(req.body?.newPassword ?? '');
  if (newPassword.length < 8 || currentPassword === newPassword) return res.status(400).json({ success: false, message: '新密码至少 8 位且不能与原密码相同' });
  try {
    const { rows } = await pool.query(`SELECT password_hash FROM users WHERE id = $1`, [req.userId]);
    if (!rows[0] || !(await bcrypt.compare(currentPassword, rows[0].password_hash))) return res.status(400).json({ success: false, message: '当前密码错误' });
    await pool.query(`UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2`, [await bcrypt.hash(newPassword, 12), req.userId]);
    await createNotification(pool, {
      recipientId: req.userId, type: 'security', title: '密码已修改',
      body: '如果这不是你的操作，请立即使用找回密码并联系管理员。', targetPath: '/profile',
    });
    return res.json({ success: true, message: '密码修改成功' });
  } catch (error) {
    console.error('change password error:', error);
    return res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

router.delete('/me', authenticate, async (req: AuthRequest, res) => {
  const password = String(req.body?.password ?? '');
  try {
    const { rows } = await pool.query(`SELECT password_hash FROM users WHERE id = $1`, [req.userId]);
    if (!rows[0] || !(await bcrypt.compare(password, rows[0].password_hash))) return res.status(400).json({ success: false, message: '密码错误，无法注销账号' });
    await pool.query(`UPDATE users SET status = 'deleted', updated_at = NOW() WHERE id = $1`, [req.userId]);
    return res.json({ success: true, message: '账号已注销' });
  } catch (error) {
    console.error('delete account error:', error);
    return res.status(500).json({ success: false, message: '服务器内部错误' });
  }
});

export default router;
