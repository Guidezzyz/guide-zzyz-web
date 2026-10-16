import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Plus, Search, X } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { forumAPI, type ForumPostSummary } from "../../lib/api";
import AuthorAvatar from "../AuthorAvatar";

const PAGE_SIZE = 20;

export default function PostList() {
  const navigate = useNavigate();
  const { isLoggedIn } = useAuth();
  const [posts, setPosts] = useState<ForumPostSummary[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [keyword, setKeyword] = useState("");
  const [appliedKeyword, setAppliedKeyword] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showComposer, setShowComposer] = useState(false);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [isAnonymous, setIsAnonymous] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const loadPosts = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await forumAPI.listPosts(page, PAGE_SIZE, appliedKeyword);
      setPosts(result.items);
      setTotal(result.total);
    } catch (value) {
      setError((value as { message?: string }).message ?? "无法加载帖子列表");
    } finally {
      setLoading(false);
    }
  }, [page, appliedKeyword]);

  useEffect(() => { void loadPosts(); }, [loadPosts]);

  const submitPost = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!title.trim() || !content.trim()) return;
    setSubmitting(true);
    setError("");
    try {
      const post = await forumAPI.createPost({ title: title.trim(), content: content.trim(), isAnonymous });
      setShowComposer(false);
      setTitle("");
      setContent("");
      setIsAnonymous(true);
      navigate(post.number);
    } catch (value) {
      setError((value as { message?: string }).message ?? "发布失败");
    } finally {
      setSubmitting(false);
    }
  };

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row gap-3 justify-between">
        <form
          className="flex flex-1 gap-2"
          onSubmit={(event) => { event.preventDefault(); setPage(1); setAppliedKeyword(keyword.trim()); }}
        >
          <div className="relative flex-1">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
            <input value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder="搜索帖子" className="w-full pl-12 pr-4 py-3 rounded-xl border border-slate-200 bg-white outline-none focus:border-[#0067D1]" />
          </div>
          <button className="px-5 rounded-xl bg-slate-800 text-white font-semibold">搜索</button>
        </form>
        <button
          onClick={() => isLoggedIn ? setShowComposer(true) : setError("请先从导航栏登录后再发帖")}
          className="flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#0067D1] text-white font-bold"
        >
          <Plus className="w-5 h-5" /> 发布帖子
        </button>
      </div>

      {error && <div className="rounded-xl bg-red-50 px-4 py-3 text-red-600">{error}</div>}
      {loading && <div className="text-center py-16 text-slate-500">加载中...</div>}
      {!loading && posts.length === 0 && <div className="text-center py-16 bg-white rounded-2xl text-slate-500">暂无帖子</div>}

      <div className="flex flex-col gap-3">
        {posts.map((post) => (
          <Link key={post.number} to={post.number} className="block rounded-2xl border border-slate-200 bg-white px-6 py-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
            <div className="flex items-start justify-between gap-4">
              <h2 className="text-lg font-bold text-slate-800 leading-7">{post.title}</h2>
              <span className="shrink-0 rounded-lg bg-blue-50 px-2.5 py-1 font-mono text-xs font-bold text-[#0067D1]">#{post.number}</span>
            </div>
            <div className="mt-3 flex items-center gap-3 text-xs text-slate-500">
              <AuthorAvatar avatar={post.authorAvatar} anonymous={post.isAnonymous} label={post.authorLabel} size="sm" />
              <span className="font-semibold text-slate-700">{post.authorLabel}</span>
              <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[#0067D1]">楼主</span>
              <time className="ml-auto">{new Date(post.createdAt).toLocaleString("zh-CN")}</time>
            </div>
          </Link>
        ))}
      </div>

      {!loading && total > PAGE_SIZE && (
        <div className="flex items-center justify-center gap-4 pt-4">
          <button disabled={page <= 1} onClick={() => setPage((value) => value - 1)} className="px-4 py-2 rounded-lg border bg-white disabled:opacity-40">上一页</button>
          <span className="text-sm text-slate-600">{page} / {pages}</span>
          <button disabled={page >= pages} onClick={() => setPage((value) => value + 1)} className="px-4 py-2 rounded-lg border bg-white disabled:opacity-40">下一页</button>
        </div>
      )}

      {showComposer && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={submitPost} className="relative w-full max-w-2xl rounded-2xl bg-white p-6 shadow-2xl">
            <button type="button" onClick={() => setShowComposer(false)} className="absolute right-4 top-4 text-slate-400"><X /></button>
            <h2 className="mb-5 text-2xl font-bold">发布帖子</h2>
            <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={200} placeholder="帖子标题" className="mb-4 w-full rounded-xl border-2 border-slate-200 px-4 py-3 outline-none focus:border-[#0067D1]" />
            <textarea value={content} onChange={(event) => setContent(event.target.value)} maxLength={100000} placeholder="正文（支持 Markdown）" className="min-h-64 w-full resize-y rounded-xl border-2 border-slate-200 px-4 py-3 outline-none focus:border-[#0067D1]" />
            <label className="mt-4 flex cursor-pointer items-center gap-3 rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-700">
              <input type="checkbox" checked={isAnonymous} onChange={(event) => setIsAnonymous(event.target.checked)} className="h-4 w-4" />
              <span><strong>匿名发布</strong> — 使用当前帖子专属匿名号和匿名头像</span>
            </label>
            <div className="mt-5 flex justify-end gap-3">
              <button type="button" onClick={() => setShowComposer(false)} className="px-5 py-2.5 rounded-xl bg-slate-100">取消</button>
              <button disabled={submitting} className="px-5 py-2.5 rounded-xl bg-[#0067D1] text-white font-bold disabled:opacity-50">{submitting ? "发布中..." : "发布"}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
