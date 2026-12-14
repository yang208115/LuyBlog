# LuyBlog V2 SEO 架构与配置指南

LuyBlog V2 基于 **TanStack Start + React 19 + Cloudflare Workers (D1 / R2)** 构建，全站采用服务端渲染（SSR）与 D1 预渲染缓存，开箱具备完整的元信息、结构化数据与爬虫索引支持。

---

## 核心模块与路由分工

| 模块 / 路由 | 职责 |
| :--- | :--- |
| `src/shared/seo.ts` | 统一生成 `<title>`、`description`、`canonical`、Open Graph、`twitter:*`、`article:*`、站长平台验证 `<meta>` 与 JSON-LD（`WebSite`、`Person`、`BreadcrumbList`） |
| `src/shared/seoChecklist.ts` | 内容 SEO 写作规范实时校验（标题长度、Slug、单一 `<h1>` 与标题层级、摘要、分类标签与封面图） |
| `src/shared/siteConfig.ts` | 站点标题、副标题、作者、简介、社交链接、站长验证 Token、默认封面图与 WebP 插画配置（可在 `/admin/settings` 在线修改） |
| `src/routes/robots[.]txt.ts` | 动态输出 `robots.txt`（显式放行 `Google-Extended` 与 `/api/media/`，屏蔽 `/admin`、`/api/`、`/auth/`、`/search`） |
| `src/routes/sitemap[.]xml.ts` | 从 D1 读取已发布文章、分类、页面、瞬间、项目与友链真实更新时间生成 `sitemap.xml` |
| `src/routes/rss[.]xml.ts` | 生成全站最新 50 篇已发布文章的 RSS 2.0 Feed |
| `src/server/seo/indexnow.ts` | 接入 IndexNow 主动推送协议（自动过滤本地/非 HTTPS 域名，失败安全降级） |
| `public/a7698b8b931344b2b980e2ee85772c16.txt` | IndexNow 域名所有权静态验证文件（与 `wrangler.jsonc` 中的 `INDEXNOW_KEY` 一致） |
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

## 站长平台验证与 Sitemap 提交

1. **所有权验证**：
   - **HTML Meta 方式**：在后台 `/admin/settings` 的「06 · SEO 与搜索引擎集成」卡片填入 **Google Search Console**（`google-site-verification`）、**Bing Webmaster Tools**（`msvalidate.01`）与 **百度搜索资源平台**（`baidu-site-verification`）的 `content` 值，保存后全站公开页 `<head>` 会自动输出对应 `<meta>` 标签（留空则不输出）。
   - **DNS TXT 方式（推荐）**：也可以直接在 Cloudflare DNS 为 `lyuy.top` / `blog.lyuy.top` 添加平台提供的 `TXT` 验证记录。
2. **提交 Sitemap**：
   - 在上述平台后台提交 `https://blog.lyuy.top/sitemap.xml`，并利用「网址检查 / 抓取诊断」核对文章页、列表页及 `/api/media/...` 图片均可返回 `200 OK`。

---

## IndexNow 主动推送

- **验证文件与 Key**：生产环境在 `wrangler.jsonc` 的 `env.production.vars.INDEXNOW_KEY` 配置为 `a7698b8b931344b2b980e2ee85772c16`，对应静态验证文件位于 `public/a7698b8b931344b2b980e2ee85772c16.txt`（本地开发默认 `INDEXNOW_KEY=""` 且非 `https://` 公开域名会自动跳过推送，防止污染索引）。
- **自动触发**：在后台创建、更新或删除已发布文章（`createPostFn` / `updatePostFn` / `deletePostFn`）及独立页面（`createPageFn` / `updatePageFn` / `deletePageFn`）时，服务端会通过 Cloudflare Workers `waitUntil` 异步向 `https://api.indexnow.org/indexnow` 提交变更 URL（含文章页、`/blog` 与 `/`），不阻塞保存响应。
- **手动全量推送**：可在 `/admin/settings` 点击「一键推送全站 URL」将首页、板块页、分类页与全部已发布文章/页面提交至 IndexNow。

---

## 内容 SEO 写作规范

后台文章编辑器（`/admin/posts/$id`）内置了基于 `evaluatePostSeo` 的实时「SEO 写作检查」面板，建议遵循以下规范：

- **文章标题**：建议控制在 **10–60 字**，清晰包含主题关键词。
- **URL Slug**：使用简短、语义化的英文短横线格式（如 `tanstack-start-cloudflare-seo`，控制在 60 字符以内），避免 `post-<timestamp>` 等无意义占位串。
- **标题层级**：页面主标题已占用唯一 `<h1>`，Markdown 正文请从 `##` 开始，并保持 `##` → `###` 连续层级（检查器会自动忽略围栏代码块内的 `#` 注释）。
- **Meta 摘要**：建议填写 **50–160 字**凝练摘要（留空时服务端会自动截取正文前 160 字兜底）。
- **分类、标签与封面**：为文章配置明确的分类与 1–6 个标签以增强站内相关文章内链与 `keywords` 覆盖；上传独立封面图可避免社交分享回退默认图 `/og-default.jpg`。

---

## Cloudflare 部署与面板核查建议

1. **数据库迁移与发布顺序**：
   ```bash
   pnpm db:migrate:prod
   pnpm deploy
   ```
2. **域名规范化（防镜像分权）**：
   - `wrangler.jsonc` 的 `env.production` 已显式配置 `"workers_dev": false` 与 `"preview_urls": false`，部署后将禁用默认的 `*.workers.dev` 与预览镜像域名，仅保留唯一规范主域名 `https://blog.lyuy.top`（`APP_BASE_URL`）。
   - 若存在 `www.blog.lyuy.top` 或其他历史子域 DNS 记录，请在 Cloudflare Redirect Rules 中配置 301 永久重定向至 `https://blog.lyuy.top`。
3. **Cloudflare Dashboard 注意事项**：
   - **AI Crawl Control → 首选项**：若希望完全由代码中的 `robots.txt` 控制规则，建议关闭「启用自动程序偏好同步（Bot Preference Sync）」。
   - **安全性 → 设置**：建议关闭 `Hotlink Protection`（避免带外部 `Referer` 的 RSS 或社交卡片拉图被拦截），并定期在 `Security → Events` 检查是否误拦搜索引擎与 AI 抓取器。

---

## 上线验证清单

- 访问 `/robots.txt`、`/sitemap.xml`、`/rss.xml` 确认返回 `200 OK`。
- `curl -sI https://blog.lyuy.top/` 确认匿名请求响应包含 `public, ... s-maxage=300` 缓存头。
- 使用 [Google Rich Results Test](https://search.google.com/test/rich-results) 与 Chrome Lighthouse 核对结构化数据、LCP 与 SEO 评分。
