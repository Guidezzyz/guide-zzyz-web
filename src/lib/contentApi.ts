export interface PostSummary {
  slug: string;
  title: string;
  excerpt: string;
  tags: string[];
  createdAt: string;
  views: number;
}

export interface ContentPost extends PostSummary {
  content: string;
}

export interface PostInput {
  slug: string;
  title: string;
  excerpt: string;
  tags: string[];
  content: string;
}

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? "/api").replace(/\/+$/, "");
const ADMIN_TOKEN_KEY = "guide_admin_token";

export function getAdminToken(): string | null {
  return sessionStorage.getItem(ADMIN_TOKEN_KEY);
}

export function clearAdminToken(): void {
  sessionStorage.removeItem(ADMIN_TOKEN_KEY);
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  authenticated = false,
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (authenticated) {
    const token = getAdminToken();
    if (token) headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const responseText = await response.text();
  let data: unknown;
  if (responseText) {
    try {
      data = JSON.parse(responseText);
    } catch {
      throw new Error(`服务器返回了无法识别的响应（${response.status}）`);
    }
  }

  if (!response.ok) {
    const message =
      typeof data === "object" &&
      data !== null &&
      "message" in data &&
      typeof data.message === "string"
        ? data.message
        : `请求失败（${response.status}）`;
    throw new Error(message);
  }
  return data as T;
}

export const contentApi = {
  listPosts: (tag?: string) => {
    const query = tag ? `?tag=${encodeURIComponent(tag)}` : "";
    return request<PostSummary[]>(`/posts${query}`);
  },
  getPost: (slug: string) => request<ContentPost>(`/posts/${encodeURIComponent(slug)}`),
  recordView: (slug: string) =>
    request<{ views: number }>(`/posts/${encodeURIComponent(slug)}/views`, {
      method: "POST",
    }),
  getAdminSetup: () =>
    request<{ registrationAvailable: boolean }>("/admin/setup"),
  registerAdmin: (data: {
    username: string;
    password: string;
    registrationKey?: string;
  }) =>
    request<{ message: string }>("/admin/register", {
      method: "POST",
      body: JSON.stringify(data),
    }, true),
  loginAdmin: (username: string, password: string) =>
    request<{ token: string; username: string }>("/admin/login", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    }),
  listAdminPosts: () => request<PostSummary[]>("/admin/posts", {}, true),
  getAdminPost: (slug: string) =>
    request<ContentPost>(`/admin/posts/${encodeURIComponent(slug)}`, {}, true),
  createPost: (post: PostInput) =>
    request<PostSummary>(
      "/admin/posts",
      { method: "POST", body: JSON.stringify(post) },
      true,
    ),
  updatePost: (slug: string, post: Omit<PostInput, "slug">) =>
    request<PostSummary>(
      `/admin/posts/${encodeURIComponent(slug)}`,
      { method: "PUT", body: JSON.stringify(post) },
      true,
    ),
};
