import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useLocation,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { sanitizeErrorMessage } from "../lib/error-diagnostics";
import { applyDocumentLocale, useLocale } from "@/lib/i18n";
import { initializeNativeApp, setPushRuntimeContext, syncPushTokenWithUser } from "@/lib/native";
import { captureInboundReferral, recordShareEvent } from "@/lib/sharing/universal";
import { claimPendingAffiliateAttribution } from "@/lib/affiliates";
import { useNavigate } from "@tanstack/react-router";
import { AuthProvider, useAuth } from "@/lib/auth";
import { shouldHideSiteFooter } from "@/lib/entitlements";
import { shouldHideAppChromeForFirstImpression } from "@/lib/first-impression";
import { hasSeenWelcome } from "@/lib/pathways";
import { useFocusedWorkspace } from "@/lib/draft-store";
import { NavOverlayProvider, useNavOverlay } from "@/lib/nav-overlay";
import { ThemeProvider } from "@/lib/theme";
import { CHRISTMAS_THEME_ENABLED } from "@/lib/christmas-theme";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { DesktopSidebar } from "@/components/layout/DesktopSidebar";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { BottomNav, isClipsPath, shouldHideBottomNav } from "@/components/layout/BottomNav";
import { FloatingPingChat } from "@/components/chat/FloatingPingChat";
import { MobileHubsSignalsDrawer } from "@/components/layout/MobileHubsSignalsDrawer";
import { CreateStackModal } from "@/components/layout/CreateStackModal";
import { MoreMenuSheet } from "@/components/layout/MoreMenuSheet";
import { BootSplashScreen } from "@/components/layout/BootSplashScreen";
import { GestureLayer } from "@/components/layout/GestureLayer";
import { OfflineQueueBanner } from "@/components/layout/OfflineQueueBanner";
import { PwaInstallAndUpdateBanner } from "@/components/pwa/PwaInstallAndUpdateBanner";
import { ChristmasSnowfall } from "@/components/theme/ChristmasSnowfall";
import { PingMark } from "@/components/BrandLogo";
import { Toaster } from "@/components/ui/sonner";
import { useKeyboardShortcuts } from "@/hooks/use-keyboard-shortcuts";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Keyboard } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SITE_NAME, appPath, buildInternalNavigateOptions, siteJsonLd, siteUrl } from "@/lib/site";

function NotFoundComponent() {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center px-5 text-center">
      <PingMark variant="silver" size="xl" alt="PING Silver Mark" />
      <h1 className="mt-5 font-display text-4xl font-extrabold">This Ping went quiet.</h1>
      <p className="mt-3 text-muted-foreground">
        The page you're looking for doesn't exist, or the Ping was deleted.
      </p>
      <div className="mt-8 flex gap-3">
        <Button asChild variant="hero">
          <Link to="/explore">Explore Pings</Link>
        </Button>
        <Button asChild variant="outline">
          <Link to="/">Go home</Link>
        </Button>
      </div>
    </div>
  );
}

export function ErrorComponent({ error, reset }: ErrorComponentProps) {
  const sanitizedDetail = sanitizeErrorMessage(error);
  console.error("[RouteError]", sanitizedDetail);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, {
      boundary: "tanstack_root_error_component",
      pathname: typeof window !== "undefined" ? window.location.pathname : undefined,
    });
  }, [error]);
  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4">
      <div className="max-w-md text-center">
        <h1 className="font-display text-2xl font-bold">This page didn't load</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. Try again or head back home.
        </p>
        {import.meta.env.DEV && sanitizedDetail && (
          <p
            data-testid="dev-error-detail"
            className="mt-3 rounded-xl border border-destructive/20 bg-secondary/70 px-3 py-2 font-mono text-xs text-destructive break-words text-left"
          >
            {sanitizedDetail}
          </p>
        )}
        <div className="mt-6 flex justify-center gap-2">
          <Button
            onClick={() => {
              router.invalidate();
              reset();
            }}
          >
            Try again
          </Button>
          <Button asChild variant="outline">
            <a href={appPath("/")}>Go home</a>
          </Button>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      {
        name: "viewport",
        content:
          "width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content",
      },
      { title: "Ping — Build in public. Share your story." },
      {
        name: "description",
        content:
          "Social, communication, discovery, and economic network for everyone. Share Pings and Moments, and communicate across Chats, Hubs, and institutional Signals in Inbox.",
      },
      { property: "og:title", content: "Ping — Build in public. Share your story." },
      {
        property: "og:description",
        content: "Share progress, ideas and milestones as Pings with public links.",
      },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: SITE_NAME },
      { property: "og:image", content: siteUrl("/brand/ping-logo.svg") },
      { name: "twitter:image", content: siteUrl("/brand/ping-logo.svg") },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "theme-color", content: "#173C32" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
      { name: "apple-mobile-web-app-title", content: "Ping" },
    ],
    links: [
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500..800&family=Hanken+Grotesk:wght@400;500;600;700&display=swap",
      },
      { rel: "stylesheet", href: appCss },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "icon", href: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { rel: "icon", href: "/brand/ping-mark-lime.png", type: "image/png" },
      { rel: "icon", href: "/brand/ping-icon.svg", type: "image/svg+xml" },
      { rel: "apple-touch-icon", href: "/icons/apple-touch-icon-180.png", sizes: "180x180" },
    ],
    scripts: [{ type: "application/ld+json", children: JSON.stringify(siteJsonLd()) }],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var ce=${CHRISTMAS_THEME_ENABLED ? "true" : "false"};var t=localStorage.getItem('ping-theme');var a=null;try{var raw=localStorage.getItem('ping-appearance-v2');if(raw)a=JSON.parse(raw);}catch(e){}if(!t&&a&&a.theme)t=a.theme;var m=document.querySelector('meta[name="theme-color"]');if(ce&&t==='christmas'){document.documentElement.classList.remove('dark');document.documentElement.classList.add('christmas');document.documentElement.style.colorScheme='light';document.documentElement.dataset.themePreset='christmas';document.documentElement.dataset.snowfall=a&&a.snowfall===false?'false':'true';if(m)m.setAttribute('content','#6B0E1A');return;}if(!ce&&t==='christmas'){t='system';}var d=t==='dark'||(!t||t==='system')&&window.matchMedia('(prefers-color-scheme: dark)').matches;if(d){document.documentElement.classList.remove('christmas');document.documentElement.classList.add('dark');document.documentElement.style.colorScheme='dark';if(m)m.setAttribute('content','#090b0a');}}catch(e){}})();`,
          }}
        />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootShellContent() {
  const { pathname, searchStr } = useLocation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { user } = useAuth();
  const { locale } = useLocale();
  const { helpOpen, setHelpOpen } = useKeyboardShortcuts();
  const { activeOverlay, isOpen, onOpenChangeFor, closeOverlays } = useNavOverlay();

  useEffect(() => {
    applyDocumentLocale(locale);
  }, [locale]);

  // Recover OAuth / PKCE / email-confirmation / recovery callbacks (`?code=`, `?token_hash=`,
  // `?error_description=`, `#access_token=`, `#error_description=`) if Supabase Auth ever
  // falls back to `/app` instead of `/app/login` or `/app/reset-password`.
  useEffect(() => {
    if (typeof window === "undefined" || pathname === "/login" || pathname === "/reset-password") {
      return;
    }
    const queryParams = new URLSearchParams(window.location.search.replace(/^\?/, ""));
    const hash = window.location.hash || "";
    const hashParams =
      hash && hash !== "#" ? new URLSearchParams(hash.slice(1)) : new URLSearchParams();

    const hasPkceOrOtp = Boolean(queryParams.get("code")?.trim() || queryParams.get("token_hash")?.trim());
    const hasQueryOAuthError = Boolean(
      queryParams.get("error_description")?.trim() ||
        (queryParams.get("error")?.trim() &&
          (queryParams.has("error_code") || queryParams.has("state"))),
    );
    const hasImplicitTokens = hashParams.has("access_token") && hashParams.has("refresh_token");
    const hasOAuthHashError = hashParams.has("error_description") && hashParams.has("error");

    if (hasPkceOrOtp || hasQueryOAuthError || hasImplicitTokens || hasOAuthHashError) {
      const type = (queryParams.get("type") || hashParams.get("type") || "").toLowerCase();
      const targetRoute = type === "recovery" ? "/reset-password" : "/login";
      navigate(
        buildInternalNavigateOptions(`${targetRoute}${window.location.search || ""}${hash}`, {
          replace: true,
        }) as any,
      );
    }
  }, [pathname, searchStr, navigate]);

  useEffect(() => {
    const refCode = captureInboundReferral(searchStr, pathname);
    if (refCode) {
      const targetType = pathname.startsWith("/p/")
        ? "ping"
        : pathname.startsWith("/hubs/")
          ? "hub"
          : pathname.startsWith("/signals")
            ? "signal"
            : pathname.startsWith("/@")
              ? "profile"
              : "ping";
      void recordShareEvent({
        targetType,
        targetId: pathname,
        eventKind: "link_clicked",
        shareCode: refCode,
      }).catch(() => {});
    }
  }, [pathname, searchStr]);

  useEffect(() => {
    setPushRuntimeContext({}, user?.id ?? null);
    if (user?.id) {
      void syncPushTokenWithUser(user.id);
      void claimPendingAffiliateAttribution(user.id);
    }
  }, [user?.id]);

  useEffect(() => {
    const refreshAfterPush = () => {
      void qc.invalidateQueries({ queryKey: ["header-notifications"] });
      void qc.invalidateQueries({ queryKey: ["conversations"] });
    };
    void initializeNativeApp(
      (path) => navigate(buildInternalNavigateOptions(path) as any),
      () => {
        if (helpOpen) {
          setHelpOpen(false);
          return true;
        }
        if (activeOverlay !== "none") {
          closeOverlays();
          return true;
        }
        return false;
      },
      {
        onAlertReceived: refreshAfterPush,
        onAlertTapped: refreshAfterPush,
      },
    );
  }, [navigate, qc, helpOpen, setHelpOpen, activeOverlay, closeOverlays]);

  useEffect(() => {
    if (helpOpen) closeOverlays();
  }, [helpOpen, closeOverlays]);

  const focusedWorkspace = useFocusedWorkspace();
  // Initialize to `true` so SSR and initial client hydration always agree before syncing localStorage.
  const [welcomeSeen, setWelcomeSeen] = useState<boolean>(true);

  useEffect(() => {
    const syncWelcomeSeen = () => setWelcomeSeen(hasSeenWelcome());
    syncWelcomeSeen();
    window.addEventListener("ping:welcome-seen", syncWelcomeSeen);
    window.addEventListener("storage", syncWelcomeSeen);
    return () => {
      window.removeEventListener("ping:welcome-seen", syncWelcomeSeen);
      window.removeEventListener("storage", syncWelcomeSeen);
    };
  }, [pathname]);

  const hideFirstImpressionChrome = shouldHideAppChromeForFirstImpression({
    pathname,
    isAuthenticated: Boolean(user),
    hasSeenWelcome: welcomeSeen,
  });
  const hideBottomBar =
    shouldHideBottomNav(pathname) || focusedWorkspace || hideFirstImpressionChrome;
  const hideFooter =
    hideFirstImpressionChrome ||
    shouldHideSiteFooter({
      pathname,
      searchStr,
      isAuthenticated: Boolean(user),
      hideBottomNav: shouldHideBottomNav(pathname),
      isClips: isClipsPath(pathname),
    });

  return (
    <>
      <BootSplashScreen />
      <ChristmasSnowfall />
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-full focus:bg-lime focus:px-4 focus:py-2"
      >
        Skip to content
      </a>
      {!hideFirstImpressionChrome && <SiteHeader />}
      <PwaInstallAndUpdateBanner />
      <OfflineQueueBanner />
      <div
        className={
          hideFirstImpressionChrome
            ? "w-full min-h-dvh flex flex-col overflow-x-clip"
            : "mx-auto w-full max-w-[1440px] flex flex-col lg:flex-row items-start min-h-screen overflow-x-clip"
        }
      >
        {!hideFirstImpressionChrome && <DesktopSidebar />}
        <div
          className={`flex-1 min-w-0 w-full flex flex-col ${
            hideFirstImpressionChrome ? "min-h-dvh" : "min-h-screen"
          }${!hideBottomBar ? " pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-0" : ""}`}
        >
          <main
            id="main"
            className="animate-page-in flex-1 w-full min-w-0 overflow-x-clip"
          >
            <Outlet />
          </main>
          {!hideFooter && <SiteFooter />}
        </div>
      </div>
      {!hideFirstImpressionChrome && <BottomNav />}
      <FloatingPingChat />
      <MobileHubsSignalsDrawer />
      <CreateStackModal open={isOpen("create")} onOpenChange={onOpenChangeFor("create")} />
      <MoreMenuSheet open={isOpen("more")} onOpenChange={onOpenChangeFor("more")} />
      <GestureLayer />

      {/* Keyboard Shortcuts Overlay */}
      <Dialog open={helpOpen} onOpenChange={setHelpOpen}>
        <DialogContent className="max-w-sm rounded-3xl p-6 bg-card text-card-foreground">
          <DialogHeader>
            <div className="flex items-center gap-2 text-primary font-bold text-sm">
              <Keyboard className="size-4" />
              <span>Keyboard Navigation</span>
            </div>
            <DialogTitle className="font-display text-lg">Shortcuts</DialogTitle>
          </DialogHeader>

          <div className="mt-4 space-y-2.5 text-xs">
            <div className="flex items-center justify-between py-1 border-b border-border/40">
              <span className="text-muted-foreground">Post a new Ping</span>
              <kbd className="px-2 py-0.5 rounded bg-secondary border border-border font-mono font-bold">
                C
              </kbd>
            </div>
            <div className="flex items-center justify-between py-1 border-b border-border/40">
              <span className="text-muted-foreground">Explore discovery home</span>
              <kbd className="px-2 py-0.5 rounded bg-secondary border border-border font-mono font-bold">
                / or G E
              </kbd>
            </div>
            <div className="flex items-center justify-between py-1 border-b border-border/40">
              <span className="text-muted-foreground">Go to Clips</span>
              <kbd className="px-2 py-0.5 rounded bg-secondary border border-border font-mono font-bold">
                G V
              </kbd>
            </div>
            <div className="flex items-center justify-between py-1 border-b border-border/40">
              <span className="text-muted-foreground">Go to Inbox (Chats)</span>
              <kbd className="px-2 py-0.5 rounded bg-secondary border border-border font-mono font-bold">
                G I
              </kbd>
            </div>
            <div className="flex items-center justify-between py-1 border-b border-border/40">
              <span className="text-muted-foreground">Go to Hubs</span>
              <kbd className="px-2 py-0.5 rounded bg-secondary border border-border font-mono font-bold">
                G B
              </kbd>
            </div>
            <div className="flex items-center justify-between py-1 border-b border-border/40">
              <span className="text-muted-foreground">Go to Signals</span>
              <kbd className="px-2 py-0.5 rounded bg-secondary border border-border font-mono font-bold">
                G S
              </kbd>
            </div>
            <div className="flex items-center justify-between py-1">
              <span className="text-muted-foreground">Toggle this help</span>
              <kbd className="px-2 py-0.5 rounded bg-secondary border border-border font-mono font-bold">
                ?
              </kbd>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Toaster />
    </>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <NavOverlayProvider>
            <RootShellContent />
          </NavOverlayProvider>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
