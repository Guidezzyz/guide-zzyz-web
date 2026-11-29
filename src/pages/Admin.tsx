import { useCallback, useEffect, useState } from "react";
import {
  clearAdminToken,
  contentApi,
  getAdminToken,
  type ContentPost,
  type PostInput,
  type PostSummary,
} from "../lib/contentApi";

interface EditorValues {
  slug: string;
  title: string;
  excerpt: string;
  tags: string;
  content: string;
}

const emptyEditor: EditorValues = {
  slug: "",
  title: "",
  excerpt: "",
  tags: "",
  content: "",
};

function toPostInput(editor: EditorValues): PostInput {
  return {
    slug: editor.slug.trim(),
    title: editor.title.trim(),
    excerpt: editor.excerpt.trim(),
    tags: editor.tags.split(/[,\n，]/).map((tag) => tag.trim()).filter(Boolean),
    content: editor.content,
  };
}

function titleFromMarkdown(markdown: string): string {
  const frontMatterTitle = markdown.match(/^title:\s*["']?(.+?)["']?\s*$/m)?.[1];
  if (frontMatterTitle) return frontMatterTitle;
  return markdown.match(/^#\s+(.+)$/m)?.[1]?.trim() ?? "";
}

function tagsFromMarkdown(markdown: string): string {
  const frontMatter = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)?.[1];
  if (!frontMatter) return "";
  const blockTags = frontMatter.match(/^tags:\s*\r?\n((?:\s+-\s+.+\r?\n?)+)/m)?.[1];
  if (blockTags) {
    return blockTags
      .split(/\r?\n/)
      .map((line) => line.replace(/^\s*-\s*/, "").trim().replace(/^["']|["']$/g, ""))
      .filter(Boolean)
      .join(", ");
  }
  const inlineTags = frontMatter.match(/^tags:\s*\[([^\]]*)\]\s*$/m)?.[1];
  if (inlineTags !== undefined) {
    return inlineTags.split(",").map((tag) => tag.trim().replace(/^["']|["']$/g, "")).filter(Boolean).join(", ");
  }
  return frontMatter.match(/^tags:\s*(.+)$/m)?.[1]?.trim().replace(/^["']|["']$/g, "") ?? "";
}

function slugFromTitle(title: string): string {
  const slug = title
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return slug || `post-${Date.now()}`;
}

export default function Admin() {
  const [registrationAvailable, setRegistrationAvailable] = useState(false);
  const [setupLoading, setSetupLoading] = useState(true);
  const [isLoggedIn, setIsLoggedIn] = useState(Boolean(getAdminToken()));
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [registrationKey, setRegistrationKey] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [posts, setPosts] = useState<PostSummary[]>([]);
  const [editor, setEditor] = useState<EditorValues>(emptyEditor);
  const [editingSlug, setEditingSlug] = useState<string | null>(null);
  const [showNewAdminForm, setShowNewAdminForm] = useState(false);
  const [newAdminUsername, setNewAdminUsername] = useState("");
  const [newAdminPassword, setNewAdminPassword] = useState("");

  useEffect(() => {
    contentApi.getAdminSetup()
      .then(({ registrationAvailable: available }) => setRegistrationAvailable(available))
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "无法连接服务"))
      .finally(() => setSetupLoading(false));
  }, []);

  const refreshPosts = useCallback(async () => {
    const result = await contentApi.listAdminPosts();
    setPosts(result);
  }, []);

  useEffect(() => {
    if (!isLoggedIn) return;
    refreshPosts().catch((cause: unknown) => {
      clearAdminToken();
      setIsLoggedIn(false);
      setError(cause instanceof Error ? cause.message : "无法加载文章");
    });
  }, [isLoggedIn, refreshPosts]);

  const handleLogin = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const result = await contentApi.loginAdmin(username, password);
      sessionStorage.setItem("guide_admin_token", result.token);
      setIsLoggedIn(true);
      setPassword("");
      setNotice(`已登录：${result.username}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "管理员登录失败");
    } finally {
      setBusy(false);
    }
  };

  const handleBootstrap = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      await contentApi.registerAdmin({ username, password, registrationKey });
      setRegistrationAvailable(false);
      setRegistrationKey("");
      setPassword("");
      setNotice("管理员账号已创建，请使用新账号登录。");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "管理员注册失败");
    } finally {
      setBusy(false);
    }
  };

  const handleCreateAdmin = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      await contentApi.registerAdmin({
        username: newAdminUsername,
        password: newAdminPassword,
      });
      setNewAdminUsername("");
      setNewAdminPassword("");
      setShowNewAdminForm(false);
      setNotice("管理员账号已创建。");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "管理员注册失败");
    } finally {
      setBusy(false);
    }
  };

  const loadPost = async (slug: string) => {
    setError("");
    setBusy(true);
    try {
      const post: ContentPost = await contentApi.getAdminPost(slug);
      setEditingSlug(slug);
      setEditor({
        slug: post.slug,
        title: post.title,
        excerpt: post.excerpt,
        tags: post.tags.join(", "),
        content: post.content,
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "无法读取文章");
    } finally {
      setBusy(false);
    }
  };

  const handleMarkdownFile = async (file?: File) => {
    if (!file) return;
    setError("");
    try {
      const content = await file.text();
      const title = titleFromMarkdown(content) || file.name.replace(/\.(md|markdown)$/i, "");
      const tags = tagsFromMarkdown(content);
      setEditor((current) => ({
        ...current,
        title: current.title || title,
        slug: current.slug || slugFromTitle(title),
        tags: current.tags || tags,
        content,
      }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "无法读取 Markdown 文件");
    }
  };

  const handleSavePost = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const input = toPostInput(editor);
      if (editingSlug) {
        await contentApi.updatePost(editingSlug, {
          title: input.title,
          excerpt: input.excerpt,
          tags: input.tags,
          content: input.content,
        });
        setNotice("文章已更新。");
      } else {
        await contentApi.createPost(input);
        setNotice("文章已发布并展示在指南列表中。");
      }
      setEditingSlug(null);
      setEditor(emptyEditor);
      await refreshPosts();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "保存文章失败");
    } finally {
      setBusy(false);
    }
  };

  const logout = () => {
    clearAdminToken();
    setIsLoggedIn(false);
    setPosts([]);
    setEditor(emptyEditor);
    setEditingSlug(null);
    setNotice("已退出管理员账号。");
  };

  if (setupLoading) {
    return <main className="min-h-screen bg-slate-50 p-8 text-slate-600">正在连接管理员服务…</main>;
  }

  if (!isLoggedIn) {
    return (
      <main className="min-h-screen bg-slate-50 px-4 py-12">
        <section className="mx-auto max-w-lg rounded-2xl bg-white p-8 shadow-lg">
          <p className="mb-2 text-sm font-semibold uppercase tracking-wide text-blue-700">Internal only</p>
          <h1 className="mb-2 text-3xl font-bold text-slate-900">内容管理</h1>
          <p className="mb-6 text-slate-600">此页面仅供项目内部管理员使用，不会出现在公开导航中。</p>

          <form onSubmit={registrationAvailable ? handleBootstrap : handleLogin} className="space-y-4">
            <label className="block text-sm font-medium text-slate-700">
              管理员用户名
              <input
                autoComplete="username"
                required
                minLength={3}
                maxLength={40}
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </label>
            <label className="block text-sm font-medium text-slate-700">
              管理员密码（至少 12 位）
              <input
                autoComplete={registrationAvailable ? "new-password" : "current-password"}
                required
                minLength={12}
                maxLength={128}
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </label>
            {registrationAvailable && (
              <label className="block text-sm font-medium text-slate-700">
                服务端初始化密钥
                <input
                  autoComplete="off"
                  required
                  type="password"
                  value={registrationKey}
                  onChange={(event) => setRegistrationKey(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </label>
            )}
            {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
            {notice && <p role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-700">{notice}</p>}
            <button disabled={busy} className="w-full rounded-lg bg-blue-700 px-4 py-3 font-semibold text-white disabled:opacity-60">
              {busy ? "请稍候…" : registrationAvailable ? "初始化管理员账号" : "管理员登录"}
            </button>
          </form>

          {!registrationAvailable && (
            <p className="mt-4 text-sm text-slate-500">
              {error ? "请检查后端服务状态及管理员凭据。" : "管理员注册仅在服务端启用初始化密钥且尚无管理员时开放。"}
            </p>
          )}
        </section>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8">
      <div className="mx-auto max-w-6xl">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-blue-700">Internal admin</p>
            <h1 className="text-3xl font-bold text-slate-900">论坛管理</h1>
          </div>
          <div className="flex flex-wrap gap-3">
            <button onClick={() => setShowNewAdminForm((shown) => !shown)} className="rounded-lg border border-slate-300 bg-white px-4 py-2 font-medium">
              新建管理员
            </button>
            <button onClick={logout} className="rounded-lg border border-slate-300 bg-white px-4 py-2 font-medium">
              退出登录
            </button>
          </div>
        </header>

        {showNewAdminForm && (
          <form onSubmit={handleCreateAdmin} className="mb-6 grid gap-3 rounded-xl bg-white p-5 shadow-sm md:grid-cols-[1fr_1fr_auto]">
            <input required minLength={3} maxLength={40} placeholder="新管理员用户名" value={newAdminUsername} onChange={(event) => setNewAdminUsername(event.target.value)} className="rounded-lg border border-slate-300 px-3 py-2" />
            <input required minLength={12} maxLength={128} type="password" placeholder="密码（至少 12 位）" value={newAdminPassword} onChange={(event) => setNewAdminPassword(event.target.value)} className="rounded-lg border border-slate-300 px-3 py-2" />
            <button disabled={busy} className="rounded-lg bg-slate-800 px-4 py-2 font-semibold text-white disabled:opacity-60">创建账号</button>
          </form>
        )}

        {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {notice && <p role="status" className="mb-4 rounded-lg bg-green-50 p-3 text-sm text-green-700">{notice}</p>}

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(280px,1fr)]">
          <section className="rounded-xl bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-xl font-bold text-slate-900">文章列表</h2>
              <button
                onClick={() => { setEditingSlug(null); setEditor(emptyEditor); setError(""); }}
                className="rounded-lg bg-blue-700 px-3 py-2 text-sm font-semibold text-white"
              >
                新建文章
              </button>
            </div>
            {posts.length === 0 ? (
              <p className="text-sm text-slate-500">暂无文章。</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {posts.map((post) => (
                  <li key={post.slug} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900">{post.title}</p>
                      <p className="text-sm text-slate-500">{post.tags.join(" · ") || "未分类"} · 阅读 {post.views}</p>
                    </div>
                    <button disabled={busy} onClick={() => void loadPost(post.slug)} className="rounded-md border border-slate-300 px-3 py-1.5 text-sm disabled:opacity-60">
                      编辑
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-xl bg-white p-5 shadow-sm">
            <h2 className="mb-4 text-xl font-bold text-slate-900">{editingSlug ? "编辑文章" : "发布文章"}</h2>
            <form onSubmit={handleSavePost} className="space-y-4">
              <label className="block text-sm font-medium text-slate-700">
                Markdown 文件（可选）
                <input
                  type="file"
                  accept=".md,.markdown,text/markdown"
                  onChange={(event) => void handleMarkdownFile(event.target.files?.[0])}
                  className="mt-1 block w-full text-sm"
                  disabled={Boolean(editingSlug)}
                />
              </label>
              <label className="block text-sm font-medium text-slate-700">
                标题
                <input required maxLength={160} value={editor.title} onChange={(event) => setEditor({ ...editor, title: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
              </label>
              <label className="block text-sm font-medium text-slate-700">
                文章标识（slug，仅小写字母、数字和连字符）
                <input required pattern="[a-z0-9]+(-[a-z0-9]+)*" disabled={Boolean(editingSlug)} value={editor.slug} onChange={(event) => setEditor({ ...editor, slug: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 disabled:bg-slate-100" />
              </label>
              <label className="block text-sm font-medium text-slate-700">
                标签（逗号分隔）
                <input required value={editor.tags} onChange={(event) => setEditor({ ...editor, tags: event.target.value })} placeholder="学习经验, 数学" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
              </label>
              <label className="block text-sm font-medium text-slate-700">
                摘要（可选）
                <textarea maxLength={300} rows={2} value={editor.excerpt} onChange={(event) => setEditor({ ...editor, excerpt: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
              </label>
              <label className="block text-sm font-medium text-slate-700">
                Markdown 正文
                <textarea required rows={14} value={editor.content} onChange={(event) => setEditor({ ...editor, content: event.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm" />
              </label>
              <button disabled={busy} className="w-full rounded-lg bg-blue-700 px-4 py-3 font-semibold text-white disabled:opacity-60">
                {busy ? "保存中…" : editingSlug ? "保存修改" : "发布文章"}
              </button>
            </form>
          </section>
        </div>
      </div>
    </main>
  );
}
