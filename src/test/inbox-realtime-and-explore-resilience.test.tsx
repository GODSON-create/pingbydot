import { StrictMode, useEffect } from "react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

interface FakeChannel {
  topic: string;
  state: "closed" | "joining" | "joined";
  bindings: Array<{ type: string; filter: unknown; cb: (payload: unknown) => void }>;
  subscribeCb?: ((status: string) => void) | undefined;
  trackCalls: Array<Record<string, unknown>>;
  untrackCount: number;
  on: (type: string, filter: unknown, cb: (payload: unknown) => void) => FakeChannel;
  subscribe: (cb?: (status: string) => void) => FakeChannel;
  presenceState: () => Record<string, Array<Record<string, unknown>>>;
  track: (payload: Record<string, unknown>) => Promise<void>;
  untrack: () => Promise<void>;
}

const realtimeMock = vi.hoisted(() => {
  const channels = new Map<string, FakeChannel>();
  const createdTopics: string[] = [];
  const removedTopics: string[] = [];
  let asyncRemoveDelayMs = 0;
  let throwOnChannel = false;

  function makeChannel(rawTopic: string): FakeChannel {
    const fullTopic = `realtime:${rawTopic}`;
    const existing = channels.get(fullTopic);
    if (existing) {
      // Exact behavior of @supabase/realtime-js RealtimeClient.channel(): returns existing channel
      return existing;
    }

    createdTopics.push(rawTopic);
    const chan: FakeChannel = {
      topic: fullTopic,
      state: "closed",
      bindings: [],
      trackCalls: [],
      untrackCount: 0,
      on(type, filter, cb) {
        if (
          (chan.state === "joining" || chan.state === "joined") &&
          (type === "postgres_changes" || type === "presence")
        ) {
          // Exact error thrown by @supabase/realtime-js RealtimeChannel.on()
          throw new Error(`cannot add \`${type}\` callbacks for ${chan.topic} after \`subscribe()\`.`);
        }
        chan.bindings.push({ type, filter, cb });
        return chan;
      },
      subscribe(cb) {
        chan.state = "joining";
        chan.subscribeCb = cb;
        chan.state = "joined";
        cb?.("SUBSCRIBED");
        return chan;
      },
      presenceState: () => ({}),
      track: async (payload) => {
        chan.trackCalls.push(payload);
      },
      untrack: async () => {
        chan.untrackCount += 1;
      },
    };

    channels.set(fullTopic, chan);
    return chan;
  }

  return {
    channels,
    createdTopics,
    removedTopics,
    setAsyncRemoveDelay(ms: number) {
      asyncRemoveDelayMs = ms;
    },
    setThrowOnChannel(shouldThrow: boolean) {
      throwOnChannel = shouldThrow;
    },
    reset() {
      channels.clear();
      createdTopics.length = 0;
      removedTopics.length = 0;
      asyncRemoveDelayMs = 0;
      throwOnChannel = false;
    },
    channel: vi.fn((topic: string) => {
      if (throwOnChannel) {
        throw new Error("Realtime WebSocket disabled in environment");
      }
      return makeChannel(topic);
    }),
    removeChannel: vi.fn((chan: FakeChannel) => {
      const finish = () => {
        chan.state = "closed";
        channels.delete(chan.topic);
        removedTopics.push(chan.topic);
        return "ok";
      };
      if (asyncRemoveDelayMs > 0) {
        return new Promise((resolvePromise) => {
          setTimeout(() => resolvePromise(finish()), asyncRemoveDelayMs);
        });
      }
      return Promise.resolve(finish());
    }),
  };
});

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    channel: realtimeMock.channel,
    removeChannel: realtimeMock.removeChannel,
    from: vi.fn(),
    rpc: vi.fn(),
  },
}));

vi.mock("@/lib/privacy", () => ({
  useUserPrivacy: () => ({
    preferences: { active_presence_enabled: true },
  }),
}));

import {
  useConversationPresence,
  useConversationRealtime,
  useInboxRealtime,
  type PrivateMessage,
} from "@/lib/messages";
import {
  getActiveInboxSubscriptionCount,
  releaseAllRealtimeSubscriptions,
} from "@/lib/realtime";
import {
  resetOptionalSchemaCache,
  setOptionalSchemaCacheEnabledForTests,
  withOptionalSchemaFallback,
} from "@/lib/optional-schema";

function InboxSubscriber({ userId }: { userId?: string | undefined }) {
  useInboxRealtime(userId);
  return <div data-testid={`inbox-sub-${userId ?? "none"}`} />;
}

function ConversationSubscriber({
  conversationId,
  onMsg,
}: {
  conversationId?: string;
  onMsg?: (msg: PrivateMessage) => void;
}) {
  useConversationRealtime(conversationId, onMsg);
  return <div data-testid={`conv-sub-${conversationId ?? "none"}`} />;
}

function PresenceSubscriber({
  conversationId,
  currentUserId,
  otherUserId,
}: {
  conversationId?: string;
  currentUserId?: string;
  otherUserId?: string;
}) {
  const { otherOnline } = useConversationPresence(conversationId, currentUserId, otherUserId);
  return <div data-testid="presence-sub">{String(otherOnline)}</div>;
}

describe("Task 2 — Inbox & Conversation Realtime Lifecycle Regression Suite", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    releaseAllRealtimeSubscriptions();
    realtimeMock.reset();
  });

  afterEach(() => {
    releaseAllRealtimeSubscriptions();
  });

  it("enforces single UI ownership for useInboxRealtime (SiteHeader owns it, MessagesWorkspace does not duplicate it)", () => {
    const headerSrc = readFileSync(
      resolve(process.cwd(), "src/components/layout/SiteHeader.tsx"),
      "utf8",
    );
    const workspaceSrc = readFileSync(
      resolve(process.cwd(), "src/components/messages/MessagesWorkspace.tsx"),
      "utf8",
    );

    expect(headerSrc).toContain("useInboxRealtime(user?.id)");
    expect(workspaceSrc).not.toContain("useInboxRealtime(user?.id)");
  });

  it("reproduces the original dual-mount dm_inbox bug scenario without throwing 'cannot add postgres_changes callbacks after subscribe()'", () => {
    const userId = "dc088433-8b43-401f-b902-c3475a0eaaf2";
    const qc = new QueryClient();
    const invalidateSpy = vi.spyOn(qc, "invalidateQueries");

    // Mount two consumers simultaneously (original SiteHeader + MessagesWorkspace collision)
    const { rerender, unmount } = render(
      <QueryClientProvider client={qc}>
        <InboxSubscriber userId={userId} />
        <InboxSubscriber userId={userId} />
      </QueryClientProvider>,
    );

    // Only ONE Realtime channel should be created and subscribed
    expect(realtimeMock.createdTopics).toHaveLength(1);
    expect(realtimeMock.createdTopics[0]).toMatch(new RegExp(`^dm_inbox:${userId}:s\\d+$`));
    expect(getActiveInboxSubscriptionCount()).toBe(1);

    const activeChan = Array.from(realtimeMock.channels.values())[0]!;
    expect(activeChan.state).toBe("joined");
    expect(activeChan.bindings.filter((b) => b.type === "postgres_changes")).toHaveLength(2);

    // Unmounting one consumer keeps the single shared subscription alive
    rerender(
      <QueryClientProvider client={qc}>
        <InboxSubscriber userId={userId} />
      </QueryClientProvider>,
    );
    expect(realtimeMock.removeChannel).not.toHaveBeenCalled();
    expect(getActiveInboxSubscriptionCount()).toBe(1);

    // Incoming postgres_changes INSERT invalidates user-conversations cleanly
    act(() => {
      activeChan.bindings[0]!.cb({ eventType: "INSERT", new: { id: "msg-1" } });
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["user-conversations"] });

    // Unmounting the final owner tears down the channel cleanly
    unmount();
    expect(realtimeMock.removeChannel).toHaveBeenCalledTimes(1);
    expect(getActiveInboxSubscriptionCount()).toBe(0);
  });

  it("survives React Strict Mode double-mount even while removeChannel() teardown is still asynchronous", async () => {
    realtimeMock.setAsyncRemoveDelay(30);
    const userId = "dc088433-8b43-401f-b902-c3475a0eaaf2";
    const qc = new QueryClient();

    const { unmount } = render(
      <StrictMode>
        <QueryClientProvider client={qc}>
          <InboxSubscriber userId={userId} />
          <ConversationSubscriber conversationId="conv-1" onMsg={() => {}} />
          <PresenceSubscriber
            conversationId="conv-1"
            currentUserId={userId}
            otherUserId="peer-2"
          />
        </QueryClientProvider>
      </StrictMode>,
    );

    // Allow async Strict Mode teardown + room re-creation to settle cleanly
    await new Promise((r) => setTimeout(r, 80));

    expect(getActiveInboxSubscriptionCount()).toBe(1);
    unmount();
    await new Promise((r) => setTimeout(r, 60));
    expect(getActiveInboxSubscriptionCount()).toBe(0);
  });

  it("handles auth transitions (userA -> signed out -> userB), inline callback re-renders, reconnects, and Realtime outages safely", () => {
    const qc = new QueryClient();
    const invalidateSpy = vi.spyOn(qc, "invalidateQueries");
    const onMsgFirst = vi.fn();
    const onMsgSecond = vi.fn();

    const { rerender, unmount } = render(
      <QueryClientProvider client={qc}>
        <InboxSubscriber userId="user-a" />
        <ConversationSubscriber conversationId="conv-42" onMsg={onMsgFirst} />
      </QueryClientProvider>,
    );

    expect(realtimeMock.createdTopics).toHaveLength(2);

    // Re-rendering with a new inline callback MUST NOT tear down or recreate the conversation channel
    rerender(
      <QueryClientProvider client={qc}>
        <InboxSubscriber userId="user-a" />
        <ConversationSubscriber conversationId="conv-42" onMsg={onMsgSecond} />
      </QueryClientProvider>,
    );
    expect(realtimeMock.createdTopics).toHaveLength(2);

    // Latest callback ref receives incoming message
    const convChan = Array.from(realtimeMock.channels.values()).find((c) =>
      c.topic.includes("direct_messages:conv-42"),
    )!;
    act(() => {
      convChan.bindings[0]!.cb({ eventType: "INSERT", new: { id: "m-2", content: "hello" } });
    });
    expect(onMsgFirst).not.toHaveBeenCalled();
    expect(onMsgSecond).toHaveBeenCalledWith({ id: "m-2", content: "hello" });

    // Reconnect after CHANNEL_ERROR invalidates queries automatically to catch up
    invalidateSpy.mockClear();
    const inboxChan = Array.from(realtimeMock.channels.values()).find((c) =>
      c.topic.includes("dm_inbox:user-a"),
    )!;
    act(() => {
      inboxChan.subscribeCb?.("CHANNEL_ERROR");
      inboxChan.subscribeCb?.("SUBSCRIBED");
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["user-conversations"] });

    // Auth switch user-a -> undefined -> user-b tears down old user and subscribes fresh user
    rerender(
      <QueryClientProvider client={qc}>
        <InboxSubscriber userId={undefined} />
        <ConversationSubscriber conversationId="conv-42" onMsg={onMsgSecond} />
      </QueryClientProvider>,
    );
    expect(getActiveInboxSubscriptionCount()).toBe(0);

    rerender(
      <QueryClientProvider client={qc}>
        <InboxSubscriber userId="user-b" />
        <ConversationSubscriber conversationId="conv-42" onMsg={onMsgSecond} />
      </QueryClientProvider>,
    );
    expect(getActiveInboxSubscriptionCount()).toBe(1);
    unmount();

    // Realtime unavailable / throwing synchronously must NOT crash Inbox
    realtimeMock.reset();
    realtimeMock.setThrowOnChannel(true);
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(() =>
      render(
        <QueryClientProvider client={qc}>
          <InboxSubscriber userId="user-offline" />
          <ConversationSubscriber conversationId="conv-offline" />
        </QueryClientProvider>,
      ),
    ).not.toThrow();
    warnSpy.mockRestore();
  });

  it("handles rapid navigation in and out of Inbox without leaking or colliding channels", () => {
    const qc = new QueryClient();
    const userId = "dc088433-8b43-401f-b902-c3475a0eaaf2";

    function NavHarness({ showConv }: { showConv: boolean }) {
      useEffect(() => {}, [showConv]);
      return (
        <>
          <InboxSubscriber userId={userId} />
          {showConv ? <ConversationSubscriber conversationId="conv-nav" /> : null}
        </>
      );
    }

    const { rerender, unmount } = render(
      <QueryClientProvider client={qc}>
        <NavHarness showConv={true} />
      </QueryClientProvider>,
    );
    rerender(
      <QueryClientProvider client={qc}>
        <NavHarness showConv={false} />
      </QueryClientProvider>,
    );
    rerender(
      <QueryClientProvider client={qc}>
        <NavHarness showConv={true} />
      </QueryClientProvider>,
    );
    rerender(
      <QueryClientProvider client={qc}>
        <NavHarness showConv={false} />
      </QueryClientProvider>,
    );

    // Global inbox stays stably subscribed across all conversation switches
    expect(getActiveInboxSubscriptionCount()).toBe(1);
    const inboxCreations = realtimeMock.createdTopics.filter((t) => t.startsWith("dm_inbox:"));
    expect(inboxCreations).toHaveLength(1);
    unmount();
    expect(getActiveInboxSubscriptionCount()).toBe(0);
  });
});

describe("Task 3 — Optional Explore Schema Drift Resilience", () => {
  beforeEach(() => {
    resetOptionalSchemaCache();
    setOptionalSchemaCacheEnabledForTests(true);
  });

  afterEach(() => {
    resetOptionalSchemaCache();
    setOptionalSchemaCacheEnabledForTests(null);
  });

  it("coalesces 10 concurrent probes to a single request and circuit-breaks subsequent 404s cleanly", async () => {
    let networkCalls = 0;
    const missingProbe = async () => {
      networkCalls += 1;
      await new Promise((r) => setTimeout(r, 15));
      return { missing: true as const };
    };

    const results = await Promise.all(
      Array.from({ length: 10 }, () =>
        withOptionalSchemaFallback("table:ping_reactions", missingProbe, () => ({
          total: 0,
        })),
      ),
    );

    expect(networkCalls).toBe(1);
    expect(results).toHaveLength(10);
    expect(results.every((r) => r.total === 0)).toBe(true);

    // Subsequent calls within TTL hit cache with 0 network requests
    const next = await withOptionalSchemaFallback("table:ping_reactions", missingProbe, () => ({
      total: 0,
    }));
    expect(next).toEqual({ total: 0 });
    expect(networkCalls).toBe(1);
  });

  it("unlocks normal parallel execution when the schema object exists in Postgres", async () => {
    let networkCalls = 0;
    const liveQuery = async (id: number) => {
      networkCalls += 1;
      return { missing: false as const, data: { id } };
    };

    const results = await Promise.all([1, 2, 3].map((id) =>
      withOptionalSchemaFallback("table:boost_campaigns", () => liveQuery(id), () => ({ id: -1 })),
    ));

    expect(networkCalls).toBe(3);
    expect(results).toEqual([{ id: 1 }, { id: 2 }, { id: 3 }]);
  });
});
