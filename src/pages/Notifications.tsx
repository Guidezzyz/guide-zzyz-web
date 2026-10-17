import { useEffect, useState } from "react";
import { Bell, CheckCheck, Megaphone } from "lucide-react";
import { useNavigate } from "react-router";
import { useAuth } from "../context/AuthContext";
import { notificationsAPI, type NotificationItem } from "../lib/api";

export default function Notifications() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try { setItems((await notificationsAPI.list()).items); } finally { setLoading(false); }
  };
  useEffect(() => { if (user) void load(); }, [user]);
  if (!user) return <main className="min-h-screen bg-slate-50 pt-36 text-center text-slate-500">请先登录后查看通知</main>;

  const openItem = async (item: NotificationItem) => {
    if (!item.read) await notificationsAPI.markRead(item.kind, item.id);
    setItems((current) => current.map((value) => value.id === item.id && value.kind === item.kind ? { ...value, read: true } : value));
    if (item.targetPath && item.targetPath !== "/notifications") navigate(item.targetPath);
  };

  return <main className="min-h-screen bg-slate-50 px-4 pb-20 pt-28"><div className="mx-auto max-w-4xl"><div className="mb-7 flex items-center justify-between gap-4"><div><h1 className="text-3xl font-extrabold">消息中心</h1><p className="mt-1 text-slate-500">回复、处理进度与管理员公告</p></div><button onClick={() => void notificationsAPI.markAllRead().then(() => setItems((current) => current.map((item) => ({ ...item, read: true }))))} className="flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-slate-600 shadow-sm"><CheckCheck className="h-4 w-4" />全部已读</button></div>{loading ? <div className="py-20 text-center text-slate-400">加载中…</div> : items.length === 0 ? <div className="rounded-2xl bg-white py-20 text-center text-slate-400"><Bell className="mx-auto mb-3 h-12 w-12" />暂无消息</div> : <div className="space-y-3">{items.map((item) => <button key={`${item.kind}-${item.id}`} onClick={() => void openItem(item)} className={`block w-full rounded-2xl border p-5 text-left shadow-sm transition hover:border-blue-200 ${item.read ? "bg-white" : "border-blue-100 bg-blue-50/60"}`}><div className="flex items-start gap-4"><div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${item.kind === "announcement" ? "bg-amber-50 text-amber-600" : "bg-blue-50 text-[#0067D1]"}`}>{item.kind === "announcement" ? <Megaphone className="h-5 w-5" /> : <Bell className="h-5 w-5" />}</div><div className="min-w-0 flex-1"><div className="flex items-center gap-2"><h2 className="font-bold text-slate-900">{item.pinned ? "[置顶] " : ""}{item.title}</h2>{!item.read && <span className="h-2 w-2 rounded-full bg-[#0067D1]" />}</div><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">{item.body}</p><time className="mt-3 block text-xs text-slate-400">{new Date(item.createdAt).toLocaleString("zh-CN")}</time></div></div></button>)}</div>}</div></main>;
}
