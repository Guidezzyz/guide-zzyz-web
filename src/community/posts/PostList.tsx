import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Search } from "lucide-react";
import { contentApi, type PostSummary } from "../../lib/contentApi";

export default function PostList() {
  const [posts, setPosts] = useState<PostSummary[]>([]);
  const [selectedTag, setSelectedTag] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    contentApi.listPosts()
      .then((result) => {
        if (active) setPosts(result);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "无法加载论坛内容");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const tags = useMemo(
    () => [...new Set(posts.flatMap((post) => post.tags))].sort((a, b) => a.localeCompare(b, "zh-CN")),
    [posts],
  );
  const normalizedQuery = searchQuery.trim().toLowerCase();
  const visiblePosts = posts.filter((post) => {
    const matchesTag = !selectedTag || post.tags.includes(selectedTag);
    const searchableText = [post.title, post.excerpt, ...post.tags].join(" ").toLowerCase();
    return matchesTag && (!normalizedQuery || searchableText.includes(normalizedQuery));
  });
  const topics = ["", ...tags];
  const emptyState = posts.length === 0
    ? { title: "这里还没有帖子", description: "稍后再来看看新的经验分享吧。" }
    : normalizedQuery
      ? { title: "没有找到相关帖子", description: "试试换个关键词或主题。" }
      : { title: "这个主题下暂时没有帖子", description: "试试选择其他主题。" };

  if (loading) {
    return (
      <div className="forum-grid" aria-label="正在加载论坛内容">
        {[0, 1, 2, 3].map((item) => (
          <div key={item} className="forum-card forum-card--loading">
            <div className="forum-skeleton forum-skeleton--short" />
            <div className="forum-skeleton forum-skeleton--title" />
            <div className="forum-skeleton" />
            <div className="forum-skeleton forum-skeleton--medium" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <section>
      {error && (
        <p role="alert" className="forum-error">
          无法加载论坛内容：{error}。请确认后端服务正在运行后刷新页面。
        </p>
      )}

      <div className="forum-toolbar">
        <div className="forum-toolbar__heading">
          <div>
            <h2 className="forum-toolbar__title">按主题浏览</h2>
            <p className="forum-toolbar__hint">找到你感兴趣的经验分享</p>
          </div>
          <p className="forum-count">
            当前 <span>{visiblePosts.length}</span> 篇分享
          </p>
        </div>
        <label className="forum-search">
          <Search className="forum-search__icon" aria-hidden="true" />
          <input
            type="search"
            aria-label="搜索帖子标题、摘要或标签"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="搜索标题、摘要或标签"
          />
          {searchQuery && (
            <button type="button" onClick={() => setSearchQuery("")} aria-label="清空搜索" className="forum-search__clear">
              ×
            </button>
          )}
        </label>
        <div className="forum-topics" aria-label="按主题筛选帖子">
          {topics.map((tag) => {
            const active = selectedTag === tag;
            return (
              <button
                type="button"
                key={tag || "all"}
                onClick={() => setSelectedTag(tag)}
                aria-pressed={active}
                className={`forum-topic${active ? " is-active" : ""}`}
              >
                {tag || "全部"}
              </button>
            );
          })}
        </div>
      </div>

      {visiblePosts.length === 0 && !error ? (
        <div className="forum-empty">
          <p className="forum-empty__title">{emptyState.title}</p>
          <p className="forum-empty__text">{emptyState.description}</p>
        </div>
      ) : (
        <div className="forum-grid">
          {visiblePosts.map((post) => (
            <Link
              key={post.slug}
              to={post.slug}
              className="forum-card"
            >
              <div className="forum-card__eyebrow">
                <span>经验分享</span>
                <span>POST</span>
              </div>
              <div className="forum-card__tags">
                {post.tags.map((tag) => (
                  <span key={tag}>
                    {tag}
                  </span>
                ))}
              </div>
              <h2 className="forum-card__title">
                {post.title}
              </h2>
              {post.excerpt && <p className="forum-card__excerpt">{post.excerpt}</p>}
              <div className="forum-card__footer">
                <span className="forum-card__views">
                  阅读 {post.views}
                </span>
                <span className="forum-card__read">阅读全文 <span aria-hidden="true">→</span></span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
