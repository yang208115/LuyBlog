export const ANTHROPIC_BOT_USER_AGENTS = [
  "ClaudeBot",
  "Claude-Web",
  "Claude-User",
  "Claude-SearchBot",
  "anthropic-ai",
] as const;

const ANTHROPIC_UA_PATTERN = /(?:claudebot|claude-web|claude-user|claude-searchbot|anthropic-ai)/i;

export function isAnthropicCrawler(userAgent: string | null | undefined): boolean {
  return Boolean(userAgent && ANTHROPIC_UA_PATTERN.test(userAgent));
}

export function blockAnthropicCrawlerResponse(request: Request): Response | null {
  const { pathname } = new URL(request.url);
  if (pathname === "/robots.txt") {
    return null;
  }
  if (!isAnthropicCrawler(request.headers.get("user-agent"))) {
    return null;
  }
  return new Response(
    "Access denied: Anthropic / Claude crawlers and automated agents are excluded under MITNC-1.0.",
    {
      status: 403,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Robots-Tag": "noindex, nofollow, noai, noimageai",
      },
    },
  );
}
