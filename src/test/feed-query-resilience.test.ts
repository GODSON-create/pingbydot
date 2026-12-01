import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  readPublicPingsMock,
  readPublicHubsMock,
  readPublicHubMock,
  fetchPublicPingsMock,
  fetchPublicHubsMock,
  fetchPublicHubMock,
} = vi.hoisted(() => ({
  readPublicPingsMock: vi.fn(),
  readPublicHubsMock: vi.fn(),
  readPublicHubMock: vi.fn(),
  fetchPublicPingsMock: vi.fn(),
  fetchPublicHubsMock: vi.fn(),
  fetchPublicHubMock: vi.fn(),
}));

vi.mock("@/lib/public-pings.functions", () => ({
  PUBLIC_PING_SELECT: "id",
  readPublicPings: (...args: unknown[]) => readPublicPingsMock(...args),
}));

vi.mock("@/lib/public-hubs.functions", () => ({
  readPublicHubs: (...args: unknown[]) => readPublicHubsMock(...args),
  readPublicHub: (...args: unknown[]) => readPublicHubMock(...args),
}));

vi.mock("@/lib/public-queries", () => ({
  fetchPublicPings: (...args: unknown[]) => fetchPublicPingsMock(...args),
  fetchPublicHubs: (...args: unknown[]) => fetchPublicHubsMock(...args),
  fetchPublicHub: (...args: unknown[]) => fetchPublicHubMock(...args),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {},
}));

import { feedQuery, pingQuery, profileQuery } from "@/lib/pings";
import { hubQuery, hubsQuery } from "@/lib/hub-queries";

const SAMPLE_PING = {
  id: "11111111-1111-4111-8111-111111111111",
  user_id: "22222222-2222-4222-8222-222222222222",
  category: "progress",
  content: "Shipping Ping feed resilience",
  image_url: null,
  cta_url: null,
  cta_label: null,
  created_at: "2026-10-01T00:00:00Z",
  updated_at: "2026-10-01T00:00:00Z",
  author: null,
  likes: [{ count: 0 }],
};

describe("Public feed, ping, profile, and hub query resilience", () => {
  beforeEach(() => {
    readPublicPingsMock.mockReset();
    readPublicHubsMock.mockReset();
    readPublicHubMock.mockReset();
    fetchPublicPingsMock.mockReset();
    fetchPublicHubsMock.mockReset();
    fetchPublicHubMock.mockReset();
  });

  it("feedQuery(['feed', null, 0]) never returns undefined when readPublicPings returns undefined, HTML, or empty object", async () => {
    fetchPublicPingsMock.mockResolvedValue({ profile: null, pings: [SAMPLE_PING] });

    for (const badResponse of [undefined, null, "<!doctype html>", { profile: null }]) {
      readPublicPingsMock.mockResolvedValueOnce(badResponse);
      const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      const data = await qc.fetchQuery(feedQuery(null, 0));
      expect(Array.isArray(data)).toBe(true);
      expect(data).toHaveLength(1);
      expect(data[0]?.id).toBe(SAMPLE_PING.id);
    }
  });

  it("feedQuery falls back to public Supabase query when _serverFn throws 403/transport error", async () => {
    readPublicPingsMock.mockRejectedValueOnce(new Error("403 Forbidden"));
    fetchPublicPingsMock.mockResolvedValueOnce({ profile: null, pings: [SAMPLE_PING] });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const data = await qc.fetchQuery(feedQuery(null, 0));
    expect(data).toHaveLength(1);
    expect(fetchPublicPingsMock).toHaveBeenCalledTimes(1);
  });

  it("pingQuery and profileQuery never return undefined when serverFn returns malformed data", async () => {
    readPublicPingsMock.mockResolvedValueOnce(undefined);
    fetchPublicPingsMock.mockResolvedValueOnce({ profile: null, pings: [] });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const ping = await qc.fetchQuery(pingQuery(SAMPLE_PING.id));
    expect(ping).toBeNull();

    readPublicPingsMock.mockResolvedValueOnce("<html>error</html>");
    fetchPublicPingsMock.mockResolvedValueOnce({ profile: null, pings: [] });

    const profile = await qc.fetchQuery(profileQuery("builder"));
    expect(profile).toBeNull();
  });

  it("hubsQuery and hubQuery never return undefined or crash on null serverFn payloads", async () => {
    readPublicHubsMock.mockResolvedValueOnce(undefined);
    fetchPublicHubsMock.mockResolvedValueOnce([]);

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const hubs = await qc.fetchQuery(hubsQuery("", null, 0));
    expect(hubs).toEqual([]);

    readPublicHubMock.mockResolvedValueOnce(null);
    fetchPublicHubMock.mockResolvedValueOnce({ hub: null, feed: [] });

    const hub = await qc.fetchQuery(hubQuery("missing-hub", null));
    expect(hub).toBeNull();
  });
});
