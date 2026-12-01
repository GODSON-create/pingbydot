import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "@/lib/theme";

const {
  signInWithGooglePopupMock,
  isFirebaseGoogleAuthConfiguredMock,
  signOutFirebaseMock,
  supabaseSignInWithIdTokenMock,
  supabaseSignInWithOAuthMock,
  toastSuccessMock,
  toastErrorMock,
} = vi.hoisted(() => ({
  signInWithGooglePopupMock: vi.fn(),
  isFirebaseGoogleAuthConfiguredMock: vi.fn(() => true),
  signOutFirebaseMock: vi.fn().mockResolvedValue(undefined),
  supabaseSignInWithIdTokenMock: vi
    .fn()
    .mockResolvedValue({ data: { session: null }, error: null }),
  supabaseSignInWithOAuthMock: vi.fn(),
  toastSuccessMock: vi.fn(),
  toastErrorMock: vi.fn(),
}));

vi.mock("sonner", () => ({
  toast: {
    success: toastSuccessMock,
    error: toastErrorMock,
  },
}));

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to, className, title, onClick }: any) => (
    <a
      href={typeof to === "string" ? to : "#"}
      className={className}
      title={title}
      onClick={onClick}
    >
      {children}
    </a>
  ),
  useLocation: () => ({ pathname: "/explore", searchStr: "" }),
  useNavigate: () => vi.fn(),
}));

vi.mock("@tanstack/react-start", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-start")>();
  return {
    ...actual,
    useServerFn: () => async () => ({ isAdmin: false }),
  };
});

vi.mock("@/lib/firebase", () => ({
  isFirebaseGoogleAuthConfigured: isFirebaseGoogleAuthConfiguredMock,
  signInWithGooglePopup: signInWithGooglePopupMock,
  signOutFirebase: signOutFirebaseMock,
}));

vi.mock("@/lib/native", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/native")>();
  return {
    ...actual,
    openNativeAuthBrowser: vi.fn().mockResolvedValue(undefined),
  };
});

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      signInWithIdToken: supabaseSignInWithIdTokenMock,
      signInWithOAuth: supabaseSignInWithOAuthMock,
      signOut: vi.fn().mockResolvedValue({ error: null }),
    },
    from: () => ({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue({ data: [], error: null }),
      maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
    }),
    channel: () => ({
      on: vi.fn().mockReturnThis(),
      subscribe: vi.fn().mockReturnThis(),
    }),
    removeChannel: vi.fn(),
  },
}));

vi.mock("@/integrations/lovable", () => ({
  lovable: {
    auth: {
      signInWithOAuth: vi.fn(),
    },
  },
}));

vi.mock("@/lib/auth", () => ({
  useAuth: () => ({
    user: { id: "user-1", email: "victor@gmail.com" },
    profile: { id: "user-1", username: "victor", display_name: "Victor", avatar_url: null },
    ready: true,
    profileLoading: false,
  }),
  markIntentionalSignOut: vi.fn(),
}));

vi.mock("@/lib/nav-overlay", () => ({
  useNavOverlay: () => ({
    activeOverlay: "none",
    openOverlay: vi.fn(),
    closeOverlays: vi.fn(),
    isOpen: () => false,
    onOpenChangeFor: () => vi.fn(),
    sidebarCollapsed: null,
    toggleSidebarCollapsed: vi.fn(),
  }),
}));

vi.mock("@/lib/messages", () => ({
  userConversationsQuery: () => ({ queryKey: ["conversations"], queryFn: async () => [] }),
  useInboxRealtime: vi.fn(),
}));

vi.mock("@/lib/economy", () => ({
  dotSummaryQuery: () => ({ queryKey: ["dot-summary"], queryFn: async () => null }),
}));

vi.mock("@/lib/notifications", () => ({
  fetchUnifiedNotifications: async () => [],
  groupNotifications: () => [],
  markCentralNotificationsRead: async () => undefined,
}));

import { GoogleButton } from "@/components/AuthShell";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { DesktopSidebar } from "@/components/layout/DesktopSidebar";
import { AppearanceSettings } from "@/components/settings/AppearanceSettings";

function renderWithQuery(ui: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <ThemeProvider>{ui}</ThemeProvider>
    </QueryClientProvider>,
  );
}

describe("Authoritative Supabase Google OAuth Flow & Navigation Theme Removal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    isFirebaseGoogleAuthConfiguredMock.mockReturnValue(false);
  });

  it("uses Supabase OAuth PKCE directly on web and never invokes Firebase popup as primary auth", async () => {
    supabaseSignInWithOAuthMock.mockResolvedValueOnce({
      data: {
        url: "https://exlttyafomvqfwgzzjrm.supabase.co/auth/v1/authorize?provider=google&code_challenge=abc&code_challenge_method=s256",
      },
      error: null,
    });
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce({ type: "opaqueredirect", status: 0 } as unknown as Response);

    renderWithQuery(<GoogleButton label="Continue with Google" next="/explore" />);
    fireEvent.click(screen.getByRole("button", { name: /Continue with Google/i }));

    await waitFor(() => {
      expect(supabaseSignInWithOAuthMock).toHaveBeenCalledWith(
        expect.objectContaining({
          provider: "google",
          options: expect.objectContaining({
            skipBrowserRedirect: true,
            redirectTo: expect.stringContaining("/app/login?next=%2Fexplore"),
          }),
        }),
      );
    });
    expect(signInWithGooglePopupMock).not.toHaveBeenCalled();
    expect(toastErrorMock).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it("surfaces a persistent inline alert and toast without falling back to Firebase when Supabase OAuth secret is missing", async () => {
    supabaseSignInWithOAuthMock.mockResolvedValueOnce({
      data: {
        url: "https://exlttyafomvqfwgzzjrm.supabase.co/auth/v1/authorize?provider=google",
      },
      error: null,
    });
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          code: 400,
          error_code: "validation_failed",
          msg: "Unsupported provider: missing OAuth secret",
        }),
        { status: 400, headers: { "Content-Type": "application/json" } },
      ),
    );

    const view = renderWithQuery(<GoogleButton label="Continue with Google" />);
    fireEvent.click(screen.getByRole("button", { name: /Continue with Google/i }));

    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toMatch(/Supabase Authentication/i);
      expect(toastErrorMock).toHaveBeenCalledWith(expect.stringMatching(/Supabase Authentication/i));
    });
    expect(signInWithGooglePopupMock).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
    view.unmount();
  });

  it("removes the theme toggle button from both SiteHeader and DesktopSidebar while preserving AppearanceSettings", () => {
    renderWithQuery(
      <>
        <SiteHeader />
        <DesktopSidebar />
      </>,
    );

    expect(screen.queryByRole("button", { name: /toggle theme/i })).toBeNull();
    expect(screen.queryByTitle(/theme:/i)).toBeNull();
    expect(screen.queryByTitle(/switch theme/i)).toBeNull();
    expect(screen.queryByText(/system default/i)).toBeNull();
    expect(screen.getAllByRole("button", { name: "Notifications" }).length).toBeGreaterThan(0);

    renderWithQuery(<AppearanceSettings />);
    expect(screen.getByTestId("theme-preset-light")).toBeTruthy();
    expect(screen.getByTestId("theme-preset-obsidian")).toBeTruthy();
    expect(screen.getByTestId("theme-preset-system")).toBeTruthy();
  });
});
