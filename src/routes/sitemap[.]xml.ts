import { createFileRoute } from "@tanstack/react-router";
import { getRouterInstance } from "@tanstack/react-start";
import {
  sitemapPathForLocation,
  sitemapStaticPaths,
  sitemapXML,
  isSitemapRouteIncluded,
  type SitemapEntry,
} from "@/lib/sitemap";
import { isPubliclyDiscoverablePing, isPubliclyDiscoverableProfile } from "@/lib/discoverability";
import { SITE_ORIGIN } from "@/lib/site";

export const Route = createFileRoute("/sitemap.xml")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      GET: async () => {
        const router = await getRouterInstance();
        const entries: SitemapEntry[] = [
          { path: "/" },
          { path: "/ping" },
          { path: "/founder" },
          ...sitemapStaticPaths(router).map((path) => ({ path })),
        ];

        const { createPublicSupabaseClient } = await import("@/lib/supabase-public-config");
        const supabase = createPublicSupabaseClient();
        const pageSize = 500;
        const maxPages = 10;

        // Public Pings: server-enforced visibility filter (hidden/private/draft excluded).
        if (isSitemapRouteIncluded(router.routesById["/p/$id"])) {
          try {
            for (let page = 0; page < maxPages; page++) {
              const offset = page * pageSize;
              const { data, error } = await supabase
                .from("pings")
                .select("id,updated_at,created_at,hidden_at")
                .is("hidden_at", null)
                .order("id")
                .range(offset, offset + pageSize - 1);
              if (error || !data || data.length === 0) break;
              for (const row of data) {
                if (
                  !isPubliclyDiscoverablePing({
                    id: row.id,
                    content: "",
                    createdAt: row.created_at ?? row.updated_at ?? "",
                    hiddenAt: row.hidden_at,
                  })
                ) {
                  continue;
                }
                const location = router.buildLocation({
                  to: "/p/$id",
                  params: { id: row.id },
                  search: () => ({}),
                  hash: "",
                });
                const path = sitemapPathForLocation(router, location, "/p/$id");
                if (path) entries.push({ path, lastmod: row.updated_at ?? undefined });
              }
              if (data.length < pageSize) break;
            }
          } catch {
            // Degrade gracefully to static entries if public DB read is unavailable
          }
        }

        // Public member profiles.
        if (isSitemapRouteIncluded(router.routesById["/@{$username}"])) {
          try {
            for (let page = 0; page < maxPages; page++) {
              const offset = page * pageSize;
              const { data, error } = await supabase
                .from("profiles")
                .select("id,username")
                .order("id")
                .range(offset, offset + pageSize - 1);
              if (error || !data || data.length === 0) break;
              for (const row of data) {
                if (!row.username || !isPubliclyDiscoverableProfile({ username: row.username })) {
                  continue;
                }
                const location = router.buildLocation({
                  to: "/@{$username}",
                  params: { username: row.username },
                  search: () => ({}),
                  hash: "",
                });
                const path = sitemapPathForLocation(router, location, "/@{$username}");
                if (path) entries.push({ path });
              }
              if (data.length < pageSize) break;
            }
          } catch {
            // Degrade gracefully to static entries if public DB read is unavailable
          }
        }

        return new Response(sitemapXML(SITE_ORIGIN, entries), {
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
