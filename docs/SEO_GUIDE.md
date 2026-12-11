# LuyBlog V2 SEO 架构与配置指南

LuyBlog V2 基于 **TanStack Start + React 19 + Cloudflare Workers (D1 / R2)** 构建，全站采用服务端渲染（SSR）与 D1 预渲染缓存，开箱具备完整的元信息、结构化数据与爬虫索引支持。

---

## 核心模块与路由分工

| 模块 / 路由 | 职责 |
| :--- | :--- |
| `src/shared/seo.ts` | 统一生成 `<title>`、`description`、`canonical`、Open Graph、`twitter:*`、`article:*` 与 JSON-LD（`WebSite`、`Person`、`BreadcrumbList`） |
| `src/shared/siteConfig.ts` | 站点标题、副标题、作者、简介、社交链接、默认封面图与 WebP 插画配置（可在 `/admin/settings` 在线修改） |
| `src/routes/robots[.]txt.ts` | 动态输出 `robots.txt`（显式放行 `Google-Extended` 与 `/api/media/`，屏蔽 `/admin`、`/api/`、`/auth/`、`/search`） |
| `src/routes/sitemap[.]xml.ts` | 从 D1 读取已发布文章、分类、页面、瞬间、项目与友链真实更新时间生成 `sitemap.xml` |
| `src/routes/rss[.]xml.ts` | 生成全站最新 50 篇已发布文章的 RSS 2.0 Feed |
| `src/server/markdown/render.ts` & `text.ts` | 按需动态加载 Shiki、自动给正文图片加 `loading="lazy"` / `decoding="async"`，并在后台保存时将 HTML 与 TOC 预渲染缓存到 D1 |
| `src/server/functions/public.ts` | 控制匿名访客边缘缓存（`s-maxage=300`）、自动提取 160 字 SEO 摘要兜底、计算字数与同分类/标签相关文章 |

---

## Meta、Canonical 与结构化数据（JSON-LD）

- **统一生成入口**：各公开路由在 TanStack Router 的 `head()` 中调用 `getPublicSeoContext(matches)` 与 `buildSeoHead(...)`，自动基于 `env.APP_BASE_URL` 拼接完整绝对 URL。
- **索引策略**：
  - 公开内容页（`/`、`/blog`、`/blog/$slug`、`/moments`、`/projects`、`/friends`、`/about`、`/$slug`）输出完整 `canonical` 与社交卡片标签。
  - `/search` 与带 `?q=` 参数的 `/blog` 筛选页自动输出 `robots: noindex, follow`。
  - `/admin/*` 后台路由输出 `robots: noindex, nofollow`。
- **JSON-LD 覆盖**：
  - 首页：[`WebSite`](https://schema.org/WebSite)（含 `SearchAction`）+ [`Person`](https://schema.org/Person)（含 `sameAs` 社交链接）。
  - 文章详情页：[`BlogPosting`](https://schema.org/BlogPosting)（含 `author`、`publisher`、`mainEntityOfPage`、`wordCount`、`keywords`、`articleSection`、绝对路径封面图）+ [`BreadcrumbList`](https://schema.org/BreadcrumbList)。
  - 归档页、独立页面、关于页：[`BreadcrumbList`](https://schema.org/BreadcrumbList)。

---

## 图片与 Core Web Vitals 规范

1. **默认社交分享图（OG Image）**：
   - `public/og-default.jpg` 为标准 **1200×630** 渐进式 JPEG 兜底图；若在后台 `/admin/settings` 配置了「默认文章封面图（`defaultPostCover`）」，优先使用后台配置，否则自动回退至 `/og-default.jpg`。
2. **首页 Hero 插画**：
   - 默认使用 `public/anime-day-studio.webp` 与 `public/anime-night-studio.webp`，并按当前浅/深色主题配合 `fetchPriority="high"` 与 `loading="lazy"` 避免首屏双图并发下载。
3. **字体与正文图片**：
   - `src/routes/__root.tsx` 通过 `preload` + 异步加载 Google Fonts，避免阻塞首屏渲染。
   - 正文 Markdown 图片在渲染阶段自动注入 `loading="lazy"` 与 `decoding="async"`。

---

## Cloudflare 部署与面板核查建议

1. **数据库迁移与发布顺序**：
   ```bash
   pnpm db:migrate:prod
   pnpm deploy
   ```
2. **Cloudflare Dashboard 注意事项**：
   - **环境变量**：确认生产环境 `wrangler.jsonc` 中 `APP_BASE_URL` 指向唯一规范主域名（如 `https://blog.lyuy.top`）。
   - **AI Crawl Control → 首选项**：若希望完全由代码中的 `robots.txt` 控制规则，建议关闭「启用自动程序偏好同步（Bot Preference Sync）」。
   - **安全性 → 设置**：建议关闭 `Hotlink Protection`（避免带外部 `Referer` 的 RSS 或社交卡片拉图被拦截），并定期在 `Security → Events` 检查是否误拦搜索引擎与 AI 抓取器。

---

## 上线验证清单

- 访问 `/robots.txt`、`/sitemap.xml`、`/rss.xml` 确认返回 `200 OK`。
- `curl -sI https://blog.lyuy.top/` 确认匿名请求响应包含 `public, ... s-maxage=300` 缓存头。
- 使用 [Google Rich Results Test](https://search.google.com/test/rich-results) 与 Chrome Lighthouse 核对结构化数据、LCP 与 SEO 评分。
