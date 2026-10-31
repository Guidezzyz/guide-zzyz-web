import type { ReactNode } from "react";
import {
  BellRing,
  BookOpenCheck,
  ClipboardList,
  FileCheck2,
  Flag,
  LayoutDashboard,
  MessageSquareText,
  RefreshCw,
  ScrollText,
  ShieldCheck,
  UserCog,
  Users,
  type LucideIcon,
} from "lucide-react";
import { ActionButton } from "./AdminUI";

export type AdminTab =
  | "overview"
  | "announcements"
  | "submissions"
  | "reports"
  | "forum"
  | "users"
  | "cohorts"
  | "messages"
  | "admins"
  | "audit";

type NavItem = {
  key: AdminTab;
  label: string;
  description: string;
  icon: LucideIcon;
};

const NAV_GROUPS: Array<{ label: string; items: NavItem[] }> = [
  {
    label: "工作台",
    items: [
      {
        key: "overview",
        label: "概览",
        description: "数据与快捷操作",
        icon: LayoutDashboard,
      },
    ],
  },
  {
    label: "内容与服务",
    items: [
      {
        key: "submissions",
        label: "投稿审核",
        description: "资料投稿处理",
        icon: FileCheck2,
      },
      {
        key: "reports",
        label: "举报处理",
        description: "社区举报队列",
        icon: Flag,
      },
      {
        key: "messages",
        label: "用户留言",
        description: "回复用户咨询",
        icon: MessageSquareText,
      },
      {
        key: "forum",
        label: "论坛内容",
        description: "帖子与回复管理",
        icon: BookOpenCheck,
      },
      {
        key: "announcements",
        label: "公告管理",
        description: "发布站内公告",
        icon: BellRing,
      },
    ],
  },
  {
    label: "用户与权限",
    items: [
      {
        key: "users",
        label: "用户管理",
        description: "账号状态管理",
        icon: Users,
      },
      {
        key: "cohorts",
        label: "段长规则",
        description: "注册身份核验",
        icon: ClipboardList,
      },
      {
        key: "admins",
        label: "管理员",
        description: "创建管理账号",
        icon: UserCog,
      },
    ],
  },
  {
    label: "系统",
    items: [
      {
        key: "audit",
        label: "审计日志",
        description: "操作记录追踪",
        icon: ScrollText,
      },
    ],
  },
];

export const ADMIN_PAGE_META = Object.fromEntries(
  NAV_GROUPS.flatMap((group) => group.items.map((item) => [item.key, item])),
) as Record<AdminTab, NavItem>;

export function AdminLayout({
  activeTab,
  onTabChange,
  counts,
  loading,
  onRefresh,
  error,
  notice,
  children,
}: {
  activeTab: AdminTab;
  onTabChange: (tab: AdminTab) => void;
  counts: Partial<Record<AdminTab, number>>;
  loading: boolean;
  onRefresh: () => void;
  error: string;
  notice: string;
  children: ReactNode;
}) {
  const current = ADMIN_PAGE_META[activeTab];

  const navButton = (item: NavItem, mobile = false) => {
    const Icon = item.icon;
    const active = activeTab === item.key;
    const count = counts[item.key];
    return (
      <button
        key={item.key}
        onClick={() => onTabChange(item.key)}
        className={`${mobile ? "min-w-[148px]" : "w-full"} group flex items-center gap-3 rounded-2xl px-3 py-3 text-left transition ${
          active
            ? "bg-[#0067D1] text-white shadow-lg shadow-blue-100"
            : "text-slate-600 hover:bg-slate-50"
        }`}
      >
        <span
          className={`rounded-xl p-2 ${active ? "bg-white/15" : "bg-slate-100 text-slate-500 group-hover:bg-white"}`}
        >
          <Icon className="h-4 w-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-bold">{item.label}</span>
          {!mobile && (
            <span
              className={`block truncate text-[11px] ${active ? "text-blue-100" : "text-slate-400"}`}
            >
              {item.description}
            </span>
          )}
        </span>
        {count !== undefined && count > 0 && (
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold ${active ? "bg-white text-[#0067D1]" : "bg-blue-50 text-[#0067D1]"}`}
          >
            {count > 99 ? "99+" : count}
          </span>
        )}
      </button>
    );
  };

  return (
    <main className="min-h-screen bg-slate-50 px-4 pb-20 pt-24 sm:px-6 lg:pt-28">
      <div className="mx-auto max-w-[1480px]">
        <div className="mb-5 flex gap-2 overflow-x-auto rounded-3xl border border-slate-100 bg-white p-2 shadow-sm lg:hidden">
          {NAV_GROUPS.flatMap((group) =>
            group.items.map((item) => navButton(item, true)),
          )}
        </div>

        <div className="grid items-start gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
          <aside className="sticky top-24 hidden max-h-[calc(100vh-7rem)] overflow-y-auto rounded-3xl border border-slate-100 bg-white p-4 shadow-sm lg:block">
            <div className="mb-5 flex items-center gap-3 rounded-2xl bg-gradient-to-br from-blue-50 to-cyan-50 p-4">
              <span className="rounded-2xl bg-[#0067D1] p-2.5 text-white">
                <ShieldCheck className="h-5 w-5" />
              </span>
              <div>
                <p className="font-extrabold text-slate-900">管理中心</p>
                <p className="text-xs text-slate-500">Guide ZZYZ</p>
              </div>
            </div>
            <nav className="space-y-5">
              {NAV_GROUPS.map((group) => (
                <div key={group.label}>
                  <p className="mb-1.5 px-3 text-[11px] font-bold uppercase tracking-widest text-slate-400">
                    {group.label}
                  </p>
                  <div className="space-y-1">
                    {group.items.map((item) => navButton(item))}
                  </div>
                </div>
              ))}
            </nav>
          </aside>

          <div className="min-w-0">
            <header className="mb-5 overflow-hidden rounded-3xl border border-blue-100 bg-gradient-to-br from-white via-white to-blue-50 p-6 shadow-sm sm:p-7">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-[#0067D1]">
                    管理后台
                  </p>
                  <h1 className="text-2xl font-extrabold text-slate-950 sm:text-3xl">
                    {current.label}
                  </h1>
                  <p className="mt-2 text-sm text-slate-500">
                    {current.description}
                  </p>
                </div>
                <ActionButton
                  variant="ghost"
                  onClick={onRefresh}
                  disabled={loading}
                >
                  <RefreshCw
                    className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
                  />
                  {loading ? "正在刷新" : "刷新数据"}
                </ActionButton>
              </div>
            </header>

            {error && (
              <div
                role="alert"
                className="mb-5 rounded-2xl border border-red-100 bg-red-50 px-4 py-3 text-sm font-semibold text-red-600"
              >
                {error}
              </div>
            )}
            {notice && (
              <div className="mb-5 rounded-2xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">
                {notice}
              </div>
            )}
            {children}
          </div>
        </div>
      </div>
    </main>
  );
}
