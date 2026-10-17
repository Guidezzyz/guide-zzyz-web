import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Navigate, useNavigate } from "react-router";
import {
  Bookmark,
  Camera,
  Check,
  CheckCircle,
  ChevronRight,
  Clock,
  Edit3,
  FileText,
  GraduationCap,
  Heart,
  LayoutDashboard,
  Lock,
  LogOut,
  Mail,
  MessageCircle,
  MessagesSquare,
  Send,
  ShieldCheck,
  User,
  X,
  XCircle,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { authAPI, profileAPI, type ForumPostSummary, type ProfileActivity, type ProfileOverview } from "../lib/api";
import type { Post } from "../types/auth";

type Tab = "info" | "submissions" | "forum" | "bookmarks" | "contact" | "activity" | "security";

const CATEGORY_LABELS: Record<string, string> = {
  study: "学习经验",
  exam: "考试心得",
  college: "大学生活",
  application: "升学申请",
  career: "职业规划",
  other: "其他",
};

const EMPTY_OVERVIEW: ProfileOverview = {
  stats: { submissionCount: 0, forumPostCount: 0, bookmarkCount: 0, likesReceived: 0 },
  forumPosts: [],
  bookmarks: [],
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat("zh-CN", { year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(value));
}

function StatusBadge({ status }: { status: Post["status"] }) {
  const styles = {
    pending: [Clock, "审核中", "bg-amber-50 text-amber-600"],
    approved: [CheckCircle, "已通过", "bg-green-50 text-green-600"],
    rejected: [XCircle, "已拒绝", "bg-red-50 text-red-500"],
  } as const;
  const [Icon, label, className] = styles[status];
  return <span className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold ${className}`}><Icon className="h-3 w-3" />{label}</span>;
}

function ForumCards({ items, empty, onOpen }: { items: ForumPostSummary[]; empty: string; onOpen: (number: string) => void }) {
  if (items.length === 0) {
    return <div className="py-16 text-center text-slate-500"><MessagesSquare className="mx-auto mb-3 h-12 w-12 text-slate-300" /><p>{empty}</p></div>;
  }
  return (
    <div className="space-y-3">
      {items.map((post) => (
        <button key={post.number} onClick={() => onOpen(post.number)} className="block w-full rounded-2xl border border-slate-100 bg-slate-50 p-5 text-left transition hover:border-blue-200 hover:bg-blue-50/50 hover:shadow-sm">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            {post.tags.map((tag) => <span key={tag} className="rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-[#0067D1]">{tag}</span>)}
            <span className="ml-auto text-xs text-slate-400">#{post.number}</span>
          </div>
          <h3 className="font-bold text-slate-900">{post.title}</h3>
          <p className="mt-1 line-clamp-2 whitespace-pre-line text-sm leading-6 text-slate-500">{post.content}</p>
          <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate-400">
            <span>{formatDate(post.createdAt)}</span>
            <span className="inline-flex items-center gap-1"><Heart className="h-3.5 w-3.5" />{post.likeCount}</span>
            <span className="inline-flex items-center gap-1"><Bookmark className="h-3.5 w-3.5" />{post.bookmarkCount}</span>
            <span className="inline-flex items-center gap-1"><MessageCircle className="h-3.5 w-3.5" />{post.floorCount}</span>
          </div>
        </button>
      ))}
    </div>
  );
}

export default function Profile() {
  const navigate = useNavigate();
  const { user, isLoggedIn, logout, updateProfile, getUserPosts } = useAuth();
  const [activeTab, setActiveTab] = useState<Tab>("info");
  const [editing, setEditing] = useState(false);
  const [editUsername, setEditUsername] = useState("");
  const [editBio, setEditBio] = useState("");
  const [saveMessage, setSaveMessage] = useState("");
  const [posts, setPosts] = useState<Post[]>([]);
  const [overview, setOverview] = useState<ProfileOverview>(EMPTY_OVERVIEW);
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [contactSubject, setContactSubject] = useState("");
  const [contactMessage, setContactMessage] = useState("");
  const [contactStatus, setContactStatus] = useState("");
  const [sending, setSending] = useState(false);
  const [activity, setActivity] = useState<ProfileActivity>({ messages: [], reports: [] });
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [deletePassword, setDeletePassword] = useState("");
  const [securityMessage, setSecurityMessage] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isLoggedIn) navigate("/");
  }, [isLoggedIn, navigate]);

  useEffect(() => {
    if (!user) return;
    void getUserPosts().then(setPosts);
    setLoadingOverview(true);
    void profileAPI.overview().then(setOverview).catch(() => setOverview(EMPTY_OVERVIEW)).finally(() => setLoadingOverview(false));
    void profileAPI.activity().then(setActivity).catch(() => setActivity({ messages: [], reports: [] }));
  }, [user, getUserPosts]);

  if (!user) return null;
  if (user.role === "admin") return <Navigate to="/admin" replace />;
  const academicLabel = user.enrollmentYear ? `${user.enrollmentYear} 级 · ${user.grade}` : "未设置入学年份";

  const startEditing = () => {
    setEditUsername(user.username);
    setEditBio(user.bio);
    setSaveMessage("");
    setEditing(true);
  };

  const saveProfile = async () => {
    const result = await updateProfile({ username: editUsername, bio: editBio });
    setSaveMessage(result.message);
    if (result.success) setEditing(false);
  };

  const changeAvatar = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 2 * 1024 * 1024) {
      setSaveMessage("请选择不超过 2 MB 的图片");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => void updateProfile({ avatar: String(reader.result) });
    reader.readAsDataURL(file);
  };

  const sendContact = async (event: React.FormEvent) => {
    event.preventDefault();
    setSending(true);
    setContactStatus("");
    try {
      const result = await profileAPI.contactAdmin(contactSubject, contactMessage);
      setContactStatus(result.message);
      setContactSubject("");
      setContactMessage("");
      void profileAPI.activity().then(setActivity);
    } catch (error) {
      setContactStatus((error as { message?: string }).message ?? "提交失败，请稍后再试");
    } finally {
      setSending(false);
    }
  };

  const changePassword = async (event: React.FormEvent) => {
    event.preventDefault(); setSecurityMessage("");
    if (newPassword.length < 8 || newPassword !== confirmPassword) return setSecurityMessage("新密码至少 8 位，且两次输入必须一致");
    try {
      const result = await authAPI.changePassword(currentPassword, newPassword);
      setSecurityMessage(result.message); setCurrentPassword(""); setNewPassword(""); setConfirmPassword("");
    } catch (error) { setSecurityMessage((error as { message?: string }).message ?? "修改失败"); }
  };

  const deleteAccount = async () => {
    if (!deletePassword || !window.confirm("账号注销后将无法登录，已发布内容会保留。确定继续吗？")) return;
    try {
      await authAPI.deleteAccount(deletePassword);
      logout(); navigate("/");
    } catch (error) { setSecurityMessage((error as { message?: string }).message ?? "注销失败"); }
  };

  const navItems: Array<{ key: Tab; label: string; icon: typeof User; count?: number }> = [
    { key: "info", label: "个人资料", icon: LayoutDashboard },
    { key: "submissions", label: "我的投稿", icon: FileText, count: posts.length },
    { key: "forum", label: "我的论坛帖子", icon: MessagesSquare, count: overview.forumPosts.length },
    { key: "bookmarks", label: "我的收藏", icon: Bookmark, count: overview.bookmarks.length },
    { key: "contact", label: "联系管理员", icon: MessageCircle },
    { key: "activity", label: "处理进度", icon: ShieldCheck, count: activity.messages.length + activity.reports.length },
    { key: "security", label: "账号安全", icon: Lock },
  ];

  return (
    <div className="min-h-screen bg-[#F5F5F5] pb-16 pt-28">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="mb-7"><h1 className="text-3xl font-extrabold text-slate-950">个人中心</h1><p className="mt-1 text-slate-500">管理账号资料、投稿和论坛内容</p></div>
        <div className="grid items-start gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
          <aside className="space-y-4">
            <div className="overflow-hidden rounded-3xl bg-white shadow-sm">
              <div className="h-20 bg-gradient-to-br from-[#0067D1] to-[#003c8f]" />
              <div className="px-6 pb-6">
                <div className="group relative -mt-10 mb-3 h-20 w-20 cursor-pointer" onClick={() => fileInputRef.current?.click()}>
                  <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-full border-4 border-white bg-blue-400 shadow-lg">
                    {user.avatar ? <img src={user.avatar} alt="头像" className="h-full w-full object-cover" /> : <User className="h-9 w-9 text-white" />}
                  </div>
                  <div className="absolute inset-1 flex items-center justify-center rounded-full bg-black/40 opacity-0 transition group-hover:opacity-100"><Camera className="h-5 w-5 text-white" /></div>
                  <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={changeAvatar} />
                </div>
                <h2 className="text-xl font-extrabold">{user.username}</h2>
                <p className="mt-1 flex items-center gap-1.5 truncate text-sm text-slate-500"><Mail className="h-3.5 w-3.5" />{user.email}</p>
                <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-500"><GraduationCap className="h-3.5 w-3.5" />{academicLabel}</p>
                {user.bio && <p className="mt-3 text-sm leading-6 text-slate-600">{user.bio}</p>}
                <div className="mt-5 grid grid-cols-2 gap-2 border-t border-slate-100 pt-4">
                  {[
                    [overview.stats.submissionCount + overview.stats.forumPostCount, "发布"],
                    [overview.stats.likesReceived, "获赞"],
                    [overview.stats.bookmarkCount, "收藏"],
                    [overview.stats.forumPostCount, "论坛帖"],
                  ].map(([value, label]) => <div key={label} className="rounded-xl bg-slate-50 p-2 text-center"><p className="text-xl font-extrabold text-[#0067D1]">{loadingOverview ? "–" : value}</p><p className="text-xs font-semibold text-slate-500">{label}</p></div>)}
                </div>
              </div>
            </div>
            <nav className="rounded-3xl bg-white p-2 shadow-sm">
              {navItems.map(({ key, label, icon: Icon, count }) => <button key={key} onClick={() => setActiveTab(key)} className={`flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left font-semibold transition ${activeTab === key ? "bg-[#0067D1] text-white" : "text-slate-600 hover:bg-slate-50"}`}><Icon className="h-5 w-5" />{label}{count !== undefined && <span className={`ml-auto rounded-full px-2 py-0.5 text-xs ${activeTab === key ? "bg-white/20" : "bg-blue-50 text-[#0067D1]"}`}>{count}</span>}</button>)}
              <div className="my-1 h-px bg-slate-100" />
              <button onClick={() => { logout(); navigate("/"); }} className="flex w-full items-center gap-3 rounded-2xl px-4 py-3 font-semibold text-slate-500 transition hover:bg-red-50 hover:text-red-500"><LogOut className="h-5 w-5" />退出登录</button>
            </nav>
          </aside>

          <main className="min-h-[540px] rounded-3xl bg-white p-6 shadow-sm sm:p-9">
            {activeTab === "info" && <section>
              <div className="mb-7 flex items-center justify-between"><div><h2 className="text-2xl font-extrabold">个人资料</h2><p className="mt-1 text-sm text-slate-500">入学年份一经注册确认，不可自行修改</p></div>{!editing && <button onClick={startEditing} className="flex items-center gap-2 rounded-xl bg-[#0067D1] px-5 py-2.5 text-sm font-bold text-white"><Edit3 className="h-4 w-4" />编辑资料</button>}</div>
              <AnimatePresence mode="wait">
                {editing ? <motion.div key="edit" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-5">
                  <label className="block"><span className="mb-2 block text-sm font-bold">昵称</span><input value={editUsername} onChange={(event) => setEditUsername(event.target.value)} maxLength={100} className="w-full rounded-xl border-2 border-slate-200 px-4 py-3 outline-none focus:border-[#0067D1]" /></label>
                  <div><span className="mb-2 block text-sm font-bold">入学年份与当前年级</span><div className="rounded-xl border-2 border-slate-100 bg-slate-50 px-4 py-3 text-slate-600">{academicLabel}<p className="mt-1 text-xs text-slate-400">每年 9 月系统自动更新年级，无需手动修改。</p></div></div>
                  <label className="block"><span className="mb-2 block text-sm font-bold">个人简介</span><textarea value={editBio} onChange={(event) => setEditBio(event.target.value.slice(0, 200))} rows={5} className="w-full resize-none rounded-xl border-2 border-slate-200 px-4 py-3 outline-none focus:border-[#0067D1]" /><span className="block text-right text-xs text-slate-400">{editBio.length}/200</span></label>
                  {saveMessage && <p className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600">{saveMessage}</p>}
                  <div className="flex gap-3"><button onClick={() => void saveProfile()} className="flex items-center gap-2 rounded-xl bg-[#0067D1] px-6 py-3 font-bold text-white"><Check className="h-5 w-5" />保存</button><button onClick={() => setEditing(false)} className="flex items-center gap-2 rounded-xl bg-slate-100 px-6 py-3 font-bold text-slate-600"><X className="h-5 w-5" />取消</button></div>
                </motion.div> : <motion.div key="view" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="grid gap-4 sm:grid-cols-2">
                  {[[User, "昵称", user.username], [GraduationCap, "入学年份 / 年级", academicLabel], [Mail, "邮箱", user.email]].map(([Icon, label, value]) => { const ItemIcon = Icon as typeof User; return <div key={String(label)} className="flex items-center gap-4 rounded-2xl bg-slate-50 p-5"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#0067D1]"><ItemIcon className="h-5 w-5" /></span><div className="min-w-0"><p className="text-xs font-semibold text-slate-400">{String(label)}</p><p className="truncate font-medium">{String(value)}</p></div></div>; })}
                  <div className="rounded-2xl bg-slate-50 p-5 sm:col-span-2"><p className="mb-2 text-xs font-semibold text-slate-400">个人简介</p><p className="leading-7 text-slate-600">{user.bio || "暂无简介"}</p></div>
                </motion.div>}
              </AnimatePresence>
            </section>}

            {activeTab === "submissions" && <section><div className="mb-7 flex items-center justify-between"><div><h2 className="text-2xl font-extrabold">我的投稿</h2><p className="mt-1 text-sm text-slate-500">共 {posts.length} 条投稿记录</p></div><button onClick={() => navigate("/submit")} className="flex items-center gap-1 rounded-xl bg-[#0067D1] px-5 py-2.5 text-sm font-bold text-white">去投稿<ChevronRight className="h-4 w-4" /></button></div>{posts.length === 0 ? <div className="py-16 text-center text-slate-500">还没有投稿记录</div> : <div className="space-y-3">{posts.map((post) => <div key={post.id} className="rounded-2xl bg-slate-50 p-4"><div className="flex items-center gap-4"><FileText className="h-7 w-7 shrink-0 text-[#0067D1]" /><div className="min-w-0 flex-1"><p className="truncate font-bold">{post.fileName}</p><p className="mt-1 text-xs text-slate-400">{CATEGORY_LABELS[post.category] || post.category} · {formatDate(post.submittedAt)}</p></div><StatusBadge status={post.status} /></div>{post.reviewNote && <p className="mt-3 rounded-xl bg-white px-4 py-3 text-sm text-slate-600">管理员意见：{post.reviewNote}</p>}</div>)}</div>}</section>}

            {activeTab === "forum" && <section><div className="mb-7"><h2 className="text-2xl font-extrabold">我的论坛帖子</h2><p className="mt-1 text-sm text-slate-500">你发布且仍公开的帖子</p></div><ForumCards items={overview.forumPosts} empty="还没有发布论坛帖子" onOpen={(number) => navigate(`/community/${number}`)} /></section>}
            {activeTab === "bookmarks" && <section><div className="mb-7"><h2 className="text-2xl font-extrabold">我的收藏</h2><p className="mt-1 text-sm text-slate-500">收藏过的公开帖子</p></div><ForumCards items={overview.bookmarks} empty="还没有收藏帖子" onOpen={(number) => navigate(`/community/${number}`)} /></section>}

            {activeTab === "contact" && <section><div className="mb-7"><h2 className="text-2xl font-extrabold">联系管理员</h2><p className="mt-1 text-sm text-slate-500">账号、身份信息或社区使用遇到问题时，可以在这里留言</p></div><form onSubmit={sendContact} className="max-w-2xl space-y-5"><label className="block"><span className="mb-2 block text-sm font-bold">主题</span><input required minLength={2} maxLength={100} value={contactSubject} onChange={(event) => setContactSubject(event.target.value)} placeholder="简要说明问题" className="w-full rounded-xl border-2 border-slate-200 px-4 py-3 outline-none focus:border-[#0067D1]" /></label><label className="block"><span className="mb-2 block text-sm font-bold">详细说明</span><textarea required minLength={5} maxLength={3000} rows={8} value={contactMessage} onChange={(event) => setContactMessage(event.target.value)} placeholder="请描述你遇到的问题，不要填写密码等敏感信息" className="w-full resize-y rounded-xl border-2 border-slate-200 px-4 py-3 outline-none focus:border-[#0067D1]" /></label>{contactStatus && <p className="rounded-xl bg-blue-50 px-4 py-3 text-sm text-[#0067D1]">{contactStatus}</p>}<button disabled={sending} className="flex items-center gap-2 rounded-xl bg-[#0067D1] px-6 py-3 font-bold text-white disabled:opacity-50"><Send className="h-4 w-4" />{sending ? "提交中…" : "提交留言"}</button></form></section>}

            {activeTab === "activity" && <section><div className="mb-7"><h2 className="text-2xl font-extrabold">处理进度</h2><p className="mt-1 text-sm text-slate-500">查看管理员留言回复和举报处理状态</p></div><div className="space-y-6"><div><h3 className="mb-3 font-bold">联系管理员记录</h3>{activity.messages.length === 0 ? <p className="rounded-xl bg-slate-50 p-5 text-sm text-slate-400">暂无留言记录</p> : <div className="space-y-3">{activity.messages.map((item) => <div key={item.id} className="rounded-2xl border border-slate-100 p-4"><div className="flex justify-between gap-3"><strong>{item.subject}</strong><span className={`text-xs ${item.status === "resolved" ? "text-emerald-600" : "text-amber-600"}`}>{item.status === "resolved" ? "已处理" : "待处理"}</span></div><p className="mt-2 text-sm text-slate-600">{item.message}</p>{item.adminResponse && <p className="mt-3 rounded-xl bg-blue-50 p-3 text-sm text-[#0067D1]">管理员回复：{item.adminResponse}</p>}</div>)}</div>}</div><div><h3 className="mb-3 font-bold">举报记录</h3>{activity.reports.length === 0 ? <p className="rounded-xl bg-slate-50 p-5 text-sm text-slate-400">暂无举报记录</p> : <div className="space-y-3">{activity.reports.map((item) => <button key={item.id} onClick={() => navigate(`/community/${item.postNumber}${item.floor ? `#floor-${item.floor}` : ""}`)} className="flex w-full items-center justify-between rounded-xl border border-slate-100 p-4 text-left"><span>#{item.postNumber}{item.floor ? ` · ${item.floor} 楼` : " · 帖子"}</span><span className="text-xs text-slate-500">{item.status === "open" ? "待处理" : item.status === "resolved" ? "已处理" : "已驳回"}</span></button>)}</div>}</div></div></section>}

            {activeTab === "security" && <section><div className="mb-7"><h2 className="text-2xl font-extrabold">账号安全</h2><p className="mt-1 text-sm text-slate-500">修改登录密码或注销账号</p></div><form onSubmit={changePassword} className="max-w-xl space-y-4"><input type="password" required value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} placeholder="当前密码" className="w-full rounded-xl border-2 border-slate-200 px-4 py-3 outline-none focus:border-[#0067D1]" /><input type="password" required minLength={8} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} placeholder="新密码（至少 8 位）" className="w-full rounded-xl border-2 border-slate-200 px-4 py-3 outline-none focus:border-[#0067D1]" /><input type="password" required minLength={8} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder="再次输入新密码" className="w-full rounded-xl border-2 border-slate-200 px-4 py-3 outline-none focus:border-[#0067D1]" /><button className="rounded-xl bg-[#0067D1] px-6 py-3 font-bold text-white">修改密码</button></form>{securityMessage && <p className="mt-4 rounded-xl bg-slate-50 p-3 text-sm text-slate-600">{securityMessage}</p>}<div className="mt-10 border-t border-red-100 pt-6"><h3 className="font-bold text-red-600">注销账号</h3><p className="mt-1 text-sm text-slate-500">注销后无法恢复登录，帖子和回复会按照社区记录保留。</p><div className="mt-4 flex max-w-xl gap-3"><input type="password" value={deletePassword} onChange={(event) => setDeletePassword(event.target.value)} placeholder="输入当前密码确认" className="min-w-0 flex-1 rounded-xl border-2 border-red-100 px-4 py-3 outline-none focus:border-red-400" /><button type="button" onClick={() => void deleteAccount()} className="rounded-xl bg-red-50 px-5 py-3 font-bold text-red-600">注销账号</button></div></div></section>}
          </main>
        </div>
      </div>
    </div>
  );
}
