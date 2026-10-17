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
  const headers: Record<string, string> = { ...(options.headers as Record<string, string>) };
  if (!(options.body instanceof FormData)) headers['Content-Type'] = 'application/json';
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res  = await fetch(`${API_BASE}${url}`, { ...options, headers });
  const text = await res.text();
  const data = text ? JSON.parse(text) : {};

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

  sendPasswordResetCode: (email: string): Promise<{ success: boolean; message: string }> =>
    request('/auth/password-reset-code', { method: 'POST', body: JSON.stringify({ email }) }),

  resetPassword: (email: string, code: string, password: string): Promise<{ success: boolean; message: string }> =>
    request('/auth/reset-password', { method: 'POST', body: JSON.stringify({ email, code, password }) }),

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
    data: Partial<Pick<User, 'username' | 'avatar' | 'bio'>>,
  ): Promise<AuthResponse & { user?: UserPublic }> =>
    request<AuthResponse & { user?: UserPublic }>('/auth/me', {
      method: 'PUT',
      body:   JSON.stringify(data),
    }),

  changePassword: (currentPassword: string, newPassword: string): Promise<{ success: boolean; message: string }> =>
    request('/auth/password', { method: 'PUT', body: JSON.stringify({ currentPassword, newPassword }) }),

  deleteAccount: (password: string): Promise<{ success: boolean; message: string }> =>
    request('/auth/me', { method: 'DELETE', body: JSON.stringify({ password }) }),
};

// ── Posts API ─────────────────────────────────────────────────────────────────
export const postsAPI = {
  /** 获取当前用户的投稿列表（需 token） */
  getMyPosts: (): Promise<Post[]> =>
    request<Post[]>('/posts'),

  /** 上传真实投稿文件（需 token） */
  addPost: (data: { category: string; file: File }, onProgress?: (percent: number) => void): Promise<Post> =>
    new Promise((resolve, reject) => {
      const form = new FormData();
      form.append('category', data.category);
      form.append('file', data.file);
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${API_BASE}/posts`);
      const token = getToken();
      if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) onProgress?.(Math.round((event.loaded / event.total) * 100));
      };
      xhr.onload = () => {
        let body: unknown = {};
        try { body = xhr.responseText ? JSON.parse(xhr.responseText) : {}; } catch { body = { message: '服务器返回了无效响应' }; }
        if (xhr.status >= 200 && xhr.status < 300) resolve(body as Post);
        else reject(body);
      };
      xhr.onerror = () => reject({ message: '网络连接失败，请稍后重试' });
      xhr.send(form);
    }),
};

export interface ForumPostSummary {
  number: string;
  title: string;
  content: string;
  tags: string[];
  images: string[];
  authorLabel: string;
  authorAvatar: string;
  enrollmentYear: number | null;
  isAnonymous: boolean;
  canEdit: boolean;
  likeCount: number;
  bookmarkCount: number;
  floorCount: number;
  liked: boolean;
  bookmarked: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ForumPostDetail extends ForumPostSummary {
}

export interface ForumPostInput {
  title: string;
  content: string;
  tags: string[];
  images: string[];
  isAnonymous: boolean;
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
  listTags: (): Promise<{ tags: string[] }> => request('/forum/tags'),

  listPosts: (page = 1, pageSize = 20, keyword = ''): Promise<{
    items: ForumPostSummary[];
    page: number;
    pageSize: number;
    total: number;
  }> => request(`/forum/posts?page=${page}&pageSize=${pageSize}&keyword=${encodeURIComponent(keyword)}`),

  getPost: (number: string): Promise<ForumPostDetail> =>
    request(`/forum/posts/${number}`),

  createPost: (data: ForumPostInput): Promise<ForumPostDetail> =>
    request('/forum/posts', { method: 'POST', body: JSON.stringify(data) }),

  updatePost: (number: string, data: Omit<ForumPostInput, 'isAnonymous'>): Promise<{ success: boolean }> =>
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

  setLiked: (number: string, active: boolean): Promise<{ active: boolean; count: number }> =>
    request(`/forum/posts/${number}/like`, { method: active ? 'PUT' : 'DELETE' }),

  setBookmarked: (number: string, active: boolean): Promise<{ active: boolean; count: number }> =>
    request(`/forum/posts/${number}/bookmark`, { method: active ? 'PUT' : 'DELETE' }),

  report: (data: {
    targetType: 'post' | 'comment';
    targetId: string;
    reason: 'spam' | 'abuse' | 'privacy' | 'misinformation' | 'other';
    details: string;
  }): Promise<{ success: boolean; message: string }> =>
    request('/forum/reports', { method: 'POST', body: JSON.stringify(data) }),
};

export interface ProfileStats {
  submissionCount: number;
  forumPostCount: number;
  bookmarkCount: number;
  likesReceived: number;
}

export interface ProfileOverview {
  stats: ProfileStats;
  forumPosts: ForumPostSummary[];
  bookmarks: ForumPostSummary[];
}

export const profileAPI = {
  overview: (): Promise<ProfileOverview> => request('/profile/overview'),
  contactAdmin: (subject: string, message: string): Promise<{ success: boolean; message: string }> =>
    request('/profile/contact-admin', { method: 'POST', body: JSON.stringify({ subject, message }) }),
  activity: (): Promise<ProfileActivity> => request('/profile/activity'),
};

export interface ProfileActivity {
  messages: Array<{ id: string; subject: string; message: string; status: string; adminResponse: string; respondedAt: string | null; createdAt: string }>;
  reports: Array<{ id: string; reason: string; details: string; status: string; targetType: 'post' | 'comment'; postNumber: string; floor: number | null; createdAt: string }>;
}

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

export interface AdminForumReport {
  id: string;
  reason: string;
  details: string;
  status: 'open' | 'resolved' | 'dismissed';
  targetType: 'post' | 'comment';
  postNumber: string;
  commentId: string | null;
  floor: number | null;
  postTitle: string;
  targetContent: string;
  reporter: { nickname: string; realName: string };
  author: { nickname: string; realName: string };
  createdAt: string;
}

export interface AdminUser {
  id: string;
  nickname: string;
  email: string;
  role: 'user' | 'admin';
  realName: string;
  gender: string;
  enrollmentYear: number | null;
  status: 'active' | 'disabled' | 'deleted';
  createdAt: string;
  updatedAt: string;
}

export interface CohortRule {
  id: string;
  enrollmentYear: number;
  status: 'active' | 'disabled';
  createdAt: string;
  updatedAt: string;
}

export interface AdminContactMessage {
  id: string;
  subject: string;
  message: string;
  status: 'open' | 'resolved';
  adminResponse: string;
  respondedAt: string | null;
  user: { id: string; nickname: string; realName: string; email: string; enrollmentYear: number | null };
  createdAt: string;
  updatedAt: string;
}

export interface AdminSubmission {
  id: string;
  category: string;
  fileName: string;
  fileSize: number;
  mimeType: string | null;
  submittedAt: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewedAt: string | null;
  reviewNote: string;
  author: { id: string; nickname: string; realName: string; email: string; enrollmentYear: number | null };
  reviewer: { nickname: string; realName: string } | null;
}

export interface AdminAuditLog {
  id: string;
  action: string;
  targetType: string;
  targetId: string | null;
  metadata: Record<string, unknown>;
  admin: { nickname: string; realName: string };
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  kind: 'notification' | 'announcement';
  type: string;
  title: string;
  body: string;
  targetPath: string;
  metadata: Record<string, unknown>;
  read: boolean;
  pinned: boolean;
  createdAt: string;
}

export const notificationsAPI = {
  list: (): Promise<{ items: NotificationItem[]; unreadCount: number }> => request('/notifications'),
  unreadCount: (): Promise<{ count: number }> => request('/notifications/unread-count'),
  markRead: (kind: NotificationItem['kind'], id: string): Promise<{ success: boolean }> =>
    request(`/notifications/${kind}/${id}/read`, { method: 'PATCH' }),
  markAllRead: (): Promise<{ success: boolean }> => request('/notifications/read-all', { method: 'POST' }),
};

export interface AdminAnnouncement {
  id: string;
  title: string;
  content: string;
  audience: 'all' | 'cohort';
  enrollmentYear: number | null;
  status: 'draft' | 'published' | 'withdrawn';
  isPinned: boolean;
  publishAt: string | null;
  expiresAt: string | null;
  readCount: number;
  author: { nickname: string; realName: string };
  createdAt: string;
  updatedAt: string;
}

export interface AnnouncementInput {
  title: string;
  content: string;
  audience: 'all' | 'cohort';
  enrollmentYear: number | null;
  status: 'draft' | 'published' | 'withdrawn';
  isPinned: boolean;
  publishAt: string | null;
  expiresAt: string | null;
}

export const adminForumAPI = {
  listAnnouncements: (): Promise<AdminAnnouncement[]> => request('/admin/announcements'),
  createAnnouncement: (data: AnnouncementInput): Promise<{ id: string; success: boolean }> =>
    request('/admin/announcements', { method: 'POST', body: JSON.stringify(data) }),
  updateAnnouncement: (id: string, data: AnnouncementInput): Promise<{ success: boolean }> =>
    request(`/admin/announcements/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  listSubmissions: (): Promise<AdminSubmission[]> => request('/admin/submissions'),
  reviewSubmission: (id: string, status: AdminSubmission['status'], reviewNote: string): Promise<{ success: boolean }> =>
    request(`/admin/submissions/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status, reviewNote }) }),
  downloadSubmission: async (id: string, fileName: string): Promise<void> => {
    const headers: Record<string, string> = {};
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    const response = await fetch(`${API_BASE}/admin/submissions/${id}/file`, { headers });
    if (!response.ok) {
      let error: { message?: string } = {};
      try { error = await response.json(); } catch { /* use fallback below */ }
      throw { message: error.message ?? '文件下载失败' };
    }
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement('a');
    link.href = url; link.download = fileName; document.body.appendChild(link); link.click(); link.remove();
    URL.revokeObjectURL(url);
  },
  listUsers: (keyword = ''): Promise<AdminUser[]> => request(`/admin/users?keyword=${encodeURIComponent(keyword)}`),
  setUserStatus: (id: string, status: 'active' | 'disabled'): Promise<{ success: boolean }> =>
    request(`/admin/users/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  listCohortRules: (): Promise<CohortRule[]> => request('/admin/cohort-rules'),
  saveCohortRule: (enrollmentYear: number, directorName: string): Promise<CohortRule> =>
    request(`/admin/cohort-rules/${enrollmentYear}`, { method: 'PUT', body: JSON.stringify({ directorName }) }),
  setCohortRuleStatus: (enrollmentYear: number, status: 'active' | 'disabled'): Promise<{ success: boolean }> =>
    request(`/admin/cohort-rules/${enrollmentYear}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  importCohortRules: (rules: Array<{ enrollmentYear: number; directorName: string }>): Promise<{ success: boolean; imported: number }> =>
    request('/admin/cohort-rules/import', { method: 'POST', body: JSON.stringify({ rules }) }),
  createAdmin: (data: { email: string; nickname: string; realName: string; temporaryPassword: string }): Promise<AdminUser> =>
    request('/admin/users/admin', { method: 'POST', body: JSON.stringify(data) }),
  listContactMessages: (): Promise<AdminContactMessage[]> => request('/admin/contact-messages'),
  respondContactMessage: (id: string, status: 'open' | 'resolved', response = ''): Promise<{ success: boolean }> =>
    request(`/admin/contact-messages/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status, response }) }),
  listAuditLogs: (): Promise<AdminAuditLog[]> => request('/admin/audit-logs'),
  listReports: (): Promise<AdminForumReport[]> => request('/admin/forum/reports'),
  setReportStatus: (id: string, status: 'open' | 'resolved' | 'dismissed'): Promise<{ success: boolean }> =>
    request(`/admin/forum/reports/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  listPosts: (page = 1): Promise<AdminForumPost[]> =>
    request(`/admin/forum/posts?page=${page}&pageSize=50`),
  listComments: (number: string): Promise<AdminForumComment[]> =>
    request(`/admin/forum/posts/${number}/comments`),
  setPostStatus: (number: string, status: 'published' | 'hidden' | 'deleted_by_admin'): Promise<{ success: boolean }> =>
    request(`/admin/forum/posts/${number}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  setCommentStatus: (id: string, status: 'published' | 'hidden' | 'deleted_by_admin'): Promise<{ success: boolean }> =>
    request(`/admin/forum/comments/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
};
