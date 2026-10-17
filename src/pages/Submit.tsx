import { useRef, useState } from "react";
import { CheckCircle, FileArchive, LogIn, Upload, X } from "lucide-react";
import { useAuth } from "../context/AuthContext";

const MAX_FILE_SIZE = 50 * 1024 * 1024;
const VALID_EXTENSIONS = [".zip", ".rar", ".7z", ".tar", ".gz"];
const CATEGORIES = [
  { value: "study", label: "学习经验" },
  { value: "exam", label: "考试心得" },
  { value: "college", label: "大学生活" },
  { value: "application", label: "升学申请" },
  { value: "career", label: "职业规划" },
  { value: "other", label: "其他" },
];

function validateFile(file: File): string | null {
  const extension = file.name.includes(".") ? file.name.slice(file.name.lastIndexOf(".")).toLowerCase() : "";
  if (!VALID_EXTENSIONS.includes(extension)) return "仅支持 .zip、.rar、.7z、.tar、.gz 压缩文件";
  if (file.size <= 0) return "不能上传空文件";
  if (file.size > MAX_FILE_SIZE) return "文件不能超过 50 MB";
  return null;
}

export default function Submit() {
  const { isLoggedIn, addPost } = useAuth();
  const inputRef = useRef<HTMLInputElement>(null);
  const [category, setCategory] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const chooseFile = (nextFile?: File) => {
    if (!nextFile) return;
    const problem = validateFile(nextFile);
    if (problem) {
      setFile(null);
      setError(problem);
      if (inputRef.current) inputRef.current.value = "";
      return;
    }
    setError("");
    setSuccess(false);
    setFile(nextFile);
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    setSuccess(false);
    if (!isLoggedIn) return setError("请先登录后再提交投稿");
    if (!category || !file) return setError("请选择投稿分类和文件");
    setUploading(true);
    setProgress(0);
    try {
      await addPost({ category, file }, setProgress);
      setProgress(100);
      setSuccess(true);
      setCategory("");
      setFile(null);
      if (inputRef.current) inputRef.current.value = "";
    } catch (value) {
      setError((value as { message?: string }).message ?? "上传失败，请稍后重试");
    } finally {
      setUploading(false);
    }
  };

  return (
    <main className="min-h-screen bg-slate-50 px-4 pb-20 pt-28">
      <div className="mx-auto max-w-4xl">
        <header className="mb-10 text-center">
          <h1 className="text-4xl font-extrabold text-slate-950 md:text-5xl">投稿中心</h1>
          <p className="mt-4 text-slate-500">分享你的经验。文件会私密保存，并在管理员审核后处理。</p>
        </header>

        {!isLoggedIn && <div className="mb-5 flex items-center gap-3 rounded-2xl border border-blue-200 bg-blue-50 p-4 text-sm font-semibold text-blue-700"><LogIn className="h-5 w-5" />请先登录，才能上传文件并查看审核结果。</div>}
        {error && <div className="mb-5 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}
        {success && <div className="mb-5 flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-semibold text-emerald-700"><CheckCircle className="h-5 w-5" />投稿上传成功，管理员已收到审核提醒。</div>}

        <section className="mb-6 rounded-3xl bg-white p-6 shadow-sm md:p-8">
          <h2 className="text-xl font-extrabold">投稿须知</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-sm leading-7 text-slate-600">
            <li>请将文档和相关图片整理为压缩包，支持 ZIP、RAR、7Z、TAR 和 GZ。</li>
            <li>单个文件最大 50 MB；请勿上传含有恶意程序、他人隐私或侵权内容的文件。</li>
            <li>上传后可在个人中心查看审核状态和管理员意见。</li>
          </ul>
        </section>

        <form onSubmit={submit} className="space-y-7 rounded-3xl bg-white p-6 shadow-sm md:p-8">
          <div>
            <label htmlFor="submission-category" className="mb-3 block font-bold text-slate-900">投稿分类</label>
            <select id="submission-category" value={category} disabled={uploading} onChange={(event) => setCategory(event.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100">
              <option value="">请选择分类</option>
              {CATEGORIES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </div>

          <div>
            <p className="mb-3 font-bold text-slate-900">上传文件</p>
            <div
              onDragOver={(event) => { event.preventDefault(); if (!uploading) setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={(event) => { event.preventDefault(); setDragging(false); if (!uploading) chooseFile(event.dataTransfer.files[0]); }}
              className={`rounded-2xl border-2 border-dashed p-8 text-center transition ${dragging ? "border-blue-500 bg-blue-50" : "border-slate-200 bg-slate-50"}`}
            >
              <input ref={inputRef} type="file" accept=".zip,.rar,.7z,.tar,.gz" disabled={uploading} onChange={(event) => chooseFile(event.target.files?.[0])} className="hidden" />
              {file ? (
                <div className="flex flex-col items-center">
                  <FileArchive className="h-12 w-12 text-blue-600" />
                  <p className="mt-3 max-w-full truncate font-bold text-slate-900">{file.name}</p>
                  <p className="mt-1 text-sm text-slate-500">{(file.size / 1024 / 1024).toFixed(2)} MB</p>
                  {!uploading && <button type="button" onClick={() => { setFile(null); if (inputRef.current) inputRef.current.value = ""; }} className="mt-4 inline-flex items-center gap-1 rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-600"><X className="h-4 w-4" />移除</button>}
                </div>
              ) : (
                <button type="button" disabled={uploading} onClick={() => inputRef.current?.click()} className="inline-flex flex-col items-center text-slate-600">
                  <Upload className="h-12 w-12 text-blue-600" />
                  <span className="mt-3 font-bold">点击选择或拖放压缩文件</span>
                  <span className="mt-1 text-xs text-slate-400">最大 50 MB</span>
                </button>
              )}
            </div>
          </div>

          {uploading && <div><div className="mb-2 flex justify-between text-sm font-semibold text-slate-600"><span>正在上传</span><span>{progress}%</span></div><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-blue-600 transition-all" style={{ width: `${progress}%` }} /></div></div>}

          <button type="submit" disabled={uploading || !category || !file} className="w-full rounded-xl bg-[#0067D1] px-6 py-3.5 font-bold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40">
            {uploading ? "正在上传，请勿关闭页面" : "提交投稿"}
          </button>
        </form>
      </div>
    </main>
  );
}
