export type SeoCheckStatus = "pass" | "warn" | "info";

export type SeoCheckItem = {
  id: string;
  label: string;
  status: SeoCheckStatus;
  message: string;
};

export type PostSeoReport = {
  items: SeoCheckItem[];
  passCount: number;
  warnCount: number;
  infoCount: number;
  total: number;
  firstWarning: SeoCheckItem | null;
};

export type EvaluatePostSeoInput = {
  title: string;
  slug: string;
  summary: string;
  cover: string;
  category: string;
  tags: string[];
  contentMd: string;
};

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const TIMESTAMP_SLUG_RE = /^post-\d{10,}$/;

function stripFencedCodeBlocks(markdown: string): string {
  const lines = markdown.split(/\r?\n/);
  const result: string[] = [];
  let inFence: { char: "`" | "~"; length: number } | null = null;

  for (const line of lines) {
    const trimmed = line.trimStart();
    if (!inFence) {
      const openMatch = trimmed.match(/^(`{3,}|~{3,})/);
      if (openMatch?.[1]) {
        const fence = openMatch[1];
        inFence = {
          char: fence[0] as "`" | "~",
          length: fence.length,
        };
        continue;
      }
      result.push(line);
      continue;
    }

    const closeMatch = trimmed.match(/^(`{3,}|~{3,})\s*$/);
    if (closeMatch?.[1] && closeMatch[1][0] === inFence.char && closeMatch[1].length >= inFence.length) {
      inFence = null;
    }
  }

  return result.join("\n");
}

function extractHeadingLevels(markdown: string): number[] {
  const cleanMd = stripFencedCodeBlocks(markdown);
  const levels: number[] = [];
  for (const line of cleanMd.split(/\r?\n/)) {
    const match = line.match(/^(#{1,6})\s+\S/);
    if (match?.[1]) {
      levels.push(match[1].length);
    }
  }
  return levels;
}

function checkTitle(rawTitle: string): SeoCheckItem {
  const len = rawTitle.trim().length;
  if (len === 0) {
    return {
      id: "title",
      label: "文章标题",
      status: "warn",
      message: "请填写文章标题（建议 10–60 字，兼顾信息量与搜索摘要展示）",
    };
  }
  if (len < 10) {
    return {
      id: "title",
      label: "文章标题",
      status: "warn",
      message: `当前 ${len} 字偏短，建议扩充至 10–60 字以包含核心关键词`,
    };
  }
  if (len > 60) {
    return {
      id: "title",
      label: "文章标题",
      status: "warn",
      message: `当前 ${len} 字偏长，搜索结果可能被截断，建议精简至 60 字以内`,
    };
  }
  return {
    id: "title",
    label: "文章标题",
    status: "pass",
    message: `标题长度适中（${len} 字）`,
  };
}

function checkSlug(rawSlug: string): SeoCheckItem {
  const slug = rawSlug.trim();
  if (!slug) {
    return {
      id: "slug",
      label: "URL Slug",
      status: "warn",
      message: "Slug 不能为空，建议使用简短英文短横线格式（如 cloudflare-seo-guide）",
    };
  }
  if (!SLUG_RE.test(slug)) {
    return {
      id: "slug",
      label: "URL Slug",
      status: "warn",
      message: "仅允许小写字母、数字和单个连字符，请勿包含空格、大写或中文",
    };
  }
  if (TIMESTAMP_SLUG_RE.test(slug)) {
    return {
      id: "slug",
      label: "URL Slug",
      status: "warn",
      message: "检测到时间戳占位 Slug，建议替换为语义化英文关键词",
    };
  }
  if (slug.length > 60) {
    return {
      id: "slug",
      label: "URL Slug",
      status: "warn",
      message: `Slug 长度 ${slug.length} 字符偏长，建议控制在 60 字符以内`,
    };
  }
  return {
    id: "slug",
    label: "URL Slug",
    status: "pass",
    message: `语义化短横线格式良好（${slug.length} 字符）`,
  };
}

function checkHeadings(contentMd: string): SeoCheckItem {
  const levels = extractHeadingLevels(contentMd);
  if (levels.includes(1)) {
    return {
      id: "headings",
      label: "标题层级",
      status: "warn",
      message: "正文出现 # 一级标题；文章主标题已占唯一 <h1>，正文请改用 ## / ###",
    };
  }

  let hasJump = false;
  const firstLevel = levels[0];
  if (firstLevel !== undefined && firstLevel > 2) {
    hasJump = true;
  } else {
    for (let i = 1; i < levels.length; i += 1) {
      const prev = levels[i - 1] ?? 2;
      const curr = levels[i] ?? 2;
      if (curr - prev > 1) {
        hasJump = true;
        break;
      }
    }
  }

  if (hasJump) {
    return {
      id: "headings",
      label: "标题层级",
      status: "warn",
      message: "存在标题跳级（如直接用 ####），建议保持 ## → ### 连续层级",
    };
  }

  const plainLength = stripFencedCodeBlocks(contentMd).replace(/\s+/g, "").length;
  if (plainLength > 300 && !levels.includes(2)) {
    return {
      id: "headings",
      label: "标题层级",
      status: "info",
      message: "长文章建议拆分 ## 小节，有助于生成目录（TOC）与搜索引擎理解结构",
    };
  }

  return {
    id: "headings",
    label: "标题层级",
    status: "pass",
    message: levels.length > 0 ? `结构清晰（共 ${levels.length} 个 ##/### 小节）` : "正文暂无层级问题",
  };
}

function checkSummary(rawSummary: string): SeoCheckItem {
  const len = rawSummary.trim().length;
  if (len === 0) {
    return {
      id: "summary",
      label: "Meta 摘要",
      status: "info",
      message: "留空时将自动截取正文前 160 字作为 SEO 描述，手写凝练摘要效果更佳",
    };
  }
  if (len < 30) {
    return {
      id: "summary",
      label: "Meta 摘要",
      status: "warn",
      message: `摘要仅 ${len} 字偏短，建议补充至 50–160 字以提升搜索点击率`,
    };
  }
  if (len > 160) {
    return {
      id: "summary",
      label: "Meta 摘要",
      status: "warn",
      message: `摘要 ${len} 字超出 160 字建议上限，搜索结果展示时会被截断`,
    };
  }
  return {
    id: "summary",
    label: "Meta 摘要",
    status: "pass",
    message: `摘要长度理想（${len} 字）`,
  };
}

function checkTaxonomy(rawCategory: string, tags: string[]): SeoCheckItem {
  const hasCategory = rawCategory.trim().length > 0;
  const tagCount = tags.filter((t) => t.trim().length > 0).length;

  if (!hasCategory && tagCount === 0) {
    return {
      id: "taxonomy",
      label: "分类与标签",
      status: "warn",
      message: "建议填写分类和 1–6 个标签，帮助生成相关推荐内链与归档页面",
    };
  }
  if (!hasCategory) {
    return {
      id: "taxonomy",
      label: "分类与标签",
      status: "info",
      message: "尚未设置分类，设置分类可纳入 sitemap 分类页并增强相关文章匹配",
    };
  }
  if (tagCount === 0) {
    return {
      id: "taxonomy",
      label: "分类与标签",
      status: "info",
      message: "尚未添加标签，建议补充 1–6 个关键词标签用于 keywords 与内链匹配",
    };
  }
  if (tagCount > 6) {
    return {
      id: "taxonomy",
      label: "分类与标签",
      status: "warn",
      message: `当前已填 ${tagCount} 个标签，建议精简至 1–6 个核心标签避免关键词稀释`,
    };
  }
  return {
    id: "taxonomy",
    label: "分类与标签",
    status: "pass",
    message: `分类已设置且包含 ${tagCount} 个标签`,
  };
}

function checkCover(rawCover: string): SeoCheckItem {
  if (!rawCover.trim()) {
    return {
      id: "cover",
      label: "封面图",
      status: "info",
      message: "未指定封面图，社交分享将自动回退至默认 OG 封面（/og-default.jpg）",
    };
  }
  return {
    id: "cover",
    label: "封面图",
    status: "pass",
    message: "已配置独立封面图，社交卡片与结构化数据将优先展示",
  };
}

/**
 * 根据内容 SEO 写作规范实时评估文章元数据与 Markdown 结构。
 */
export function evaluatePostSeo(input: EvaluatePostSeoInput): PostSeoReport {
  const items = [
    checkTitle(input.title),
    checkSlug(input.slug),
    checkHeadings(input.contentMd),
    checkSummary(input.summary),
    checkTaxonomy(input.category, input.tags),
    checkCover(input.cover),
  ];

  let passCount = 0;
  let warnCount = 0;
  let infoCount = 0;
  let firstWarning: SeoCheckItem | null = null;

  for (const item of items) {
    if (item.status === "pass") passCount += 1;
    else if (item.status === "warn") {
      warnCount += 1;
      if (!firstWarning) firstWarning = item;
    } else infoCount += 1;
  }

  return {
    items,
    passCount,
    warnCount,
    infoCount,
    total: items.length,
    firstWarning,
  };
}
