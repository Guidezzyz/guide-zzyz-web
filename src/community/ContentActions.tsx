import { useState } from "react";
import { EllipsisVertical, Flag, Trash2, X } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { forumAPI } from "../lib/api";

type ReportReason = "spam" | "abuse" | "privacy" | "misinformation" | "other";

const REASONS: Array<{ value: ReportReason; label: string }> = [
  { value: "spam", label: "垃圾广告或重复内容" },
  { value: "abuse", label: "辱骂、骚扰或不友善内容" },
  { value: "privacy", label: "泄露个人隐私" },
  { value: "misinformation", label: "虚假或误导信息" },
  { value: "other", label: "其他问题" },
];

interface ContentActionsProps {
  targetType: "post" | "comment";
  targetId: string;
  canDelete?: boolean;
  onDelete?: () => void | Promise<void>;
  compact?: boolean;
}

export default function ContentActions({ targetType, targetId, canDelete = false, onDelete, compact = false }: ContentActionsProps) {
  const { isLoggedIn } = useAuth();
  const [open, setOpen] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState<ReportReason>("spam");
  const [details, setDetails] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const submitReport = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!isLoggedIn) return setMessage("请先登录后再举报");
    setSubmitting(true);
    setMessage("");
    try {
      const result = await forumAPI.report({ targetType, targetId, reason, details: details.trim() });
      setMessage(result.message);
    } catch (error) {
      setMessage((error as { message?: string }).message ?? "举报提交失败");
    } finally {
      setSubmitting(false);
    }
  };

  const stop = (event: React.SyntheticEvent) => event.stopPropagation();

  return (
    <div className="relative" onClick={stop} onKeyDown={stop}>
      <button
        type="button"
        aria-label="更多操作"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className={`rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 ${compact ? "p-1.5" : "p-2"}`}
      >
        <EllipsisVertical className="h-5 w-5" />
      </button>

      {open && (
        <div className="absolute right-0 top-full z-30 mt-1 w-36 overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 text-sm shadow-xl">
          <button type="button" onClick={() => { setOpen(false); setReporting(true); setMessage(""); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-slate-600 hover:bg-slate-50"><Flag className="h-4 w-4" />举报</button>
          {canDelete && onDelete && <button type="button" onClick={() => { setOpen(false); void onDelete(); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-red-600 hover:bg-red-50"><Trash2 className="h-4 w-4" />删除</button>}
        </div>
      )}

      {reporting && (
        <div className="fixed inset-0 z-[160] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm" onClick={() => setReporting(false)}>
          <form onSubmit={submitReport} onClick={stop} className="w-full max-w-md rounded-2xl bg-white p-6 text-left shadow-2xl">
            <div className="mb-5 flex items-start justify-between gap-4">
              <div><h2 className="text-xl font-extrabold text-slate-900">举报{targetType === "post" ? "帖子" : "回复"}</h2><p className="mt-1 text-sm text-slate-500">举报信息仅供管理员审核。</p></div>
              <button type="button" aria-label="关闭举报窗口" onClick={() => setReporting(false)} className="rounded-full bg-slate-100 p-2 text-slate-500"><X className="h-4 w-4" /></button>
            </div>
            <label className="block text-sm font-bold text-slate-700">举报原因</label>
            <select value={reason} onChange={(event) => setReason(event.target.value as ReportReason)} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 outline-none focus:border-[#0067D1]">
              {REASONS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
            <label className="mt-4 block text-sm font-bold text-slate-700">补充说明（选填）</label>
            <textarea value={details} onChange={(event) => setDetails(event.target.value.slice(0, 1000))} rows={4} placeholder="请说明具体问题，最多 1000 字" className="mt-2 w-full resize-none rounded-xl border border-slate-200 px-3 py-3 outline-none focus:border-[#0067D1]" />
            <div className="mt-1 text-right text-xs text-slate-400">{details.length}/1000</div>
            {message && <div className="mt-3 rounded-xl bg-blue-50 px-3 py-2 text-sm text-[#0067D1]">{message}</div>}
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setReporting(false)} className="rounded-xl bg-slate-100 px-4 py-2.5 font-semibold text-slate-600">取消</button>
              <button disabled={submitting || !isLoggedIn} className="rounded-xl bg-[#0067D1] px-5 py-2.5 font-bold text-white disabled:opacity-50">{submitting ? "提交中…" : isLoggedIn ? "提交举报" : "请先登录"}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
