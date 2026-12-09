import { QueryClient } from "@tanstack/react-query";
import { createRouter, rootRouteId } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";

import { routeTree } from "@/routeTree.gen";
import { authDestination } from "@/lib/auth-return";

// Match routes without running loaders or rendering: loaders may need a server or
// network the test run lacks, and jsdom never loads the stylesheets React waits on.
describe("App routing", () => {
  it.each([
    "/explore",
    "/chats",
    "/profile",
    "/settings",
    "/p/10000000-0000-4000-8000-000000000001",
    "/@founder",
    "/login",
    "/signup",
    "/create",
  ])("matches %s", (path) => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
    expect(router.matchRoutes(path).at(-1)?.routeId).not.toBe(rootRouteId);
  });
  it.each([
    "/app",
    "/app/login",
    "/app/signup",
    "/app/explore",
    "/app/chats",
    "/app/profile",
    "/app/settings",
    "/app/p/10000000-0000-4000-8000-000000000001",
    "/app/@founder",
  ])("preserves /app basepath when matching %s", (path) => {
    const router = createRouter({
      routeTree,
      basepath: "/app",
      context: { queryClient: new QueryClient() },
    });
    const parsed = router.parseLocation({
      href: path,
      pathname: path,
      search: "",
      hash: "",
      state: { __TSR_index: 0 },
    });
    const matches = router.matchRoutes(parsed.pathname);
    expect(matches.at(-1)?.routeId).not.toBe(rootRouteId);
    expect(parsed.publicHref.startsWith("/app")).toBe(true);
  });
  it("rejects external login destinations and preserves publishing intent", () => {
    expect(authDestination("https://evil.example")).toBe("/explore");
    expect(authDestination("/create")).toBe("/create");
    expect(authDestination("/app/chats?conversationId=123")).toBe("/chats?conversationId=123");
    expect(authDestination("/app/profile")).toBe("/profile");
  });
  it("matches a page for / instead of falling back to not found", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });

    const matches = router.matchRoutes("/");

    expect(matches.at(-1)?.routeId).not.toBe(rootRouteId);
  });
});
