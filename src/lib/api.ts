/**
 * api.ts — 封装所有与后端的 HTTP 通信
 * 替代原来基于 localStorage 的 storage.ts
 */

import type { User, Post } from '../types/auth';

const API_BASE = '/api';

// ── Token 管理 ────────────────────────────────────────────────────────────────
export function getToken(): string | null {
  return localStorage.getItem('auth_token');
}

export function setToken(token: string | null): void {
  if (token) {
    localStorage.setItem('auth_token', token);
  } else {
    localStorage.removeItem('auth_token');
  }
}

// ── 通用请求封装 ──────────────────────────────────────────────────────────────
async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res  = await fetch(`${API_BASE}${url}`, { ...options, headers });
  const data = await res.json();

  if (!res.ok) {
    // 将服务器返回的错误对象抛出，供调用方 catch
    throw data as { message?: string; success?: boolean };
  }
  return data as T;
}

// ── 公开的用户类型（不含密码）────────────────────────────────────────────────
export type UserPublic = Omit<User, 'password'>;

interface AuthResponse {
  success:  boolean;
  message:  string;
  token?:   string;
  user?:    UserPublic;
}

// ── Auth API ──────────────────────────────────────────────────────────────────
export const authAPI = {
  /** 注册 */
  register: (data: {
    username: string;
    nickname: string;
    email:    string;
    password: string;
    realName: string;
    gender: 'male' | 'female' | 'other' | 'undisclosed';
    enrollmentYear: number;
    registrationTicket: string;
  }): Promise<AuthResponse> =>
    request<AuthResponse>('/auth/register', {
      method: 'POST',
      body:   JSON.stringify(data),
    }),

  /** 发送注册邮箱验证码 */
  sendEmailCode: (email: string): Promise<{ success: boolean; message: string }> =>
    request('/auth/email-code', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),

  /** 核验邮箱验证码及入学年份对应的段长 */
  verifyRegistration: (data: {
    email: string;
    code: string;
    enrollmentYear: number;
    directorName: string;
  }): Promise<{ success: boolean; message: string; registrationTicket: string }> =>
    request('/auth/verify-registration', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  /** 登录 */
  login: (email: string, password: string): Promise<AuthResponse> =>
    request<AuthResponse>('/auth/login', {
      method: 'POST',
      body:   JSON.stringify({ email, password }),
    }),

  /** 获取当前登录用户信息（需 token） */
  me: (): Promise<UserPublic> =>
    request<UserPublic>('/auth/me'),

  /** 更新当前用户资料（需 token） */
  updateProfile: (
    data: Partial<Pick<User, 'username' | 'avatar' | 'grade' | 'bio'>>,
  ): Promise<AuthResponse & { user?: UserPublic }> =>
    request<AuthResponse & { user?: UserPublic }>('/auth/me', {
      method: 'PUT',
      body:   JSON.stringify(data),
    }),
};

// ── Posts API ─────────────────────────────────────────────────────────────────
export const postsAPI = {
  /** 获取当前用户的投稿列表（需 token） */
  getMyPosts: (): Promise<Post[]> =>
    request<Post[]>('/posts'),

  /** 新增投稿记录（需 token） */
  addPost: (data: {
    category: string;
    fileName: string;
    fileSize: number;
  }): Promise<Post> =>
    request<Post>('/posts', {
      method: 'POST',
      body:   JSON.stringify(data),
    }),
};

export interface ForumPostSummary {
  number: string;
  title: string;
  authorLabel: string;
  authorAvatar: string;
  isAnonymous: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ForumPostDetail extends ForumPostSummary {
  content: string;
  canEdit: boolean;
}

export interface ForumComment {
  id: string;
  floor: number;
  parentId: string | null;
  parentFloor: number | null;
  authorLabel: string;
  authorAvatar: string;
  isAnonymous: boolean;
  isOriginalPoster: boolean;
  content: string | null;
  deleted: boolean;
  canEdit: boolean;
  createdAt: string;
  updatedAt: string;
}

export const forumAPI = {
  listPosts: (page = 1, pageSize = 20, keyword = ''): Promise<{
    items: ForumPostSummary[];
    page: number;
    pageSize: number;
    total: number;
  }> => request(`/forum/posts?page=${page}&pageSize=${pageSize}&keyword=${encodeURIComponent(keyword)}`),

  getPost: (number: string): Promise<ForumPostDetail> =>
    request(`/forum/posts/${number}`),

  createPost: (data: { title: string; content: string; isAnonymous: boolean }): Promise<ForumPostDetail> =>
    request('/forum/posts', { method: 'POST', body: JSON.stringify(data) }),

  updatePost: (number: string, data: { title: string; content: string }): Promise<{ success: boolean }> =>
    request(`/forum/posts/${number}`, { method: 'PATCH', body: JSON.stringify(data) }),

  deletePost: (number: string): Promise<{ success: boolean }> =>
    request(`/forum/posts/${number}`, { method: 'DELETE' }),

  listComments: (number: string): Promise<ForumComment[]> =>
    request(`/forum/posts/${number}/comments`),

  createComment: (number: string, data: { content: string; parentId: string | null; isAnonymous: boolean }): Promise<ForumComment> =>
    request(`/forum/posts/${number}/comments`, { method: 'POST', body: JSON.stringify(data) }),

  updateComment: (id: string, content: string): Promise<{ success: boolean }> =>
    request(`/forum/comments/${id}`, { method: 'PATCH', body: JSON.stringify({ content }) }),

  deleteComment: (id: string): Promise<{ success: boolean }> =>
    request(`/forum/comments/${id}`, { method: 'DELETE' }),
};

export interface AdminForumPost {
  number: string;
  title: string;
  content: string;
  isAnonymous: boolean;
  status: string;
  author: {
    id: string;
    nickname: string;
    realName: string;
    email: string;
    enrollmentYear: number | null;
  };
  createdAt: string;
  updatedAt: string;
}

export interface AdminForumComment {
  id: string;
  floor: number;
  publicLabel: string;
  content: string;
  isAnonymous: boolean;
  status: string;
  author: AdminForumPost['author'];
  createdAt: string;
}

export const adminForumAPI = {
  listPosts: (page = 1): Promise<AdminForumPost[]> =>
    request(`/admin/forum/posts?page=${page}&pageSize=50`),
  listComments: (number: string): Promise<AdminForumComment[]> =>
    request(`/admin/forum/posts/${number}/comments`),
  setPostStatus: (number: string, status: 'published' | 'hidden' | 'deleted_by_admin'): Promise<{ success: boolean }> =>
    request(`/admin/forum/posts/${number}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  setCommentStatus: (id: string, status: 'published' | 'hidden' | 'deleted_by_admin'): Promise<{ success: boolean }> =>
    request(`/admin/forum/comments/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
};
