import { createFileRoute } from "@tanstack/react-router";
import { getRouterInstance } from "@tanstack/react-start";
import {
  sitemapPathForLocation,
  sitemapStaticPaths,
  sitemapXML,
  isSitemapRouteIncluded,
  type SitemapEntry,
} from "@/lib/sitemap";
import {
  isPubliclyDiscoverableClip,
  isPubliclyDiscoverablePing,
  isPubliclyDiscoverableProfile,
} from "@/lib/discoverability";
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
        let degraded = false;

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
              if (error) {
                degraded = true;
                console.error("[sitemap] pings query degraded:", error.code ?? error.message);
                break;
              }
              if (!data || data.length === 0) break;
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
            degraded = true;
            console.error("[sitemap] pings query threw an unexpected error");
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
              if (error) {
                degraded = true;
                console.error("[sitemap] profiles query degraded:", error.code ?? error.message);
                break;
              }
              if (!data || data.length === 0) break;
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
            degraded = true;
            console.error("[sitemap] profiles query threw an unexpected error");
          }
        }

        // Public Clips (visibility = 'public' only).
        try {
          const { data, error } = await supabase
            .from("clips")
            .select("id,title,created_at,visibility,deleted_at")
            .eq("visibility", "public")
            .is("deleted_at", null)
            .order("created_at", { ascending: false })
            .limit(pageSize);
          if (error) {
            degraded = true;
            console.error("[sitemap] clips query degraded:", error.code ?? error.message);
          } else if (data) {
            for (const row of data) {
              if (
                isPubliclyDiscoverableClip({
                  id: row.id,
                  title: row.title ?? "",
                  uploadDate: row.created_at ?? "",
                  visibility: row.visibility === "public" ? "public" : "restricted",
                  deletedAt: row.deleted_at,
                })
              ) {
                entries.push({ path: `/clips`, lastmod: row.created_at ?? undefined });
                break; // Single canonical /clips index entry until dedicated /clips/:id route exists
              }
            }
          }
        } catch {
          degraded = true;
          console.error("[sitemap] clips query threw an unexpected error");
        }

        return new Response(sitemapXML(SITE_ORIGIN, entries), {
          status: 200,
          headers: {
            "Content-Type": "application/xml; charset=utf-8",
            "Cache-Control": degraded ? "no-store" : "public, max-age=3600",
            "X-Ping-Sitemap-Status": degraded ? "degraded" : "complete",
          },
        });
      },
    },
  },
});
