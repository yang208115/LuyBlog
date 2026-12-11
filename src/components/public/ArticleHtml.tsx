import { useEffect, useRef } from "react";
import { type ThemeMode, useTheme } from "@/components/ui/ThemeContext";
import { renderMermaidDiagram } from "./mermaidClient";

const clientDomHtmlCache = new Map<string, string>();

function resolveHtml(html: string | null, domId?: string): string {
  if (html !== null) {
    if (!import.meta.env.SSR && domId) {
      clientDomHtmlCache.set(domId, html);
    }
    return html;
  }
  if (!import.meta.env.SSR && domId) {
    const cached = clientDomHtmlCache.get(domId);
    if (cached !== undefined) return cached;
    const el = document.getElementById(domId);
    if (el) {
      const inner = el.innerHTML;
      clientDomHtmlCache.set(domId, inner);
      return inner;
    }
  }
  return "";
}

export function ArticleHtml({
  html,
  domId,
  className = "",
}: {
  html: string | null;
  domId?: string;
  className?: string;
}) {
  const effectiveHtml = resolveHtml(html, domId);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { theme } = useTheme();

  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;

    const handleClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;

      const toggleBtn = target?.closest<HTMLButtonElement>("[data-mermaid-toggle]");
      if (toggleBtn) {
        const block = toggleBtn.closest<HTMLElement>("[data-mermaid-block]");
        const diagramEl = block?.querySelector<HTMLElement>("[data-mermaid-diagram]");
        const sourceEl = block?.querySelector<HTMLElement>("[data-mermaid-source]");
        if (!block || !diagramEl || !sourceEl) return;

        const showSource = toggleBtn.getAttribute("aria-pressed") !== "true";
        toggleBtn.setAttribute("aria-pressed", String(showSource));
        toggleBtn.textContent = showSource ? "图表" : "源码";
        diagramEl.hidden = showSource;
        sourceEl.hidden = !showSource;
        return;
      }

      const btn = target?.closest<HTMLButtonElement>(".code-copy-btn");
      if (!btn) return;
      const block = btn.closest(".code-block, .mermaid-block");
      const code = block?.querySelector("pre code")?.textContent ?? "";
      if (!code) return;

      void navigator.clipboard.writeText(code).then(() => {
        const original = btn.textContent || "复制";
        btn.textContent = "已复制";
        window.setTimeout(() => {
          btn.textContent = original;
        }, 1600);
      });
    };

    root.addEventListener("click", handleClick);
    return () => root.removeEventListener("click", handleClick);
  }, []);

  useEffect(() => {
    if (import.meta.env.SSR || !effectiveHtml) return;
    const root = containerRef.current;
    if (!root) return;

    const blocks = Array.from(root.querySelectorAll<HTMLElement>("[data-mermaid-block]"));
    if (blocks.length === 0) return;

    const effectiveTheme: ThemeMode = document.documentElement.dataset.theme === "dark" ? "dark" : theme;
    let cancelled = false;

    void (async () => {
      for (const block of blocks) {
        if (cancelled) break;
        if (block.dataset.mermaidRendered === "true" && block.dataset.mermaidTheme === effectiveTheme) {
          continue;
        }

        const source =
          block.querySelector<HTMLElement>("[data-mermaid-source] code")?.textContent?.trim() ?? "";
        if (!source) continue;

        const diagramEl = block.querySelector<HTMLElement>("[data-mermaid-diagram]");
        const sourceEl = block.querySelector<HTMLElement>("[data-mermaid-source]");
        const toggleBtn = block.querySelector<HTMLButtonElement>("[data-mermaid-toggle]");
        if (!diagramEl) continue;

        try {
          const { svg, bindFunctions } = await renderMermaidDiagram(source, effectiveTheme);
          if (cancelled) return;

          diagramEl.innerHTML = svg;
          bindFunctions?.(diagramEl);

          block.dataset.mermaidRendered = "true";
          block.dataset.mermaidTheme = effectiveTheme;
          delete block.dataset.mermaidError;

          const showingSource = toggleBtn?.getAttribute("aria-pressed") === "true";
          diagramEl.hidden = showingSource;
          if (sourceEl) {
            sourceEl.hidden = !showingSource;
          }
        } catch (err) {
          if (cancelled) return;
          const message = err instanceof Error ? err.message : "语法解析错误";
          const errEl = document.createElement("p");
          errEl.className = "mermaid-error";
          errEl.textContent = `Mermaid 图表渲染失败：${message}`;
          diagramEl.replaceChildren(errEl);
          diagramEl.hidden = false;
          if (sourceEl) {
            sourceEl.hidden = false;
          }
          block.dataset.mermaidError = "true";
          delete block.dataset.mermaidRendered;
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [effectiveHtml, theme]);

  return (
    <div
      ref={containerRef}
      id={domId}
      className={`prose-article ${className}`}
      // biome-ignore lint/security/noDangerouslySetInnerHtml: HTML is sanitized server-side via rehype-sanitize
      dangerouslySetInnerHTML={{ __html: effectiveHtml }}
    />
  );
}
