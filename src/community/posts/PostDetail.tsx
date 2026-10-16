import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import { forumAPI, type ForumPostDetail as ForumPost } from "../../lib/api";
import CommentBox from "../comments/CommentBox";
import AuthorAvatar from "../AuthorAvatar";

export default function PostDetail() {
  const { postNumber } = useParams();
  const navigate = useNavigate();
  const [post, setPost] = useState<ForumPost | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");

  const loadPost = useCallback(async () => {
    if (!postNumber) return;
    setLoading(true);
    setError("");
    try {
      const result = await forumAPI.getPost(postNumber);
      setPost(result);
      setTitle(result.title);
      setContent(result.content);
    } catch (value) {
      setError((value as { message?: string }).message ?? "无法加载帖子");
    } finally {
      setLoading(false);
    }
  }, [postNumber]);

  useEffect(() => { void loadPost(); }, [loadPost]);

  const save = async () => {
    if (!postNumber || !title.trim() || !content.trim()) return;
    try {
      await forumAPI.updatePost(postNumber, { title: title.trim(), content: content.trim() });
      setEditing(false);
      await loadPost();
    } catch (value) {
      setError((value as { message?: string }).message ?? "保存失败");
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

  if (loading) return <div className="py-16 text-center text-slate-500">加载中...</div>;
  if (!post) return <div className="rounded-2xl bg-white p-8 text-center text-red-600">{error || "帖子不存在"}</div>;

  return (
    <article className="mx-auto max-w-4xl rounded-2xl bg-white px-6 py-8 shadow-sm md:px-10">
      <div className="mb-8 flex items-center justify-between gap-4">
        <Link to="/community" className="rounded-lg bg-slate-100 px-4 py-2 text-sm text-slate-700">← 返回列表</Link>
        <span className="rounded-lg bg-blue-50 px-3 py-1.5 font-mono text-sm font-bold text-[#0067D1]">#{post.number}</span>
      </div>

      {editing ? (
        <div className="space-y-4">
          <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={200} className="w-full rounded-xl border-2 border-slate-200 px-4 py-3 text-xl font-bold outline-none focus:border-[#0067D1]" />
          <textarea value={content} onChange={(event) => setContent(event.target.value)} maxLength={100000} className="min-h-80 w-full rounded-xl border-2 border-slate-200 px-4 py-3 outline-none focus:border-[#0067D1]" />
          <div className="flex justify-end gap-3">
            <button onClick={() => { setEditing(false); setTitle(post.title); setContent(post.content); }} className="rounded-xl bg-slate-100 px-5 py-2.5">取消</button>
            <button onClick={save} className="rounded-xl bg-[#0067D1] px-5 py-2.5 font-bold text-white">保存</button>
          </div>
        </div>
      ) : (
        <>
          <h1 className="text-3xl font-extrabold leading-tight text-slate-900">{post.title}</h1>
          <div className="mt-4 flex flex-wrap items-center gap-3 text-sm text-slate-500">
            <AuthorAvatar avatar={post.authorAvatar} anonymous={post.isAnonymous} label={post.authorLabel} />
            <span className="font-semibold text-slate-700">{post.authorLabel}</span>
            <span className="rounded bg-blue-50 px-2 py-1 text-xs font-semibold text-[#0067D1]">楼主</span>
            <time>{new Date(post.createdAt).toLocaleString("zh-CN")}</time>
          </div>
          {post.canEdit && (
            <div className="mt-5 flex gap-3">
              <button onClick={() => setEditing(true)} className="rounded-lg bg-blue-50 px-4 py-2 text-sm font-semibold text-[#0067D1]">编辑</button>
              <button onClick={remove} className="rounded-lg bg-red-50 px-4 py-2 text-sm font-semibold text-red-600">删除</button>
            </div>
          )}
          {error && <div className="mt-4 rounded-xl bg-red-50 p-3 text-red-600">{error}</div>}
          <div className="prose prose-slate mt-10 max-w-none leading-8">
            <ReactMarkdown>{post.content}</ReactMarkdown>
          </div>
        </>
      )}

      <hr className="my-12 border-slate-200" />
      <CommentBox postNumber={post.number} />
    </article>
  );
}
