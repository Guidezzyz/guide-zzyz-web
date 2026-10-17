import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bookmark, Clock3, GraduationCap, Heart, MessageSquare, Plus, Search, X } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { forumAPI, type ForumPostInput, type ForumPostSummary } from "../../lib/api";
import PostForm from "./PostForm";
import ContentActions from "../ContentActions";

const PAGE_SIZE = 20;

function formatDate(value: string) {
  return new Intl.DateTimeFormat("zh-CN", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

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

  const submitPost = async (value: ForumPostInput) => {
    setSubmitting(true);
    setError("");
    try {
      const post = await forumAPI.createPost(value);
      setShowComposer(false);
      navigate(post.number);
    } catch (reason) {
      setError((reason as { message?: string }).message ?? "发布失败");
    } finally {
      setSubmitting(false);
    }
  };

  const updateReaction = async (post: ForumPostSummary, type: "like" | "bookmark") => {
    if (!isLoggedIn) {
      setError("请先登录后再点赞或收藏");
      return;
    }
    try {
      const result = type === "like"
        ? await forumAPI.setLiked(post.number, !post.liked)
        : await forumAPI.setBookmarked(post.number, !post.bookmarked);
      setPosts((current) => current.map((item) => item.number === post.number ? {
        ...item,
        ...(type === "like"
          ? { liked: result.active, likeCount: result.count }
          : { bookmarked: result.active, bookmarkCount: result.count }),
      } : item));
    } catch (reason) {
      setError((reason as { message?: string }).message ?? "操作失败");
    }
  };

  const removePost = async (post: ForumPostSummary) => {
    if (!window.confirm("删除后帖子编号不会回收，确定删除吗？")) return;
    try {
      await forumAPI.deletePost(post.number);
      setPosts((current) => current.filter((item) => item.number !== post.number));
      setTotal((value) => Math.max(0, value - 1));
    } catch (reason) {
      setError((reason as { message?: string }).message ?? "删除失败");
    }
  };

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 rounded-2xl bg-white p-3 shadow-sm sm:flex-row sm:items-center">
        <form
          className="flex min-w-0 flex-1 gap-2"
          onSubmit={(event) => { event.preventDefault(); setPage(1); setAppliedKeyword(keyword.trim()); }}
        >
          <div className="relative min-w-0 flex-1">
            <Search className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
            <input value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder="搜索标题或正文" className="w-full rounded-xl border border-transparent bg-slate-50 py-3 pl-12 pr-4 outline-none transition focus:border-[#0067D1] focus:bg-white" />
          </div>
          <button className="rounded-xl bg-slate-800 px-5 font-semibold text-white">搜索</button>
        </form>
        <div className="hidden items-center gap-1 text-xs text-slate-400 sm:flex"><Clock3 className="h-4 w-4" /> 按发布时间</div>
        <button
          onClick={() => isLoggedIn ? setShowComposer(true) : setError("请先从导航栏登录后再发帖")}
          className="flex items-center justify-center gap-2 rounded-xl bg-[#0067D1] px-5 py-3 font-bold text-white"
        >
          <Plus className="h-5 w-5" /> 发布帖子
        </button>
      </div>

      {error && <div className="flex items-center justify-between rounded-xl bg-red-50 px-4 py-3 text-red-600"><span>{error}</span><button onClick={() => setError("")}><X className="h-4 w-4" /></button></div>}
      {loading && <div className="py-20 text-center text-slate-500">正在加载帖子……</div>}
      {!loading && posts.length === 0 && <div className="rounded-2xl bg-white py-20 text-center text-slate-500">还没有符合条件的帖子</div>}

      <div className="flex flex-col gap-4">
        {posts.map((post) => (
          <article
            key={post.number}
            role="link"
            tabIndex={0}
            onClick={() => navigate(post.number)}
            onKeyDown={(event) => { if (event.key === "Enter") navigate(post.number); }}
            className="group cursor-pointer rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-md sm:p-6"
          >
            <div className="mb-3 flex min-h-6 flex-wrap items-center gap-2">
              {post.tags.length > 0 ? post.tags.map((tag) => (
                <span key={tag} className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-bold text-[#0067D1]">#{tag}</span>
              )) : <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-500">未分类</span>}
              <span className="ml-auto font-mono text-xs text-slate-400">#{post.number}</span>
              <ContentActions targetType="post" targetId={post.number} canDelete={post.canEdit} onDelete={() => removePost(post)} compact />
            </div>

            <h2 className="mb-2 text-xl font-extrabold leading-7 text-slate-900 transition group-hover:text-[#0067D1]">{post.title}</h2>
            <p className="overflow-hidden whitespace-pre-wrap break-words text-sm leading-7 text-slate-600 [display:-webkit-box] [-webkit-box-orient:vertical] [-webkit-line-clamp:5]">
              {post.content}
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-slate-100 pt-4 text-xs text-slate-500">
              <span className="flex items-center gap-1.5 font-semibold text-slate-600">
                <GraduationCap className="h-4 w-4 text-[#0067D1]" />
                {post.enrollmentYear ? `${post.enrollmentYear} 届同学` : "届别未填写"}
              </span>
              <span>{post.authorLabel}</span>
              <time className="text-slate-400">{formatDate(post.createdAt)}</time>
              <div className="ml-auto flex items-center gap-1 sm:gap-2">
                <button
                  type="button"
                  aria-label={post.liked ? "取消点赞" : "点赞"}
                  onClick={(event) => { event.stopPropagation(); void updateReaction(post, "like"); }}
                  className={`flex items-center gap-1 rounded-lg px-2 py-1.5 transition hover:bg-red-50 ${post.liked ? "text-red-500" : "text-slate-500"}`}
                >
                  <Heart className={`h-4 w-4 ${post.liked ? "fill-current" : ""}`} /> {post.likeCount}
                </button>
                <button
                  type="button"
                  aria-label={post.bookmarked ? "取消收藏" : "收藏"}
                  onClick={(event) => { event.stopPropagation(); void updateReaction(post, "bookmark"); }}
                  className={`flex items-center gap-1 rounded-lg px-2 py-1.5 transition hover:bg-amber-50 ${post.bookmarked ? "text-amber-500" : "text-slate-500"}`}
                >
                  <Bookmark className={`h-4 w-4 ${post.bookmarked ? "fill-current" : ""}`} /> {post.bookmarkCount}
                </button>
                <span className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-slate-500"><MessageSquare className="h-4 w-4" /> {post.floorCount} 楼</span>
              </div>
            </div>
          </article>
        ))}
      </div>

      {!loading && total > PAGE_SIZE && (
        <div className="flex items-center justify-center gap-4 pt-4">
          <button disabled={page <= 1} onClick={() => setPage((value) => value - 1)} className="rounded-lg border bg-white px-4 py-2 disabled:opacity-40">上一页</button>
          <span className="text-sm text-slate-600">{page} / {pages}</span>
          <button disabled={page >= pages} onClick={() => setPage((value) => value + 1)} className="rounded-lg border bg-white px-4 py-2 disabled:opacity-40">下一页</button>
        </div>
      )}

      {showComposer && (
        <div className="fixed inset-0 z-[100] overflow-y-auto bg-slate-950/55 p-4 backdrop-blur-sm">
          <div className="mx-auto my-8 w-full max-w-3xl rounded-2xl bg-white p-6 shadow-2xl sm:p-8">
            <div className="mb-6 flex items-center justify-between">
              <div><h2 className="text-2xl font-extrabold text-slate-900">发布帖子</h2><p className="mt-1 text-sm text-slate-500">正文以纯文字展示，可添加标签和图片</p></div>
              <button onClick={() => setShowComposer(false)} className="rounded-full bg-slate-100 p-2 text-slate-500"><X className="h-5 w-5" /></button>
            </div>
            <PostForm submitting={submitting} submitLabel="发布" onSubmit={(value) => void submitPost(value)} onCancel={() => setShowComposer(false)} />
          </div>
        </div>
      )}
    </div>
  );
}
