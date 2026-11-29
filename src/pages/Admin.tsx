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
    return (
      <main className="admin-page">
        <p className="admin-loading">正在连接管理员服务…</p>
      </main>
    );
  }

  if (!isLoggedIn) {
    return (
      <main className="admin-page admin-page--auth">
        <section className="admin-auth">
          <div className="admin-auth__intro">
            <p className="admin-auth__brand">求学指南酱 <span>·</span> 内部工作台</p>
            <h1>把经验整理好，分享给更多人。</h1>
            <p>在这里管理论坛文章、标签与团队管理员。</p>
            <div className="admin-auth__line" />
            <span className="admin-auth__caption">CONTENT MANAGEMENT</span>
          </div>

          <div className="admin-auth__panel">
            <p className="admin-auth__eyebrow">{registrationAvailable ? "INITIAL SETUP" : "ADMIN SIGN IN"}</p>
            <h2>{registrationAvailable ? "创建管理员账号" : "欢迎回来"}</h2>
            <p className="admin-auth__hint">
              {registrationAvailable ? "完成初始化后即可开始管理论坛内容。" : "登录后继续管理论坛内容。"}
            </p>

            <form onSubmit={registrationAvailable ? handleBootstrap : handleLogin} className="admin-auth__form">
              <label className="admin-field">
                管理员用户名
                <input
                  autoComplete="username"
                  required
                  minLength={3}
                  maxLength={40}
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  className="admin-input"
                />
              </label>
              <label className="admin-field">
                管理员密码（至少 4 位）
                <input
                  autoComplete={registrationAvailable ? "new-password" : "current-password"}
                  required
                  minLength={4}
                  maxLength={128}
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="admin-input"
                />
              </label>
              {registrationAvailable && (
                <label className="admin-field">
                  服务端初始化密钥
                  <input
                    autoComplete="off"
                    required
                    type="password"
                    value={registrationKey}
                    onChange={(event) => setRegistrationKey(event.target.value)}
                    className="admin-input"
                  />
                </label>
              )}
              {error && <p role="alert" className="admin-message admin-message--error">{error}</p>}
              {notice && <p role="status" className="admin-message admin-message--success">{notice}</p>}
              <button disabled={busy} className="admin-button admin-button--primary">
                {busy ? "请稍候…" : registrationAvailable ? "初始化管理员账号" : "管理员登录"}
              </button>
            </form>

            {!registrationAvailable && (
              <p className="admin-auth__footnote">
                {error ? "请检查后端服务状态及管理员凭据。" : "管理员注册仅在服务端启用初始化密钥且尚无管理员时开放。"}
              </p>
            )}
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="admin-page admin-page--dashboard">
      <div className="admin-dashboard">
        <header className="admin-header">
          <div>
            <p className="admin-header__eyebrow">求学指南酱 <span>·</span> INTERNAL</p>
            <h1 className="admin-header__title">论坛管理</h1>
          </div>
          <div className="admin-header__actions">
            <button onClick={() => setShowNewAdminForm((shown) => !shown)} className="admin-button admin-button--secondary">
              新建管理员
            </button>
            <button onClick={logout} className="admin-button admin-button--secondary">
              退出登录
            </button>
          </div>
        </header>

        {showNewAdminForm && (
          <form onSubmit={handleCreateAdmin} className="admin-new-admin">
            <input required minLength={3} maxLength={40} placeholder="新管理员用户名" value={newAdminUsername} onChange={(event) => setNewAdminUsername(event.target.value)} className="admin-input" />
            <input required minLength={4} maxLength={128} type="password" placeholder="密码（至少 4 位）" value={newAdminPassword} onChange={(event) => setNewAdminPassword(event.target.value)} className="admin-input" />
            <button disabled={busy} className="admin-button admin-button--primary">创建账号</button>
          </form>
        )}

        {error && <p role="alert" className="admin-message admin-message--error">{error}</p>}
        {notice && <p role="status" className="admin-message admin-message--success">{notice}</p>}

        <div className="admin-layout">
          <section className="admin-panel">
            <div className="admin-panel__header">
              <div>
                <p className="admin-panel__eyebrow">PUBLISHED CONTENT</p>
                <h2 className="admin-panel__title">文章列表</h2>
              </div>
              <button
                onClick={() => { setEditingSlug(null); setEditor(emptyEditor); setError(""); }}
                className="admin-button admin-button--primary"
              >
                新建文章
              </button>
            </div>
            {posts.length === 0 ? (
              <p className="admin-empty">暂无文章。</p>
            ) : (
              <ul className="admin-post-list">
                {posts.map((post) => (
                  <li key={post.slug} className="admin-post-row">
                    <div className="admin-post-row__content">
                      <p className="admin-post-row__title">{post.title}</p>
                      <p className="admin-post-row__meta">{post.tags.join(" · ") || "未分类"} · 阅读 {post.views}</p>
                    </div>
                    <button disabled={busy} onClick={() => void loadPost(post.slug)} className="admin-button admin-button--small">
                      编辑
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="admin-panel">
            <div className="admin-panel__header">
              <div>
                <p className="admin-panel__eyebrow">MARKDOWN EDITOR</p>
                <h2 className="admin-panel__title">{editingSlug ? "编辑文章" : "发布文章"}</h2>
              </div>
            </div>
            <form onSubmit={handleSavePost} className="admin-editor">
              <label className="admin-field">
                Markdown 文件（可选）
                <input
                  type="file"
                  accept=".md,.markdown,text/markdown"
                  onChange={(event) => void handleMarkdownFile(event.target.files?.[0])}
                  className="admin-file"
                  disabled={Boolean(editingSlug)}
                />
              </label>
              <label className="admin-field">
                标题
                <input required maxLength={160} value={editor.title} onChange={(event) => setEditor({ ...editor, title: event.target.value })} className="admin-input" />
              </label>
              <label className="admin-field">
                文章标识（slug，仅小写字母、数字和连字符）
                <input required pattern="[a-z0-9]+(-[a-z0-9]+)*" disabled={Boolean(editingSlug)} value={editor.slug} onChange={(event) => setEditor({ ...editor, slug: event.target.value })} className="admin-input" />
              </label>
              <label className="admin-field">
                标签（逗号分隔）
                <input required value={editor.tags} onChange={(event) => setEditor({ ...editor, tags: event.target.value })} placeholder="学习经验, 数学" className="admin-input" />
              </label>
              <label className="admin-field">
                摘要（可选）
                <textarea maxLength={300} rows={2} value={editor.excerpt} onChange={(event) => setEditor({ ...editor, excerpt: event.target.value })} className="admin-input admin-textarea" />
              </label>
              <label className="admin-field">
                Markdown 正文
                <textarea required rows={14} value={editor.content} onChange={(event) => setEditor({ ...editor, content: event.target.value })} className="admin-input admin-textarea admin-textarea--content" />
              </label>
              <button disabled={busy} className="admin-button admin-button--primary admin-button--submit">
                {busy ? "保存中…" : editingSlug ? "保存修改" : "发布文章"}
              </button>
            </form>
          </section>
        </div>
      </div>
    </main>
  );
}
