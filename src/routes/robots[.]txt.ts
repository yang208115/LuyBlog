import { env } from "cloudflare:workers";
import { createFileRoute } from "@tanstack/react-router";
import { ANTHROPIC_BOT_USER_AGENTS } from "@/server/security/anthropicBlock";

export const Route = createFileRoute("/robots.txt")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const baseUrl = (env.APP_BASE_URL || new URL(request.url).origin).replace(/\/+$/, "");
        const anthropicDisallowLines = ANTHROPIC_BOT_USER_AGENTS.flatMap((ua) => [
          `User-agent: ${ua}`,
          "Disallow: /",
          "",
        ]);
        const body = [
          "User-agent: Google-Extended",
          "Allow: /",
          "",
          ...anthropicDisallowLines,
          "User-agent: *",
          "Allow: /",
          "Allow: /api/media/",
          "Disallow: /admin",
          "Disallow: /api/",
          "Disallow: /auth/",
          "Disallow: /search",
          "",
          `Sitemap: ${baseUrl}/sitemap.xml`,
          "",
        ].join("\n");

        return new Response(body, {
          status: 200,
          headers: {
            "Content-Type": "text/plain; charset=utf-8",
            "Cache-Control": "public, max-age=3600",
          },
        });
      },
    },
  },
});
