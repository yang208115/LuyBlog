import { env } from "cloudflare:workers";
import { createFileRoute } from "@tanstack/react-router";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { friendLinks, moments, pages, posts, projects } from "@/server/db/schema";

function xmlEscape(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function dateOnly(date: Date): string {
  return date.toISOString().split("T")[0] ?? "";
}

function maxDate(dates: Array<Date | null | undefined>): Date | null {
  let latest: Date | null = null;
  for (const item of dates) {
    if (!item) continue;
    if (!latest || item.getTime() > latest.getTime()) {
      latest = item;
    }
  }
  return latest;
}

type SitemapEntry = {
  loc: string;
  lastmod: string | null;
  changefreq: string;
  priority: string;
};

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const db = getDb();
        const baseUrl = (env.APP_BASE_URL || new URL(request.url).origin).replace(/\/+$/, "");

        const [postRows, pageRows, latestMoment, latestProject, latestFriend] = await Promise.all([
          db
            .select({
              slug: posts.slug,
              category: posts.category,
              updatedAt: posts.updatedAt,
              publishedAt: posts.publishedAt,
              createdAt: posts.createdAt,
            })
            .from(posts)
            .where(eq(posts.status, "published"))
            .orderBy(desc(posts.publishedAt), desc(posts.createdAt))
            .limit(1000),
          db
            .select({
              slug: pages.slug,
              updatedAt: pages.updatedAt,
              createdAt: pages.createdAt,
            })
            .from(pages)
            .where(eq(pages.status, "published"))
            .orderBy(desc(pages.updatedAt))
            .limit(300),
          db
            .select({
              updatedAt: moments.updatedAt,
              publishedAt: moments.publishedAt,
              createdAt: moments.createdAt,
            })
            .from(moments)
            .where(eq(moments.status, "published"))
            .orderBy(desc(moments.updatedAt), desc(moments.publishedAt), desc(moments.createdAt))
            .limit(1)
            .get(),
          db
            .select({
              updatedAt: projects.updatedAt,
              createdAt: projects.createdAt,
            })
            .from(projects)
            .where(eq(projects.status, "published"))
            .orderBy(desc(projects.updatedAt), desc(projects.createdAt))
            .limit(1)
            .get(),
          db
            .select({
              updatedAt: friendLinks.updatedAt,
              createdAt: friendLinks.createdAt,
            })
            .from(friendLinks)
            .where(eq(friendLinks.status, "published"))
            .orderBy(desc(friendLinks.updatedAt), desc(friendLinks.createdAt))
            .limit(1)
            .get(),
        ]);

        const latestPostDate = maxDate(
          postRows.map((p) => maxDate([p.updatedAt, p.publishedAt, p.createdAt])),
        );
        const latestMomentDate = latestMoment
          ? maxDate([latestMoment.updatedAt, latestMoment.publishedAt, latestMoment.createdAt])
          : null;
        const latestProjectDate = latestProject
          ? maxDate([latestProject.updatedAt, latestProject.createdAt])
          : null;
        const latestFriendDate = latestFriend
          ? maxDate([latestFriend.updatedAt, latestFriend.createdAt])
          : null;
        const aboutRow = pageRows.find((pg) => pg.slug === "about");
        const aboutDate = aboutRow ? maxDate([aboutRow.updatedAt, aboutRow.createdAt]) : null;
        const homeDate = maxDate([latestPostDate, latestMomentDate, latestProjectDate]);

        const entries: SitemapEntry[] = [
          {
            loc: `${baseUrl}/`,
            lastmod: homeDate ? dateOnly(homeDate) : null,
            changefreq: "daily",
            priority: "1.0",
          },
          {
            loc: `${baseUrl}/blog`,
            lastmod: latestPostDate ? dateOnly(latestPostDate) : null,
            changefreq: "daily",
            priority: "0.9",
          },
          {
            loc: `${baseUrl}/moments`,
            lastmod: latestMomentDate ? dateOnly(latestMomentDate) : null,
            changefreq: "daily",
            priority: "0.7",
          },
          {
            loc: `${baseUrl}/projects`,
            lastmod: latestProjectDate ? dateOnly(latestProjectDate) : null,
            changefreq: "weekly",
            priority: "0.7",
          },
          {
            loc: `${baseUrl}/friends`,
            lastmod: latestFriendDate ? dateOnly(latestFriendDate) : null,
            changefreq: "weekly",
            priority: "0.6",
          },
          {
            loc: `${baseUrl}/about`,
            lastmod: aboutDate ? dateOnly(aboutDate) : null,
            changefreq: "monthly",
            priority: "0.6",
          },
        ];

        const seen = new Set(entries.map((e) => e.loc));
        const categoryDates = new Map<string, Date>();

        for (const p of postRows) {
          const postDate = maxDate([p.updatedAt, p.publishedAt, p.createdAt]);
          const cat = p.category?.trim();
          if (cat && postDate) {
            const prev = categoryDates.get(cat);
            if (!prev || postDate.getTime() > prev.getTime()) {
              categoryDates.set(cat, postDate);
            }
          }

          const loc = `${baseUrl}/blog/${p.slug}`;
          if (seen.has(loc)) continue;
          seen.add(loc);
          entries.push({
            loc,
            lastmod: postDate ? dateOnly(postDate) : null,
            changefreq: "monthly",
            priority: "0.8",
          });
        }

        for (const [cat, latestCatDate] of [...categoryDates.entries()].sort((a, b) =>
          a[0].localeCompare(b[0], "zh-CN"),
        )) {
          const loc = `${baseUrl}/blog?category=${encodeURIComponent(cat)}`;
          if (seen.has(loc)) continue;
          seen.add(loc);
          entries.push({
            loc,
            lastmod: dateOnly(latestCatDate),
            changefreq: "weekly",
            priority: "0.7",
          });
        }

        for (const pg of pageRows) {
          if (pg.slug === "about") continue;
          const loc = `${baseUrl}/${pg.slug}`;
          if (seen.has(loc)) continue;
          seen.add(loc);
          const pageDate = maxDate([pg.updatedAt, pg.createdAt]);
          entries.push({
            loc,
            lastmod: pageDate ? dateOnly(pageDate) : null,
            changefreq: "monthly",
            priority: "0.6",
          });
        }

        const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries
  .map((item) => {
    const lastmodLine = item.lastmod ? `\n    <lastmod>${item.lastmod}</lastmod>` : "";
    return `  <url>
    <loc>${xmlEscape(item.loc)}</loc>${lastmodLine}
    <changefreq>${item.changefreq}</changefreq>
    <priority>${item.priority}</priority>
  </url>`;
  })
  .join("\n")}
</urlset>`;

        return new Response(xml, {
          status: 200,
          headers: {
            "Content-Type": "application/xml; charset=utf-8",
            "Cache-Control": "public, max-age=3600",
          },
        });
      },
    },
  },
});
