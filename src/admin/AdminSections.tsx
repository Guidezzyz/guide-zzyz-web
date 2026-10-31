import {
  useState,
  type Dispatch,
  type FormEvent,
  type SetStateAction,
} from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Download,
  FileCheck2,
  Flag,
  MessageSquareText,
  Pin,
  Search,
  ShieldCheck,
  Users,
} from "lucide-react";
import {
  authAPI,
  adminForumAPI,
  type AdminAnnouncement,
  type AdminAuditLog,
  type AdminContactMessage,
  type AdminForumComment,
  type AdminForumPost,
  type AdminForumReport,
  type AdminSubmission,
  type AdminUser,
  type AnnouncementInput,
  type CohortRule,
} from "../lib/api";
import type { User } from "../types/auth";
import type { AdminTab } from "./AdminLayout";
import {
  ActionButton,
  EmptyState,
  Panel,
  SectionHeading,
  StatusPill,
  fieldClass,
  formatAdminDate,
  textareaClass,
} from "./AdminUI";

export type RunAction = (
  action: () => Promise<unknown>,
  success?: string,
) => Promise<void>;

const EMPTY_ANNOUNCEMENT: AnnouncementInput = {
  title: "",
  content: "",
  audience: "all",
  enrollmentYear: null,
  status: "draft",
  isPinned: false,
  publishAt: null,
  expiresAt: null,
};

const REPORT_REASON_LABELS: Record<string, string> = {
  spam: "垃圾广告或重复内容",
  abuse: "辱骂、骚扰或不友善内容",
  privacy: "泄露个人隐私",
  misinformation: "虚假或误导信息",
  other: "其他问题",
};

export function OverviewSection({
  user,
  users,
  submissions,
  reports,
  messages,
  posts,
  auditLogs,
  run,
  onNavigate,
}: {
  user: User;
  users: AdminUser[];
  submissions: AdminSubmission[];
  reports: AdminForumReport[];
  messages: AdminContactMessage[];
  posts: AdminForumPost[];
  auditLogs: AdminAuditLog[];
  run: RunAction;
  onNavigate: (tab: AdminTab) => void;
}) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const stats = [
    {
      value: users.filter((item) => item.status === "active").length,
      label: "有效用户",
      icon: Users,
      tone: "bg-blue-50 text-blue-600",
    },
    {
      value: submissions.filter((item) => item.status === "pending").length,
      label: "待审核投稿",
      icon: FileCheck2,
      tone: "bg-amber-50 text-amber-600",
    },
    {
      value: reports.filter((item) => item.status === "open").length,
      label: "待处理举报",
      icon: Flag,
      tone: "bg-red-50 text-red-600",
    },
    {
      value: messages.filter((item) => item.status === "open").length,
      label: "待回复留言",
      icon: MessageSquareText,
      tone: "bg-emerald-50 text-emerald-600",
    },
  ];
  const queues: Array<{
    tab: AdminTab;
    title: string;
    count: number;
    note: string;
  }> = [
    {
      tab: "submissions",
      title: "投稿审核",
      count: stats[1].value,
      note: "检查资料文件并填写审核意见",
    },
    {
      tab: "reports",
      title: "社区举报",
      count: stats[2].value,
      note: "处理被举报的帖子和回复",
    },
    {
      tab: "messages",
      title: "用户留言",
      count: stats[3].value,
      note: "回复用户提交的问题与建议",
    },
  ];

  const changePassword = async (event: FormEvent) => {
    event.preventDefault();
    await run(async () => {
      await authAPI.changePassword(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
    }, "密码修改成功");
  };

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map(({ value, label, icon: Icon, tone }) => (
          <Panel key={label} className="p-5">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-3xl font-extrabold text-slate-950">
                  {value}
                </p>
                <p className="mt-1 text-sm font-semibold text-slate-500">
                  {label}
                </p>
              </div>
              <span className={`rounded-2xl p-3 ${tone}`}>
                <Icon className="h-5 w-5" />
              </span>
            </div>
          </Panel>
        ))}
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.2fr_0.8fr]">
        <Panel className="p-6">
          <SectionHeading
            title="今日待办"
            description="优先处理仍在等待中的事项"
          />
          <div className="mt-5 space-y-3">
            {queues.map((item) => (
              <button
                key={item.tab}
                onClick={() => onNavigate(item.tab)}
                className="flex w-full items-center gap-4 rounded-2xl border border-slate-100 p-4 text-left transition hover:border-blue-100 hover:bg-blue-50/50"
              >
                <span
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl font-extrabold ${item.count > 0 ? "bg-[#0067D1] text-white" : "bg-slate-100 text-slate-400"}`}
                >
                  {item.count}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-bold text-slate-800">
                    {item.title}
                  </span>
                  <span className="block truncate text-xs text-slate-400">
                    {item.note}
                  </span>
                </span>
                <ArrowRight className="h-4 w-4 text-slate-400" />
              </button>
            ))}
          </div>
        </Panel>

        <Panel className="p-6">
          <SectionHeading
            title="管理员账号"
            description={`${user.realName} · ${user.email}`}
          />
          <form onSubmit={changePassword} className="mt-5 space-y-3">
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              placeholder="当前密码"
              className={fieldClass}
            />
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              placeholder="新密码（至少 8 位）"
              className={fieldClass}
            />
            <ActionButton className="w-full">修改登录密码</ActionButton>
          </form>
        </Panel>
      </div>

      <Panel className="p-6">
        <SectionHeading
          title="最近操作"
          description={`当前共有 ${posts.filter((item) => item.status === "published").length} 篇公开帖子`}
          action={
            <button
              onClick={() => onNavigate("audit")}
              className="text-sm font-bold text-[#0067D1]"
            >
              查看全部
            </button>
          }
        />
        <div className="mt-4 divide-y divide-slate-100">
          {auditLogs.slice(0, 6).map((log) => (
            <div
              key={log.id}
              className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
            >
              <span className="font-semibold text-slate-700">
                {log.admin.realName} · {log.action}
              </span>
              <time className="text-xs text-slate-400">
                {formatAdminDate(log.createdAt)}
              </time>
            </div>
          ))}
          {auditLogs.length === 0 && (
            <p className="py-8 text-center text-sm text-slate-400">
              暂无操作记录
            </p>
          )}
        </div>
      </Panel>
    </div>
  );
}

export function AnnouncementsSection({
  items,
  setItems,
  run,
}: {
  items: AdminAnnouncement[];
  setItems: Dispatch<SetStateAction<AdminAnnouncement[]>>;
  run: RunAction;
}) {
  const [form, setForm] = useState<AnnouncementInput>(EMPTY_ANNOUNCEMENT);
  const [editingId, setEditingId] = useState<string | null>(null);

  const reset = () => {
    setForm(EMPTY_ANNOUNCEMENT);
    setEditingId(null);
  };
  const save = async (event: FormEvent) => {
    event.preventDefault();
    await run(
      async () => {
        if (editingId) await adminForumAPI.updateAnnouncement(editingId, form);
        else await adminForumAPI.createAnnouncement(form);
        setItems(await adminForumAPI.listAnnouncements());
        reset();
      },
      editingId ? "公告已更新" : "公告已创建",
    );
  };
  const edit = (item: AdminAnnouncement) => {
    setEditingId(item.id);
    setForm({
      title: item.title,
      content: item.content,
      audience: item.audience,
      enrollmentYear: item.enrollmentYear,
      status: item.status,
      isPinned: item.isPinned,
      publishAt: item.publishAt?.slice(0, 16) ?? null,
      expiresAt: item.expiresAt?.slice(0, 16) ?? null,
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="grid gap-5 xl:grid-cols-[400px_minmax(0,1fr)]">
      <Panel className="h-fit p-6 xl:sticky xl:top-24">
        <SectionHeading
          title={editingId ? "编辑公告" : "新建公告"}
          description="向全部用户或指定年级发布消息"
        />
        <form onSubmit={save} className="mt-5 space-y-3">
          <input
            required
            minLength={2}
            maxLength={150}
            value={form.title}
            onChange={(event) =>
              setForm({ ...form, title: event.target.value })
            }
            placeholder="公告标题"
            className={fieldClass}
          />
          <textarea
            required
            minLength={2}
            maxLength={20000}
            rows={7}
            value={form.content}
            onChange={(event) =>
              setForm({ ...form, content: event.target.value })
            }
            placeholder="公告正文"
            className={textareaClass}
          />
          <div className="grid grid-cols-2 gap-3">
            <select
              value={form.audience}
              onChange={(event) =>
                setForm({
                  ...form,
                  audience: event.target.value as AnnouncementInput["audience"],
                  enrollmentYear:
                    event.target.value === "all" ? null : form.enrollmentYear,
                })
              }
              className={fieldClass}
            >
              <option value="all">所有用户</option>
              <option value="cohort">指定年级</option>
            </select>
            {form.audience === "cohort" && (
              <input
                type="number"
                required
                value={form.enrollmentYear ?? ""}
                onChange={(event) =>
                  setForm({
                    ...form,
                    enrollmentYear: Number(event.target.value),
                  })
                }
                placeholder="入学年份"
                className={fieldClass}
              />
            )}
          </div>
          <select
            value={form.status}
            onChange={(event) =>
              setForm({
                ...form,
                status: event.target.value as AnnouncementInput["status"],
              })
            }
            className={fieldClass}
          >
            <option value="draft">保存草稿</option>
            <option value="published">发布</option>
            <option value="withdrawn">撤回</option>
          </select>
          <label className="flex cursor-pointer items-center gap-2 rounded-2xl bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-600">
            <input
              type="checkbox"
              checked={form.isPinned}
              onChange={(event) =>
                setForm({ ...form, isPinned: event.target.checked })
              }
              className="h-4 w-4"
            />
            <Pin className="h-4 w-4" />
            置顶公告
          </label>
          <label className="block text-xs font-semibold text-slate-500">
            发布时间（可选）
            <input
              type="datetime-local"
              value={form.publishAt ?? ""}
              onChange={(event) =>
                setForm({ ...form, publishAt: event.target.value || null })
              }
              className={`${fieldClass} mt-1`}
            />
          </label>
          <label className="block text-xs font-semibold text-slate-500">
            过期时间（可选）
            <input
              type="datetime-local"
              value={form.expiresAt ?? ""}
              onChange={(event) =>
                setForm({ ...form, expiresAt: event.target.value || null })
              }
              className={`${fieldClass} mt-1`}
            />
          </label>
          <div className="flex gap-2">
            <ActionButton className="flex-1">
              {editingId ? "保存修改" : "创建公告"}
            </ActionButton>
            {editingId && (
              <ActionButton type="button" variant="ghost" onClick={reset}>
                取消
              </ActionButton>
            )}
          </div>
        </form>
      </Panel>

      <div className="space-y-3">
        {items.length === 0 ? (
          <EmptyState text="暂无公告" />
        ) : (
          items.map((item) => (
            <Panel key={item.id} className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-extrabold text-slate-900">
                      {item.title}
                    </h3>
                    {item.isPinned && (
                      <span className="text-[#0067D1]">
                        <Pin className="h-4 w-4" />
                      </span>
                    )}
                    <StatusPill status={item.status} />
                  </div>
                  <p className="mt-1 text-xs text-slate-400">
                    {item.audience === "all"
                      ? "所有用户"
                      : `${item.enrollmentYear} 级`}{" "}
                    · 已读 {item.readCount} · {formatAdminDate(item.createdAt)}
                  </p>
                </div>
                <ActionButton
                  variant="ghost"
                  compact
                  onClick={() => edit(item)}
                >
                  编辑
                </ActionButton>
              </div>
              <p className="mt-4 line-clamp-4 whitespace-pre-wrap text-sm leading-6 text-slate-600">
                {item.content}
              </p>
            </Panel>
          ))
        )}
      </div>
    </div>
  );
}

export function SubmissionsSection({
  items,
  setItems,
  run,
}: {
  items: AdminSubmission[];
  setItems: Dispatch<SetStateAction<AdminSubmission[]>>;
  run: RunAction;
}) {
  const [notes, setNotes] = useState<Record<string, string>>({});
  const review = (
    item: AdminSubmission,
    status: AdminSubmission["status"],
    success: string,
  ) =>
    run(async () => {
      await adminForumAPI.reviewSubmission(
        item.id,
        status,
        notes[item.id] ?? item.reviewNote,
      );
      setItems(await adminForumAPI.listSubmissions());
    }, success);
  if (items.length === 0) return <EmptyState text="暂无投稿" />;
  return (
    <div className="space-y-4">
      {items.map((item) => (
        <Panel
          key={item.id}
          className={`p-5 ${item.status === "pending" ? "ring-1 ring-amber-200" : ""}`}
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="break-all font-extrabold text-slate-900">
                  {item.fileName}
                </h3>
                <StatusPill status={item.status} />
              </div>
              <p className="mt-2 text-sm text-slate-500">
                {item.author.realName}（{item.author.nickname}） ·{" "}
                {item.author.email}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                {item.author.enrollmentYear
                  ? `${item.author.enrollmentYear} 级 · `
                  : ""}
                {item.category} · {(item.fileSize / 1024 / 1024).toFixed(2)} MB
                · {formatAdminDate(item.submittedAt)}
              </p>
            </div>
            <ActionButton
              variant="ghost"
              onClick={() =>
                void run(
                  () =>
                    adminForumAPI.downloadSubmission(item.id, item.fileName),
                  "下载已开始",
                )
              }
            >
              <Download className="h-4 w-4" />
              下载
            </ActionButton>
          </div>
          <textarea
            rows={3}
            maxLength={3000}
            value={notes[item.id] ?? item.reviewNote}
            onChange={(event) =>
              setNotes((current) => ({
                ...current,
                [item.id]: event.target.value,
              }))
            }
            placeholder="审核意见（驳回时必填）"
            className={`${textareaClass} mt-4`}
          />
          <div className="mt-3 flex flex-wrap gap-2">
            <ActionButton
              variant="success"
              compact
              onClick={() => void review(item, "approved", "投稿已通过")}
            >
              通过
            </ActionButton>
            <ActionButton
              variant="danger"
              compact
              onClick={() => void review(item, "rejected", "投稿已驳回")}
            >
              驳回
            </ActionButton>
            {item.status !== "pending" && (
              <ActionButton
                variant="ghost"
                compact
                onClick={() =>
                  void review(item, "pending", "投稿已重新进入审核")
                }
              >
                重新审核
              </ActionButton>
            )}
          </div>
          {item.reviewer && (
            <p className="mt-3 text-xs text-slate-400">
              审核人：{item.reviewer.realName} ·{" "}
              {formatAdminDate(item.reviewedAt)}
            </p>
          )}
        </Panel>
      ))}
    </div>
  );
}

export function ReportsSection({
  items,
  setItems,
  run,
}: {
  items: AdminForumReport[];
  setItems: Dispatch<SetStateAction<AdminForumReport[]>>;
  run: RunAction;
}) {
  const update = (
    id: string,
    status: AdminForumReport["status"],
    success: string,
  ) =>
    run(async () => {
      await adminForumAPI.setReportStatus(id, status);
      setItems((current) =>
        current.map((item) => (item.id === id ? { ...item, status } : item)),
      );
    }, success);
  if (items.length === 0) return <EmptyState text="暂无举报" />;
  return (
    <div className="space-y-3">
      {items.map((report) => (
        <Panel key={report.id} className="p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-extrabold text-slate-900">
                  {REPORT_REASON_LABELS[report.reason] ?? report.reason}
                </h3>
                <StatusPill status={report.status} />
                <Link
                  to={`/community/${report.postNumber}${report.floor ? `#floor-${report.floor}` : ""}`}
                  className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-bold text-[#0067D1]"
                >
                  查看原内容
                </Link>
              </div>
              <p className="mt-4 whitespace-pre-wrap rounded-2xl bg-slate-50 p-4 text-sm leading-6 text-slate-700">
                {report.targetContent}
              </p>
              {report.details && (
                <p className="mt-3 text-sm text-slate-500">
                  补充说明：{report.details}
                </p>
              )}
              <p className="mt-3 text-xs text-slate-400">
                举报人：{report.reporter.realName}（{report.reporter.nickname}）
                · 内容作者：{report.author.realName}（{report.author.nickname}）
                · {formatAdminDate(report.createdAt)}
              </p>
            </div>
            {report.status === "open" && (
              <div className="flex gap-2">
                <ActionButton
                  variant="success"
                  compact
                  onClick={() =>
                    void update(report.id, "resolved", "举报已处理")
                  }
                >
                  已处理
                </ActionButton>
                <ActionButton
                  variant="ghost"
                  compact
                  onClick={() =>
                    void update(report.id, "dismissed", "举报已忽略")
                  }
                >
                  忽略
                </ActionButton>
              </div>
            )}
          </div>
        </Panel>
      ))}
    </div>
  );
}

export function MessagesSection({
  items,
  setItems,
  run,
}: {
  items: AdminContactMessage[];
  setItems: Dispatch<SetStateAction<AdminContactMessage[]>>;
  run: RunAction;
}) {
  const [responses, setResponses] = useState<Record<string, string>>({});
  const update = (item: AdminContactMessage, status: "open" | "resolved") =>
    run(
      async () => {
        await adminForumAPI.respondContactMessage(
          item.id,
          status,
          status === "resolved"
            ? (responses[item.id] ?? item.adminResponse)
            : "",
        );
        setItems(await adminForumAPI.listContactMessages());
      },
      status === "resolved" ? "回复已发送" : "留言已重新打开",
    );
  if (items.length === 0) return <EmptyState text="暂无用户留言" />;
  return (
    <div className="space-y-3">
      {items.map((item) => (
        <Panel key={item.id} className="p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="font-extrabold text-slate-900">{item.subject}</h3>
              <p className="mt-1 text-xs text-slate-400">
                {item.user.realName}（{item.user.nickname}）· {item.user.email}{" "}
                · {formatAdminDate(item.createdAt)}
              </p>
            </div>
            <StatusPill status={item.status} />
          </div>
          <p className="mt-4 whitespace-pre-wrap rounded-2xl bg-slate-50 p-4 text-sm leading-6 text-slate-700">
            {item.message}
          </p>
          <textarea
            value={responses[item.id] ?? item.adminResponse}
            onChange={(event) =>
              setResponses((current) => ({
                ...current,
                [item.id]: event.target.value,
              }))
            }
            rows={3}
            placeholder="输入回复内容"
            className={`${textareaClass} mt-4`}
          />
          <div className="mt-3 flex gap-2">
            <ActionButton compact onClick={() => void update(item, "resolved")}>
              回复并完成
            </ActionButton>
            {item.status === "resolved" && (
              <ActionButton
                variant="ghost"
                compact
                onClick={() => void update(item, "open")}
              >
                重新打开
              </ActionButton>
            )}
          </div>
        </Panel>
      ))}
    </div>
  );
}

export function UsersSection({
  currentUserId,
  items,
  setItems,
  run,
}: {
  currentUserId: string;
  items: AdminUser[];
  setItems: Dispatch<SetStateAction<AdminUser[]>>;
  run: RunAction;
}) {
  const [keyword, setKeyword] = useState("");
  const search = async (event: FormEvent) => {
    event.preventDefault();
    await run(async () => setItems(await adminForumAPI.listUsers(keyword)), "");
  };
  const toggle = (item: AdminUser) =>
    run(
      async () => {
        const status = item.status === "active" ? "disabled" : "active";
        await adminForumAPI.setUserStatus(item.id, status);
        setItems((current) =>
          current.map((value) =>
            value.id === item.id ? { ...value, status } : value,
          ),
        );
      },
      item.status === "active" ? "账号已停用" : "账号已恢复",
    );
  return (
    <Panel className="overflow-hidden">
      <div className="border-b border-slate-100 p-5">
        <form onSubmit={search} className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder="搜索昵称、姓名或邮箱"
              className={`${fieldClass} pl-11`}
            />
          </div>
          <ActionButton>搜索</ActionButton>
        </form>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead>
            <tr className="bg-slate-50 text-xs text-slate-500">
              <th className="p-4">用户</th>
              <th className="p-4">实名信息</th>
              <th className="p-4">角色</th>
              <th className="p-4">状态</th>
              <th className="p-4 text-right">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.map((item) => (
              <tr key={item.id} className="hover:bg-slate-50/70">
                <td className="p-4">
                  <b className="text-slate-900">{item.nickname}</b>
                  <br />
                  <span className="text-xs text-slate-400">{item.email}</span>
                </td>
                <td className="p-4">
                  {item.realName}
                  <br />
                  <span className="text-xs text-slate-400">
                    {item.enrollmentYear ? `${item.enrollmentYear} 级` : "—"}
                  </span>
                </td>
                <td className="p-4">
                  <StatusPill status={item.role} />
                </td>
                <td className="p-4">
                  <StatusPill status={item.status} />
                </td>
                <td className="p-4 text-right">
                  {item.status !== "deleted" && item.id !== currentUserId && (
                    <ActionButton
                      variant={item.status === "active" ? "danger" : "ghost"}
                      compact
                      onClick={() => void toggle(item)}
                    >
                      {item.status === "active" ? "停用" : "恢复"}
                    </ActionButton>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

export function CohortsSection({
  items,
  setItems,
  run,
}: {
  items: CohortRule[];
  setItems: Dispatch<SetStateAction<CohortRule[]>>;
  run: RunAction;
}) {
  const [year, setYear] = useState("");
  const [director, setDirector] = useState("");
  const [bulk, setBulk] = useState("");
  const save = async (event: FormEvent) => {
    event.preventDefault();
    await run(async () => {
      await adminForumAPI.saveCohortRule(Number(year), director);
      setYear("");
      setDirector("");
      setItems(await adminForumAPI.listCohortRules());
    }, "段长规则已保存");
  };
  const importRules = async () => {
    const rules = bulk
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [enrollmentYear, ...name] = line.split(/[,，\s]+/);
        return {
          enrollmentYear: Number(enrollmentYear),
          directorName: name.join(" "),
        };
      });
    await run(async () => {
      await adminForumAPI.importCohortRules(rules);
      setBulk("");
      setItems(await adminForumAPI.listCohortRules());
    }, `已导入 ${rules.length} 条规则`);
  };
  const toggle = (item: CohortRule) =>
    run(async () => {
      const status = item.status === "active" ? "disabled" : "active";
      await adminForumAPI.setCohortRuleStatus(item.enrollmentYear, status);
      setItems((current) =>
        current.map((rule) =>
          rule.id === item.id ? { ...rule, status } : rule,
        ),
      );
    }, "规则状态已更新");
  return (
    <div className="grid gap-5 xl:grid-cols-[390px_minmax(0,1fr)]">
      <div className="space-y-5">
        <Panel className="p-5">
          <SectionHeading
            title="新增或更新规则"
            description="同一年份再次保存会覆盖原规则"
          />
          <form onSubmit={save} className="mt-4 space-y-3">
            <input
              type="number"
              required
              value={year}
              onChange={(event) => setYear(event.target.value)}
              placeholder="入学年份"
              className={fieldClass}
            />
            <input
              required
              value={director}
              onChange={(event) => setDirector(event.target.value)}
              placeholder="段长姓名"
              className={fieldClass}
            />
            <ActionButton className="w-full">保存规则</ActionButton>
          </form>
        </Panel>
        <Panel className="p-5">
          <SectionHeading
            title="批量导入"
            description="每行格式：2024, 张老师"
          />
          <textarea
            value={bulk}
            onChange={(event) => setBulk(event.target.value)}
            rows={7}
            className={`${textareaClass} mt-4`}
          />
          <ActionButton
            variant="neutral"
            className="mt-3 w-full"
            disabled={!bulk.trim()}
            onClick={() => void importRules()}
          >
            导入名单
          </ActionButton>
        </Panel>
      </div>
      <div className="space-y-3">
        {items.length === 0 ? (
          <EmptyState text="暂无段长规则" />
        ) : (
          items.map((item) => (
            <Panel
              key={item.id}
              className="flex items-center justify-between gap-4 p-5"
            >
              <div>
                <div className="flex items-center gap-2">
                  <b className="text-slate-900">{item.enrollmentYear} 级</b>
                  <StatusPill status={item.status} />
                </div>
                <p className="mt-1 text-xs text-slate-400">
                  姓名仅以不可逆摘要保存 · 更新于{" "}
                  {formatAdminDate(item.updatedAt)}
                </p>
              </div>
              <ActionButton
                variant={item.status === "active" ? "danger" : "ghost"}
                compact
                onClick={() => void toggle(item)}
              >
                {item.status === "active" ? "停用" : "启用"}
              </ActionButton>
            </Panel>
          ))
        )}
      </div>
    </div>
  );
}

export function AdminsSection({
  setUsers,
  run,
}: {
  setUsers: Dispatch<SetStateAction<AdminUser[]>>;
  run: RunAction;
}) {
  const [form, setForm] = useState({
    email: "",
    nickname: "",
    realName: "",
    temporaryPassword: "",
  });
  const create = async (event: FormEvent) => {
    event.preventDefault();
    await run(async () => {
      await adminForumAPI.createAdmin(form);
      setForm({ email: "", nickname: "", realName: "", temporaryPassword: "" });
      setUsers(await adminForumAPI.listUsers());
    }, "管理员账号已创建");
  };
  return (
    <Panel className="mx-auto max-w-2xl p-6 sm:p-8">
      <div className="mb-6 flex items-start gap-4">
        <span className="rounded-2xl bg-blue-50 p-3 text-[#0067D1]">
          <ShieldCheck className="h-6 w-6" />
        </span>
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">创建管理员</h2>
          <p className="mt-1 text-sm text-slate-500">
            新账号将立即拥有全部后台权限，请谨慎分配。
          </p>
        </div>
      </div>
      <form onSubmit={create} className="grid gap-4 sm:grid-cols-2">
        <label className="text-xs font-bold text-slate-500">
          邮箱
          <input
            type="email"
            required
            value={form.email}
            onChange={(event) =>
              setForm({ ...form, email: event.target.value })
            }
            className={`${fieldClass} mt-1`}
          />
        </label>
        <label className="text-xs font-bold text-slate-500">
          昵称
          <input
            required
            value={form.nickname}
            onChange={(event) =>
              setForm({ ...form, nickname: event.target.value })
            }
            className={`${fieldClass} mt-1`}
          />
        </label>
        <label className="text-xs font-bold text-slate-500">
          真实姓名
          <input
            required
            value={form.realName}
            onChange={(event) =>
              setForm({ ...form, realName: event.target.value })
            }
            className={`${fieldClass} mt-1`}
          />
        </label>
        <label className="text-xs font-bold text-slate-500">
          临时密码
          <input
            type="password"
            required
            minLength={12}
            value={form.temporaryPassword}
            onChange={(event) =>
              setForm({ ...form, temporaryPassword: event.target.value })
            }
            placeholder="至少 12 位"
            className={`${fieldClass} mt-1`}
          />
        </label>
        <ActionButton className="sm:col-span-2">创建管理员账号</ActionButton>
      </form>
    </Panel>
  );
}

export function AuditSection({ items }: { items: AdminAuditLog[] }) {
  return (
    <Panel className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[780px] text-left text-sm">
          <thead>
            <tr className="bg-slate-50 text-xs text-slate-500">
              <th className="p-4">时间</th>
              <th className="p-4">管理员</th>
              <th className="p-4">操作</th>
              <th className="p-4">对象</th>
              <th className="p-4">详情</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.map((log) => (
              <tr key={log.id} className="align-top hover:bg-slate-50/70">
                <td className="whitespace-nowrap p-4 text-xs text-slate-400">
                  {formatAdminDate(log.createdAt)}
                </td>
                <td className="p-4 font-semibold text-slate-700">
                  {log.admin.realName}
                </td>
                <td className="p-4">{log.action}</td>
                <td className="p-4 text-xs">
                  <b>{log.targetType}</b>
                  <br />
                  <span className="text-slate-400">{log.targetId ?? "—"}</span>
                </td>
                <td className="max-w-sm p-4">
                  <code className="block overflow-hidden text-ellipsis whitespace-nowrap rounded-lg bg-slate-50 px-2 py-1 text-xs text-slate-500">
                    {JSON.stringify(log.metadata)}
                  </code>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {items.length === 0 && (
        <p className="py-16 text-center text-sm text-slate-400">暂无审计记录</p>
      )}
    </Panel>
  );
}

export function ForumSection({
  posts,
  setPosts,
  comments,
  setComments,
  run,
}: {
  posts: AdminForumPost[];
  setPosts: Dispatch<SetStateAction<AdminForumPost[]>>;
  comments: Record<string, AdminForumComment[]>;
  setComments: Dispatch<SetStateAction<Record<string, AdminForumComment[]>>>;
  run: RunAction;
}) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const toggleComments = async (number: string) => {
    if (expanded === number) return setExpanded(null);
    setExpanded(number);
    if (!comments[number])
      await run(async () => {
        const loaded = await adminForumAPI.listComments(number);
        setComments((current) => ({ ...current, [number]: loaded }));
      }, "");
  };
  const setPostStatus = (
    number: string,
    status: "published" | "hidden" | "deleted_by_admin",
  ) =>
    run(async () => {
      await adminForumAPI.setPostStatus(number, status);
      setPosts((current) =>
        current.map((item) =>
          item.number === number ? { ...item, status } : item,
        ),
      );
    }, "帖子状态已更新");
  const setCommentStatus = (
    postNumber: string,
    id: string,
    status: "published" | "hidden" | "deleted_by_admin",
  ) =>
    run(async () => {
      await adminForumAPI.setCommentStatus(id, status);
      setComments((current) => ({
        ...current,
        [postNumber]: current[postNumber].map((item) =>
          item.id === id ? { ...item, status } : item,
        ),
      }));
    }, "回复状态已更新");
  if (posts.length === 0) return <EmptyState text="暂无论坛内容" />;
  return (
    <div className="space-y-4">
      {posts.map((post) => (
        <Panel key={post.number} className="overflow-hidden">
          <div className="p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    to={`/community/${post.number}`}
                    className="text-lg font-extrabold text-slate-900 hover:text-[#0067D1]"
                  >
                    {post.title}
                  </Link>
                  <StatusPill status={post.status} />
                </div>
                <p className="mt-1 font-mono text-xs text-[#0067D1]">
                  #{post.number}
                </p>
                <p className="mt-2 text-sm text-slate-500">
                  {post.author.realName}（{post.author.nickname}）·{" "}
                  {post.author.email} · {formatAdminDate(post.createdAt)}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <ActionButton
                  variant="ghost"
                  compact
                  onClick={() => void toggleComments(post.number)}
                >
                  {expanded === post.number ? "收起回复" : "查看回复"}
                </ActionButton>
                {post.status !== "published" && (
                  <ActionButton
                    variant="success"
                    compact
                    onClick={() => void setPostStatus(post.number, "published")}
                  >
                    恢复
                  </ActionButton>
                )}
                {post.status !== "hidden" && (
                  <ActionButton
                    variant="ghost"
                    compact
                    onClick={() => void setPostStatus(post.number, "hidden")}
                  >
                    隐藏
                  </ActionButton>
                )}
                {post.status !== "deleted_by_admin" && (
                  <ActionButton
                    variant="danger"
                    compact
                    onClick={() =>
                      void setPostStatus(post.number, "deleted_by_admin")
                    }
                  >
                    删除
                  </ActionButton>
                )}
              </div>
            </div>
          </div>
          {expanded === post.number && (
            <div className="space-y-3 border-t border-slate-100 bg-slate-50 p-4 sm:p-5">
              {comments[post.number]?.length ? (
                comments[post.number].map((comment) => (
                  <div
                    key={comment.id}
                    className="rounded-2xl border border-slate-100 bg-white p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <b className="text-sm text-slate-800">
                            {comment.publicLabel}
                          </b>
                          <StatusPill status={comment.status} />
                        </div>
                        <p className="mt-1 text-xs text-slate-400">
                          实名：{comment.author.realName} ·{" "}
                          {formatAdminDate(comment.createdAt)}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        {comment.status !== "published" && (
                          <ActionButton
                            variant="success"
                            compact
                            onClick={() =>
                              void setCommentStatus(
                                post.number,
                                comment.id,
                                "published",
                              )
                            }
                          >
                            恢复
                          </ActionButton>
                        )}
                        {comment.status !== "hidden" && (
                          <ActionButton
                            variant="ghost"
                            compact
                            onClick={() =>
                              void setCommentStatus(
                                post.number,
                                comment.id,
                                "hidden",
                              )
                            }
                          >
                            隐藏
                          </ActionButton>
                        )}
                        {comment.status !== "deleted_by_admin" && (
                          <ActionButton
                            variant="danger"
                            compact
                            onClick={() =>
                              void setCommentStatus(
                                post.number,
                                comment.id,
                                "deleted_by_admin",
                              )
                            }
                          >
                            删除
                          </ActionButton>
                        )}
                      </div>
                    </div>
                    <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-700">
                      {comment.content}
                    </p>
                  </div>
                ))
              ) : (
                <p className="py-6 text-center text-sm text-slate-400">
                  暂无回复
                </p>
              )}
            </div>
          )}
        </Panel>
      ))}
    </div>
  );
}
