import { useCallback, useEffect, useRef, useState } from "react";
import { Bell, CheckCheck } from "lucide-react";
import { useNavigate } from "react-router";
import { notificationsAPI, type NotificationItem } from "../lib/api";

export default function NotificationBell({ mobile = false, inverted = false }: { mobile?: boolean; inverted?: boolean }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [count, setCount] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);

  const loadCount = useCallback(() => {
    void notificationsAPI.unreadCount().then((result) => setCount(result.count)).catch(() => undefined);
  }, []);

  useEffect(() => {
    loadCount();
    const timer = window.setInterval(loadCount, 30_000);
    return () => window.clearInterval(timer);
  }, [loadCount]);

  useEffect(() => {
    const close = (event: MouseEvent) => { if (!rootRef.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const toggle = async () => {
    const next = !open; setOpen(next);
    if (next) {
      try { const result = await notificationsAPI.list(); setItems(result.items.slice(0, 6)); setCount(result.unreadCount); } catch { /* 登录过期由其他请求处理 */ }
    }
  };

  const openItem = async (item: NotificationItem) => {
    if (!item.read) {
      await notificationsAPI.markRead(item.kind, item.id).catch(() => undefined);
      setCount((value) => Math.max(0, value - 1));
    }
    setOpen(false); navigate(item.targetPath || "/notifications");
  };

  return (
    <div ref={rootRef} className={`relative ${mobile ? "mx-auto" : ""}`}>
      <button type="button" onClick={() => void toggle()} aria-label={`消息通知，${count} 条未读`} className={`relative rounded-full p-2 transition ${inverted ? "text-white hover:bg-white/15" : "text-slate-600 hover:bg-slate-100"}`}>
        <Bell className="h-5 w-5" />
        {count > 0 && <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-red-500 px-1 text-center text-[11px] font-bold leading-5 text-white">{count > 99 ? "99+" : count}</span>}
      </button>
      {open && <div className={`absolute z-[80] mt-2 w-[min(360px,calc(100vw-24px))] overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-2xl ${mobile ? "left-1/2 -translate-x-1/2" : "right-0"}`}>
        <div className="flex items-center justify-between border-b px-4 py-3"><b>消息通知</b><button onClick={() => { setOpen(false); navigate("/notifications"); }} className="text-xs text-[#0067D1]">查看全部</button></div>
        {items.length === 0 ? <div className="py-10 text-center text-sm text-slate-400">暂无消息</div> : items.map((item) => <button key={`${item.kind}-${item.id}`} onClick={() => void openItem(item)} className={`block w-full border-b px-4 py-3 text-left last:border-0 ${item.read ? "bg-white" : "bg-blue-50/60"}`}><div className="flex gap-2"><span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${item.read ? "bg-transparent" : "bg-[#0067D1]"}`} /><div className="min-w-0"><p className="truncate text-sm font-bold text-slate-800">{item.pinned ? "[置顶] " : ""}{item.title}</p><p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-500">{item.body}</p></div></div></button>)}
        {count > 0 && <button onClick={() => void notificationsAPI.markAllRead().then(() => { setCount(0); setItems((current) => current.map((item) => ({ ...item, read: true }))); })} className="flex w-full items-center justify-center gap-1 border-t py-3 text-xs font-semibold text-slate-500"><CheckCheck className="h-4 w-4" />全部标为已读</button>}
      </div>}
    </div>
  );
}
