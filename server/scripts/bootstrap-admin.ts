import bcrypt from 'bcryptjs';
import { randomUUID } from 'crypto';
import pool from '../db';
import { normalizeEmail } from '../security/verification';

async function main(): Promise<void> {
  const email = normalizeEmail(process.env.ADMIN_EMAIL ?? '');
  const password = process.env.ADMIN_PASSWORD ?? '';
  const nickname = (process.env.ADMIN_NICKNAME ?? '').trim();
  const realName = (process.env.ADMIN_REAL_NAME ?? '').trim();

  if (!email || password.length < 12 || nickname.length < 2 || !realName) {
    throw new Error(
      'Set ADMIN_EMAIL, ADMIN_PASSWORD (12+ chars), ADMIN_NICKNAME and ADMIN_REAL_NAME',
    );
  }

  const existing = await pool.query('SELECT id, role FROM users WHERE email = $1', [email]);
  if (existing.rows.length > 0) {
    await pool.query(
      `UPDATE users SET role = 'admin', status = 'active', email_verified_at = NOW(),
       identity_verified_at = NOW(), updated_at = NOW() WHERE id = $1`,
      [existing.rows[0].id],
    );
    console.log(`Promoted existing account ${email} to admin`);
    return;
  }

  const passwordHash = await bcrypt.hash(password, 12);
  await pool.query(
    `INSERT INTO users
     (id, username, nickname, email, password_hash, role, real_name, gender,
      email_verified_at, identity_verified_at, status)
     VALUES ($1, $2, $2, $3, $4, 'admin', $5, 'undisclosed', NOW(), NOW(), 'active')`,
    [randomUUID(), nickname, email, passwordHash, realName],
  );
  console.log(`Created initial admin ${email}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
