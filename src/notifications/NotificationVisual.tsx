import {
  Bell,
  FileCheck2,
  Megaphone,
  MessageCircle,
  MessagesSquare,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import type { NotificationItem } from "../lib/api";

type NotificationStyle = {
  icon: LucideIcon;
  label: string;
  className: string;
};

export function notificationStyle(item: NotificationItem): NotificationStyle {
  if (item.kind === "announcement") {
    return {
      icon: Megaphone,
      label: "站内公告",
      className: "bg-amber-50 text-amber-600",
    };
  }

  if (["comment_reply", "post_reply"].includes(item.type)) {
    return {
      icon: MessageCircle,
      label: "社区回复",
      className: "bg-blue-50 text-[#0067D1]",
    };
  }
  if (["submission_pending", "submission_reviewed"].includes(item.type)) {
    return {
      icon: FileCheck2,
      label: "投稿进度",
      className: "bg-violet-50 text-violet-600",
    };
  }
  if (["report_result", "content_moderation"].includes(item.type)) {
    return {
      icon: ShieldCheck,
      label: "内容处理",
      className: "bg-orange-50 text-orange-600",
    };
  }
  if (["account_status", "security"].includes(item.type)) {
    return {
      icon: ShieldAlert,
      label: "账号安全",
      className: "bg-red-50 text-red-600",
    };
  }
  if (item.type === "admin_message_reply") {
    return {
      icon: MessagesSquare,
      label: "管理员回复",
      className: "bg-cyan-50 text-cyan-600",
    };
  }
  if (item.type === "welcome") {
    return {
      icon: Sparkles,
      label: "欢迎消息",
      className: "bg-emerald-50 text-emerald-600",
    };
  }
  return {
    icon: Bell,
    label: "系统通知",
    className: "bg-slate-100 text-slate-600",
  };
}

export function NotificationIcon({
  item,
  compact = false,
}: {
  item: NotificationItem;
  compact?: boolean;
}) {
  const style = notificationStyle(item);
  const Icon = style.icon;
  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-2xl ${compact ? "h-9 w-9" : "h-12 w-12"} ${style.className}`}
    >
      <Icon className={compact ? "h-4 w-4" : "h-5 w-5"} />
    </span>
  );
}

export function formatNotificationDate(value: string): string {
  return new Date(value).toLocaleString("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}
