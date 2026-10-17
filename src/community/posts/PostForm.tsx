import { useEffect, useRef, useState } from "react";
import { ImagePlus, LoaderCircle, X } from "lucide-react";
import { forumAPI, type ForumPostInput } from "../../lib/api";

const FALLBACK_TAGS = ["校园生活", "学习交流", "升学规划", "社团活动", "失物招领", "问答求助", "闲聊"];

type PostFormValue = ForumPostInput;

interface PostFormProps {
  initialValue?: PostFormValue;
  showAnonymous?: boolean;
  submitting?: boolean;
  submitLabel: string;
  onSubmit: (value: PostFormValue) => void;
  onCancel: () => void;
}

const EMPTY_VALUE: PostFormValue = {
  title: "",
  content: "",
  tags: [],
  images: [],
  isAnonymous: true,
};

function readImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("图片读取失败"));
    reader.readAsDataURL(file);
  });
}

export default function PostForm({
  initialValue = EMPTY_VALUE,
  showAnonymous = true,
  submitting = false,
  submitLabel,
  onSubmit,
  onCancel,
}: PostFormProps) {
  const [title, setTitle] = useState(initialValue.title);
  const [content, setContent] = useState(initialValue.content);
  const [tags, setTags] = useState(initialValue.tags);
  const [availableTags, setAvailableTags] = useState<string[]>(FALLBACK_TAGS);
  const [images, setImages] = useState(initialValue.images);
  const [isAnonymous, setIsAnonymous] = useState(initialValue.isAnonymous);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setTitle(initialValue.title);
    setContent(initialValue.content);
    setTags(initialValue.tags);
    setImages(initialValue.images);
    setIsAnonymous(initialValue.isAnonymous);
  }, [initialValue]);

  useEffect(() => {
    forumAPI.listTags().then((result) => setAvailableTags(result.tags)).catch(() => undefined);
  }, []);

  const toggleTag = (tag: string) => {
    setError("");
    setTags((current) => {
      if (current.includes(tag)) return current.filter((item) => item !== tag);
      if (current.length >= 5) {
        setError("最多选择 5 个标签");
        return current;
      }
      return [...current, tag];
    });
  };

  const addImages = async (files: FileList | null) => {
    if (!files) return;
    const selected = Array.from(files);
    setError("");
    if (images.length + selected.length > 9) {
      setError("每篇帖子最多上传 9 张图片");
      return;
    }
    if (selected.some((file) => file.size > 1024 * 1024)) {
      setError("单张图片不能超过 1 MB");
      return;
    }
    if (selected.some((file) => !["image/png", "image/jpeg", "image/webp", "image/gif"].includes(file.type))) {
      setError("仅支持 PNG、JPEG、WebP 和 GIF 图片");
      return;
    }
    try {
      const next = await Promise.all(selected.map(readImage));
      setImages((current) => [...current, ...next]);
    } catch (value) {
      setError((value as Error).message);
    } finally {
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!title.trim() || !content.trim()) return setError("标题和正文不能为空");
    if (tags.length === 0) return setError("请至少选择 1 个标签");
    setError("");
    onSubmit({ title: title.trim(), content: content.trim(), tags, images, isAnonymous });
  };

  return (
    <form onSubmit={submit} className="space-y-5">
      <div>
        <label className="mb-2 block text-sm font-bold text-slate-700">标题</label>
        <input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          maxLength={200}
          placeholder="用一句话概括你想讨论的内容"
          className="w-full rounded-xl border border-slate-200 px-4 py-3 text-lg font-semibold outline-none transition focus:border-[#0067D1] focus:ring-4 focus:ring-blue-50"
        />
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between">
          <label className="text-sm font-bold text-slate-700">标签</label>
          <span className="text-xs text-slate-400">从预设标签中选择，最多 5 个</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {availableTags.map((tag) => {
            const selected = tags.includes(tag);
            return (
              <button
                type="button"
                key={tag}
                aria-pressed={selected}
                onClick={() => toggleTag(tag)}
                className={`rounded-full border px-3.5 py-2 text-sm font-semibold transition ${selected
                  ? "border-[#0067D1] bg-[#0067D1] text-white"
                  : "border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:bg-blue-50"
                }`}
              >
                {tag}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between">
          <label className="text-sm font-bold text-slate-700">正文</label>
          <span className="text-xs text-slate-400">纯文字 · {content.length} / 100000</span>
        </div>
        <textarea
          value={content}
          onChange={(event) => setContent(event.target.value)}
          maxLength={100000}
          placeholder="写下你想分享的内容……"
          className="min-h-56 w-full resize-y rounded-xl border border-slate-200 px-4 py-3 leading-7 outline-none transition focus:border-[#0067D1] focus:ring-4 focus:ring-blue-50"
        />
      </div>

      <div>
        <div className="mb-3 flex items-center justify-between">
          <label className="text-sm font-bold text-slate-700">图片</label>
          <span className="text-xs text-slate-400">{images.length} / 9，单张不超过 1 MB</span>
        </div>
        {images.length > 0 && (
          <div className="mb-3 grid grid-cols-3 gap-2 sm:grid-cols-5">
            {images.map((image, index) => (
              <div key={`${image.slice(-24)}-${index}`} className="group relative aspect-square overflow-hidden rounded-xl bg-slate-100">
                <img src={image} alt={`预览 ${index + 1}`} className="h-full w-full object-cover" />
                <button
                  type="button"
                  onClick={() => setImages((current) => current.filter((_, itemIndex) => itemIndex !== index))}
                  aria-label={`移除第 ${index + 1} 张图片`}
                  className="absolute right-1.5 top-1.5 rounded-full bg-black/65 p-1 text-white opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          multiple
          className="hidden"
          onChange={(event) => void addImages(event.target.files)}
        />
        <button
          type="button"
          disabled={images.length >= 9}
          onClick={() => inputRef.current?.click()}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-4 text-sm font-semibold text-slate-600 transition hover:border-[#0067D1] hover:bg-blue-50 hover:text-[#0067D1] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ImagePlus className="h-5 w-5" /> 添加图片
        </button>
      </div>

      {showAnonymous && (
        <label className="flex cursor-pointer items-start gap-3 rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-700">
          <input type="checkbox" checked={isAnonymous} onChange={(event) => setIsAnonymous(event.target.checked)} className="mt-0.5 h-4 w-4" />
          <span><strong>匿名发布</strong><br /><span className="text-slate-500">显示本帖专属匿名 ID 和匿名头像</span></span>
        </label>
      )}

      {error && <div className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-600">{error}</div>}

      <div className="flex justify-end gap-3 border-t border-slate-100 pt-5">
        <button type="button" onClick={onCancel} className="rounded-xl bg-slate-100 px-5 py-2.5 font-semibold text-slate-700">取消</button>
        <button disabled={submitting} className="flex items-center gap-2 rounded-xl bg-[#0067D1] px-6 py-2.5 font-bold text-white disabled:opacity-50">
          {submitting && <LoaderCircle className="h-4 w-4 animate-spin" />}
          {submitting ? "提交中……" : submitLabel}
        </button>
      </div>
    </form>
  );
}
