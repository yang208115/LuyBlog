import { describe, expect, it } from "vitest";
import { evaluatePostSeo } from "./seoChecklist";

describe("evaluatePostSeo", () => {
  it("passes all checks for a well-structured post", () => {
    const report = evaluatePostSeo({
      title: "使用 TanStack Start 与 Cloudflare Workers 构建个人博客 SEO",
      slug: "tanstack-start-cloudflare-seo",
      summary:
        "本文介绍如何在 TanStack Start 与 Cloudflare Workers 环境中落地全站 Canonical、结构化数据、D1 预渲染缓存与 IndexNow 主动推送。",
      cover: "/api/media/2026/12/cover.webp",
      category: "工程札记",
      tags: ["TanStack Start", "Cloudflare", "SEO"],
      contentMd: ["## 背景与动机", "正文中只使用 H2 和 H3。", "### 架构细节", "详细说明内容。"].join("\n\n"),
    });

    expect(report.passCount).toBe(6);
    expect(report.warnCount).toBe(0);
    expect(report.infoCount).toBe(0);
    expect(report.firstWarning).toBeNull();
  });

  it("ignores # comments inside fenced code blocks and flags real H1 headings", () => {
    const codeOnlyReport = evaluatePostSeo({
      title: "在 Cloudflare Workers 中排查性能问题的实战记录",
      slug: "workers-cpu-profiling",
      summary: "记录从本地复现到线上 D1 预渲染缓存优化的全过程，覆盖 CPU 耗时排查与边缘缓存策略。",
      cover: "/cover.jpg",
      category: "工程札记",
      tags: ["Cloudflare"],
      contentMd: [
        "## 复现命令",
        "```bash",
        "# 这是代码注释，不是 Markdown H1",
        "curl -I https://blog.lyuy.top",
        "```",
        "~~~python",
        "# python comment",
        "print('ok')",
        "~~~",
      ].join("\n"),
    });

    expect(codeOnlyReport.items.find((i) => i.id === "headings")?.status).toBe("pass");

    const realH1Report = evaluatePostSeo({
      title: "在 Cloudflare Workers 中排查性能问题的实战记录",
      slug: "workers-cpu-profiling",
      summary: "记录从本地复现到线上 D1 预渲染缓存优化的全过程，覆盖 CPU 耗时排查与边缘缓存策略。",
      cover: "",
      category: "工程札记",
      tags: ["Cloudflare"],
      contentMd: "# 错误的文内一级标题\n\n正文内容。",
    });

    expect(realH1Report.items.find((i) => i.id === "headings")?.status).toBe("warn");
  });

  it("detects heading level jumps, timestamp fallback slugs, and missing optional fields", () => {
    const report = evaluatePostSeo({
      title: "短标题",
      slug: "post-1765460000000",
      summary: "",
      cover: "",
      category: "",
      tags: [],
      contentMd: "#### 直接跳到四级标题\n\n内容。",
    });

    expect(report.items.find((i) => i.id === "title")?.status).toBe("warn");
    expect(report.items.find((i) => i.id === "slug")?.status).toBe("warn");
    expect(report.items.find((i) => i.id === "headings")?.status).toBe("warn");
    expect(report.items.find((i) => i.id === "summary")?.status).toBe("info");
    expect(report.items.find((i) => i.id === "taxonomy")?.status).toBe("warn");
    expect(report.items.find((i) => i.id === "cover")?.status).toBe("info");
    expect(report.warnCount).toBe(4);
    expect(report.firstWarning?.id).toBe("title");
  });
});
