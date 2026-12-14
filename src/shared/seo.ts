import { defaultSiteConfig, type SiteConfig, type SiteSeoConfig } from "./siteConfig";

export const DEFAULT_SITE_URL = "https://blog.lyuy.top";
export const MAX_SEO_TITLE_LENGTH = 65;

export function formatSeoTitle(
  pageTitle: string,
  siteName?: string,
  maxLength = MAX_SEO_TITLE_LENGTH,
): string {
  const cleanTitle = pageTitle.replace(/\s+/g, " ").trim();
  const cleanSite = (siteName ?? "").replace(/\s+/g, " ").trim();
  if (!cleanTitle) return truncateSeoText(cleanSite, maxLength);
  if (!cleanSite) return truncateSeoText(cleanTitle, maxLength);

  const full = `${cleanTitle} - ${cleanSite}`;
  if (full.length <= maxLength) return full;
  if (cleanTitle.length <= maxLength) return cleanTitle;
  return truncateSeoText(cleanTitle, maxLength);
}

export type SeoContext = {
  siteConfig: SiteConfig;
  siteUrl: string;
};

type RouteMatchLike = {
  routeId?: unknown;
  loaderData?: unknown;
};

export function normalizeSiteUrl(siteUrl: string | undefined | null): string {
  const trimmed = (siteUrl ?? "").trim().replace(/\/+$/, "");
  return trimmed || DEFAULT_SITE_URL;
}

export function truncateSeoText(text: string | null | undefined, maxLength = 155): string {
  const normalized = (text ?? "").replace(/\s+/g, " ").trim();
  if (!normalized) return "";
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, Math.max(1, maxLength - 1)).trimEnd()}…`;
}

export function toAbsoluteUrl(input: string | null | undefined, siteUrl: string): string {
  const base = normalizeSiteUrl(siteUrl);
  const raw = (input ?? "").trim();
  if (!raw) return base;
  if (/^https?:\/\//i.test(raw)) return raw;
  if (raw.startsWith("//")) return `https:${raw}`;
  const path = raw.startsWith("/") ? raw : `/${raw}`;
  return `${base}${path}`;
}

export function buildCanonicalUrl(
  siteUrl: string,
  pathname: string,
  query?: Record<string, string | number | undefined | null>,
): string {
  const base = normalizeSiteUrl(siteUrl);
  const normalizedPath = pathname === "/" ? "/" : `/${pathname.replace(/^\/+/, "").replace(/\/+$/, "")}`;
  const url = new URL(`${base}${normalizedPath}`);

  if (query) {
    const keys = Object.keys(query).sort();
    for (const key of keys) {
      const val = query[key];
      if (val === undefined || val === null) continue;
      const str = String(val).trim();
      if (!str) continue;
      url.searchParams.set(key, str);
    }
  }

  return url.toString();
}

export function resolveDefaultOgImage(siteConfig: SiteConfig): string {
  return siteConfig.defaultPostCover || "/og-default.jpg";
}

export function buildWebsiteJsonLd(siteConfig: SiteConfig, siteUrl: string): Record<string, unknown> {
  const base = normalizeSiteUrl(siteUrl);
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: siteConfig.title,
    url: `${base}/`,
    description: siteConfig.bio || siteConfig.subtitle,
    inLanguage: "zh-CN",
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${base}/search?q={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  };
}

export function buildPersonJsonLd(siteConfig: SiteConfig, siteUrl: string): Record<string, unknown> {
  const base = normalizeSiteUrl(siteUrl);
  const socialValues = Object.values(siteConfig.social);
  const sameAs = socialValues.filter((val) => /^https?:\/\//i.test(val.trim()));
  return {
    "@context": "https://schema.org",
    "@type": "Person",
    name: siteConfig.authorName,
    url: `${base}/`,
    description: siteConfig.bio || siteConfig.subtitle,
    ...(siteConfig.avatarUrl ? { image: toAbsoluteUrl(siteConfig.avatarUrl, base) } : {}),
    ...(sameAs.length > 0 ? { sameAs } : {}),
  };
}

export function buildBreadcrumbJsonLd(
  siteUrl: string,
  items: Array<{ name: string; path: string }>,
): Record<string, unknown> {
  const base = normalizeSiteUrl(siteUrl);
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: item.name,
      item: item.path === "/" ? `${base}/` : toAbsoluteUrl(item.path, base),
    })),
  };
}

export function buildVerificationMeta(
  seo: SiteSeoConfig | undefined,
): Array<{ name: string; content: string }> {
  if (!seo) return [];
  const meta: Array<{ name: string; content: string }> = [];
  const google = seo.googleSiteVerification.trim();
  const bing = seo.bingSiteVerification.trim();
  const baidu = seo.baiduSiteVerification.trim();
  if (google) meta.push({ name: "google-site-verification", content: google });
  if (bing) meta.push({ name: "msvalidate.01", content: bing });
  if (baidu) meta.push({ name: "baidu-site-verification", content: baidu });
  return meta;
}

export function getPublicSeoContext(matches: readonly RouteMatchLike[] | undefined): SeoContext {
  const publicMatch = matches?.find((m) => String(m.routeId) === "/_public");
  const data = publicMatch?.loaderData as { siteConfig?: SiteConfig; siteUrl?: string } | undefined;
  return {
    siteConfig: data?.siteConfig ?? defaultSiteConfig,
    siteUrl: normalizeSiteUrl(data?.siteUrl),
  };
}

export type BuildSeoHeadOptions = {
  title: string;
  ogTitle?: string;
  description: string;
  siteName: string;
  siteUrl: string;
  canonicalPath: string;
  canonicalQuery?: Record<string, string | number | undefined | null>;
  type?: "website" | "article";
  image?: string | null;
  robots?: string;
  publishedTime?: string | null;
  modifiedTime?: string | null;
  authorName?: string | null;
  section?: string | null;
  tags?: string[];
  jsonLd?: Array<Record<string, unknown>>;
};

export function buildSeoHead(options: BuildSeoHeadOptions) {
  const canonicalUrl = buildCanonicalUrl(options.siteUrl, options.canonicalPath, options.canonicalQuery);
  const docTitle = truncateSeoText(options.title, MAX_SEO_TITLE_LENGTH);
  const ogTitle = options.ogTitle ?? options.title;
  const description = options.description.trim();
  const absImage = options.image ? toAbsoluteUrl(options.image, options.siteUrl) : "";
  const type = options.type ?? "website";

  const meta: Array<Record<string, string>> = [
    { title: docTitle },
    { name: "description", content: description },
    ...(options.robots ? [{ name: "robots", content: options.robots }] : []),
    { property: "og:type", content: type },
    { property: "og:site_name", content: options.siteName },
    { property: "og:locale", content: "zh_CN" },
    { property: "og:title", content: ogTitle },
    { property: "og:description", content: description },
    { property: "og:url", content: canonicalUrl },
    ...(absImage ? [{ property: "og:image", content: absImage }] : []),
    { name: "twitter:card", content: absImage ? "summary_large_image" : "summary" },
    { name: "twitter:title", content: ogTitle },
    { name: "twitter:description", content: description },
    ...(absImage ? [{ name: "twitter:image", content: absImage }] : []),
  ];

  if (type === "article") {
    if (options.publishedTime) {
      meta.push({ property: "article:published_time", content: options.publishedTime });
    }
    if (options.modifiedTime) {
      meta.push({ property: "article:modified_time", content: options.modifiedTime });
    }
    if (options.authorName) {
      meta.push({ property: "article:author", content: options.authorName });
    }
    if (options.section) {
      meta.push({ property: "article:section", content: options.section });
    }
    for (const tag of options.tags ?? []) {
      const trimmed = tag.trim();
      if (trimmed) {
        meta.push({ property: "article:tag", content: trimmed });
      }
    }
  }

  return {
    meta,
    links: [{ rel: "canonical", href: canonicalUrl }],
    ...(options.jsonLd && options.jsonLd.length > 0
      ? {
          scripts: options.jsonLd.map((payload) => ({
            type: "application/ld+json",
            children: JSON.stringify(payload),
          })),
        }
      : {}),
  };
}
