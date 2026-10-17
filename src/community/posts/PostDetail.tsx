import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Bookmark, GraduationCap, Heart, MessageSquare, X } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { forumAPI, type ForumPostDetail as ForumPost, type ForumPostInput } from "../../lib/api";
import CommentBox from "../comments/CommentBox";
import AuthorAvatar from "../AuthorAvatar";
import PostForm from "./PostForm";
import ContentActions from "../ContentActions";

export default function PostDetail() {
  const { postNumber } = useParams();
  const navigate = useNavigate();
  const { isLoggedIn } = useAuth();
  const [post, setPost] = useState<ForumPost | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [previewImage, setPreviewImage] = useState<string | null>(null);

  const loadPost = useCallback(async () => {
    if (!postNumber) return;
    setLoading(true);
    setError("");
    try {
      setPost(await forumAPI.getPost(postNumber));
    } catch (value) {
      setError((value as { message?: string }).message ?? "无法加载帖子");
    } finally {
      setLoading(false);
    }
  }, [postNumber]);

  useEffect(() => { void loadPost(); }, [loadPost]);

  const editValue = useMemo<ForumPostInput | undefined>(() => post ? ({
    title: post.title,
    content: post.content,
    tags: post.tags,
    images: post.images,
    isAnonymous: post.isAnonymous,
  }) : undefined, [post]);

  const save = async (value: ForumPostInput) => {
    if (!postNumber) return;
    setSaving(true);
    setError("");
    try {
      await forumAPI.updatePost(postNumber, {
        title: value.title,
        content: value.content,
        tags: value.tags,
        images: value.images,
      });
      setEditing(false);
      await loadPost();
    } catch (reason) {
      setError((reason as { message?: string }).message ?? "保存失败");
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!postNumber || !window.confirm("删除后帖子编号不会回收，确定删除吗？")) return;
    try {
      await forumAPI.deletePost(postNumber);
      navigate("/community");
    } catch (value) {
      setError((value as { message?: string }).message ?? "删除失败");
    }
  };

  const updateReaction = async (type: "like" | "bookmark") => {
    if (!post) return;
    if (!isLoggedIn) return setError("请先登录后再点赞或收藏");
    try {
      const result = type === "like"
        ? await forumAPI.setLiked(post.number, !post.liked)
        : await forumAPI.setBookmarked(post.number, !post.bookmarked);
      setPost((current) => current ? {
        ...current,
        ...(type === "like"
          ? { liked: result.active, likeCount: result.count }
          : { bookmarked: result.active, bookmarkCount: result.count }),
      } : current);
    } catch (value) {
      setError((value as { message?: string }).message ?? "操作失败");
    }
  };

  if (loading) return <div className="py-20 text-center text-slate-500">正在加载帖子……</div>;
  if (!post) return <div className="rounded-2xl bg-white p-8 text-center text-red-600">{error || "帖子不存在"}</div>;

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div className="flex items-center justify-between gap-4">
        <Link to="/community" className="rounded-xl bg-white px-4 py-2 text-sm font-semibold text-slate-600 shadow-sm">← 返回论坛</Link>
        <div className="flex items-center gap-1">
          <span className="font-mono text-xs text-slate-400">帖子 #{post.number}</span>
          <ContentActions targetType="post" targetId={post.number} canDelete={post.canEdit} onDelete={remove} />
        </div>
      </div>

      <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {editing && editValue ? (
          <div className="p-6 sm:p-8">
            <h2 className="mb-6 text-2xl font-extrabold text-slate-900">编辑帖子</h2>
            <PostForm
              initialValue={editValue}
              showAnonymous={false}
              submitting={saving}
              submitLabel="保存修改"
              onSubmit={(value) => void save(value)}
              onCancel={() => setEditing(false)}
            />
          </div>
        ) : (
          <>
            <header className="border-b border-slate-100 bg-gradient-to-br from-white to-slate-50 p-6 sm:p-8">
              <div className="mb-4 flex flex-wrap gap-2">
                {post.tags.length > 0 ? post.tags.map((tag) => (
                  <span key={tag} className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-[#0067D1]">#{tag}</span>
                )) : <span className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-500">未分类</span>}
              </div>
              <h1 className="text-3xl font-extrabold leading-tight text-slate-900 sm:text-4xl">{post.title}</h1>
              <div className="mt-6 flex flex-wrap items-center gap-3 text-sm text-slate-500">
                <AuthorAvatar avatar={post.authorAvatar} anonymous={post.isAnonymous} label={post.authorLabel} />
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-800">{post.authorLabel}</span>
                    <span className="rounded bg-blue-50 px-2 py-0.5 text-xs font-bold text-[#0067D1]">楼主</span>
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-xs text-slate-400">
                    <GraduationCap className="h-3.5 w-3.5" />
                    <span>{post.enrollmentYear ? `${post.enrollmentYear} 届同学` : "届别未填写"}</span>
                    <span>·</span>
                    <time>{new Date(post.createdAt).toLocaleString("zh-CN")}</time>
                  </div>
                </div>
              </div>
            </header>

            <div className="p-6 sm:p-8">
              {error && <div className="mb-5 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-600">{error}</div>}
              <p className="whitespace-pre-wrap break-words text-base leading-8 text-slate-800">{post.content}</p>

              {post.images.length > 0 && (
                <div className={`mt-8 grid gap-2 ${post.images.length === 1 ? "grid-cols-1" : "grid-cols-2 sm:grid-cols-3"}`}>
                  {post.images.map((image, index) => (
                    <button
                      key={`${image.slice(-24)}-${index}`}
                      type="button"
                      onClick={() => setPreviewImage(image)}
                      className={`overflow-hidden rounded-xl bg-slate-100 ${post.images.length === 1 ? "max-w-2xl" : "aspect-square"}`}
                    >
                      <img src={image} alt={`帖子图片 ${index + 1}`} className={`h-full w-full object-cover transition hover:scale-[1.02] ${post.images.length === 1 ? "max-h-[560px] object-contain" : ""}`} />
                    </button>
                  ))}
                </div>
              )}

              <div className="mt-8 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-5">
                <button onClick={() => void updateReaction("like")} className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${post.liked ? "bg-red-50 text-red-500" : "bg-slate-50 text-slate-600 hover:bg-red-50 hover:text-red-500"}`}>
                  <Heart className={`h-5 w-5 ${post.liked ? "fill-current" : ""}`} /> {post.likeCount} 点赞
                </button>
                <button onClick={() => void updateReaction("bookmark")} className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${post.bookmarked ? "bg-amber-50 text-amber-500" : "bg-slate-50 text-slate-600 hover:bg-amber-50 hover:text-amber-500"}`}>
                  <Bookmark className={`h-5 w-5 ${post.bookmarked ? "fill-current" : ""}`} /> {post.bookmarkCount} 收藏
                </button>
                <span className="flex items-center gap-2 rounded-xl bg-slate-50 px-4 py-2.5 text-sm font-semibold text-slate-500"><MessageSquare className="h-5 w-5" /> {post.floorCount} 楼</span>
                {post.canEdit && (
                  <div className="ml-auto flex gap-2">
                    <button onClick={() => setEditing(true)} className="rounded-xl bg-blue-50 px-4 py-2.5 text-sm font-semibold text-[#0067D1]">编辑</button>
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </article>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <CommentBox postNumber={post.number} />
      </div>

      {previewImage && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/85 p-4" onClick={() => setPreviewImage(null)}>
          <button className="absolute right-5 top-5 rounded-full bg-white/15 p-2 text-white" aria-label="关闭图片预览"><X className="h-6 w-6" /></button>
          <img src={previewImage} alt="大图预览" className="max-h-full max-w-full object-contain" onClick={(event) => event.stopPropagation()} />
        </div>
      )}
    </div>
  );
}
