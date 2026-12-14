import { describe, expect, it } from "vitest";
import {
  buildBreadcrumbJsonLd,
  buildCanonicalUrl,
  buildPersonJsonLd,
  buildSeoHead,
  buildVerificationMeta,
  buildWebsiteJsonLd,
  formatSeoTitle,
  getPublicSeoContext,
  MAX_SEO_TITLE_LENGTH,
  resolveDefaultOgImage,
  toAbsoluteUrl,
  truncateSeoText,
} from "./seo";
import { defaultSiteConfig } from "./siteConfig";

describe("seo helpers", () => {
  it("converts relative and protocol-relative URLs to absolute URLs", () => {
    expect(toAbsoluteUrl("/api/media/cover.webp", "https://blog.lyuy.top/")).toBe(
      "https://blog.lyuy.top/api/media/cover.webp",
    );
    expect(toAbsoluteUrl("anime-day-studio.png", "https://blog.lyuy.top")).toBe(
      "https://blog.lyuy.top/anime-day-studio.png",
    );
    expect(toAbsoluteUrl("https://cdn.example.com/img.png", "https://blog.lyuy.top")).toBe(
      "https://cdn.example.com/img.png",
    );
  });

  it("builds deterministic canonical URLs without trailing slash drift", () => {
    expect(buildCanonicalUrl("https://blog.lyuy.top/", "/")).toBe("https://blog.lyuy.top/");
    expect(buildCanonicalUrl("https://blog.lyuy.top", "/blog/hello-world/")).toBe(
      "https://blog.lyuy.top/blog/hello-world",
    );
    expect(
      buildCanonicalUrl("https://blog.lyuy.top", "/blog", {
        tag: "MoE",
        page: 2,
        empty: "",
        ignored: undefined,
      }),
    ).toBe("https://blog.lyuy.top/blog?page=2&tag=MoE");
  });

  it("generates complete article Open Graph, Twitter Card, canonical link, and JSON-LD", () => {
    const head = buildSeoHead({
      title: "测试文章 - 运阳的小窝",
      ogTitle: "测试文章",
      description: "文章摘要描述",
      siteName: "运阳的小窝",
      siteUrl: "https://blog.lyuy.top",
      canonicalPath: "/blog/test-post",
      type: "article",
      image: "/api/media/2026/12/cover.png",
      publishedTime: "2026-12-01T00:00:00.000Z",
      modifiedTime: "2026-12-08T00:00:00.000Z",
      authorName: "运阳",
      section: "AI",
      tags: ["MoE", "LoRA"],
      jsonLd: [{ "@context": "https://schema.org", "@type": "BlogPosting", headline: "测试文章" }],
    });

    expect(head.links).toEqual([{ rel: "canonical", href: "https://blog.lyuy.top/blog/test-post" }]);
    expect(head.meta).toContainEqual({ property: "og:type", content: "article" });
    expect(head.meta).toContainEqual({
      property: "og:image",
      content: "https://blog.lyuy.top/api/media/2026/12/cover.png",
    });
    expect(head.meta).toContainEqual({ name: "twitter:card", content: "summary_large_image" });
    expect(head.meta).toContainEqual({
      name: "twitter:image",
      content: "https://blog.lyuy.top/api/media/2026/12/cover.png",
    });
    expect(head.meta).toContainEqual({ property: "article:section", content: "AI" });
    expect(head.meta).toContainEqual({ property: "article:tag", content: "MoE" });
    expect(head.scripts).toHaveLength(1);
    expect(head.scripts?.[0]?.type).toBe("application/ld+json");
  });

  it("extracts fallback context cleanly when public match loaderData is absent", () => {
    expect(getPublicSeoContext([])).toEqual({
      siteConfig: defaultSiteConfig,
      siteUrl: "https://blog.lyuy.top",
    });
  });

  it("resolves default OG image and builds WebSite, Person, and BreadcrumbList JSON-LD", () => {
    expect(resolveDefaultOgImage(defaultSiteConfig)).toBe("/og-default.jpg");
    expect(
      resolveDefaultOgImage({ ...defaultSiteConfig, defaultPostCover: "/api/media/default-og.webp" }),
    ).toBe("/api/media/default-og.webp");

    const website = buildWebsiteJsonLd(defaultSiteConfig, "https://blog.lyuy.top/");
    expect(website["@type"]).toBe("WebSite");
    expect((website.potentialAction as { target: { urlTemplate: string } }).target.urlTemplate).toBe(
      "https://blog.lyuy.top/search?q={search_term_string}",
    );

    const person = buildPersonJsonLd(defaultSiteConfig, "https://blog.lyuy.top");
    expect(person["@type"]).toBe("Person");
    expect(person.sameAs).toContain("https://github.com/yang208115");

    const breadcrumb = buildBreadcrumbJsonLd("https://blog.lyuy.top", [
      { name: "首页", path: "/" },
      { name: "文章归档", path: "/blog" },
      { name: "测试文章", path: "/blog/test" },
    ]);
    expect(breadcrumb["@type"]).toBe("BreadcrumbList");
    expect(breadcrumb.itemListElement).toHaveLength(3);
  });

  it("builds search engine verification meta tags only for non-empty values", () => {
    expect(buildVerificationMeta(undefined)).toEqual([]);
    expect(
      buildVerificationMeta({
        googleSiteVerification: "",
        bingSiteVerification: "   ",
        baiduSiteVerification: "",
      }),
    ).toEqual([]);
    expect(
      buildVerificationMeta({
        googleSiteVerification: " google-token ",
        bingSiteVerification: "",
        baiduSiteVerification: "baidu-token",
      }),
    ).toEqual([
      { name: "google-site-verification", content: "google-token" },
      { name: "baidu-site-verification", content: "baidu-token" },
    ]);
    expect(
      buildVerificationMeta({
        googleSiteVerification: "g1",
        bingSiteVerification: "b1",
        baiduSiteVerification: "bd1",
      }),
    ).toEqual([
      { name: "google-site-verification", content: "g1" },
      { name: "msvalidate.01", content: "b1" },
      { name: "baidu-site-verification", content: "bd1" },
    ]);
  });

  it("normalizes whitespace and truncates SEO descriptions cleanly", () => {
    expect(truncateSeoText("  hello   world  ")).toBe("hello world");
    expect(truncateSeoText("1234567890", 5)).toBe("1234…");
    expect(truncateSeoText("", 155)).toBe("");
  });

  it("formats SEO document titles within limit while preserving full og:title", () => {
    expect(formatSeoTitle("短标题", "运阳的小窝")).toBe("短标题 - 运阳的小窝");

    const mediumTitle = "a".repeat(60);
    expect(formatSeoTitle(mediumTitle, "运阳的小窝")).toBe(mediumTitle);

    const longQwenTitle =
      "解剖 Qwen4-35B-A3B（55.96B）的权重编辑边界：从 4-Stream / 20.5B PLE、双拒答正交子空间、工具调用逃逸到 Targeted LoRA 全链路实测";
    const formattedLong = formatSeoTitle(longQwenTitle, "运阳的小窝");
    expect(formattedLong.length).toBeLessThanOrEqual(MAX_SEO_TITLE_LENGTH);
    expect(formattedLong.endsWith("…")).toBe(true);

    const head = buildSeoHead({
      title: formattedLong,
      ogTitle: longQwenTitle,
      description: "测试摘要",
      siteName: "运阳的小窝",
      siteUrl: "https://blog.lyuy.top",
      canonicalPath: "/blog/qwen4-35b-a3b-weight-editing-benchmark",
      type: "article",
    });

    expect(head.meta).toContainEqual({ title: formattedLong });
    expect(head.meta).toContainEqual({ property: "og:title", content: longQwenTitle });
    expect(head.meta).toContainEqual({ name: "twitter:title", content: longQwenTitle });

    const fallbackHead = buildSeoHead({
      title: `${longQwenTitle} - 运阳的小窝`,
      ogTitle: longQwenTitle,
      description: "测试摘要",
      siteName: "运阳的小窝",
      siteUrl: "https://blog.lyuy.top",
      canonicalPath: "/blog/qwen4",
    });
    const docTitleMeta = fallbackHead.meta.find((m) => "title" in m);
    expect(docTitleMeta?.title?.length).toBeLessThanOrEqual(MAX_SEO_TITLE_LENGTH);
  });
});
