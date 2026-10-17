import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import {
  adminForumAPI,
  authAPI,
  type AdminAnnouncement,
  type AdminAuditLog,
  type AdminContactMessage,
  type AdminSubmission,
  type AdminForumComment,
  type AdminForumPost,
  type AdminForumReport,
  type AdminUser,
  type CohortRule,
  type AnnouncementInput,
} from "../lib/api";

type Tab = "overview" | "announcements" | "submissions" | "reports" | "forum" | "users" | "cohorts" | "messages" | "admins" | "audit";

const EMPTY_ANNOUNCEMENT: AnnouncementInput = {
  title: "", content: "", audience: "all", enrollmentYear: null, status: "draft",
  isPinned: false, publishAt: null, expiresAt: null,
};

const REPORT_REASON_LABELS: Record<string, string> = {
  spam: "垃圾广告或重复内容", abuse: "辱骂、骚扰或不友善内容", privacy: "泄露个人隐私",
  misinformation: "虚假或误导信息", other: "其他问题",
};

export default function AdminForum() {
  const { user } = useAuth();
  const [tab, setTab] = useState<Tab>(() => new URLSearchParams(window.location.search).get("tab") === "submissions" ? "submissions" : "overview");
  const [posts, setPosts] = useState<AdminForumPost[]>([]);
  const [comments, setComments] = useState<Record<string, AdminForumComment[]>>({});
  const [expanded, setExpanded] = useState<string | null>(null);
  const [reports, setReports] = useState<AdminForumReport[]>([]);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [cohorts, setCohorts] = useState<CohortRule[]>([]);
  const [messages, setMessages] = useState<AdminContactMessage[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);
  const [announcements, setAnnouncements] = useState<AdminAnnouncement[]>([]);
  const [submissions, setSubmissions] = useState<AdminSubmission[]>([]);
  const [submissionNotes, setSubmissionNotes] = useState<Record<string, string>>({});
  const [announcementForm, setAnnouncementForm] = useState<AnnouncementInput>(EMPTY_ANNOUNCEMENT);
  const [editingAnnouncement, setEditingAnnouncement] = useState<string | null>(null);
  const [adminCurrentPassword, setAdminCurrentPassword] = useState("");
  const [adminNewPassword, setAdminNewPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [userKeyword, setUserKeyword] = useState("");
  const [cohortYear, setCohortYear] = useState("");
  const [directorName, setDirectorName] = useState("");
  const [bulkRules, setBulkRules] = useState("");
  const [responses, setResponses] = useState<Record<string, string>>({});
  const [adminForm, setAdminForm] = useState({ email: "", nickname: "", realName: "", temporaryPassword: "" });

  const loadAll = async () => {
    setError("");
    try {
      const [nextPosts, nextReports, nextUsers, nextCohorts, nextMessages, nextAudit, nextAnnouncements, nextSubmissions] = await Promise.all([
        adminForumAPI.listPosts(), adminForumAPI.listReports(), adminForumAPI.listUsers(),
        adminForumAPI.listCohortRules(), adminForumAPI.listContactMessages(), adminForumAPI.listAuditLogs(), adminForumAPI.listAnnouncements(), adminForumAPI.listSubmissions(),
      ]);
      setPosts(nextPosts); setReports(nextReports); setUsers(nextUsers); setCohorts(nextCohorts);
      setMessages(nextMessages); setAuditLogs(nextAudit);
      setAnnouncements(nextAnnouncements);
      setSubmissions(nextSubmissions);
    } catch (value) { setError((value as { message?: string }).message ?? "无法加载管理数据"); }
  };

  useEffect(() => { if (user?.role === "admin") void loadAll(); }, [user?.role]);
  if (!user) return <PageMessage text="请先登录管理员账号" />;
  if (user.role !== "admin") return <PageMessage text="当前账号没有管理员权限" />;

  const run = async (action: () => Promise<unknown>, success = "操作成功") => {
    setError(""); setNotice("");
    try { await action(); setNotice(success); } catch (value) { setError((value as { message?: string }).message ?? "操作失败"); }
  };

  const toggleComments = async (number: string) => {
    if (expanded === number) return setExpanded(null);
    setExpanded(number);
    if (!comments[number]) await run(async () => {
      const loaded = await adminForumAPI.listComments(number);
      setComments((current) => ({ ...current, [number]: loaded }));
    }, "");
  };

  const searchUsers = async (event: React.FormEvent) => {
    event.preventDefault(); await run(async () => setUsers(await adminForumAPI.listUsers(userKeyword)), "");
  };

  const saveCohort = async (event: React.FormEvent) => {
    event.preventDefault();
    await run(async () => { await adminForumAPI.saveCohortRule(Number(cohortYear), directorName); setCohortYear(""); setDirectorName(""); setCohorts(await adminForumAPI.listCohortRules()); }, "段长规则已保存");
  };

  const importRules = async () => {
    const rules = bulkRules.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => {
      const [year, ...name] = line.split(/[,，\s]+/); return { enrollmentYear: Number(year), directorName: name.join(" ") };
    });
    await run(async () => { const result = await adminForumAPI.importCohortRules(rules); setBulkRules(""); setCohorts(await adminForumAPI.listCohortRules()); return result; }, `已导入 ${rules.length} 条规则`);
  };

  const createAdmin = async (event: React.FormEvent) => {
    event.preventDefault();
    await run(async () => { await adminForumAPI.createAdmin(adminForm); setAdminForm({ email: "", nickname: "", realName: "", temporaryPassword: "" }); setUsers(await adminForumAPI.listUsers()); }, "管理员账号已创建");
  };

  const saveAnnouncement = async (event: React.FormEvent) => {
    event.preventDefault();
    await run(async () => {
      if (editingAnnouncement) await adminForumAPI.updateAnnouncement(editingAnnouncement, announcementForm);
      else await adminForumAPI.createAnnouncement(announcementForm);
      setAnnouncements(await adminForumAPI.listAnnouncements());
      setAnnouncementForm(EMPTY_ANNOUNCEMENT); setEditingAnnouncement(null);
    }, editingAnnouncement ? "公告已更新" : "公告已创建");
  };

  const editAnnouncement = (item: AdminAnnouncement) => {
    setEditingAnnouncement(item.id);
    setAnnouncementForm({
      title: item.title, content: item.content, audience: item.audience,
      enrollmentYear: item.enrollmentYear, status: item.status, isPinned: item.isPinned,
      publishAt: item.publishAt ? item.publishAt.slice(0, 16) : null,
      expiresAt: item.expiresAt ? item.expiresAt.slice(0, 16) : null,
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const tabs: Array<[Tab, string, number?]> = [
    ["overview", "概览"], ["announcements", "公告管理", announcements.filter((item) => item.status === "published").length],
    ["submissions", "投稿审核", submissions.filter((item) => item.status === "pending").length],
    ["reports", "举报", reports.filter((item) => item.status === "open").length], ["forum", "论坛内容"],
    ["users", "用户管理", users.length], ["cohorts", "段长规则", cohorts.length],
    ["messages", "用户留言", messages.filter((item) => item.status === "open").length], ["admins", "添加管理员"], ["audit", "审计日志"],
  ];

  return (
    <main className="min-h-screen bg-slate-50 px-4 pb-20 pt-28">
      <div className="mx-auto max-w-7xl">
        <div className="mb-6"><h1 className="text-3xl font-extrabold">管理后台</h1><p className="mt-2 text-slate-500">账号、身份核验、社区内容与操作审计统一管理。</p></div>
        <div className="mb-6 flex gap-2 overflow-x-auto rounded-2xl bg-white p-2 shadow-sm">{tabs.map(([key, label, count]) => <button key={key} onClick={() => setTab(key)} className={`shrink-0 rounded-xl px-4 py-2.5 text-sm font-bold ${tab === key ? "bg-[#0067D1] text-white" : "text-slate-600 hover:bg-slate-50"}`}>{label}{count !== undefined ? ` ${count}` : ""}</button>)}</div>
        {error && <div className="mb-5 rounded-xl bg-red-50 p-4 text-red-600">{error}</div>}
        {notice && <div className="mb-5 rounded-xl bg-emerald-50 p-4 text-emerald-700">{notice}</div>}

        {tab === "overview" && <div className="space-y-6"><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">{[
          [users.filter((item) => item.status === "active").length, "有效用户"],
          [submissions.filter((item) => item.status === "pending").length, "待审核投稿"],
          [reports.filter((item) => item.status === "open").length, "待处理举报"],
          [messages.filter((item) => item.status === "open").length, "待回复留言"],
          [posts.filter((item) => item.status === "published").length, "公开帖子"],
        ].map(([value, label]) => <div key={label} className="rounded-2xl bg-white p-6 shadow-sm"><p className="text-3xl font-extrabold text-[#0067D1]">{value}</p><p className="mt-1 text-sm font-semibold text-slate-500">{label}</p></div>)}</div><div className="grid gap-5 lg:grid-cols-2"><section className="rounded-2xl bg-white p-6 shadow-sm"><h2 className="text-xl font-extrabold">管理员账号</h2><p className="mt-3 text-slate-700">{user.realName} · {user.username}</p><p className="text-sm text-slate-400">{user.email}</p><form onSubmit={(event) => { event.preventDefault(); void run(async () => { await authAPI.changePassword(adminCurrentPassword, adminNewPassword); setAdminCurrentPassword(""); setAdminNewPassword(""); }, "密码修改成功"); }} className="mt-5 space-y-3"><input type="password" required value={adminCurrentPassword} onChange={(event) => setAdminCurrentPassword(event.target.value)} placeholder="当前密码" className="w-full rounded-xl border px-4 py-3" /><input type="password" required minLength={8} value={adminNewPassword} onChange={(event) => setAdminNewPassword(event.target.value)} placeholder="新密码（至少 8 位）" className="w-full rounded-xl border px-4 py-3" /><button className="rounded-xl bg-[#0067D1] px-5 py-2.5 font-bold text-white">修改密码</button></form></section><section className="rounded-2xl bg-white p-6 shadow-sm"><h2 className="text-xl font-extrabold">快捷入口</h2><div className="mt-4 grid grid-cols-2 gap-3">{tabs.filter(([key]) => !["overview", "admins", "audit"].includes(key)).map(([key, label]) => <button key={key} onClick={() => setTab(key)} className="rounded-xl bg-slate-50 p-4 text-left text-sm font-bold text-slate-700 hover:bg-blue-50 hover:text-[#0067D1]">{label}</button>)}</div></section></div><section className="rounded-2xl bg-white p-6 shadow-sm"><h2 className="text-xl font-extrabold">最近管理操作</h2><div className="mt-4 divide-y">{auditLogs.slice(0, 8).map((log) => <div key={log.id} className="flex justify-between gap-4 py-3 text-sm"><span>{log.admin.realName} · {log.action}</span><time className="shrink-0 text-xs text-slate-400">{new Date(log.createdAt).toLocaleString("zh-CN")}</time></div>)}</div></section></div>}

        {tab === "announcements" && <div className="grid gap-6 lg:grid-cols-[420px_1fr]"><form onSubmit={saveAnnouncement} className="h-fit space-y-4 rounded-2xl bg-white p-6 shadow-sm"><h2 className="text-xl font-extrabold">{editingAnnouncement ? "编辑公告" : "新建公告"}</h2><input required minLength={2} maxLength={150} value={announcementForm.title} onChange={(event) => setAnnouncementForm({ ...announcementForm, title: event.target.value })} placeholder="公告标题" className="w-full rounded-xl border px-4 py-3" /><textarea required minLength={2} maxLength={20000} rows={7} value={announcementForm.content} onChange={(event) => setAnnouncementForm({ ...announcementForm, content: event.target.value })} placeholder="公告正文" className="w-full rounded-xl border p-4" /><div className="grid grid-cols-2 gap-3"><select value={announcementForm.audience} onChange={(event) => setAnnouncementForm({ ...announcementForm, audience: event.target.value as "all" | "cohort", enrollmentYear: event.target.value === "all" ? null : announcementForm.enrollmentYear })} className="rounded-xl border px-3 py-3"><option value="all">所有用户</option><option value="cohort">指定入学年份</option></select>{announcementForm.audience === "cohort" && <input type="number" required value={announcementForm.enrollmentYear ?? ""} onChange={(event) => setAnnouncementForm({ ...announcementForm, enrollmentYear: Number(event.target.value) })} placeholder="入学年份" className="rounded-xl border px-3 py-3" />}</div><select value={announcementForm.status} onChange={(event) => setAnnouncementForm({ ...announcementForm, status: event.target.value as AnnouncementInput["status"] })} className="w-full rounded-xl border px-3 py-3"><option value="draft">保存草稿</option><option value="published">立即/定时发布</option><option value="withdrawn">撤回</option></select><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={announcementForm.isPinned} onChange={(event) => setAnnouncementForm({ ...announcementForm, isPinned: event.target.checked })} />置顶公告</label><label className="block text-sm text-slate-500">发布时间（可选）<input type="datetime-local" value={announcementForm.publishAt ?? ""} onChange={(event) => setAnnouncementForm({ ...announcementForm, publishAt: event.target.value || null })} className="mt-1 w-full rounded-xl border px-3 py-2" /></label><label className="block text-sm text-slate-500">过期时间（可选）<input type="datetime-local" value={announcementForm.expiresAt ?? ""} onChange={(event) => setAnnouncementForm({ ...announcementForm, expiresAt: event.target.value || null })} className="mt-1 w-full rounded-xl border px-3 py-2" /></label><div className="flex gap-2"><button className="rounded-xl bg-[#0067D1] px-5 py-2.5 font-bold text-white">{editingAnnouncement ? "保存修改" : "创建公告"}</button>{editingAnnouncement && <button type="button" onClick={() => { setEditingAnnouncement(null); setAnnouncementForm(EMPTY_ANNOUNCEMENT); }} className="rounded-xl bg-slate-100 px-4">取消</button>}</div></form><div className="space-y-3">{announcements.length === 0 ? <Empty text="暂无公告" /> : announcements.map((item) => <section key={item.id} className="rounded-2xl bg-white p-5 shadow-sm"><div className="flex flex-wrap justify-between gap-3"><div><div className="flex items-center gap-2"><h3 className="font-bold">{item.isPinned ? "[置顶] " : ""}{item.title}</h3><span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs">{item.status}</span></div><p className="mt-1 text-xs text-slate-400">{item.audience === "all" ? "所有用户" : `${item.enrollmentYear} 级`} · 已读 {item.readCount}</p></div><button onClick={() => editAnnouncement(item)} className="text-sm text-[#0067D1]">编辑</button></div><p className="mt-3 line-clamp-4 whitespace-pre-wrap text-sm leading-6 text-slate-600">{item.content}</p></section>)}</div></div>}

        {tab === "submissions" && <div className="space-y-4">{submissions.length === 0 ? <Empty text="暂无投稿" /> : submissions.map((item) => <section key={item.id} className={`rounded-2xl border bg-white p-5 shadow-sm ${item.status === "pending" ? "border-amber-200" : "border-slate-100"}`}><div className="flex flex-wrap justify-between gap-4"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="font-bold">{item.fileName}</h3><span className={`rounded-full px-2 py-1 text-xs font-semibold ${item.status === "pending" ? "bg-amber-50 text-amber-700" : item.status === "approved" ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-600"}`}>{item.status === "pending" ? "待审核" : item.status === "approved" ? "已通过" : "已驳回"}</span></div><p className="mt-2 text-sm text-slate-500">{item.author.realName}（{item.author.nickname}）· {item.author.email} · {item.author.enrollmentYear ? `${item.author.enrollmentYear}级` : "未填写年份"}</p><p className="mt-1 text-xs text-slate-400">分类：{item.category} · {(item.fileSize / 1024 / 1024).toFixed(2)} MB · {new Date(item.submittedAt).toLocaleString("zh-CN")}</p></div><button onClick={() => void run(() => adminForumAPI.downloadSubmission(item.id, item.fileName), "下载已开始")} className="h-fit rounded-xl bg-blue-50 px-4 py-2 text-sm font-bold text-[#0067D1]">下载文件</button></div><textarea rows={3} maxLength={3000} value={submissionNotes[item.id] ?? item.reviewNote} onChange={(event) => setSubmissionNotes((current) => ({ ...current, [item.id]: event.target.value }))} placeholder="填写审核意见（驳回时必填）" className="mt-4 w-full rounded-xl border p-3 text-sm" /><div className="mt-3 flex flex-wrap gap-2"><button onClick={() => void run(async () => { await adminForumAPI.reviewSubmission(item.id, "approved", submissionNotes[item.id] ?? item.reviewNote); setSubmissions(await adminForumAPI.listSubmissions()); }, "投稿已通过")} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-bold text-white">通过</button><button onClick={() => void run(async () => { await adminForumAPI.reviewSubmission(item.id, "rejected", submissionNotes[item.id] ?? item.reviewNote); setSubmissions(await adminForumAPI.listSubmissions()); }, "投稿已驳回")} className="rounded-lg bg-red-50 px-4 py-2 text-sm font-bold text-red-600">驳回</button>{item.status !== "pending" && <button onClick={() => void run(async () => { await adminForumAPI.reviewSubmission(item.id, "pending", submissionNotes[item.id] ?? item.reviewNote); setSubmissions(await adminForumAPI.listSubmissions()); }, "投稿已重新进入审核")} className="rounded-lg bg-slate-100 px-4 py-2 text-sm">重新审核</button>}</div>{item.reviewer && <p className="mt-3 text-xs text-slate-400">审核人：{item.reviewer.realName}{item.reviewedAt ? ` · ${new Date(item.reviewedAt).toLocaleString("zh-CN")}` : ""}</p>}</section>)}</div>}

        {tab === "reports" && <div className="space-y-3">{reports.length === 0 ? <Empty text="暂无举报" /> : reports.map((report) => <section key={report.id} className="rounded-2xl border bg-white p-5 shadow-sm"><div className="flex flex-wrap justify-between gap-4"><div className="min-w-0 flex-1"><div className="flex flex-wrap gap-2 text-sm"><b>{REPORT_REASON_LABELS[report.reason] ?? report.reason}</b><Link to={`/community/${report.postNumber}${report.floor ? `#floor-${report.floor}` : ""}`} className="text-[#0067D1]">#{report.postNumber}{report.floor ? ` · ${report.floor}楼` : ""}</Link><span className="text-slate-400">{report.status}</span></div><p className="mt-3 whitespace-pre-wrap text-sm text-slate-700">{report.targetContent}</p>{report.details && <p className="mt-2 rounded-lg bg-slate-50 p-3 text-sm">补充：{report.details}</p>}<p className="mt-3 text-xs text-slate-400">举报人：{report.reporter.realName}（{report.reporter.nickname}） · 作者：{report.author.realName}（{report.author.nickname}）</p></div><div className="flex gap-2 text-sm"><button onClick={() => void run(async () => { await adminForumAPI.setReportStatus(report.id, "resolved"); setReports((current) => current.map((item) => item.id === report.id ? { ...item, status: "resolved" } : item)); })} className="rounded-lg bg-emerald-50 px-3 py-2 text-emerald-700">已处理</button><button onClick={() => void run(async () => { await adminForumAPI.setReportStatus(report.id, "dismissed"); setReports((current) => current.map((item) => item.id === report.id ? { ...item, status: "dismissed" } : item)); })} className="rounded-lg bg-slate-100 px-3 py-2">驳回</button></div></div></section>)}</div>}

        {tab === "users" && <section className="rounded-2xl bg-white p-5 shadow-sm"><form onSubmit={searchUsers} className="mb-5 flex gap-2"><input value={userKeyword} onChange={(event) => setUserKeyword(event.target.value)} placeholder="搜索昵称、姓名或邮箱" className="min-w-0 flex-1 rounded-xl border px-4 py-2.5" /><button className="rounded-xl bg-slate-800 px-5 text-white">搜索</button></form><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b text-slate-400"><th className="p-3">用户</th><th className="p-3">实名资料</th><th className="p-3">角色</th><th className="p-3">状态</th><th className="p-3">操作</th></tr></thead><tbody>{users.map((item) => <tr key={item.id} className="border-b last:border-0"><td className="p-3"><b>{item.nickname}</b><br/><span className="text-xs text-slate-400">{item.email}</span></td><td className="p-3">{item.realName}<br/><span className="text-xs text-slate-400">{item.enrollmentYear ? `${item.enrollmentYear}级` : "管理员"}</span></td><td className="p-3">{item.role}</td><td className="p-3">{item.status}</td><td className="p-3">{item.status !== "deleted" && item.id !== user.id && <button onClick={() => void run(async () => { const status = item.status === "active" ? "disabled" : "active"; await adminForumAPI.setUserStatus(item.id, status); setUsers((current) => current.map((value) => value.id === item.id ? { ...value, status } : value)); })} className={item.status === "active" ? "text-red-600" : "text-emerald-700"}>{item.status === "active" ? "停用" : "恢复"}</button>}</td></tr>)}</tbody></table></div></section>}

        {tab === "cohorts" && <div className="grid gap-5 lg:grid-cols-[380px_1fr]"><div className="space-y-5"><form onSubmit={saveCohort} className="space-y-3 rounded-2xl bg-white p-5 shadow-sm"><h2 className="font-bold">新增或更新规则</h2><input type="number" required value={cohortYear} onChange={(event) => setCohortYear(event.target.value)} placeholder="入学年份" className="w-full rounded-xl border px-4 py-3" /><input required value={directorName} onChange={(event) => setDirectorName(event.target.value)} placeholder="段长姓名" className="w-full rounded-xl border px-4 py-3" /><button className="rounded-xl bg-[#0067D1] px-5 py-2.5 font-bold text-white">保存规则</button></form><div className="space-y-3 rounded-2xl bg-white p-5 shadow-sm"><h2 className="font-bold">批量导入</h2><p className="text-xs text-slate-400">每行格式：2024, 张老师</p><textarea value={bulkRules} onChange={(event) => setBulkRules(event.target.value)} rows={7} className="w-full rounded-xl border p-3" /><button onClick={() => void importRules()} disabled={!bulkRules.trim()} className="rounded-xl bg-slate-800 px-5 py-2.5 font-bold text-white disabled:opacity-40">导入名单</button></div></div><div className="space-y-3">{cohorts.map((rule) => <div key={rule.id} className="flex items-center justify-between rounded-2xl bg-white p-5 shadow-sm"><div><b>{rule.enrollmentYear} 级</b><p className="text-xs text-slate-400">段长姓名仅以哈希保存，无法在后台回显</p></div><button onClick={() => void run(async () => { const status = rule.status === "active" ? "disabled" : "active"; await adminForumAPI.setCohortRuleStatus(rule.enrollmentYear, status); setCohorts((current) => current.map((item) => item.id === rule.id ? { ...item, status } : item)); })} className={rule.status === "active" ? "text-red-600" : "text-emerald-700"}>{rule.status === "active" ? "停用" : "启用"}</button></div>)}</div></div>}

        {tab === "messages" && <div className="space-y-3">{messages.length === 0 ? <Empty text="暂无用户留言" /> : messages.map((item) => <section key={item.id} className="rounded-2xl bg-white p-5 shadow-sm"><div className="flex justify-between gap-3"><div><h3 className="font-bold">{item.subject}</h3><p className="mt-1 text-xs text-slate-400">{item.user.realName}（{item.user.nickname}）· {item.user.email}</p></div><span className="text-sm text-slate-500">{item.status === "open" ? "待处理" : "已处理"}</span></div><p className="mt-4 whitespace-pre-wrap text-sm text-slate-700">{item.message}</p><textarea value={responses[item.id] ?? item.adminResponse} onChange={(event) => setResponses((current) => ({ ...current, [item.id]: event.target.value }))} rows={3} placeholder="填写给用户的回复" className="mt-4 w-full rounded-xl border p-3" /><div className="mt-3 flex gap-2"><button onClick={() => void run(async () => { await adminForumAPI.respondContactMessage(item.id, "resolved", responses[item.id] ?? item.adminResponse); setMessages(await adminForumAPI.listContactMessages()); }, "回复已保存")} className="rounded-lg bg-[#0067D1] px-4 py-2 text-sm text-white">回复并完成</button><button onClick={() => void run(async () => { await adminForumAPI.respondContactMessage(item.id, "open"); setMessages(await adminForumAPI.listContactMessages()); })} className="rounded-lg bg-slate-100 px-4 py-2 text-sm">重新打开</button></div></section>)}</div>}

        {tab === "admins" && <form onSubmit={createAdmin} className="mx-auto max-w-xl space-y-4 rounded-2xl bg-white p-6 shadow-sm"><h2 className="text-xl font-extrabold">添加管理员</h2><input type="email" required value={adminForm.email} onChange={(event) => setAdminForm({ ...adminForm, email: event.target.value })} placeholder="管理员邮箱" className="w-full rounded-xl border px-4 py-3" /><input required value={adminForm.nickname} onChange={(event) => setAdminForm({ ...adminForm, nickname: event.target.value })} placeholder="昵称" className="w-full rounded-xl border px-4 py-3" /><input required value={adminForm.realName} onChange={(event) => setAdminForm({ ...adminForm, realName: event.target.value })} placeholder="真实姓名" className="w-full rounded-xl border px-4 py-3" /><input type="password" required minLength={12} value={adminForm.temporaryPassword} onChange={(event) => setAdminForm({ ...adminForm, temporaryPassword: event.target.value })} placeholder="临时密码（至少 12 位）" className="w-full rounded-xl border px-4 py-3" /><button className="rounded-xl bg-[#0067D1] px-6 py-3 font-bold text-white">创建管理员</button></form>}

        {tab === "audit" && <section className="overflow-hidden rounded-2xl bg-white shadow-sm"><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b bg-slate-50 text-slate-500"><th className="p-3">时间</th><th className="p-3">管理员</th><th className="p-3">操作</th><th className="p-3">对象</th><th className="p-3">详情</th></tr></thead><tbody>{auditLogs.map((log) => <tr key={log.id} className="border-b last:border-0"><td className="whitespace-nowrap p-3 text-xs text-slate-400">{new Date(log.createdAt).toLocaleString("zh-CN")}</td><td className="p-3">{log.admin.realName}</td><td className="p-3">{log.action}</td><td className="p-3">{log.targetType}<br/><span className="text-xs text-slate-400">{log.targetId}</span></td><td className="max-w-xs truncate p-3 font-mono text-xs">{JSON.stringify(log.metadata)}</td></tr>)}</tbody></table></div></section>}

        {tab === "forum" && <div className="space-y-4">{posts.map((post) => <section key={post.number} className="overflow-hidden rounded-2xl border bg-white shadow-sm"><div className="p-5"><div className="flex flex-wrap justify-between gap-4"><div><Link to={`/community/${post.number}`} className="text-lg font-bold hover:text-[#0067D1]">{post.title}</Link><span className="ml-2 font-mono text-xs text-[#0067D1]">#{post.number}</span><p className="mt-2 text-sm text-slate-500">实名：{post.author.realName} · {post.author.email} · {post.status}</p></div><div className="flex gap-2 text-sm"><button onClick={() => void toggleComments(post.number)} className="rounded-lg bg-blue-50 px-3 py-2 text-[#0067D1]">回复</button>{(["published", "hidden", "deleted_by_admin"] as const).map((status) => <button key={status} onClick={() => void run(async () => { await adminForumAPI.setPostStatus(post.number, status); setPosts((current) => current.map((item) => item.number === post.number ? { ...item, status } : item)); })} className="rounded-lg bg-slate-100 px-3 py-2">{status === "published" ? "恢复" : status === "hidden" ? "隐藏" : "删除"}</button>)}</div></div></div>{expanded === post.number && <div className="space-y-3 border-t bg-slate-50 p-5">{comments[post.number]?.map((comment) => <div key={comment.id} className="rounded-xl bg-white p-4"><div className="flex justify-between gap-3"><span className="text-sm"><b>{comment.floor}楼</b> · 实名：{comment.author.realName} · {comment.status}</span><div className="flex gap-2 text-xs">{(["published", "hidden", "deleted_by_admin"] as const).map((status) => <button key={status} onClick={() => void run(async () => { await adminForumAPI.setCommentStatus(comment.id, status); setComments((current) => ({ ...current, [post.number]: current[post.number].map((item) => item.id === comment.id ? { ...item, status } : item) })); })}>{status === "published" ? "恢复" : status === "hidden" ? "隐藏" : "删除"}</button>)}</div></div><p className="mt-2 text-sm">{comment.content}</p></div>)}</div>}</section>)}</div>}
      </div>
    </main>
  );
}

function Empty({ text }: { text: string }) { return <div className="rounded-2xl bg-white py-16 text-center text-slate-400 shadow-sm">{text}</div>; }
function PageMessage({ text }: { text: string }) { return <main className="min-h-screen bg-slate-50 px-4 pt-40 text-center text-slate-600">{text}</main>; }
