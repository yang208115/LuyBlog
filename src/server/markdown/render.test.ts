import { describe, expect, it } from "vitest";
import { calculateReadingTime, renderMarkdown } from "./render";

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
});
