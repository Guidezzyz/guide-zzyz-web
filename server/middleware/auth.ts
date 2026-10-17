import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import pool from '../db';

const JWT_SECRET = process.env.JWT_SECRET ?? 'guide-zzyz-dev-secret-change-in-prod';

export type UserRole = 'user' | 'admin';

export interface AuthRequest extends Request {
  userId?: string;
  username?: string;
  role?: UserRole;
}

interface TokenPayload {
  userId: string;
  username: string;
  role?: UserRole;
}

export async function authenticate(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  const token = req.headers.authorization?.split(' ')[1];

  if (!token) {
    res.status(401).json({ message: '未登录，请先登录' });
    return;
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as TokenPayload;
    const { rows } = await pool.query(`SELECT nickname, role, status FROM users WHERE id = $1`, [decoded.userId]);
    if (rows.length === 0 || rows[0].status !== 'active') {
      res.status(401).json({ message: '账号不存在或已停用' });
      return;
    }
    req.userId = decoded.userId;
    req.username = rows[0].nickname;
    req.role = rows[0].role === 'admin' ? 'admin' : 'user';
    next();
  } catch {
    res.status(401).json({ message: '登录已过期，请重新登录' });
  }
}

export async function optionalAuthenticate(req: AuthRequest, _res: Response, next: NextFunction): Promise<void> {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) {
    next();
    return;
  }
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as TokenPayload;
    const { rows } = await pool.query(`SELECT nickname, role, status FROM users WHERE id = $1`, [decoded.userId]);
    if (rows.length > 0 && rows[0].status === 'active') {
      req.userId = decoded.userId;
      req.username = rows[0].nickname;
      req.role = rows[0].role === 'admin' ? 'admin' : 'user';
    }
  } catch {
    // Public forum reads remain available when an old token has expired.
  }
  next();
}

export async function requireAdmin(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  if (!req.userId) {
    res.status(401).json({ message: '未登录，请先登录' });
    return;
  }

  try {
    const { rows } = await pool.query(
      `SELECT role, status FROM users WHERE id = $1`,
      [req.userId],
    );
    if (rows.length === 0 || rows[0].role !== 'admin' || rows[0].status !== 'active') {
      res.status(403).json({ message: '需要管理员权限' });
      return;
    }
    req.role = 'admin';
    next();
  } catch (error) {
    console.error('admin authorization error:', error);
    res.status(500).json({ message: '服务器内部错误' });
  }
}
