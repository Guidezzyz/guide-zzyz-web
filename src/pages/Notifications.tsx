import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bell,
  CheckCheck,
  Inbox,
  LoaderCircle,
  Megaphone,
  RefreshCw,
} from "lucide-react";
import { useNavigate } from "react-router";
import { useAuth } from "../context/AuthContext";
import { notificationsAPI, type NotificationItem } from "../lib/api";
import {
  formatNotificationDate,
  NotificationIcon,
  notificationStyle,
} from "../notifications/NotificationVisual";

type NotificationFilter = "all" | "unread" | "announcement";

export default function Notifications() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [filter, setFilter] = useState<NotificationFilter>("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setItems((await notificationsAPI.list()).items);
    } catch (value) {
      setError((value as { message?: string }).message ?? "无法加载消息通知");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user) void load();
  }, [load, user]);

  const unreadCount = items.filter((item) => !item.read).length;
  const announcementCount = items.filter(
    (item) => item.kind === "announcement",
  ).length;
  const visibleItems = useMemo(() => {
    if (filter === "unread") return items.filter((item) => !item.read);
    if (filter === "announcement")
      return items.filter((item) => item.kind === "announcement");
    return items;
  }, [filter, items]);

  if (!user) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 pt-20">
        <div className="max-w-md rounded-3xl border border-slate-100 bg-white p-8 text-center shadow-sm">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-[#0067D1]">
            <Bell className="h-6 w-6" />
          </span>
          <h1 className="mt-5 text-xl font-extrabold text-slate-900">
            请先登录后查看通知
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            登录后可以查看回复、处理进度和管理员公告。
          </p>
        </div>
      </main>
    );
  }

  const openItem = async (item: NotificationItem) => {
    if (!item.read) {
      await notificationsAPI.markRead(item.kind, item.id);
      setItems((current) =>
        current.map((value) =>
          value.id === item.id && value.kind === item.kind
            ? { ...value, read: true }
            : value,
        ),
      );
    }
    if (item.targetPath && item.targetPath !== "/notifications")
      navigate(item.targetPath);
  };

  const markAllRead = async () => {
    await notificationsAPI.markAllRead();
    setItems((current) => current.map((item) => ({ ...item, read: true })));
  };

  const filters: Array<{
    key: NotificationFilter;
    label: string;
    count: number;
    icon: typeof Bell;
  }> = [
    { key: "all", label: "全部消息", count: items.length, icon: Inbox },
    { key: "unread", label: "未读", count: unreadCount, icon: Bell },
    {
      key: "announcement",
      label: "公告",
      count: announcementCount,
      icon: Megaphone,
    },
  ];

  return (
    <main className="min-h-screen bg-slate-50 px-4 pb-20 pt-24 sm:px-6 lg:pt-28">
      <div className="mx-auto max-w-5xl">
        <header className="overflow-hidden rounded-3xl border border-blue-100 bg-gradient-to-br from-white via-white to-blue-50 p-6 shadow-sm sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-5">
            <div className="flex items-center gap-4">
              <span className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#0067D1] text-white shadow-lg shadow-blue-200">
                <Bell className="h-6 w-6" />
                {unreadCount > 0 && (
                  <span className="absolute -right-2 -top-2 min-w-6 rounded-full bg-red-500 px-1.5 text-center text-[11px] font-extrabold leading-6">
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </span>
                )}
              </span>
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#0067D1]">
                  Notification Center
                </p>
                <h1 className="mt-1 text-2xl font-extrabold text-slate-950 sm:text-3xl">
                  消息中心
                </h1>
                <p className="mt-1 text-sm text-slate-500">
                  社区回复、处理进度与管理员公告集中查看
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => void load()}
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-slate-600 shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
                />
                刷新
              </button>
              <button
                onClick={() => void markAllRead()}
                disabled={unreadCount === 0}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0067D1] px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <CheckCheck className="h-4 w-4" />
                全部已读
              </button>
            </div>
          </div>
        </header>

        <div className="my-5 flex gap-2 overflow-x-auto rounded-3xl border border-slate-100 bg-white p-2 shadow-sm">
          {filters.map(({ key, label, count, icon: Icon }) => (
            <button
              key={key}
              onClick={() => setFilter(key)}
              className={`flex min-w-max items-center gap-2 rounded-2xl px-4 py-3 text-sm font-bold transition ${filter === key ? "bg-[#0067D1] text-white shadow-md shadow-blue-100" : "text-slate-600 hover:bg-slate-50"}`}
            >
              <Icon className="h-4 w-4" />
              {label}
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] ${filter === key ? "bg-white/20 text-white" : "bg-slate-100 text-slate-500"}`}
              >
                {count}
              </span>
            </button>
          ))}
        </div>

        {error && (
          <div
            role="alert"
            className="mb-5 flex items-center justify-between gap-4 rounded-2xl border border-red-100 bg-red-50 px-4 py-3 text-sm font-semibold text-red-600"
          >
            <span>{error}</span>
            <button
              onClick={() => void load()}
              className="shrink-0 rounded-xl bg-white px-3 py-2 text-xs font-bold shadow-sm"
            >
              重试
            </button>
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center gap-2 rounded-3xl border border-slate-100 bg-white py-24 text-sm text-slate-400 shadow-sm">
            <LoaderCircle className="h-5 w-5 animate-spin" />
            加载消息中
          </div>
        ) : visibleItems.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-200 bg-white py-24 text-center text-slate-400">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-50">
              <Inbox className="h-6 w-6" />
            </span>
            <p className="mt-4 text-sm font-bold">
              {filter === "unread"
                ? "没有未读消息"
                : filter === "announcement"
                  ? "暂无公告"
                  : "暂无消息"}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {visibleItems.map((item) => {
              const style = notificationStyle(item);
              return (
                <button
                  key={`${item.kind}-${item.id}`}
                  onClick={() => void openItem(item)}
                  className={`group block w-full rounded-3xl border p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-md sm:p-6 ${item.read ? "border-slate-100 bg-white" : "border-blue-100 bg-blue-50/50 ring-1 ring-blue-50"}`}
                >
                  <div className="flex items-start gap-4">
                    <NotificationIcon item={item} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-extrabold text-slate-900 group-hover:text-[#0067D1]">
                          {item.title}
                        </h2>
                        {item.pinned && (
                          <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-700">
                            置顶
                          </span>
                        )}
                        {!item.read && (
                          <span className="rounded-full bg-blue-100 px-2.5 py-1 text-[11px] font-bold text-[#0067D1]">
                            未读
                          </span>
                        )}
                      </div>
                      <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">
                        {item.body}
                      </p>
                      <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                        <span
                          className={`rounded-full px-2.5 py-1 font-semibold ${style.className}`}
                        >
                          {style.label}
                        </span>
                        <time>{formatNotificationDate(item.createdAt)}</time>
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}
