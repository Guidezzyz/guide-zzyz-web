import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { forumAPI, type ForumComment } from "../../lib/api";
import AuthorAvatar from "../AuthorAvatar";
import ContentActions from "../ContentActions";

export default function CommentBox({ postNumber }: { postNumber: string }) {
  const { isLoggedIn } = useAuth();
  const [comments, setComments] = useState<ForumComment[]>([]);
  const [input, setInput] = useState("");
  const [replyTo, setReplyTo] = useState<ForumComment | null>(null);
  const [editing, setEditing] = useState<ForumComment | null>(null);
  const [editContent, setEditContent] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [isAnonymous, setIsAnonymous] = useState(true);
  const [error, setError] = useState("");

  const loadComments = useCallback(async () => {
    setLoading(true);
    try {
      setComments(await forumAPI.listComments(postNumber));
    } catch (value) {
      setError((value as { message?: string }).message ?? "无法加载回复");
    } finally {
      setLoading(false);
    }
  }, [postNumber]);

  useEffect(() => { void loadComments(); }, [loadComments]);

  const submit = async () => {
    if (!isLoggedIn) return setError("请先从导航栏登录后再回复");
    if (!input.trim()) return;
    setSubmitting(true);
    setError("");
    try {
      const saved = await forumAPI.createComment(postNumber, {
        content: input.trim(),
        parentId: replyTo?.id ?? null,
        isAnonymous,
      });
      setComments((current) => [...current, saved]);
      setInput("");
      setReplyTo(null);
    } catch (value) {
      setError((value as { message?: string }).message ?? "回复失败");
    } finally {
      setSubmitting(false);
    }
  };

  const saveEdit = async () => {
    if (!editing || !editContent.trim()) return;
    try {
      await forumAPI.updateComment(editing.id, editContent.trim());
      setComments((current) => current.map((item) => item.id === editing.id ? { ...item, content: editContent.trim(), updatedAt: new Date().toISOString() } : item));
      setEditing(null);
      setEditContent("");
    } catch (value) {
      setError((value as { message?: string }).message ?? "修改失败");
    }
  };

  const remove = async (comment: ForumComment) => {
    if (!window.confirm(`确定删除 ${comment.floor} 楼的回复吗？楼层将保留。`)) return;
    try {
      await forumAPI.deleteComment(comment.id);
      setComments((current) => current.map((item) => item.id === comment.id ? { ...item, content: null, deleted: true, canEdit: false } : item));
    } catch (value) {
      setError((value as { message?: string }).message ?? "删除失败");
    }
  };

  return (
    <section>
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-slate-900">全部回复</h2>
          <p className="mt-1 text-sm text-slate-400">共 {comments.length} 楼，已删除楼层仍会保留</p>
        </div>
      </div>
      {error && <div className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-600">{error}</div>}
      {loading && <div className="py-10 text-center text-slate-400">加载回复中...</div>}
      {!loading && comments.length === 0 && <div className="py-10 text-center text-slate-400">还没有回复，来坐第一楼吧</div>}

      <div className="mt-5 divide-y divide-slate-100 border-y border-slate-100">
        {comments.map((comment) => (
          <div key={comment.id} id={`floor-${comment.floor}`} className="scroll-mt-28 py-6">
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <AuthorAvatar avatar={comment.authorAvatar} anonymous={comment.isAnonymous} label={comment.authorLabel} size="sm" />
              <span className="rounded-md bg-slate-100 px-2 py-1 font-mono text-xs font-bold text-slate-600">{comment.floor} 楼</span>
              <span className={`font-bold ${comment.isAnonymous ? "text-emerald-700" : "text-slate-700"}`}>
                {comment.isAnonymous ? `匿名 ID ${comment.authorAvatar}` : comment.authorLabel}
              </span>
              {comment.isOriginalPoster && <span className="rounded bg-blue-50 px-1.5 py-0.5 text-xs text-[#0067D1]">楼主</span>}
              {comment.parentFloor && <a href={`#floor-${comment.parentFloor}`} className="rounded-md bg-blue-50 px-2 py-1 text-xs font-semibold text-[#0067D1]">回复 {comment.parentFloor} 楼</a>}
              <time className="ml-auto text-xs text-slate-400">{new Date(comment.createdAt).toLocaleString("zh-CN")}</time>
              {!comment.deleted && <ContentActions targetType="comment" targetId={comment.id} canDelete={comment.canEdit} onDelete={() => remove(comment)} compact />}
            </div>

            {editing?.id === comment.id ? (
              <div className="mt-3">
                <textarea value={editContent} onChange={(event) => setEditContent(event.target.value)} className="min-h-24 w-full rounded-xl border p-3 outline-none focus:border-[#0067D1]" />
                <div className="mt-2 flex gap-2">
                  <button onClick={saveEdit} className="rounded-lg bg-[#0067D1] px-4 py-2 text-sm text-white">保存</button>
                  <button onClick={() => setEditing(null)} className="rounded-lg bg-slate-100 px-4 py-2 text-sm">取消</button>
                </div>
              </div>
            ) : (
              <p className={`ml-11 mt-3 whitespace-pre-wrap break-words leading-7 ${comment.deleted ? "italic text-slate-400" : "text-slate-700"}`}>
                {comment.deleted ? "该回复已删除" : comment.content}
              </p>
            )}

            {!comment.deleted && (
              <div className="ml-11 mt-3 flex gap-3 text-xs">
                <button onClick={() => { setReplyTo(comment); setInput(""); }} className="text-[#0067D1]">回复</button>
                {comment.canEdit && <button onClick={() => { setEditing(comment); setEditContent(comment.content ?? ""); }} className="text-slate-500">编辑</button>}
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="mt-8 rounded-2xl bg-slate-50 p-5">
        {replyTo && (
          <div className="mb-3 flex items-center justify-between rounded-lg bg-blue-50 px-3 py-2 text-sm text-[#0067D1]">
            <span>正在回复 {replyTo.floor}楼 · {replyTo.authorLabel}</span>
            <button onClick={() => setReplyTo(null)}>取消</button>
          </div>
        )}
        <textarea value={input} onChange={(event) => setInput(event.target.value)} maxLength={10000} placeholder={isLoggedIn ? "写下你的回复..." : "请先登录后回复"} className="min-h-28 w-full resize-y rounded-xl border border-slate-200 bg-white p-4 outline-none focus:border-[#0067D1]" />
        <label className="mt-3 flex cursor-pointer items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" checked={isAnonymous} onChange={(event) => setIsAnonymous(event.target.checked)} className="h-4 w-4" />
          匿名回复（使用本帖专属匿名号和匿名头像）
        </label>
        <div className="mt-3 flex items-center justify-between">
          <span className="text-xs text-slate-400">{input.length} / 10000</span>
          <button disabled={submitting || !input.trim()} onClick={submit} className="rounded-xl bg-[#0067D1] px-5 py-2.5 font-bold text-white disabled:opacity-40">{submitting ? "发送中..." : "发送回复"}</button>
        </div>
      </div>
    </section>
  );
}
