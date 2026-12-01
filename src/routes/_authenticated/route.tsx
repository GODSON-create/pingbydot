import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { authDestination } from "@/lib/auth-return";

export const Route = createFileRoute("/_authenticated")({
  staticData: { sitemap: "exclude-subtree" },
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
    let activeUser = sessionData.session?.user ?? null;
    let expired = Boolean(sessionErr);

    if (
      activeUser &&
      sessionData.session?.expires_at &&
      sessionData.session.expires_at * 1000 <= Date.now()
    ) {
      let refreshed = false;
      if (
        sessionData.session.refresh_token &&
        typeof supabase.auth.refreshSession === "function"
      ) {
        const { data: refreshData, error: refreshErr } = await supabase.auth.refreshSession();
        if (!refreshErr && refreshData?.session?.user) {
          activeUser = refreshData.session.user;
          refreshed = true;
        }
      }

      if (!refreshed) {
        const { data: userData, error: userErr } = await supabase.auth.getUser();
        if (userErr || !userData.user) {
          expired = true;
          activeUser = null;
          await supabase.auth.signOut({ scope: "local" }).catch(() => {});
        } else {
          activeUser = userData.user;
        }
      }
    } else if (!activeUser && !sessionErr) {
      const { data: userData } = await supabase.auth.getUser();
      activeUser = userData.user ?? null;
    }

    if (!activeUser) {
      const rawIntended = `${location.pathname}${location.searchStr || ""}`;
      const intended =
        rawIntended && rawIntended !== "/" ? authDestination(rawIntended) : "/";
      throw redirect({
        to: "/login",
        search: {
          next: intended,
          ...(expired ? { reason: "expired" as const } : {}),
        },
      });
    }
  },
  component: () => <Outlet />,
});
