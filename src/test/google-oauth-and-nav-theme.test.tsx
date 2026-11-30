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

describe("Google OAuth Popup Flow & Navigation Theme Removal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    isFirebaseGoogleAuthConfiguredMock.mockReturnValue(true);
  });

  it("signs in effortlessly via Firebase Google popup without hitting Supabase missing-secret redirect", async () => {
    signInWithGooglePopupMock.mockResolvedValueOnce({
      firebaseUser: {
        uid: "fb-google-1",
        displayName: "Victor Dum",
        email: "victor@gmail.com",
      },
      idToken: "google-id-token-123",
      profile: {
        id: "fb-google-1",
        username: "victor",
        display_name: "Victor Dum",
      },
    });
    supabaseSignInWithIdTokenMock.mockRejectedValueOnce(new Error("Unsupported provider"));

    renderWithQuery(<GoogleButton label="Continue with Google" next="/explore" />);
    fireEvent.click(screen.getByRole("button", { name: /Continue with Google/i }));

    await waitFor(() => {
      expect(signInWithGooglePopupMock).toHaveBeenCalledTimes(1);
      expect(toastSuccessMock).toHaveBeenCalledWith("Signed in with Google as Victor Dum");
    });
    expect(supabaseSignInWithOAuthMock).not.toHaveBeenCalled();
    expect(toastErrorMock).not.toHaveBeenCalled();
  });

  it("silently resets when the user closes the Google popup and surfaces clear guidance when popups are blocked", async () => {
    signInWithGooglePopupMock.mockRejectedValueOnce({ code: "auth/popup-closed-by-user" });
    const view = renderWithQuery(<GoogleButton label="Continue with Google" />);
    fireEvent.click(screen.getByRole("button", { name: /Continue with Google/i }));

    await waitFor(() => {
      expect(signInWithGooglePopupMock).toHaveBeenCalledTimes(1);
    });
    expect(toastErrorMock).not.toHaveBeenCalled();

    signInWithGooglePopupMock.mockRejectedValueOnce({ code: "auth/popup-blocked" });
    fireEvent.click(screen.getByRole("button", { name: /Continue with Google/i }));

    await waitFor(() => {
      expect(toastErrorMock).toHaveBeenCalledWith(expect.stringMatching(/allow popups/i));
    });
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
