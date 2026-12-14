import { createFileRoute, Link, useLoaderData } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Calendar, Clock, Eye } from "lucide-react";
import { ArticleHtml } from "@/components/public/ArticleHtml";
import { ArticleToc } from "@/components/public/ArticleToc";
import { CommentsSection } from "@/components/public/CommentsSection";
import { getPostBySlugFn } from "@/server/functions/public";
import { formatDateCN } from "@/shared/date";
import {
  buildBreadcrumbJsonLd,
  buildCanonicalUrl,
  buildSeoHead,
  formatSeoTitle,
  getPublicSeoContext,
  resolveDefaultOgImage,
  toAbsoluteUrl,
} from "@/shared/seo";
import { getSsrHtml } from "@/shared/ssrHtml";

export const Route = createFileRoute("/_public/blog/$slug")({
  loader: ({ params }) => getPostBySlugFn({ data: { slug: params.slug } }),
  head: ({ loaderData, matches }) => {
    const { siteConfig, siteUrl } = getPublicSeoContext(matches);
    if (!loaderData) {
      return {
        meta: [{ title: `文章 - ${siteConfig.title}` }],
      };
    }

    const title = formatSeoTitle(loaderData.title, siteConfig.title);
    const description = loaderData.seoDescription || loaderData.title;
    const canonicalPath = `/blog/${loaderData.slug}`;
    const canonicalUrl = buildCanonicalUrl(siteUrl, canonicalPath);
    const image = loaderData.cover || resolveDefaultOgImage(siteConfig);
    const absImage = image ? toAbsoluteUrl(image, siteUrl) : "";
    const publishedTime = loaderData.publishedAt ?? loaderData.createdAt;

    return buildSeoHead({
      title,
      ogTitle: loaderData.title,
      description,
      siteName: siteConfig.title,
      siteUrl,
      canonicalPath,
      type: "article",
      image,
      publishedTime,
      modifiedTime: loaderData.updatedAt,
      authorName: siteConfig.authorName,
      section: loaderData.category,
      tags: loaderData.tags,
      jsonLd: [
        {
          "@context": "https://schema.org",
          "@type": "BlogPosting",
          headline: loaderData.title,
          description,
          url: canonicalUrl,
          mainEntityOfPage: {
            "@type": "WebPage",
            "@id": canonicalUrl,
          },
          datePublished: publishedTime,
          dateModified: loaderData.updatedAt,
          author: {
            "@type": "Person",
            name: siteConfig.authorName,
            url: siteUrl,
          },
          publisher: {
            "@type": "Person",
            name: siteConfig.title,
            url: siteUrl,
          },
          ...(loaderData.category ? { articleSection: loaderData.category } : {}),
          ...(loaderData.tags.length > 0 ? { keywords: loaderData.tags.join(", ") } : {}),
          wordCount: loaderData.wordCount,
          ...(absImage ? { image: absImage } : {}),
        },
        buildBreadcrumbJsonLd(siteUrl, [
          { name: "首页", path: "/" },
          { name: "文章归档", path: "/blog" },
          ...(loaderData.category
            ? [
                {
                  name: loaderData.category,
                  path: `/blog?category=${encodeURIComponent(loaderData.category)}`,
                },
              ]
            : []),
          { name: loaderData.title, path: canonicalPath },
        ]),
      ],
    });
  },
  component: BlogDetailPage,
});

function BlogDetailPage() {
  const post = Route.useLoaderData();
  const bootstrap = useLoaderData({ from: "/_public" });
  const postHtml = post.html ?? getSsrHtml(`post:${post.id}`);

  return (
    <div className="mx-auto max-w-5xl editorial-enter">
      <div className="mb-7 flex items-center justify-between gap-4 border-b border-[var(--border)] pb-3 text-xs">
        <Link
          to="/blog"
          search={{}}
          className="inline-flex items-center gap-1.5 font-medium text-[var(--muted)] transition-colors hover:text-[var(--accent)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          返回文章归档
        </Link>
        <div className="flex items-center gap-2.5 text-[var(--muted-soft)]">
          {post.category && (
            <>
              <Link
                to="/blog"
                search={{ category: post.category }}
                className="font-medium text-[var(--accent)] underline-offset-4 hover:underline"
              >
                {post.category}
              </Link>
              <span aria-hidden="true">·</span>
            </>
          )}
          <time dateTime={post.publishedAt || post.createdAt} className="font-mono tabular-nums">
            {formatDateCN(post.publishedAt || post.createdAt)}
          </time>
        </div>
      </div>

      <article>
        <header className="mb-10 border-b border-[var(--border)] pb-8">
          <h1 className="font-editorial text-3xl leading-[1.25] font-semibold tracking-tight text-[var(--ink)] sm:text-[2.35rem]">
            {post.title}
          </h1>

          <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[var(--muted)]">
            <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
              <Calendar className="h-3.5 w-3.5" />
              <time dateTime={post.publishedAt || post.createdAt}>
                {formatDateCN(post.publishedAt || post.createdAt)}
              </time>
            </span>
            <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
              <Clock className="h-3.5 w-3.5" />
              {post.readingTime} 分钟阅读
            </span>
            <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
              <Eye className="h-3.5 w-3.5" />
              {post.viewCount.toLocaleString("zh-CN")} 次浏览
            </span>
            {post.tags.length > 0 && (
              <div className="flex flex-wrap items-center gap-2.5 font-mono text-[11px] text-[var(--muted-soft)]">
                <span aria-hidden="true">·</span>
                {post.tags.map((tag) => (
                  <Link
                    key={tag}
                    to="/blog"
                    search={{ tag }}
                    className="transition-colors hover:text-[var(--sakura)]"
                  >
                    #{tag}
                  </Link>
                ))}
              </div>
            )}
          </div>

          {post.summary && (
            <p className="mt-6 rounded-r-xl border-l-2 border-l-[var(--sakura)] bg-[var(--surface)]/75 px-5 py-4 text-sm leading-[1.85] text-[var(--muted)]">
              {post.summary}
            </p>
          )}

          {post.cover && (
            <div className="mt-7 overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--surface-subtle)]">
              <img src={post.cover} alt={post.title} className="max-h-[420px] w-full object-cover" />
            </div>
          )}
        </header>

        <div
          className={
            post.toc.length > 0 ? "lg:grid lg:grid-cols-[minmax(0,1fr)_220px] lg:gap-12" : "mx-auto max-w-3xl"
          }
        >
          <div className="min-w-0">
            {post.toc.length > 0 && (
              <div className="lg:hidden">
                <ArticleToc items={post.toc} />
              </div>
            )}
            <ArticleHtml domId={`post-body-${post.id}`} html={postHtml} />

            {/* 相关文章推荐 */}
            {post.relatedPosts.length > 0 && (
              <section className="mt-12 border-t border-[var(--border)] pt-8" aria-label="相关文章">
                <div className="mb-4 flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--sakura)]" aria-hidden="true" />
                  <h2 className="font-editorial text-lg font-semibold text-[var(--ink)]">相关文章</h2>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  {post.relatedPosts.map((rel) => (
                    <Link
                      key={rel.id}
                      to="/blog/$slug"
                      params={{ slug: rel.slug }}
                      className="astral-card group flex flex-col justify-between rounded-xl p-4 transition-colors hover:border-[var(--border-strong)]"
                    >
                      <div>
                        {rel.category && (
                          <span className="text-[11px] font-medium text-[var(--accent)]">{rel.category}</span>
                        )}
                        <h3 className="font-editorial mt-1 line-clamp-2 text-sm leading-snug font-medium text-[var(--ink)] transition-colors group-hover:text-[var(--accent)]">
                          {rel.title}
                        </h3>
                      </div>
                      <div className="mt-3 flex items-center justify-between font-mono text-[11px] text-[var(--muted-soft)] tabular-nums">
                        <time dateTime={rel.publishedAt || rel.createdAt}>
                          {formatDateCN(rel.publishedAt || rel.createdAt)}
                        </time>
                        <span>{rel.readingTime} 分钟</span>
                      </div>
                    </Link>
                  ))}
                </div>
              </section>
            )}

            {/* 上一篇 / 下一篇 */}
            {(post.prev || post.next) && (
              <nav
                className="mt-12 grid gap-4 border-t border-[var(--border)] pt-8 sm:grid-cols-2"
                aria-label="相邻文章"
              >
                {post.prev ? (
                  <Link
                    to="/blog/$slug"
                    params={{ slug: post.prev.slug }}
                    className="astral-card group rounded-xl p-4 transition-colors hover:border-[var(--border-strong)]"
                  >
                    <span className="flex items-center gap-1 font-mono text-xs text-[var(--muted-soft)]">
                      <ArrowLeft className="h-3.5 w-3.5" />
                      上一篇
                    </span>
                    <p className="font-editorial mt-1.5 line-clamp-1 text-base font-medium text-[var(--ink)] transition-colors group-hover:text-[var(--accent)]">
                      {post.prev.title}
                    </p>
                  </Link>
                ) : (
                  <div />
                )}

                {post.next && (
                  <Link
                    to="/blog/$slug"
                    params={{ slug: post.next.slug }}
                    className="astral-card group rounded-xl p-4 text-right transition-colors hover:border-[var(--border-strong)]"
                  >
                    <span className="inline-flex items-center gap-1 font-mono text-xs text-[var(--muted-soft)]">
                      下一篇
                      <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                    <p className="font-editorial mt-1.5 line-clamp-1 text-base font-medium text-[var(--ink)] transition-colors group-hover:text-[var(--accent)]">
                      {post.next.title}
                    </p>
                  </Link>
                )}
              </nav>
            )}

            <CommentsSection
              targetSlug={post.slug}
              comments={post.comments}
              user={bootstrap.user}
              turnstileSiteKey={bootstrap.turnstileSiteKey}
            />
          </div>

          {post.toc.length > 0 && (
            <div className="hidden lg:sticky lg:top-24 lg:block lg:self-start">
              <ArticleToc items={post.toc} />
            </div>
          )}
        </div>
      </article>
    </div>
  );
}
