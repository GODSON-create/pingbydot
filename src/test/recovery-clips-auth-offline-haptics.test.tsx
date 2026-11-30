import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  uploadUserMediaMock,
  deleteOwnedPublicMediaMock,
  probeVideoFileMock,
  toastSuccessMock,
  toastErrorMock,
  toastInfoMock,
} = vi.hoisted(() => ({
  uploadUserMediaMock: vi.fn(),
  deleteOwnedPublicMediaMock: vi.fn().mockResolvedValue(true),
  probeVideoFileMock: vi.fn(),
  toastSuccessMock: vi.fn(),
  toastErrorMock: vi.fn(),
  toastInfoMock: vi.fn(),
}));

vi.mock("sonner", () => ({
  toast: {
    success: toastSuccessMock,
    error: toastErrorMock,
    info: toastInfoMock,
  },
}));

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
  Link: ({ children, to, className }: any) => (
    <a href={typeof to === "string" ? to : "#"} className={className}>
      {children}
    </a>
  ),
}));

vi.mock("@/lib/auth", () => ({
  useAuth: () => ({
    user: { id: "creator-1", email: "builder@justping.cv" },
    profile: {
      id: "creator-1",
      username: "builder",
      display_name: "Builder",
      avatar_url: null,
    },
    ready: true,
    profileLoading: false,
  }),
}));

vi.mock("@/lib/ensure-profile", () => ({
  ensureClientProfileRow: vi.fn().mockResolvedValue(null),
}));

vi.mock("@/lib/moments", () => ({
  userActiveMomentsQuery: () => ({
    queryKey: ["user-active-moments"],
    queryFn: async () => [],
  }),
}));

vi.mock("@/lib/media-pipeline", () => ({
  probeVideoFile: probeVideoFileMock,
  validateVideoFileMeta: () => ({ valid: true }),
}));

vi.mock("@/lib/storage", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/storage")>();
  return {
    ...actual,
    uploadUserMedia: uploadUserMediaMock,
    deleteOwnedPublicMedia: deleteOwnedPublicMediaMock,
  };
});

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => ({
      insert: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({
            data: {
              id: "clip-new-1",
              creator_id: "creator-1",
              video_url:
                "https://example.supabase.co/storage/v1/object/public/media/creator-1/clips/demo.mp4",
              poster_url: null,
              caption: "Builder demo",
              visibility: "public",
              dot_tags: [],
              processing_status: "ready",
              views_count: 0,
              likes_count: 0,
              replies_count: 0,
              shares_count: 0,
              saves_count: 0,
              hidden_at: null,
              created_at: new Date().toISOString(),
            },
            error: null,
          }),
        }),
      }),
    }),
  },
}));

import { ClipComposerDialog } from "@/components/clips/ClipComposerDialog";
import { Button } from "@/components/ui/button";
import {
  getHapticsEnabled,
  resetHapticsPreferenceForTests,
  setHapticsEnabled,
  triggerHaptic,
} from "@/lib/haptics";
import {
  clearOfflineUserDataOnLogout,
  loadOfflineSnapshot,
  saveOfflineSnapshot,
} from "@/lib/offline-store";
import {
  clearOfflineQueue,
  enqueueOfflineAction,
  getOfflineQueueSnapshot,
  hydrateOfflineQueueFromIndexedDb,
} from "@/lib/offline-queue";
import { UploadCancelledError } from "@/lib/resumable-upload";

function renderWithQuery(ui: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

describe("Clips Upload Cancel/Retry/Preview, Haptics, and Offline Persistence", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    resetHapticsPreferenceForTests();
    setHapticsEnabled(true);
    clearOfflineQueue();
    await clearOfflineUserDataOnLogout();
    probeVideoFileMock.mockResolvedValue({ durationSec: 18, posterBlob: null });
  });

  it("shows local preview, lets user cancel in-flight upload, and retry failed upload without re-picking", async () => {
    let rejectFirstUpload: ((err: unknown) => void) | null = null;
    uploadUserMediaMock.mockImplementationOnce(
      (
        _path: string,
        _file: File,
        opts: { signal?: AbortSignal; onProgress?: (p: number) => void },
      ) =>
        new Promise((_resolve, reject) => {
          rejectFirstUpload = reject;
          opts.onProgress?.(42);
          opts.signal?.addEventListener("abort", () => {
            reject(new UploadCancelledError());
          });
        }),
    );

    renderWithQuery(<ClipComposerDialog open onOpenChange={vi.fn()} />);

    const fileInput = screen.getByLabelText("Upload Clip video file") as HTMLInputElement;
    const videoFile = new File([new Uint8Array(2048)], "launch-demo.mp4", { type: "video/mp4" });
    fireEvent.change(fileInput, { target: { files: [videoFile] } });

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /cancel upload/i })).toBeTruthy();
    });

    // Cancel in-flight upload
    fireEvent.click(screen.getByRole("button", { name: /cancel upload/i }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /retry upload/i })).toBeTruthy();
    });

    // Retry upload succeeds
    uploadUserMediaMock.mockResolvedValueOnce(
      "https://example.supabase.co/storage/v1/object/public/media/creator-1/clips/launch-demo.mp4",
    );
    fireEvent.click(screen.getByRole("button", { name: /retry upload/i }));

    await waitFor(() => {
      expect(screen.getByText(/Video ready to publish/i)).toBeTruthy();
    });
    expect(rejectFirstUpload).toBeTruthy();
  });

  it("triggers tactile web vibration for primary hero buttons when enabled and respects disabled preference", async () => {
    const vibrateMock = vi.fn().mockReturnValue(true);
    Object.defineProperty(navigator, "vibrate", {
      value: vibrateMock,
      configurable: true,
    });

    renderWithQuery(<Button variant="hero">Publish Now</Button>);
    fireEvent.click(screen.getByRole("button", { name: "Publish Now" }));

    await waitFor(() => {
      expect(vibrateMock).toHaveBeenCalledWith(12);
    });

    setHapticsEnabled(false);
    expect(getHapticsEnabled()).toBe(false);
    vibrateMock.mockClear();

    const triggered = await triggerHaptic("success");
    expect(triggered).toBe(false);
    expect(vibrateMock).not.toHaveBeenCalled();
  });

  it("persists offline feed snapshots and mirrors queued Clip actions through offline store", async () => {
    await saveOfflineSnapshot("clips_feed:all:recent", [
      { id: "clip-cached-1", caption: "Cached Builder Clip" },
    ]);
    const loaded =
      await loadOfflineSnapshot<Array<{ id: string; caption: string }>>("clips_feed:all:recent");
    expect(loaded?.data[0]?.id).toBe("clip-cached-1");

    enqueueOfflineAction({
      kind: "clip_like",
      userId: "creator-1",
      summary: "Like Clip by Builder",
      payload: { clipId: "clip-cached-1", liked: true },
      clientMutationId: "clip_like_clip-cached-1_1",
    });
    expect(getOfflineQueueSnapshot()).toHaveLength(1);

    const hydrated = await hydrateOfflineQueueFromIndexedDb();
    expect(hydrated).toHaveLength(1);
    expect(hydrated[0]?.kind).toBe("clip_like");

    await clearOfflineUserDataOnLogout();
    expect(await loadOfflineSnapshot("clips_feed:all:recent")).toBeNull();
  });
});
