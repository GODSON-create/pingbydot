import fs from "node:fs";
import path from "node:path";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  navigateMock,
  invalidateMock,
  authListeners,
  supabaseAuthMock,
  toastSuccessMock,
  toastErrorMock,
  openNativeAuthBrowserMock,
} = vi.hoisted(() => ({
  navigateMock: vi.fn(),
  invalidateMock: vi.fn(),
  authListeners: new Set<
    (event: string, session: { user: { id: string; email?: string } } | null) => void
  >(),
  supabaseAuthMock: {
    auth: {
      getSession: vi.fn(),
      getUser: vi.fn(),
      refreshSession: vi.fn(),
      exchangeCodeForSession: vi.fn(),
      verifyOtp: vi.fn(),
      setSession: vi.fn(),
      signInWithPassword: vi.fn(),
      signInWithOAuth: vi.fn(),
      signUp: vi.fn(),
      resetPasswordForEmail: vi.fn(),
      updateUser: vi.fn(),
      resend: vi.fn(),
      signOut: vi.fn(),
      onAuthStateChange: vi.fn(),
    },
    from: vi.fn(),
    rpc: vi.fn(),
  },
  toastSuccessMock: vi.fn(),
  toastErrorMock: vi.fn(),
  openNativeAuthBrowserMock: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("sonner", () => ({
  toast: {
    success: toastSuccessMock,
    error: toastErrorMock,
  },
}));

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (opts: Record<string, unknown>) => ({
    options: opts,
    useSearch: () => ({}),
  }),
  Outlet: () => null,
  redirect: (opts: unknown) => Object.assign(new Error("REDIRECT"), { redirectOptions: opts }),
  Link: ({ children, to }: { children: ReactNode; to?: string }) => (
    <a href={typeof to === "string" ? to : "#"}>{children}</a>
  ),
  useNavigate: () => navigateMock,
  useRouter: () => ({ invalidate: invalidateMock }),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: supabaseAuthMock,
}));

vi.mock("@/integrations/lovable", () => ({
  lovable: {
    auth: {
      signInWithOAuth: vi.fn(),
    },
  },
}));

vi.mock("@/lib/native", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/native")>();
  return {
    ...actual,
    openNativeAuthBrowser: openNativeAuthBrowserMock,
  };
});

import { AuthProvider, markIntentionalSignOut, useAuth } from "@/lib/auth";
import {
  buildAuthRedirectUri,
  buildPasswordResetRedirect,
  clearPkceExchangeCacheForTests,
  exchangePkceCodeOnce,
  extractAuthCallbackParams,
  formatAuthCallbackError,
} from "@/lib/auth-return";
import {
  isFirebaseWebPreviewAuthAllowed,
  isProductionWebDomain,
  resolveGoogleAuthStrategy,
} from "@/lib/google-oauth-helpers";
import { normalizeDeepLinkPath } from "@/lib/native";
import { classifyServerRequest } from "@/lib/server-routing";
import { resolveCanonicalSupabaseUrl, resolvePublicSupabaseConfigFromSources } from "@/lib/supabase-public-config";
import {
  BUILDER_PRO_TEST_COHORT,
  isDesignatedPrimaryAdminHandle,
} from "@/lib/test-cohort";
import { GoogleButton } from "@/components/AuthShell";

function AuthStateProbe() {
  const { user, ready, profile, profileError, sessionExpired, refreshProfile } = useAuth();
  return (
    <div>
      <span data-testid="ready">{String(ready)}</span>
      <span data-testid="user-id">{user?.id ?? "none"}</span>
      <span data-testid="username">{profile?.username ?? "none"}</span>
      <span data-testid="profile-error">{profileError ?? "none"}</span>
      <span data-testid="expired">{String(sessionExpired)}</span>
      <button type="button" onClick={() => refreshProfile()}>
        Retry profile
      </button>
    </div>
  );
}

describe("Ping Permanent Authentication Stabilization Suite", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authListeners.clear();
    clearPkceExchangeCacheForTests();
    window.localStorage.clear();
    window.sessionStorage.clear();
    window.history.replaceState(null, "", "/app/login");

    supabaseAuthMock.auth.onAuthStateChange.mockImplementation((cb) => {
      authListeners.add(cb);
      return {
        data: {
          subscription: {
            unsubscribe: () => authListeners.delete(cb),
          },
        },
      };
    });
    supabaseAuthMock.auth.getSession.mockResolvedValue({ data: { session: null }, error: null });
    supabaseAuthMock.auth.getUser.mockResolvedValue({ data: { user: null }, error: null });
    supabaseAuthMock.auth.refreshSession.mockResolvedValue({
      data: { session: null },
      error: { message: "No refresh token" },
    });
    supabaseAuthMock.auth.signOut.mockImplementation(async () => {
      for (const cb of authListeners) cb("SIGNED_OUT", null);
      return { error: null };
    });
    supabaseAuthMock.auth.exchangeCodeForSession.mockResolvedValue({
      data: { session: null },
      error: null,
    });
    supabaseAuthMock.auth.verifyOtp.mockResolvedValue({ data: { session: null }, error: null });
    supabaseAuthMock.auth.resetPasswordForEmail.mockResolvedValue({ data: {}, error: null });
    supabaseAuthMock.auth.updateUser.mockResolvedValue({ data: { user: null }, error: null });
    supabaseAuthMock.rpc.mockResolvedValue({ data: null, error: null });
    supabaseAuthMock.from.mockReturnValue({
      select: () => ({
        eq: () => ({
          maybeSingle: vi.fn().mockResolvedValue({
            data: {
              id: "dc088433-8b43-401f-b902-c3475a0eaaf2",
              username: "iamdumvictor1",
              display_name: "Victor Dum",
              bio: "",
              avatar_url: null,
              created_at: "2026-10-24T13:29:11Z",
              onboarding_completed_at: "2026-10-24T13:29:11Z",
            },
            error: null,
          }),
        }),
      }),
    });
  });

  it("enforces Supabase PKCE client config and normalizes Lovable proxy URLs to canonical exlttyafomvqfwgzzjrm.supabase.co on production", () => {
    const clientSrc = fs.readFileSync(
      path.resolve(process.cwd(), "src/integrations/supabase/client.ts"),
      "utf8",
    );
    expect(clientSrc).toContain('flowType: "pkce"');
    expect(clientSrc).toContain("detectSessionInUrl: false");

    // Production domain normalizes Lovable Cloud proxy URL -> canonical direct Supabase origin
    expect(
      resolveCanonicalSupabaseUrl(
        "https://c--46ace23f-b06b-4a03-b540-55927f094ac0-prod.lovable.cloud",
        "exlttyafomvqfwgzzjrm",
        "www.justping.cv",
      ),
    ).toBe("https://exlttyafomvqfwgzzjrm.supabase.co");

    // Lovable hosted preview keeps proxy intact
    expect(
      resolveCanonicalSupabaseUrl(
        "https://c--46ace23f-b06b-4a03-b540-55927f094ac0-prod.lovable.cloud",
        "exlttyafomvqfwgzzjrm",
        "pingbydot.lovable.app",
      ),
    ).toBe("https://c--46ace23f-b06b-4a03-b540-55927f094ac0-prod.lovable.cloud");

    const resolved = resolvePublicSupabaseConfigFromSources({
      viteUrl: "https://c--46ace23f-b06b-4a03-b540-55927f094ac0-prod.lovable.cloud",
      viteKey: "sb_publishable_test_key",
      projectId: "exlttyafomvqfwgzzjrm",
      hostname: "www.justping.cv",
    });
    expect(resolved.url).toBe("https://exlttyafomvqfwgzzjrm.supabase.co");
    expect(resolved.projectRef).toBe("exlttyafomvqfwgzzjrm");
  });

  it("never selects Firebase web auth on www.justping.cv, justping.cv, Vercel previews, or native Android", () => {
    expect(isProductionWebDomain("www.justping.cv")).toBe(true);
    expect(isProductionWebDomain("justping.cv")).toBe(true);
    expect(isFirebaseWebPreviewAuthAllowed("www.justping.cv", { VITE_ENABLE_FIREBASE_PREVIEW_AUTH: "true" })).toBe(
      false,
    );
    expect(isFirebaseWebPreviewAuthAllowed("justping.cv", { VITE_ENABLE_FIREBASE_PREVIEW_AUTH: "true" })).toBe(
      false,
    );
    expect(isFirebaseWebPreviewAuthAllowed("pingbydot.vercel.app", {})).toBe(false);
    expect(isFirebaseWebPreviewAuthAllowed("localhost", {})).toBe(false);
    expect(
      isFirebaseWebPreviewAuthAllowed("localhost", { VITE_ENABLE_FIREBASE_PREVIEW_AUTH: "true" }),
    ).toBe(true);

    // Production web always chooses Supabase OAuth PKCE
    expect(
      resolveGoogleAuthStrategy({
        hostname: "www.justping.cv",
        isNative: false,
        isFirebaseConfigured: true,
        canUseLovableBroker: false,
        allowFirebasePreviewAuth: false,
      }),
    ).toBe("supabase_oauth");

    // Native Android always chooses Supabase OAuth PKCE
    expect(
      resolveGoogleAuthStrategy({
        hostname: "localhost",
        isNative: true,
        isFirebaseConfigured: true,
        canUseLovableBroker: true,
        allowFirebasePreviewAuth: true,
      }),
    ).toBe("supabase_oauth");

    // Standard web hosts without explicit opt-in choose Supabase OAuth PKCE
    expect(
      resolveGoogleAuthStrategy({
        hostname: "pingbydot.vercel.app",
        isNative: false,
        isFirebaseConfigured: true,
        canUseLovableBroker: false,
      }),
    ).toBe("supabase_oauth");
  });

  it("launches Supabase PKCE Google OAuth with /app/login redirect and surfaces persistent inline error on HTTP 400 missing secret", async () => {
    const onError = vi.fn();
    supabaseAuthMock.auth.signInWithOAuth.mockResolvedValueOnce({
      data: {
        url: "https://exlttyafomvqfwgzzjrm.supabase.co/auth/v1/authorize?provider=google&code_challenge=xyz&code_challenge_method=s256",
      },
      error: null,
    });
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce({ type: "opaqueredirect", status: 0 } as unknown as Response);

    const view1 = render(
      <GoogleButton label="Continue with Google" next="/inbox?section=hubs" onError={onError} />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Continue with Google/i }));

    await waitFor(() => {
      expect(openNativeAuthBrowserMock).toHaveBeenCalledWith(
        expect.stringContaining("exlttyafomvqfwgzzjrm.supabase.co/auth/v1/authorize"),
      );
    });
    expect(onError).toHaveBeenCalledWith(null);
    view1.unmount();

    // Missing OAuth secret returns HTTP 400 -> persistent error via onError + toast
    supabaseAuthMock.auth.signInWithOAuth.mockResolvedValueOnce({
      data: {
        url: "https://exlttyafomvqfwgzzjrm.supabase.co/auth/v1/authorize?provider=google",
      },
      error: null,
    });
    fetchSpy.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          code: 400,
          error_code: "validation_failed",
          msg: "Unsupported provider: missing OAuth secret",
        }),
        { status: 400, headers: { "Content-Type": "application/json" } },
      ),
    );

    const view2 = render(<GoogleButton label="Continue with Google" next="/explore" />);
    fireEvent.click(screen.getByRole("button", { name: /Continue with Google/i }));

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toMatch(/Supabase Authentication/i);
    });
    fetchSpy.mockRestore();
    view2.unmount();
  });

  it("deduplicates concurrent PKCE code exchanges and formats invalid/cancelled OAuth callback errors", async () => {
    const exchangeSpy = vi.fn(async () => {
      await new Promise((r) => setTimeout(r, 10));
      return { error: null };
    });

    const [r1, r2] = await Promise.all([
      exchangePkceCodeOnce("pkce_single_use_123", exchangeSpy),
      exchangePkceCodeOnce("pkce_single_use_123", exchangeSpy),
    ]);
    expect(r1.error).toBeNull();
    expect(r2.error).toBeNull();
    expect(exchangeSpy).toHaveBeenCalledTimes(1);

    // Repeat after completion is a safe no-op
    await exchangePkceCodeOnce("pkce_single_use_123", exchangeSpy);
    expect(exchangeSpy).toHaveBeenCalledTimes(1);

    // Failed code is not cached so fresh retry can happen
    const failingSpy = vi.fn(async () => ({ error: { message: "invalid_grant: code expired" } }));
    const failed = await exchangePkceCodeOnce("pkce_expired_456", failingSpy);
    expect(failed.error?.message).toMatch(/expired/i);

    expect(formatAuthCallbackError("User cancelled", "access_denied")).toMatch(/cancelled/i);
    expect(
      formatAuthCallbackError("invalid request: both auth code and code verifier should be non-empty"),
    ).toMatch(/expired/i);
    expect(formatAuthCallbackError("Unsupported provider: missing OAuth secret")).toMatch(
      /Supabase Authentication/i,
    );
  });

  it("refreshes an expired access token via refreshSession() instead of falsely logging out", async () => {
    supabaseAuthMock.auth.getSession.mockResolvedValueOnce({
      data: {
        session: {
          user: { id: "dc088433-8b43-401f-b902-c3475a0eaaf2" },
          refresh_token: "valid-refresh-token",
          expires_at: Math.floor(Date.now() / 1000) - 60,
        },
      },
      error: null,
    });
    supabaseAuthMock.auth.refreshSession.mockResolvedValueOnce({
      data: {
        session: {
          user: { id: "dc088433-8b43-401f-b902-c3475a0eaaf2" },
          refresh_token: "rotated-refresh-token",
          expires_at: Math.floor(Date.now() / 1000) + 3600,
        },
      },
      error: null,
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <AuthProvider>
          <AuthStateProbe />
        </AuthProvider>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("ready").textContent).toBe("true");
      expect(screen.getByTestId("user-id").textContent).toBe(
        "dc088433-8b43-401f-b902-c3475a0eaaf2",
      );
      expect(screen.getByTestId("username").textContent).toBe("iamdumvictor1");
      expect(screen.getByTestId("expired").textContent).toBe("false");
    });
    expect(supabaseAuthMock.auth.refreshSession).toHaveBeenCalledTimes(1);
    expect(supabaseAuthMock.auth.signOut).not.toHaveBeenCalled();
  });

  it("synchronizes logout and sign-in across browser tabs via storage events", async () => {
    supabaseAuthMock.auth.getSession.mockResolvedValueOnce({
      data: {
        session: {
          user: { id: "dc088433-8b43-401f-b902-c3475a0eaaf2" },
          expires_at: Math.floor(Date.now() / 1000) + 3600,
        },
      },
      error: null,
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <AuthProvider>
          <AuthStateProbe />
        </AuthProvider>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("user-id").textContent).toBe(
        "dc088433-8b43-401f-b902-c3475a0eaaf2",
      );
    });

    // Tab A intentionally logs out and broadcasts ping_auth_logout_sync_v1
    markIntentionalSignOut();
    act(() => {
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: "ping_auth_logout_sync_v1",
          newValue: String(Date.now()),
        }),
      );
    });

    await waitFor(() => {
      expect(screen.getByTestId("user-id").textContent).toBe("none");
      expect(screen.getByTestId("expired").textContent).toBe("false");
    });

    // Tab A signs back in and updates sb-exlttyafomvqfwgzzjrm-auth-token
    supabaseAuthMock.auth.getSession.mockResolvedValueOnce({
      data: {
        session: {
          user: { id: "dc088433-8b43-401f-b902-c3475a0eaaf2" },
          expires_at: Math.floor(Date.now() / 1000) + 3600,
        },
      },
      error: null,
    });

    act(() => {
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: "sb-exlttyafomvqfwgzzjrm-auth-token",
          newValue: JSON.stringify({ access_token: "fresh" }),
        }),
      );
    });

    await waitFor(() => {
      expect(screen.getByTestId("user-id").textContent).toBe(
        "dc088433-8b43-401f-b902-c3475a0eaaf2",
      );
    });
  });

  it("handles password reset via PKCE ?code= and OTP ?token_hash=&type=recovery cleanly", async () => {
    const forgotMod = await import("@/routes/forgot-password");
    const ForgotComp = forgotMod.Route.options.component as React.ComponentType;
    const forgotView = render(<ForgotComp />);

    fireEvent.change(screen.getByLabelText(/Email/i), {
      target: { value: "owner@justping.cv" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Send reset link/i }));

    await waitFor(() => {
      expect(supabaseAuthMock.auth.resetPasswordForEmail).toHaveBeenCalledWith(
        "owner@justping.cv",
        expect.objectContaining({
          redirectTo: expect.stringContaining("/app/reset-password"),
        }),
      );
    });
    forgotView.unmount();

    // OTP recovery callback on /reset-password
    window.history.replaceState(
      null,
      "",
      "/app/reset-password?token_hash=rec_hash_123&type=recovery",
    );
    supabaseAuthMock.auth.verifyOtp.mockResolvedValueOnce({
      data: { session: { user: { id: "user-rec" } } },
      error: null,
    });
    supabaseAuthMock.auth.getSession.mockResolvedValueOnce({
      data: { session: { user: { id: "user-rec" } } },
      error: null,
    });

    const resetMod = await import("@/routes/reset-password");
    const ResetComp = resetMod.Route.options.component as React.ComponentType;
    render(<ResetComp />);

    await waitFor(() => {
      expect(supabaseAuthMock.auth.verifyOtp).toHaveBeenCalledWith({
        token_hash: "rec_hash_123",
        type: "recovery",
      });
      expect(screen.getByLabelText(/New password/i)).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText(/New password/i), {
      target: { value: "StrongPass2026!" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Save password/i }));

    await waitFor(() => {
      expect(supabaseAuthMock.auth.updateUser).toHaveBeenCalledWith({
        password: "StrongPass2026!",
      });
      expect(navigateMock).toHaveBeenCalledWith({ to: "/", replace: true });
    });
  });

  it("preserves Android pingbydot://login OAuth callbacks, recovery routing, and canonical account roles", () => {
    expect(buildAuthRedirectUri("/explore", "pingbydot://")).toBe(
      "pingbydot://login?next=%2Fexplore",
    );
    expect(buildPasswordResetRedirect("https://www.justping.cv/app")).toBe(
      "https://www.justping.cv/app/reset-password",
    );
    expect(
      normalizeDeepLinkPath("pingbydot://login?code=android_pkce_789&next=%2Fbalance"),
    ).toBe("/login?code=android_pkce_789&next=%2Fbalance");

    const parsed = extractAuthCallbackParams("?token_hash=abc&type=recovery", "");
    expect(parsed.tokenHash).toBe("abc");
    expect(parsed.type).toBe("recovery");

    expect(
      classifyServerRequest("/app", "?token_hash=abc&type=recovery", "GET", "/app"),
    ).toEqual({
      type: "redirect",
      location: "/app/reset-password?token_hash=abc&type=recovery",
      status: 302,
    });

    // Verify all 8 canonical Builder Pro accounts and sole primary admin designation
    const handles = BUILDER_PRO_TEST_COHORT.map((m) => m.username);
    expect(handles).toEqual([
      "iamdumvictor1",
      "victech17",
      "arise",
      "pingbydot",
      "avantageofficial",
      "godspeaceofficial",
      "hot",
      "archibonguwem01",
    ]);
    expect(isDesignatedPrimaryAdminHandle("iamdumvictor1")).toBe(true);
    for (const nonAdmin of handles.slice(1)) {
      expect(isDesignatedPrimaryAdminHandle(nonAdmin)).toBe(false);
    }
  });
});
