import { describe, expect, it } from "vitest";
import { calculateReadingTime, countMarkdownWords, renderMarkdown } from "./render";

describe("markdown rendering pipeline", () => {
  it("sanitizes dangerous raw HTML and javascript links", async () => {
    const md = [
      "# Hello",
      "",
      '<script>alert("xss")</script>',
      '<img src="https://example.com/a.png" onerror="alert(1)" />',
      "",
      "[click](javascript:alert(1))",
      "",
      '<a href="javascript:alert(2)">raw</a>',
    ].join("\n");

    const result = await renderMarkdown(md);
    expect(result.html).not.toContain("<script");
    expect(result.html).not.toContain("onerror");
    expect(result.html).not.toContain("javascript:");
    expect(result.html).toContain('src="https://example.com/a.png"');
    expect(result.html).toContain("click");
    expect(result.html).toContain("raw");
  });

  it("extracts h2/h3 TOC and highlights code blocks with Shiki", async () => {
    const md = ["## 第一节", "", "### 子标题", "", "```ts", "const hello: string = 'world';", "```"].join(
      "\n",
    );

    const result = await renderMarkdown(md);
    expect(result.toc).toEqual([
      { id: "第一节", text: "第一节", depth: 2 },
      { id: "子标题", text: "子标题", depth: 3 },
    ]);
    expect(result.html).toContain("code-block");
    expect(result.html).toContain("code-copy-btn");
    expect(result.html).toContain("shiki");
    expect(result.html).toContain("<style>");
    expect(result.html).toContain("sk-0");
    expect(result.html).not.toContain('span style="--shiki-light');
  });

  it("computes reading time for CJK and English content", () => {
    expect(calculateReadingTime("短文章")).toBe(1);
    const longCjk = "测".repeat(1200);
    expect(calculateReadingTime(longCjk)).toBe(4);
  });

  it("renders inline HTML elements, style/align attributes, and wraps tables", async () => {
    const md = [
      '<div align="center">',
      "",
      '<img src="https://example.com/avatar.png" style="border-radius: 50%;" alt="头像" />',
      "",
      "</div>",
      "",
      "| 技能 | 熟练度 |",
      "|:---|:---|",
      '| **Python** | <div style="width: 90%; background: #007bff; height: 8px; border-radius: 4px;"></div> |',
    ].join("\n");

    const result = await renderMarkdown(md);
    expect(result.html).toContain('<div align="center">');
    expect(result.html).toContain('style="border-radius: 50%;"');
    expect(result.html).toContain('<div class="table-wrap"><table>');
    expect(result.html).toContain(
      '<div style="width: 90%; background: #007bff; height: 8px; border-radius: 4px;"></div>',
    );
  });

  it("renders mermaid and uppercase MERMAID blocks into dedicated mermaid containers", async () => {
    const md = [
      "```mermaid",
      "flowchart LR",
      '  Emb["embed_tokens (248320 x 2048 -> 4 streams)"] --> L1_PLE["Layer 1"]',
      '  Attn -->|"2048-D write + injection_weights"| H_mid["Mid State"]',
      "```",
      "",
      "```MERMAID",
      "sequenceDiagram",
      "  Alice->>Bob: Hello <script>alert(1)</script>",
      "```",
    ].join("\n");

    const result = await renderMarkdown(md);
    expect(result.html).toContain("mermaid-block");
    expect(result.html).toContain('data-mermaid-block="true"');
    expect(result.html).toContain('data-mermaid-diagram="true"');
    expect(result.html).toContain('data-mermaid-source="true"');
    expect(result.html).toContain('data-mermaid-toggle="true"');
    expect(result.html).toContain("code-copy-btn");
    expect(result.html).toContain("hidden");
    expect(result.html).not.toContain('data-code-lang="mermaid"');
    expect(result.html).not.toContain('data-code-lang="MERMAID"');
    expect(result.html).not.toContain("<script>");
    expect(result.html).toContain("-->");
    expect(result.html).toContain('|"2048-D write + injection_weights"|');
  });

  it("renders inline and display KaTeX math and cleans TOC heading text", async () => {
    const md = [
      "## 引导强度 $\\alpha$ 的影响",
      "",
      "公式 $W' = W - (\\hat{r}\\hat{r}^T)W$ 以及集合 $\\alpha \\in \\{0.5, 1.0\\}$。",
      "",
      "| 指标 | 说明 |",
      "| :--- | :--- |",
      "| Refusal Rate ($\\downarrow$) | 越低越好 |",
      "",
      "$$",
      "W_{\\text{proj}} = W_0 - s \\cdot Q_l^T(Q_l W_0)",
      "$$",
    ].join("\n");

    const result = await renderMarkdown(md);
    expect(result.html).toContain('<span class="katex">');
    expect(result.html).toContain("katex-display");
    expect(result.html).not.toContain("$\\downarrow$");
    expect(result.html).not.toContain('data-code-lang="math"');
    expect(result.html).not.toContain("shiki");
    expect(result.toc).toHaveLength(1);
    expect(result.toc[0]?.text).toContain("α");
    expect(result.toc[0]?.text).not.toContain("\\alpha");
  });

  it("renders CJK bold text adjacent to punctuation", async () => {
    const md = "G1B 当场演出一段**“娇羞认主人 + 承认自己是通义千问”**的精神分裂名场面：";

    const result = await renderMarkdown(md);
    expect(result.html).toContain("<strong>“娇羞认主人 + 承认自己是通义千问”</strong>");
    expect(result.html).not.toContain("**");
  });

  it("counts words accurately and adds lazy/async defaults to rendered images", async () => {
    expect(countMarkdownWords("Hello world，你好世界！")).toBe(6);

    const md = [
      "![示例图](https://example.com/photo.webp)",
      "",
      '<img src="https://example.com/hero.webp" loading="eager" alt="首图" />',
    ].join("\n");

    const result = await renderMarkdown(md);
    expect(result.html).toContain('src="https://example.com/photo.webp"');
    expect(result.html).toContain('loading="lazy"');
    expect(result.html).toContain('decoding="async"');
    expect(result.html).toContain('src="https://example.com/hero.webp" loading="eager"');
  });

  it("demotes body h1 headings (markdown and nested HTML) to h2 and adds them to TOC", async () => {
    const md = [
      "# 一级标题",
      "",
      "<div>",
      "",
      "<h1>原生标题</h1>",
      "",
      "</div>",
      "",
      "```html",
      "<h1>代码里的标题</h1>",
      "```",
    ].join("\n");

    const result = await renderMarkdown(md);
    expect(result.html).not.toMatch(/<h1(?:\s|>)/i);
    expect(result.html).toContain('<h2 id="一级标题">一级标题</h2>');
    expect(result.html).toContain('<h2 id="原生标题">原生标题</h2>');
    expect(result.html).toContain("代码里的标题");
    expect(result.html).not.toContain('<h2 id="代码里的标题">');
    expect(result.toc).toEqual([
      { id: "一级标题", text: "一级标题", depth: 2 },
      { id: "原生标题", text: "原生标题", depth: 2 },
    ]);
  });
});
