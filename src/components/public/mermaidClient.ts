import type { ThemeMode } from "@/components/ui/ThemeContext";

type MermaidModule = typeof import("mermaid");
type MermaidApi = MermaidModule["default"];

let mermaidPromise: Promise<MermaidApi> | null = null;
let initializedTheme: ThemeMode | null = null;
let renderCounter = 0;
let renderQueue: Promise<void> = Promise.resolve();

function loadMermaid(): Promise<MermaidApi> {
  if (!mermaidPromise) {
    mermaidPromise = import("mermaid").then((mod) => mod.default);
  }
  return mermaidPromise;
}

function getMermaidThemeVariables(theme: ThemeMode) {
  const fontFamily = '"Inter", "PingFang SC", "Hiragino Sans GB", "Noto Sans SC", -apple-system, sans-serif';

  if (theme === "dark") {
    return {
      darkMode: true,
      background: "#191c26",
      mainBkg: "#191c26",
      primaryColor: "#22293d",
      primaryTextColor: "#ece8df",
      primaryBorderColor: "#8ca8e8",
      secondaryColor: "#2d212b",
      secondaryTextColor: "#ece8df",
      secondaryBorderColor: "#e588a6",
      tertiaryColor: "#222634",
      tertiaryTextColor: "#ece8df",
      tertiaryBorderColor: "#e29a6a",
      lineColor: "#9a9ea8",
      textColor: "#ece8df",
      clusterBkg: "#151822",
      clusterBorder: "#32384c",
      edgeLabelBackground: "#191c26",
      fontFamily,
    };
  }

  return {
    darkMode: false,
    background: "#fcfbf8",
    mainBkg: "#fcfbf8",
    primaryColor: "#eef2f9",
    primaryTextColor: "#1a1c22",
    primaryBorderColor: "#2d4a86",
    secondaryColor: "#f6f0f2",
    secondaryTextColor: "#1a1c22",
    secondaryBorderColor: "#c45c7d",
    tertiaryColor: "#f1eee7",
    tertiaryTextColor: "#1a1c22",
    tertiaryBorderColor: "#c97b4b",
    lineColor: "#525866",
    textColor: "#1a1c22",
    clusterBkg: "#f6f4ef",
    clusterBorder: "#cbd2de",
    edgeLabelBackground: "#fcfbf8",
    fontFamily,
  };
}

function cleanupOrphanMermaidNode(renderId: string): void {
  if (typeof document === "undefined") return;
  document.getElementById(renderId)?.remove();
  document.getElementById(`d${renderId}`)?.remove();
}

export function renderMermaidDiagram(
  source: string,
  theme: ThemeMode,
): Promise<{ svg: string; bindFunctions?: (element: Element) => void }> {
  if (import.meta.env.SSR || typeof window === "undefined") {
    return Promise.reject(new Error("Mermaid diagrams can only be rendered in the browser."));
  }

  const task = renderQueue.then(async () => {
    const mermaid = await loadMermaid();

    if (initializedTheme !== theme) {
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: "strict",
        suppressErrorRendering: true,
        theme: "base",
        themeVariables: getMermaidThemeVariables(theme),
        flowchart: { useMaxWidth: false, htmlLabels: true },
        sequence: { useMaxWidth: false },
      });
      initializedTheme = theme;
    }

    const renderId = `luy-mermaid-${++renderCounter}`;
    try {
      const result = await mermaid.render(renderId, source);
      return {
        svg: result.svg,
        bindFunctions: result.bindFunctions,
      };
    } catch (error) {
      cleanupOrphanMermaidNode(renderId);
      throw error;
    }
  });

  renderQueue = task.then(
    () => undefined,
    () => undefined,
  );

  return task;
}
