function extractWordCounts(markdown: string): { cjkCount: number; wordCount: number } {
  const plain = markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .trim();
  const cjkCount = (plain.match(/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/g) ?? []).length;
  const nonCjk = plain.replace(/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/g, " ");
  const wordCount = (nonCjk.match(/[a-zA-Z0-9_]+/g) ?? []).length;
  return { cjkCount, wordCount };
}

export function countMarkdownWords(markdown: string): number {
  const { cjkCount, wordCount } = extractWordCounts(markdown);
  return cjkCount + wordCount;
}

export function calculateReadingTime(markdown: string): number {
  const { cjkCount, wordCount } = extractWordCounts(markdown);
  const minutes = Math.ceil(cjkCount / 350 + wordCount / 220);
  return Math.max(1, minutes);
}

export function stripMarkdownExcerpt(markdown: string, maxLength = 160): string {
  const text = markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/[#>*_~\-|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength).trim()}…`;
}
