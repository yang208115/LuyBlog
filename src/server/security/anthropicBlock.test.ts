import { describe, expect, it } from "vitest";
import {
  ANTHROPIC_BOT_USER_AGENTS,
  blockAnthropicCrawlerResponse,
  isAnthropicCrawler,
} from "./anthropicBlock";

describe("anthropicBlock", () => {
  it("matches all configured Anthropic crawler user agents case-insensitively", () => {
    for (const bot of ANTHROPIC_BOT_USER_AGENTS) {
      expect(isAnthropicCrawler(`${bot}/1.0`)).toBe(true);
      expect(isAnthropicCrawler(bot.toLowerCase())).toBe(true);
      expect(isAnthropicCrawler(bot.toUpperCase())).toBe(true);
    }
    expect(
      isAnthropicCrawler(
        "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ClaudeBot/1.0; +claudebot@anthropic.com",
      ),
    ).toBe(true);
  });

  it("does not match browsers, search bots, or empty user agents", () => {
    const allowed = [
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
      "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
      "Google-Extended",
      "Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)",
      "",
      null,
      undefined,
    ];
    for (const ua of allowed) {
      expect(isAnthropicCrawler(ua)).toBe(false);
    }
  });

  it("blocks Anthropic crawlers with 403 and X-Robots-Tag except on /robots.txt", async () => {
    for (const url of ["https://blog.lyuy.top/", "https://blog.lyuy.top/blog/test"]) {
      const res = blockAnthropicCrawlerResponse(
        new Request(url, { headers: { "user-agent": "ClaudeBot/1.0" } }),
      );
      expect(res).not.toBeNull();
      expect(res?.status).toBe(403);
      expect(res?.headers.get("X-Robots-Tag")).toBe("noindex, nofollow, noai, noimageai");
      expect(await res?.text()).toContain("MITNC-1.0");
    }

    const robotsRes = blockAnthropicCrawlerResponse(
      new Request("https://blog.lyuy.top/robots.txt", { headers: { "user-agent": "ClaudeBot/1.0" } }),
    );
    expect(robotsRes).toBeNull();

    const browserRes = blockAnthropicCrawlerResponse(
      new Request("https://blog.lyuy.top/", { headers: { "user-agent": "Mozilla/5.0" } }),
    );
    expect(browserRes).toBeNull();
  });
});
