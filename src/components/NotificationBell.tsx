import { useCallback, useEffect, useRef, useState } from "react";
import { Bell, CheckCheck, ChevronRight, LoaderCircle } from "lucide-react";
import { useNavigate } from "react-router";
import { notificationsAPI, type NotificationItem } from "../lib/api";
import {
  formatNotificationDate,
  NotificationIcon,
  notificationStyle,
} from "../notifications/NotificationVisual";

export default function NotificationBell({
  mobile = false,
  inverted = false,
}: {
  mobile?: boolean;
  inverted?: boolean;
}) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);

  const loadCount = useCallback(() => {
    void notificationsAPI
      .unreadCount()
      .then((result) => setCount(result.count))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    loadCount();
    const timer = window.setInterval(loadCount, 30_000);
    return () => window.clearInterval(timer);
  }, [loadCount]);

  useEffect(() => {
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("mousedown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, []);

  const loadItems = async () => {
    setLoading(true);
    setError("");
    try {
      const result = await notificationsAPI.list();
      setItems(result.items.slice(0, 6));
      setCount(result.unreadCount);
    } catch {
      setError("暂时无法加载通知");
    } finally {
      setLoading(false);
    }
  };

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next) void loadItems();
  };

  const openItem = async (item: NotificationItem) => {
    if (!item.read) {
      await notificationsAPI
        .markRead(item.kind, item.id)
        .catch(() => undefined);
      setItems((current) =>
        current.map((value) =>
          value.id === item.id && value.kind === item.kind
            ? { ...value, read: true }
            : value,
        ),
      );
      setCount((value) => Math.max(0, value - 1));
    }
    setOpen(false);
    navigate(item.targetPath || "/notifications");
  };

  const markAllRead = async () => {
    await notificationsAPI.markAllRead();
    setCount(0);
    setItems((current) => current.map((item) => ({ ...item, read: true })));
  };

  const viewAll = () => {
    setOpen(false);
    navigate("/notifications");
  };

  return (
    <div ref={rootRef} className={`relative ${mobile ? "mx-6" : ""}`}>
      <button
        type="button"
        onClick={toggle}
        aria-label={`消息通知，${count} 条未读`}
        aria-haspopup="dialog"
        aria-expanded={open}
        className={`relative flex items-center justify-center gap-2 transition ${
          mobile
            ? "w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 font-bold text-slate-800 shadow-sm hover:border-blue-200 hover:bg-blue-50 hover:text-[#0067D1]"
            : inverted
              ? "h-10 w-10 rounded-xl text-white hover:bg-white/15"
              : "h-10 w-10 rounded-xl bg-slate-50 text-slate-600 hover:bg-blue-50 hover:text-[#0067D1]"
        }`}
      >
        <Bell className="h-5 w-5" />
        {mobile && <span>消息通知</span>}
        {count > 0 && (
          <span
            className={`${mobile ? "ml-auto" : "absolute -right-1.5 -top-1.5"} min-w-5 rounded-full bg-red-500 px-1.5 text-center text-[11px] font-extrabold leading-5 text-white shadow-sm`}
          >
            {count > 99 ? "99+" : count}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="消息通知"
          className={`absolute z-[80] mt-3 w-[min(390px,calc(100vw-24px))] overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-2xl shadow-slate-300/50 ${mobile ? "left-1/2 -translate-x-1/2" : "right-0"}`}
        >
          <div className="border-b border-blue-100 bg-gradient-to-br from-white to-blue-50 px-5 py-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="font-extrabold text-slate-900">消息通知</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {count > 0 ? `${count} 条消息等待查看` : "所有消息都已查看"}
                </p>
              </div>
              <button
                onClick={viewAll}
                className="flex items-center gap-1 rounded-xl bg-white px-3 py-2 text-xs font-bold text-[#0067D1] shadow-sm transition hover:bg-blue-50"
              >
                查看全部
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="max-h-[420px] overflow-y-auto p-2">
            {loading ? (
              <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-400">
                <LoaderCircle className="h-4 w-4 animate-spin" />
                加载通知中
              </div>
            ) : error ? (
              <div className="py-10 text-center">
                <p className="text-sm text-red-500">{error}</p>
                <button
                  onClick={() => void loadItems()}
                  className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs font-bold text-red-600"
                >
                  重新加载
                </button>
              </div>
            ) : items.length === 0 ? (
              <div className="py-12 text-center">
                <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-50 text-slate-400">
                  <Bell className="h-5 w-5" />
                </span>
                <p className="mt-3 text-sm font-semibold text-slate-500">
                  暂无消息
                </p>
              </div>
            ) : (
              items.map((item) => {
                const style = notificationStyle(item);
                return (
                  <button
                    key={`${item.kind}-${item.id}`}
                    onClick={() => void openItem(item)}
                    className={`flex w-full gap-3 rounded-2xl px-3 py-3 text-left transition hover:bg-slate-50 ${item.read ? "" : "bg-blue-50/60"}`}
                  >
                    <NotificationIcon item={item} compact />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="truncate text-sm font-extrabold text-slate-800">
                          {item.title}
                        </span>
                        {!item.read && (
                          <span className="h-2 w-2 shrink-0 rounded-full bg-[#0067D1]" />
                        )}
                      </span>
                      <span className="mt-1 line-clamp-2 text-xs leading-5 text-slate-500">
                        {item.body}
                      </span>
                      <span className="mt-1.5 flex items-center gap-2 text-[11px] text-slate-400">
                        <span>{style.label}</span>
                        <span>·</span>
                        <time>{formatNotificationDate(item.createdAt)}</time>
                      </span>
                    </span>
                  </button>
                );
              })
            )}
          </div>

          {count > 0 && !loading && (
            <div className="border-t border-slate-100 p-2">
              <button
                onClick={() => void markAllRead()}
                className="flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-xs font-bold text-slate-600 transition hover:bg-slate-50 hover:text-[#0067D1]"
              >
                <CheckCheck className="h-4 w-4" />
                全部标为已读
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
