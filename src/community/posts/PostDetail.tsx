import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import { contentApi, type ContentPost } from "../../lib/contentApi";

export default function PostDetail() {
  const { slug } = useParams();
  const [post, setPost] = useState<ContentPost | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function loadPost() {
      if (!slug) {
        setError("文章地址无效");
        setLoading(false);
        return;
      }

      setLoading(true);
      setPost(null);
      setError("");

      try {
        const result = await contentApi.getPost(slug);
        if (!active) return;
        setPost(result);

        const viewKey = `guide_post_viewed_${slug}`;
        if (!sessionStorage.getItem(viewKey)) {
          try {
            const { views } = await contentApi.recordView(slug);
            sessionStorage.setItem(viewKey, "1");
            if (active) setPost((current) => current ? { ...current, views } : current);
          } catch (cause) {
            if (active) {
              setError(cause instanceof Error ? `阅读量未能记录：${cause.message}` : "阅读量未能记录");
            }
          }
        }
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "无法加载文章");
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadPost();
    return () => { active = false; };
  }, [slug]);

  if (loading) {
    return (
      <main className="forum-detail-page">
        <div className="forum-detail forum-detail--loading" aria-label="正在加载文章">
          <div className="forum-skeleton forum-skeleton--short" />
          <div className="forum-skeleton forum-skeleton--title" />
          <div className="forum-skeleton" />
          <div className="forum-skeleton forum-skeleton--medium" />
        </div>
      </main>
    );
  }

  if (!post) {
    return (
      <main className="forum-detail-page">
        <section className="forum-detail forum-detail--empty">
          <p role="alert" className="forum-empty__title">{error || "文章不存在或无法加载。"}</p>
          <Link to="/community" className="forum-detail__back">← 返回论坛</Link>
        </section>
      </main>
    );
  }

  return (
    <main className="forum-detail-page">
      <article className="forum-detail">
        <Link to="/community" className="forum-detail__back">
          <span aria-hidden="true">←</span> 返回论坛
        </Link>
        <header className="forum-detail__header">
          <div className="forum-detail__meta">
            <time dateTime={post.createdAt}>{new Date(post.createdAt).toLocaleDateString("zh-CN")}</time>
            <span>阅读 {post.views}</span>
          </div>
          <h1 className="forum-detail__title">{post.title}</h1>
          <div className="forum-detail__tags">
            {post.tags.map((tag) => (
              <span key={tag}>
                {tag}
              </span>
            ))}
          </div>
        </header>
        {post.excerpt && <p className="forum-detail__excerpt">{post.excerpt}</p>}
        {error && <p role="status" className="forum-detail__notice">{error}</p>}
        <div className="forum-detail__body">
          <ReactMarkdown>{post.content}</ReactMarkdown>
        </div>
      </article>
    </main>
  );
}
