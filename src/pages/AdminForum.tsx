import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import {
  adminForumAPI,
  type AdminForumComment,
  type AdminForumPost,
} from "../lib/api";

export default function AdminForum() {
  const { user } = useAuth();
  const [posts, setPosts] = useState<AdminForumPost[]>([]);
  const [comments, setComments] = useState<Record<string, AdminForumComment[]>>({});
  const [expanded, setExpanded] = useState<string | null>(null);
  const [error, setError] = useState("");

  const loadPosts = async () => {
    try {
      setPosts(await adminForumAPI.listPosts());
    } catch (value) {
      setError((value as { message?: string }).message ?? "无法加载管理数据");
    }
  };

  useEffect(() => { if (user?.role === "admin") void loadPosts(); }, [user?.role]);

  if (!user) return <PageMessage text="请先登录管理员账号" />;
  if (user.role !== "admin") return <PageMessage text="当前账号没有管理员权限" />;

  const toggleComments = async (number: string) => {
    if (expanded === number) return setExpanded(null);
    setExpanded(number);
    if (!comments[number]) {
      try {
        const loadedComments = await adminForumAPI.listComments(number);
        setComments((current) => ({ ...current, [number]: loadedComments }));
      } catch (value) {
        setError((value as { message?: string }).message ?? "无法加载回复");
      }
    }
  };

  const setPostStatus = async (post: AdminForumPost, status: "published" | "hidden" | "deleted_by_admin") => {
    await adminForumAPI.setPostStatus(post.number, status);
    setPosts((current) => current.map((item) => item.number === post.number ? { ...item, status } : item));
  };

  const setCommentStatus = async (postNumber: string, comment: AdminForumComment, status: "published" | "hidden" | "deleted_by_admin") => {
    await adminForumAPI.setCommentStatus(comment.id, status);
    setComments((current) => ({
      ...current,
      [postNumber]: current[postNumber].map((item) => item.id === comment.id ? { ...item, status } : item),
    }));
  };

  return (
    <main className="min-h-screen bg-slate-50 px-4 pb-20 pt-32">
      <div className="mx-auto max-w-6xl">
        <div className="mb-8">
          <h1 className="text-3xl font-extrabold">论坛管理</h1>
          <p className="mt-2 text-slate-500">管理员可见实名信息；所有状态操作都会写入审计日志。</p>
        </div>
        {error && <div className="mb-5 rounded-xl bg-red-50 p-4 text-red-600">{error}</div>}
        <div className="space-y-4">
          {posts.map((post) => (
            <section key={post.number} className="overflow-hidden rounded-2xl border bg-white shadow-sm">
              <div className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-3">
                      <Link to={`/community/${post.number}`} className="text-lg font-bold text-slate-900 hover:text-[#0067D1]">{post.title}</Link>
                      <span className="font-mono text-xs text-[#0067D1]">#{post.number}</span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs">{post.status}</span>
                      <span className={`rounded-full px-2.5 py-1 text-xs ${post.isAnonymous ? "bg-violet-50 text-violet-700" : "bg-emerald-50 text-emerald-700"}`}>
                        {post.isAnonymous ? "匿名发布" : "实名发布"}
                      </span>
                    </div>
                    <div className="mt-3 text-sm text-slate-600">
                      <strong>{post.author.realName}</strong> · {post.author.nickname} · {post.author.email} · {post.author.enrollmentYear ?? "无入学年份"}
                    </div>
                    <details className="mt-3 max-w-3xl text-sm text-slate-600">
                      <summary className="cursor-pointer text-slate-400">查看帖子正文</summary>
                      <p className="mt-2 whitespace-pre-wrap rounded-lg bg-slate-50 p-3">{post.content}</p>
                    </details>
                  </div>
                  <div className="flex flex-wrap gap-2 text-sm">
                    <button onClick={() => toggleComments(post.number)} className="rounded-lg bg-blue-50 px-3 py-2 text-[#0067D1]">查看回复</button>
                    <button onClick={() => setPostStatus(post, "published")} className="rounded-lg bg-emerald-50 px-3 py-2 text-emerald-700">恢复</button>
                    <button onClick={() => setPostStatus(post, "hidden")} className="rounded-lg bg-amber-50 px-3 py-2 text-amber-700">隐藏</button>
                    <button onClick={() => setPostStatus(post, "deleted_by_admin")} className="rounded-lg bg-red-50 px-3 py-2 text-red-600">删除</button>
                  </div>
                </div>
              </div>
              {expanded === post.number && (
                <div className="border-t bg-slate-50 p-5">
                  {!comments[post.number] && <div className="text-sm text-slate-400">加载中...</div>}
                  <div className="space-y-3">
                    {comments[post.number]?.map((comment) => (
                      <div key={comment.id} className="rounded-xl border bg-white p-4">
                        <div className="flex flex-wrap justify-between gap-3">
                          <div className="text-sm">
                            <strong>{comment.floor}楼 · {comment.publicLabel}</strong>
                            <span className="ml-2 text-slate-400">{comment.isAnonymous ? "匿名回复" : "实名回复"}</span>
                            <span className="ml-2 text-slate-500">实名：{comment.author.realName} · {comment.author.email}</span>
                          </div>
                          <div className="flex gap-2 text-xs">
                            <button onClick={() => setCommentStatus(post.number, comment, "published")} className="text-emerald-700">恢复</button>
                            <button onClick={() => setCommentStatus(post.number, comment, "hidden")} className="text-amber-700">隐藏</button>
                            <button onClick={() => setCommentStatus(post.number, comment, "deleted_by_admin")} className="text-red-600">删除</button>
                          </div>
                        </div>
                        <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">{comment.content}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          ))}
        </div>
      </div>
    </main>
  );
}

function PageMessage({ text }: { text: string }) {
  return <main className="min-h-screen bg-slate-50 px-4 pt-40 text-center text-slate-600">{text}</main>;
}
