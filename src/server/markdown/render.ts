import type { Element, ElementContent, Root } from "hast";
import { toString as hastToString } from "hast-util-to-string";
import rehypeKatex from "rehype-katex";
import rehypeRaw from "rehype-raw";
import rehypeSanitize, { defaultSchema, type Options as SanitizeOptions } from "rehype-sanitize";
import rehypeSlug from "rehype-slug";
import rehypeStringify from "rehype-stringify";
import remarkCjkFriendly from "remark-cjk-friendly";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { createHighlighterCore, type HighlighterCore, type LanguageRegistration } from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";
import themeGithubLight from "shiki/themes/github-light.mjs";
import themeTokyoNight from "shiki/themes/tokyo-night.mjs";
import { unified } from "unified";
import { calculateReadingTime, countMarkdownWords, stripMarkdownExcerpt } from "./text";

export { calculateReadingTime, countMarkdownWords, stripMarkdownExcerpt };

export type TocItem = {
  id: string;
  text: string;
  depth: 2 | 3;
};

export type RenderedMarkdown = {
  html: string;
  toc: TocItem[];
  readingTime: number;
};

const LANG_ALIASES: Record<string, string> = {
  ts: "typescript",
  js: "javascript",
  py: "python",
  sh: "bash",
  shell: "bash",
  zsh: "bash",
  yml: "yaml",
  md: "markdown",
  docker: "dockerfile",
};

const SUPPORTED_LANGS = new Set([
  "typescript",
  "tsx",
  "javascript",
  "jsx",
  "python",
  "bash",
  "json",
  "yaml",
  "sql",
  "html",
  "css",
  "markdown",
  "rust",
  "go",
  "dockerfile",
  "toml",
  "diff",
]);

type ShikiLangModule = {
  default: LanguageRegistration | LanguageRegistration[];
};

const LANG_LOADERS: Record<string, () => Promise<ShikiLangModule>> = {
  typescript: () => import("shiki/langs/typescript.mjs"),
  tsx: () => import("shiki/langs/tsx.mjs"),
  javascript: () => import("shiki/langs/javascript.mjs"),
  jsx: () => import("shiki/langs/jsx.mjs"),
  python: () => import("shiki/langs/python.mjs"),
  bash: () => import("shiki/langs/bash.mjs"),
  json: () => import("shiki/langs/json.mjs"),
  yaml: () => import("shiki/langs/yaml.mjs"),
  sql: () => import("shiki/langs/sql.mjs"),
  html: () => import("shiki/langs/html.mjs"),
  css: () => import("shiki/langs/css.mjs"),
  markdown: () => import("shiki/langs/markdown.mjs"),
  rust: () => import("shiki/langs/rust.mjs"),
  go: () => import("shiki/langs/go.mjs"),
  dockerfile: () => import("shiki/langs/dockerfile.mjs"),
  toml: () => import("shiki/langs/toml.mjs"),
  diff: () => import("shiki/langs/diff.mjs"),
};

let highlighterPromise: Promise<HighlighterCore> | null = null;
const loadedLangPromises = new Map<string, Promise<void>>();

function getHighlighter(): Promise<HighlighterCore> {
  if (!highlighterPromise) {
    highlighterPromise = createHighlighterCore({
      themes: [themeGithubLight, themeTokyoNight],
      langs: [],
      engine: createJavaScriptRegexEngine(),
    });
  }
  return highlighterPromise;
}

async function ensureLanguagesLoaded(highlighter: HighlighterCore, langs: Set<string>): Promise<void> {
  const loaded = new Set(highlighter.getLoadedLanguages());
  const tasks: Promise<void>[] = [];
  for (const lang of langs) {
    if (loaded.has(lang)) continue;
    let task = loadedLangPromises.get(lang);
    if (!task) {
      const loader = LANG_LOADERS[lang];
      if (!loader) continue;
      task = loader()
        .then((mod) => highlighter.loadLanguage(mod.default))
        .catch((err) => {
          loadedLangPromises.delete(lang);
          throw err;
        });
      loadedLangPromises.set(lang, task);
    }
    tasks.push(task);
  }
  if (tasks.length > 0) {
    await Promise.all(tasks);
  }
}

export const markdownSanitizeSchema: SanitizeOptions = {
  ...defaultSchema,
  tagNames: [
    ...(defaultSchema.tagNames ?? []),
    "figure",
    "figcaption",
    "video",
    "audio",
    "source",
    "progress",
    "meter",
    "mark",
    "iframe",
  ],
  attributes: {
    ...defaultSchema.attributes,
    "*": [...(defaultSchema.attributes?.["*"] ?? []), "style", "className", "align"],
    code: [
      ...(defaultSchema.attributes?.code ?? []),
      ["className", /^language-[a-z0-9-]+$/i, "math-inline", "math-display"],
    ],
    img: [
      ...(defaultSchema.attributes?.img ?? []),
      "src",
      "alt",
      "width",
      "height",
      "title",
      "loading",
      "decoding",
    ],
    a: [...(defaultSchema.attributes?.a ?? []), "target", "rel"],
    video: [
      "src",
      "poster",
      "controls",
      "autoplay",
      "loop",
      "muted",
      "playsInline",
      "width",
      "height",
      "preload",
    ],
    audio: ["src", "controls", "autoplay", "loop", "muted", "preload"],
    source: ["src", "type"],
    progress: ["value", "max"],
    meter: ["value", "min", "max", "low", "high", "optimum"],
    iframe: [
      "src",
      "title",
      "width",
      "height",
      "allow",
      "allowFullScreen",
      "frameBorder",
      "loading",
      "referrerPolicy",
    ],
  },
};

function isElement(node: unknown): node is Element {
  return Boolean(node && typeof node === "object" && (node as Element).type === "element");
}

function hasClass(node: Element, targetClass: string): boolean {
  const classNames = node.properties?.className;
  return Array.isArray(classNames) && classNames.map(String).includes(targetClass);
}

function extractHeadingText(node: Element): string {
  let result = "";
  for (const child of node.children) {
    if (child.type === "text") {
      result += child.value;
    } else if (isElement(child)) {
      // 跳过 KaTeX 隐藏的 MathML 辅助节点，避免 TOC 文本重复
      if (hasClass(child, "katex-mathml")) continue;
      result += extractHeadingText(child);
    }
  }
  return result;
}

function normalizeLanguage(rawLang: string | undefined): string {
  if (!rawLang) return "text";
  const lower = rawLang.toLowerCase();
  const mapped = LANG_ALIASES[lower] ?? lower;
  return SUPPORTED_LANGS.has(mapped) ? mapped : "text";
}

function createCopyableCodeBlock(langLabel: string, preElement: Element): Element {
  return {
    type: "element",
    tagName: "div",
    properties: {
      className: ["code-block"],
      "data-code-lang": langLabel,
    },
    children: [
      {
        type: "element",
        tagName: "div",
        properties: { className: ["code-block-header"] },
        children: [
          {
            type: "element",
            tagName: "span",
            properties: { className: ["code-block-lang"] },
            children: [{ type: "text", value: langLabel }],
          },
          {
            type: "element",
            tagName: "button",
            properties: {
              type: "button",
              className: ["code-copy-btn"],
              "aria-label": "复制代码",
            },
            children: [{ type: "text", value: "复制" }],
          },
        ],
      },
      preElement,
    ],
  };
}

function createMermaidBlock(codeText: string): Element {
  return {
    type: "element",
    tagName: "div",
    properties: {
      className: ["mermaid-block"],
      "data-mermaid-block": "true",
    },
    children: [
      {
        type: "element",
        tagName: "div",
        properties: { className: ["mermaid-block-header"] },
        children: [
          {
            type: "element",
            tagName: "span",
            properties: { className: ["code-block-lang"] },
            children: [{ type: "text", value: "mermaid" }],
          },
          {
            type: "element",
            tagName: "div",
            properties: { className: ["mermaid-block-actions"] },
            children: [
              {
                type: "element",
                tagName: "button",
                properties: {
                  type: "button",
                  className: ["mermaid-toggle-btn"],
                  "data-mermaid-toggle": "true",
                  "aria-pressed": "false",
                },
                children: [{ type: "text", value: "源码" }],
              },
              {
                type: "element",
                tagName: "button",
                properties: {
                  type: "button",
                  className: ["code-copy-btn"],
                  "aria-label": "复制代码",
                },
                children: [{ type: "text", value: "复制" }],
              },
            ],
          },
        ],
      },
      {
        type: "element",
        tagName: "div",
        properties: {
          className: ["mermaid-diagram"],
          "data-mermaid-diagram": "true",
        },
        children: [
          {
            type: "element",
            tagName: "p",
            properties: { className: ["mermaid-status"] },
            children: [{ type: "text", value: "正在渲染图表…" }],
          },
        ],
      },
      {
        type: "element",
        tagName: "pre",
        properties: {
          className: ["shiki", "shiki-plain", "mermaid-source"],
          "data-mermaid-source": "true",
          hidden: true,
        },
        children: [
          {
            type: "element",
            tagName: "code",
            properties: {},
            children: [{ type: "text", value: codeText }],
          },
        ],
      },
    ],
  };
}

function collectCodeLanguages(parentChildren: ElementContent[], langs: Set<string>): void {
  for (const node of parentChildren) {
    if (!isElement(node)) continue;
    if (node.tagName === "pre") {
      const codeChild = node.children.find((c): c is Element => isElement(c) && c.tagName === "code");
      if (codeChild) {
        const classNames = Array.isArray(codeChild.properties?.className)
          ? codeChild.properties.className.map(String)
          : [];
        const langClass = classNames.find((c) => c.startsWith("language-"));
        const rawLang = langClass ? langClass.slice("language-".length) : "";
        if (rawLang.toLowerCase() !== "mermaid") {
          const normalized = normalizeLanguage(rawLang);
          if (normalized !== "text") {
            langs.add(normalized);
          }
        }
      }
      continue;
    }
    if (node.children.length > 0) {
      collectCodeLanguages(node.children, langs);
    }
  }
}

type ShikiPaletteEntry = {
  className: string;
  light: string;
  dark: string;
  extra: string;
};

type ShikiPalette = Map<string, ShikiPaletteEntry>;

const SAFE_HEX_COLOR = /^#[0-9a-f]{3,8}$/i;
const SAFE_EXTRA_STYLES: Record<string, RegExp> = {
  "font-style": /^(italic|normal|oblique)$/i,
  "font-weight": /^(bold|normal|[1-9]00)$/i,
  "text-decoration": /^(underline|line-through|none)$/i,
};

function parseShikiStyle(styleText: unknown): { light: string; dark: string; extra: string } {
  if (typeof styleText !== "string" || !styleText) {
    return { light: "", dark: "", extra: "" };
  }
  let light = "";
  let dark = "";
  const extraParts: string[] = [];
  for (const decl of styleText.split(";")) {
    const colonIdx = decl.indexOf(":");
    if (colonIdx === -1) continue;
    const prop = decl.slice(0, colonIdx).trim().toLowerCase();
    const val = decl.slice(colonIdx + 1).trim();
    if (!val) continue;
    if (prop === "--shiki-light" && SAFE_HEX_COLOR.test(val)) {
      light = val.toLowerCase();
    } else if (prop === "--shiki-dark" && SAFE_HEX_COLOR.test(val)) {
      dark = val.toLowerCase();
    } else if (prop in SAFE_EXTRA_STYLES && SAFE_EXTRA_STYLES[prop]?.test(val)) {
      extraParts.push(`${prop}:${val.toLowerCase()}`);
    }
  }
  return { light, dark, extra: extraParts.sort().join(";") };
}

function getSingleSkClass(node: ElementContent): string | null {
  if (!isElement(node) || node.tagName !== "span") return null;
  const cls = node.properties?.className;
  if (!Array.isArray(cls) || cls.length !== 1) return null;
  const first = String(cls[0]);
  return first.startsWith("sk-") ? first : null;
}

function mergeCompactNodes(nodes: ElementContent[]): ElementContent[] {
  const merged: ElementContent[] = [];
  for (const node of nodes) {
    const prev = merged[merged.length - 1];
    if (node.type === "text" && prev?.type === "text") {
      prev.value += node.value;
      continue;
    }
    const sk = getSingleSkClass(node);
    if (sk && prev && getSingleSkClass(prev) === sk && isElement(node) && isElement(prev)) {
      prev.children = mergeCompactNodes([...prev.children, ...node.children]);
      continue;
    }
    merged.push(node);
  }
  return merged;
}

function compactShikiChildren(
  children: ElementContent[],
  defaultLight: string,
  defaultDark: string,
  palette: ShikiPalette,
): ElementContent[] {
  const out: ElementContent[] = [];
  for (const child of children) {
    if (!isElement(child)) {
      out.push(child);
      continue;
    }
    if (child.tagName === "span" && hasClass(child, "line")) {
      out.push(...compactShikiChildren(child.children, defaultLight, defaultDark, palette));
      continue;
    }
    const nested = compactShikiChildren(child.children, defaultLight, defaultDark, palette);
    if (child.tagName === "span") {
      const { light, dark, extra } = parseShikiStyle(child.properties?.style);
      const isDefaultColor = (!light || light === defaultLight) && (!dark || dark === defaultDark) && !extra;
      if (isDefaultColor) {
        out.push(...nested);
        continue;
      }
      const key = `${light}|${dark}|${extra}`;
      let entry = palette.get(key);
      if (!entry) {
        entry = {
          className: `sk-${palette.size}`,
          light,
          dark,
          extra,
        };
        palette.set(key, entry);
      }
      out.push({
        type: "element",
        tagName: "span",
        properties: { className: [entry.className] },
        children: nested,
      });
      continue;
    }
    out.push({ ...child, children: nested });
  }
  return mergeCompactNodes(out);
}

function compactShikiPre(preElement: Element, palette: ShikiPalette): Element {
  const preStyle = parseShikiStyle(preElement.properties?.style);
  const defaultLight = preStyle.light || "#24292e";
  const defaultDark = preStyle.dark || "#a9b1d6";

  const codeChild = preElement.children.find((c): c is Element => isElement(c) && c.tagName === "code");
  const compactedChildren: ElementContent[] = codeChild
    ? [
        {
          type: "element",
          tagName: "code",
          properties: {},
          children: compactShikiChildren(codeChild.children, defaultLight, defaultDark, palette),
        },
      ]
    : compactShikiChildren(preElement.children, defaultLight, defaultDark, palette);

  return {
    type: "element",
    tagName: "pre",
    properties: {
      className: ["shiki"],
      style: `--shiki-light:${defaultLight};--shiki-dark:${defaultDark}`,
    },
    children: compactedChildren,
  };
}

function walkAndTransform(
  parentChildren: ElementContent[],
  toc: TocItem[],
  highlighter: HighlighterCore | null,
  palette: ShikiPalette,
): void {
  for (let i = 0; i < parentChildren.length; i += 1) {
    const node = parentChildren[i];
    if (!isElement(node)) continue;

    if (node.tagName === "h1") {
      node.tagName = "h2";
    }

    if (node.tagName === "h2" || node.tagName === "h3") {
      const id = typeof node.properties?.id === "string" ? node.properties.id : "";
      const text = extractHeadingText(node).trim();
      if (id && text) {
        toc.push({
          id,
          text,
          depth: node.tagName === "h2" ? 2 : 3,
        });
      }
      continue;
    }

    if (node.tagName === "pre") {
      const codeChild = node.children.find((c): c is Element => isElement(c) && c.tagName === "code");
      if (codeChild) {
        const classNames = Array.isArray(codeChild.properties?.className)
          ? codeChild.properties.className.map(String)
          : [];
        const langClass = classNames.find((c) => c.startsWith("language-"));
        const rawLang = langClass ? langClass.slice("language-".length) : "";
        const codeText = hastToString(codeChild).replace(/\n$/, "");

        if (rawLang.toLowerCase() === "mermaid") {
          parentChildren[i] = createMermaidBlock(codeText);
          continue;
        }

        const normalizedLang = normalizeLanguage(rawLang);

        let preElement: Element;
        if (normalizedLang === "text" || !highlighter) {
          preElement = {
            type: "element",
            tagName: "pre",
            properties: { className: ["shiki", "shiki-plain"] },
            children: [
              {
                type: "element",
                tagName: "code",
                properties: {},
                children: [{ type: "text", value: codeText }],
              },
            ],
          };
        } else {
          const shikiRoot = highlighter.codeToHast(codeText, {
            lang: normalizedLang,
            themes: {
              light: "github-light",
              dark: "tokyo-night",
            },
            defaultColor: false,
          });
          const shikiPre = shikiRoot.children.find((c): c is Element => isElement(c) && c.tagName === "pre");
          preElement = shikiPre ? compactShikiPre(shikiPre, palette) : node;
        }

        parentChildren[i] = createCopyableCodeBlock(rawLang || "text", preElement);
        continue;
      }
    }

    if (node.tagName === "img") {
      node.properties ??= {};
      if (!node.properties.loading) {
        node.properties.loading = "lazy";
      }
      if (!node.properties.decoding) {
        node.properties.decoding = "async";
      }
      continue;
    }

    if (node.tagName === "table") {
      if (node.children.length > 0) {
        walkAndTransform(node.children, toc, highlighter, palette);
      }
      parentChildren[i] = {
        type: "element",
        tagName: "div",
        properties: { className: ["table-wrap"] },
        children: [node],
      };
      continue;
    }

    if (node.children.length > 0) {
      walkAndTransform(node.children, toc, highlighter, palette);
    }
  }
}

export async function renderMarkdown(markdown: string): Promise<RenderedMarkdown> {
  const toc: TocItem[] = [];
  const palette: ShikiPalette = new Map();

  const processor = unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkCjkFriendly)
    .use(remarkMath)
    .use(remarkRehype, { allowDangerousHtml: true })
    .use(rehypeRaw)
    .use(rehypeSanitize, markdownSanitizeSchema)
    .use(rehypeSlug)
    .use(rehypeKatex, { strict: false, throwOnError: false })
    .use(() => async (tree: Root) => {
      const children = tree.children as ElementContent[];
      const neededLangs = new Set<string>();
      collectCodeLanguages(children, neededLangs);
      let highlighter: HighlighterCore | null = null;
      if (neededLangs.size > 0) {
        highlighter = await getHighlighter();
        await ensureLanguagesLoaded(highlighter, neededLangs);
      }
      walkAndTransform(children, toc, highlighter, palette);
      if (palette.size > 0) {
        const cssParts: string[] = [];
        for (const entry of palette.values()) {
          const extraCss = entry.extra ? `;${entry.extra}` : "";
          if (entry.light) {
            cssParts.push(
              `html[data-theme="light"] .shiki .${entry.className}{color:${entry.light}${extraCss}}`,
            );
          }
          if (entry.dark) {
            cssParts.push(
              `html[data-theme="dark"] .shiki .${entry.className}{color:${entry.dark}${extraCss}}`,
            );
          }
          if (!entry.light && !entry.dark && entry.extra) {
            cssParts.push(`.shiki .${entry.className}{${entry.extra}}`);
          }
        }
        children.unshift({
          type: "element",
          tagName: "style",
          properties: {},
          children: [{ type: "text", value: cssParts.join("") }],
        });
      }
    })
    .use(rehypeStringify);

  const file = await processor.process(markdown);

  return {
    html: String(file),
    toc,
    readingTime: calculateReadingTime(markdown),
  };
}
