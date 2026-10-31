import type { ReactNode } from "react";
import { Inbox } from "lucide-react";

export const fieldClass =
  "w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-400 focus:ring-4 focus:ring-blue-50";

export const textareaClass = `${fieldClass} resize-y`;

export function Panel({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-3xl border border-slate-100 bg-white shadow-sm ${className}`}
    >
      {children}
    </section>
  );
}

export function SectionHeading({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h2 className="text-lg font-extrabold text-slate-900">{title}</h2>
        {description && (
          <p className="mt-1 text-sm text-slate-500">{description}</p>
        )}
      </div>
      {action}
    </div>
  );
}

type ButtonVariant = "primary" | "neutral" | "success" | "danger" | "ghost";

const buttonVariants: Record<ButtonVariant, string> = {
  primary:
    "bg-[#0067D1] text-white hover:bg-blue-700 shadow-sm shadow-blue-200",
  neutral: "bg-slate-900 text-white hover:bg-slate-700",
  success: "bg-emerald-600 text-white hover:bg-emerald-700",
  danger: "bg-red-50 text-red-600 hover:bg-red-100",
  ghost: "bg-slate-100 text-slate-700 hover:bg-slate-200",
};

export function ActionButton({
  children,
  variant = "primary",
  compact = false,
  className = "",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  compact?: boolean;
}) {
  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center gap-2 rounded-xl font-bold transition disabled:cursor-not-allowed disabled:opacity-40 ${
        compact ? "px-3 py-2 text-xs" : "px-5 py-2.5 text-sm"
      } ${buttonVariants[variant]} ${className}`}
    >
      {children}
    </button>
  );
}

const statusStyles: Record<string, string> = {
  active: "bg-emerald-50 text-emerald-700",
  published: "bg-emerald-50 text-emerald-700",
  approved: "bg-emerald-50 text-emerald-700",
  resolved: "bg-emerald-50 text-emerald-700",
  pending: "bg-amber-50 text-amber-700",
  open: "bg-amber-50 text-amber-700",
  draft: "bg-slate-100 text-slate-600",
  hidden: "bg-orange-50 text-orange-700",
  disabled: "bg-slate-100 text-slate-500",
  withdrawn: "bg-slate-100 text-slate-500",
  rejected: "bg-red-50 text-red-600",
  dismissed: "bg-slate-100 text-slate-500",
  deleted: "bg-red-50 text-red-600",
  deleted_by_admin: "bg-red-50 text-red-600",
};

const statusLabels: Record<string, string> = {
  active: "正常",
  published: "已发布",
  approved: "已通过",
  resolved: "已处理",
  pending: "待处理",
  open: "待处理",
  draft: "草稿",
  hidden: "已隐藏",
  disabled: "已停用",
  withdrawn: "已撤回",
  rejected: "已驳回",
  dismissed: "已忽略",
  deleted: "已删除",
  deleted_by_admin: "已删除",
  user: "普通用户",
  admin: "管理员",
};

export function StatusPill({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${statusStyles[status] ?? "bg-blue-50 text-blue-700"}`}
    >
      {statusLabels[status] ?? status}
    </span>
  );
}

export function EmptyState({ text }: { text: string }) {
  return (
    <div className="flex min-h-48 flex-col items-center justify-center rounded-3xl border border-dashed border-slate-200 bg-white px-6 text-center text-slate-400">
      <span className="mb-3 rounded-2xl bg-slate-50 p-3">
        <Inbox className="h-5 w-5" />
      </span>
      <p className="text-sm font-semibold">{text}</p>
    </div>
  );
}

export function formatAdminDate(value: string | null | undefined): string {
  if (!value) return "—";
  return new Date(value).toLocaleString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}
