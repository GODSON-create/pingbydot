// @vitest-environment jsdom
import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mockNavigate = vi.fn();
const mockFetch = vi.fn();

vi.mock("@tanstack/react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    createFileRoute: () => (opts: Record<string, unknown>) => ({
      options: opts,
      useParams: () => ({ id: "stream-1" }),
      useSearch: () => ({}),
    }),
    Link: ({ to, children, className }: { to?: string; children?: ReactNode; className?: string }) => (
      <a href={to ?? "#"} className={className}>
        {children}
      </a>
    ),
    useNavigate: () => mockNavigate,
  };
});

vi.mock("@/lib/auth", () => ({
  useAuth: () => ({
    user: { id: "host-1", email: "host@ping.test" },
    profile: { id: "host-1", username: "ada", display_name: "Ada" },
    ready: true,
    loading: false,
  }),
}));

vi.mock("@/lib/use-entitlements", () => ({
  useUserEntitlements: () => ({
    effectiveTier: "builder_pro",
    evaluate: (key: string) => ({
      allowed: true,
      requiredTier: "builder_plus",
      currentTier: "builder_pro",
      status: "allowed",
      feature: {
        key,
        name: "Live Hosting",
        description: "Host live community sessions.",
        upgradeDestination: "/upgrades",
        minTier: "builder_plus",
      },
      reason: undefined,
    }),
  }),
}));

vi.mock("@tanstack/react-start", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-start")>();
  return {
    ...actual,
    useServerFn: () => async () => ({ allowed: true, reason: undefined }),
  };
});

vi.mock("@/lib/hub-queries", () => ({
  myHubsQuery: () => ({
    queryKey: ["my-hubs-test"],
    queryFn: async () => [],
  }),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: { access_token: "test-token" } } }),
    },
    from: () => ({
      select: () => ({
        eq: () => ({
          is: () => ({
            order: () => ({
              limit: async () => ({ data: [], error: null }),
            }),
          }),
        }),
      }),
    }),
    channel: () => ({
      on: function () {
        return this;
      },
      subscribe: function () {
        return this;
      },
    }),
    removeChannel: vi.fn(),
  },
}));

import { Route as LiveDiscoveryRoute } from "@/routes/live.index";
import { Route as LiveRoomRoute } from "@/routes/live.$id";
import { GoLiveDialog } from "@/components/live/GoLiveDialog";

function renderWithQuery(ui: ReactNode) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

describe("Ping Live V1 — Discovery, Go Live Studio & Room UI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("fetch", mockFetch);
    mockFetch.mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/live/status")) {
        return new Response(
          JSON.stringify({
            provider: "livekit",
            configured: false,
            wsUrlConfigured: false,
            missingEnv: ["LIVEKIT_URL", "LIVEKIT_API_KEY", "LIVEKIT_API_SECRET"],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.includes("/api/live/streams/stream-1")) {
        return new Response(
          JSON.stringify({
            stream: {
              id: "stream-1",
              host_id: "host-1",
              hub_id: null,
              title: "Builders Town Hall",
              description: "Live demo session",
              cover_image_url: null,
              visibility: "public",
              status: "idle",
              provider: "livekit",
              room_name: "ping-live-stream-1",
              announcement_ping_id: null,
              allow_comments: true,
              allow_cohosts: true,
              scheduled_at: null,
              started_at: null,
              ended_at: null,
              last_host_heartbeat_at: null,
              ended_reason: null,
              viewer_count: 0,
              peak_viewer_count: 0,
              created_at: "2026-12-21T07:00:00.000Z",
              updated_at: "2026-12-21T07:00:00.000Z",
              host: { id: "host-1", username: "ada", display_name: "Ada", avatar_url: null },
            },
            viewerRole: "host",
            viewerCanPublish: true,
            participants: [],
            providerStatus: {
              provider: "livekit",
              configured: false,
              wsUrlConfigured: false,
              missingEnv: ["LIVEKIT_URL", "LIVEKIT_API_KEY", "LIVEKIT_API_SECRET"],
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(JSON.stringify({ streams: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("renders Ping Live discovery with honest empty & unconfigured-provider states (no fake streams)", async () => {
    const Page = LiveDiscoveryRoute.options.component as React.ComponentType;
    renderWithQuery(<Page />);

    await waitFor(() => {
      expect(screen.getByTestId("live-discovery-empty")).toBeInTheDocument();
      expect(screen.getByTestId("live-discovery-provider-warning")).toBeInTheDocument();
    });
    expect(screen.getByText(/LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET/i)).toBeInTheDocument();
  });

  it("shows honest LiveKit credential warning inside GoLiveDialog", async () => {
    renderWithQuery(<GoLiveDialog open onOpenChange={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByTestId("go-live-provider-missing")).toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: /Test Camera/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Test Mic/i })).toBeInTheDocument();
  });

  it("renders Host Broadcast Studio with Start/End controls, viewer count, live chat, and co-host panel", async () => {
    const RoomPage = LiveRoomRoute.options.component as React.ComponentType;
    renderWithQuery(<RoomPage />);

    await waitFor(() => {
      expect(screen.getByTestId("live-room-shell")).toBeInTheDocument();
      expect(screen.getByText("Builders Town Hall")).toBeInTheDocument();
    });
    expect(screen.getByTestId("live-room-provider-missing")).toBeInTheDocument();
    expect(screen.getByTestId("live-viewer-count")).toHaveTextContent("0");
    expect(screen.getByRole("button", { name: /Start Broadcasting/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /End Broadcast/i })).toBeInTheDocument();
    expect(screen.getByText(/Co-hosts & Participants/i)).toBeInTheDocument();
    expect(screen.getByText(/Live Chat/i)).toBeInTheDocument();
  });
});
