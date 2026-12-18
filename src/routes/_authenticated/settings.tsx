import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { detectImpersonationRisk } from "@/lib/verification";
import { profileSchema, type ProfileVisibility } from "@/lib/validation";
import {
  buildAccountDataExport,
  mutedUsersQuery,
  triggerAccountExportDownload,
  useUnmuteUser,
} from "@/lib/mutes";
import {
  ONBOARDING_COUNTRIES,
  ONBOARDING_INTERESTS,
  PARTICIPATION_PATHWAYS,
  type OnboardingInterestId,
  type ParticipationPathwayId,
} from "@/lib/pathways";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { FounderAvatar } from "@/components/ping/Avatar";
import { ImageUploadField } from "@/components/media/ImageUploadField";
import { useSignOut } from "@/components/layout/SiteHeader";
import { ConnectionsEditor } from "@/components/connections/ConnectionsEditor";
import { PingActivityPrivacy } from "@/components/settings/PingActivityPrivacy";
import { DevicePermissionsPrivacyCard } from "@/components/settings/DevicePermissionsPrivacyCard";
import { AppearanceSettings } from "@/components/settings/AppearanceSettings";
import { LanguageSettings } from "@/components/settings/LanguageSettings";
import { CloseCircleDialog } from "@/components/moments/CloseCircleDialog";
import { blockedUsersQuery, useUnblockUser } from "@/lib/messages";
import { dotSummaryQuery } from "@/lib/economy";
import { closeCircleQuery } from "@/lib/moments";
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  notificationPreferencesQuery,
  useUpdateNotificationPreferences,
  type NotificationPreferences,
} from "@/lib/notifications";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  ArrowLeft,
  ArrowUpRight,
  AtSign,
  BarChart3,
  Bell,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Coins,
  Crown,
  Download,
  FileText,
  Globe,
  HelpCircle,
  Info,
  Link2,
  Lock,
  LogOut,
  Mail,
  MapPin,
  Palette,
  Shield,
  ShieldAlert,
  ShieldBan,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  User,
  Users,
  Vibrate,
  VolumeX,
} from "lucide-react";
import { format } from "date-fns";
import {
  clearDeliveredPushNotifications,
  enablePushNotifications,
  getNativePushState,
  isNative,
  platform,
  usePushNotificationState,
} from "@/lib/native";
import { ANDROID_PUSH_CHANNELS, maskPushToken } from "@/lib/push-notifications";
import { Notifications } from "@/components/notifications/Notifications";
import { buildInternalNavigateOptions } from "@/lib/site";
import { useUserEntitlements } from "@/lib/use-entitlements";
import {
  MEMBERSHIP_STATUS_META,
  MEMBERSHIP_TIER_META,
  getFeatureQuotaLimit,
} from "@/lib/entitlements";
import { FeatureGate } from "@/components/entitlements/FeatureGate";
import { AccountTierBadge } from "@/components/badges/AccountTierBadge";
import {
  InlineFieldGroup,
  InlineFieldRow,
  SettingsGroupRow,
  SettingsGroupSection,
  VisualOptionCard,
} from "@/components/creation/CreationPrimitives";
import { Switch } from "@/components/ui/switch";
import { fireHaptic, setHapticsEnabled, useHapticsEnabled } from "@/lib/haptics";
import { getPreviewInitials } from "@/lib/creation-helpers";
import {
  SETTINGS_GROUPS,
  SETTINGS_SECTIONS,
  getAdjacentSettingsSections,
  getSectionsByGroup,
  getSettingsSectionMeta,
  parseSettingsSection,
  type SettingsSectionId,
} from "@/lib/settings-navigation";

export const Route = createFileRoute("/_authenticated/settings")({
  staticData: { sitemap: false },
  validateSearch: z.object({
    section: z.string().optional(),
  }),
  head: () => ({
    meta: [
      { name: "robots", content: "noindex, nofollow" },
      { title: "Settings — Ping" },
      { name: "description", content: "Edit your Ping profile and account." },
      { property: "og:title", content: "Settings — Ping" },
      { property: "og:description", content: "Manage your Ping profile." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Settings,
});

function HapticsPreferenceRow() {
  const enabled = useHapticsEnabled();
  return (
    <SettingsGroupRow
      icon={<Vibrate className="size-4 text-primary" />}
      title="Tactile Haptic Feedback"
      subtitle="Subtle vibration feedback when tapping primary actions, likes, saves, or publishing."
      trailing={
        <Switch
          aria-label="Toggle tactile haptic feedback"
          checked={enabled}
          onCheckedChange={(checked) => {
            setHapticsEnabled(checked);
            if (checked) {
              fireHaptic("success");
              toast.success("Haptic feedback enabled");
            } else {
              toast.info("Haptic feedback turned off");
            }
          }}
        />
      }
    />
  );
}

function MobilePushNotificationsCard({ userId }: { userId?: string | undefined }) {
  const navigate = useNavigate();
  const pushStore = usePushNotificationState();
  const [pushState, setPushState] = useState<"granted" | "denied" | "prompt" | "web">("web");
  const [enabling, setEnabling] = useState(false);

  useEffect(() => {
    void getNativePushState().then(setPushState);
  }, []);

  if (!isNative && pushState === "web") return null;

  const maskedToken = maskPushToken(pushStore.token);

  return (
    <div
      data-testid="mobile-push-notifications-card"
      className="surface-card mt-6 rounded-3xl p-6 space-y-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-display text-sm font-bold flex items-center gap-2">
            <Bell className="size-4 text-primary" /> Mobile Push Notifications
          </p>
          <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
            {pushState === "granted"
              ? "Push notifications are enabled on this device."
              : pushState === "denied"
                ? "Notifications are disabled in system Settings. Enable them in your phone Settings to receive alerts."
                : "Get notified about direct messages, replies, hubs, and signals only after you opt in."}
          </p>
        </div>
        {pushState !== "granted" && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={enabling || pushState === "denied"}
            onClick={async () => {
              setEnabling(true);
              try {
                const res = await enablePushNotifications({
                  userId: userId ?? null,
                  navigate: (path) => navigate(buildInternalNavigateOptions(path) as any),
                });
                if (res.status === "granted") {
                  setPushState("granted");
                  toast.success("Push notifications enabled.");
                } else if (res.status === "denied") {
                  setPushState("denied");
                  toast.error("Push notifications permission was declined.");
                } else {
                  toast.error(res.reason);
                }
              } finally {
                setEnabling(false);
              }
            }}
            className="rounded-xl shrink-0"
          >
            {enabling ? "Enabling…" : "Enable"}
          </Button>
        )}
      </div>

      {pushState === "granted" && (
        <div className="rounded-2xl border border-border/60 bg-secondary/35 p-3.5 space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-muted-foreground">
              Device token:{" "}
              <span className="font-mono text-foreground">
                {maskedToken ?? "Waiting for FCM registration"}
              </span>
            </span>
            {pushStore.deliveredCount > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={async () => {
                  await clearDeliveredPushNotifications();
                  toast.success("Cleared delivered alerts.");
                }}
                className="h-7 rounded-lg px-2.5 text-xs"
              >
                Clear {pushStore.deliveredCount} delivered
              </Button>
            )}
          </div>
          {platform === "android" && (
            <p className="text-[11px] text-muted-foreground">
              Android channels ({ANDROID_PUSH_CHANNELS.length}):{" "}
              {ANDROID_PUSH_CHANNELS.map((c) => c.name).join(" · ")}
            </p>
          )}
        </div>
      )}

      {pushStore.lastError && (
        <p className="text-xs text-amber-600 dark:text-amber-400 leading-relaxed">
          {pushStore.lastError}
        </p>
      )}

      {pushStore.alerts.length > 0 && (
        <div className="border-t border-border/60 pt-4">
          <Notifications compact />
        </div>
      )}
    </div>
  );
}

function NotificationPreferencesCard({ userId }: { userId?: string | undefined }) {
  const { data: prefs = DEFAULT_NOTIFICATION_PREFERENCES } = useQuery(
    notificationPreferencesQuery(userId),
  );
  const updatePrefs = useUpdateNotificationPreferences(userId);

  const items: Array<{ key: keyof NotificationPreferences; label: string; desc: string }> = [
    { key: "replies", label: "Replies & comments", desc: "When someone replies to your Pings" },
    { key: "mentions", label: "Mentions", desc: "When someone mentions your @username" },
    { key: "reactions", label: "Likes & reactions", desc: "Grouped reactions on your posts" },
    { key: "follows", label: "New followers", desc: "When people follow your profile" },
    { key: "messages", label: "Direct & group messages", desc: "New messages in Inbox" },
    { key: "hubs", label: "Hub activity & events", desc: "Hub broadcasts, forums, and RSVPs" },
    {
      key: "opportunities",
      label: "Opportunities & applications",
      desc: "Updates on Signal opportunities",
    },
    {
      key: "spotlight",
      label: "Ping Spotlight stories",
      desc: "Editorial founder features (frequency-capped, never mass-blasted)",
    },
    { key: "email_digest", label: "Email summary digest", desc: "Periodic activity roundup" },
  ];

  const toggle = (key: keyof NotificationPreferences) => {
    const next: NotificationPreferences = { ...prefs, [key]: !prefs[key] };
    updatePrefs.mutate(next, {
      onSuccess: () => toast.success("Notification preferences saved"),
      onError: (err) => toast.error(err instanceof Error ? err.message : "Could not save setting"),
    });
  };

  return (
    <div className="surface-card mt-6 rounded-3xl p-6 space-y-4">
      <div>
        <p className="font-display text-base font-bold flex items-center gap-2">
          <Bell className="size-4 text-primary" /> Notification Preferences
        </p>
        <p className="text-xs text-muted-foreground mt-0.5">
          Choose which notifications appear in your Notification Centre and digests.
        </p>
      </div>
      <div className="grid gap-2.5 sm:grid-cols-2">
        {items.map((item) => {
          const enabled = Boolean(prefs[item.key]);
          return (
            <button
              key={item.key}
              type="button"
              role="switch"
              aria-checked={enabled}
              disabled={updatePrefs.isPending}
              onClick={() => toggle(item.key)}
              className="flex items-center justify-between gap-3 rounded-2xl border border-border/70 bg-secondary/30 px-3.5 py-2.5 text-left hover:bg-secondary/55 transition-colors"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-foreground">{item.label}</p>
                <p className="text-[11px] text-muted-foreground truncate">{item.desc}</p>
              </div>
              <span
                className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                  enabled ? "bg-primary justify-end" : "bg-muted justify-start"
                }`}
              >
                <span className="size-4 rounded-full bg-background shadow-sm" />
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

const SETTINGS_ICON_MAP = {
  profile: User,
  connections: Link2,
  privacy: Shield,
  security: ShieldCheck,
  notifications: Bell,
  appearance: Palette,
  membership: Crown,
  help: HelpCircle,
} as const;

function Settings() {
  const { user, profile, refreshProfile } = useAuth();
  const signOut = useSignOut();
  const navigate = useNavigate();
  const search = Route.useSearch();
  const activeSection = parseSettingsSection(search.section);
  const activeMeta = activeSection ? getSettingsSectionMeta(activeSection) : null;
  const adjacent = activeSection ? getAdjacentSettingsSections(activeSection) : null;

  const [profileSubTab, setProfileSubTab] = useState<"identity" | "visibility">("identity");
  const [privacySubTab, setPrivacySubTab] = useState<"activity" | "safety">("activity");
  const [securitySubTab, setSecuritySubTab] = useState<"credentials" | "danger">("credentials");
  const [notifSubTab, setNotifSubTab] = useState<"preferences" | "device">("preferences");
  const [appearanceSubTab, setAppearanceSubTab] = useState<"theme" | "device">("theme");
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);

  const selectSection = (next: SettingsSectionId | null) => {
    fireHaptic("light");
    void navigate({
      to: "/settings",
      search: next ? { section: next } : {},
    });
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "auto" });
    }
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest("input, textarea, select, [data-swipe-ignore='true']")) {
      swipeStartRef.current = null;
      return;
    }
    const touch = e.touches[0];
    if (touch) {
      swipeStartRef.current = { x: touch.clientX, y: touch.clientY };
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!activeSection || !adjacent || !swipeStartRef.current) return;
    const touch = e.changedTouches[0];
    if (!touch) return;
    const dx = touch.clientX - swipeStartRef.current.x;
    const dy = touch.clientY - swipeStartRef.current.y;
    swipeStartRef.current = null;
    if (Math.abs(dx) < 72 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
    if (dx < 0) {
      selectSection(adjacent.next.id);
    } else {
      selectSection(adjacent.prev.id);
    }
  };

  const [f, setF] = useState({
    username: "",
    display_name: "",
    bio: "",
    location: "",
    country: "",
    website_url: "",
    profile_visibility: "public" as ProfileVisibility,
    avatar_url: "",
    interests: [] as OnboardingInterestId[],
    participation_pathways: [] as ParticipationPathwayId[],
  });
  const [errs, setErrs] = useState<
    Partial<
      Record<
        "username" | "display_name" | "bio" | "location" | "country" | "website_url" | "avatar_url",
        string
      >
    >
  >({});
  const [saving, setSaving] = useState(false);

  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [isExportingData, setIsExportingData] = useState(false);
  const [closeCircleOpen, setCloseCircleOpen] = useState(false);
  const { data: dotSummary } = useQuery(dotSummaryQuery(user?.id));
  const entitlements = useUserEntitlements();
  const { data: closeCircleMembers = [] } = useQuery(closeCircleQuery(user?.id));
  const { data: blockedUsers = [] } = useQuery(blockedUsersQuery(user?.id));
  const { data: mutedUsers = [] } = useQuery(mutedUsersQuery(user?.id));
  const unblockUser = useUnblockUser();
  const unmuteUser = useUnmuteUser();

  const handleExportData = async () => {
    if (!user) return;
    try {
      setIsExportingData(true);
      const bundle = await buildAccountDataExport(user.id);
      triggerAccountExportDownload(bundle);
      toast.success("Your account data export has been downloaded.");
    } catch (err: any) {
      toast.error(err?.message || "Couldn't export your account data. Please try again.");
    } finally {
      setIsExportingData(false);
    }
  };

  const handleDeleteAccount = async () => {
    try {
      setIsDeletingAccount(true);
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData?.session?.access_token;

      if (accessToken && typeof fetch === "function") {
        const res = await fetch("/api/account/delete", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
          },
        });
        if (res.ok) {
          toast.success("Your account and data have been permanently deleted.");
          signOut();
          return;
        }
        // Only fall back to direct RPC if server route is unavailable (e.g. static native shell 404/503)
        if (res.status !== 404 && res.status !== 405 && res.status !== 503) {
          const payload = (await res.json().catch(() => null)) as { error?: string } | null;
          throw new Error(payload?.error || "Failed to delete account. Please try again.");
        }
      }

      const { error } = await supabase.rpc("delete_user_account");
      if (error) throw error;
      toast.success("Your account and data have been permanently deleted.");
      signOut();
    } catch (err: any) {
      toast.error(err.message || "Failed to delete account. Please try again.");
    } finally {
      setIsDeletingAccount(false);
    }
  };

  const [pw, setPw] = useState({ current: "", next: "" });

  useEffect(() => {
    if (profile)
      setF({
        username: profile.username,
        display_name: profile.display_name,
        bio: profile.bio,
        location: profile.location ?? "",
        country: profile.country ?? "",
        website_url: profile.website_url ?? "",
        profile_visibility: (profile.profile_visibility ?? "public") as ProfileVisibility,
        avatar_url: profile.avatar_url ?? "",
        interests: (profile.interests ?? []).filter((id): id is OnboardingInterestId =>
          ONBOARDING_INTERESTS.some((i) => i.id === id),
        ),
        participation_pathways: (profile.participation_pathways ?? []).filter(
          (id): id is ParticipationPathwayId => PARTICIPATION_PATHWAYS.some((p) => p.id === id),
        ),
      });
  }, [profile]);

  const toggleInterest = (id: OnboardingInterestId) => {
    setF((prev) => ({
      ...prev,
      interests: prev.interests.includes(id)
        ? prev.interests.filter((item) => item !== id)
        : [...prev.interests, id],
    }));
  };

  const togglePathway = (id: ParticipationPathwayId) => {
    setF((prev) => ({
      ...prev,
      participation_pathways: prev.participation_pathways.includes(id)
        ? prev.participation_pathways.filter((p) => p !== id)
        : [...prev.participation_pathways, id],
    }));
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = profileSchema.safeParse(f);
    if (!r.success) {
      const x: Record<string, string> = {};
      r.error.issues.forEach((i) => (x[String(i.path[0])] ??= i.message));
      return setErrs(x);
    }
    const impersonationCheck = detectImpersonationRisk(r.data.username, r.data.display_name);
    if (impersonationCheck.risky) {
      const msg =
        impersonationCheck.reason ??
        "That username or display name is protected against impersonation.";
      setErrs({ display_name: msg, username: msg });
      toast.error(msg);
      return;
    }
    setErrs({});
    if (!user) {
      toast.error("Please log in again before saving.");
      return;
    }
    setSaving(true);
    try {
      const baseUpdate = {
        username: r.data.username,
        display_name: r.data.display_name,
        bio: r.data.bio,
        avatar_url: r.data.avatar_url || null,
      };
      const supportsPathways = Boolean(profile && "participation_pathways" in profile);
      const supportsCountry = Boolean(profile && "country" in profile);
      const supportsInterests = Boolean(profile && "interests" in profile);
      const supportsLocation = Boolean(profile && "location" in profile);
      const supportsWebsite = Boolean(profile && "website_url" in profile);
      const supportsVisibility = Boolean(profile && "profile_visibility" in profile);
      const { error } = await supabase
        .from("profiles")
        .update({
          ...baseUpdate,
          ...(supportsPathways ? { participation_pathways: f.participation_pathways } : {}),
          ...(supportsCountry ? { country: f.country.trim() } : {}),
          ...(supportsInterests ? { interests: f.interests } : {}),
          ...(supportsLocation ? { location: f.location.trim() } : {}),
          ...(supportsWebsite ? { website_url: r.data.website_url || null } : {}),
          ...(supportsVisibility ? { profile_visibility: r.data.profile_visibility } : {}),
        } as any)
        .eq("id", user.id)
        .select("id")
        .single();
      if (error) {
        if (error.code === "23505") return setErrs({ username: "That username is taken." });
        return toast.error("Couldn't save your profile.");
      }
      toast.success("Profile saved");
      refreshProfile();
    } catch {
      toast.error("Couldn't connect. Please try saving again.");
    } finally {
      setSaving(false);
    }
  };

  const changePw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pw.next.length < 8) {
      toast.error("Use at least 8 characters.");
      return;
    }
    const { error } = await supabase.auth.updateUser({
      password: pw.next,
      current_password: pw.current,
    } as never);
    if (error) {
      toast.error(error.message);
      return;
    }
    setPw({ current: "", next: "" });
    toast.success("Password changed");
  };

  if (!profile)
    return (
      <div className="mx-auto max-w-2xl px-5 py-16 text-muted-foreground">
        Loading your profile…
      </div>
    );

  const sectionIndex = activeSection
    ? SETTINGS_SECTIONS.findIndex((item) => item.id === activeSection) + 1
    : 0;

  return (
    <div
      className="mx-auto max-w-3xl px-4 py-6 pb-24 sm:px-6 sm:py-8"
      onTouchStart={activeSection ? handleTouchStart : undefined}
      onTouchEnd={activeSection ? handleTouchEnd : undefined}
    >
      {/* ═══ SETTINGS HUB (Categorised Cards — No Endless Vertical Scroll) ═══ */}
      {!activeSection ? (
        <div data-testid="settings-hub" className="space-y-6">
          <header className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <Button
                asChild
                variant="outline"
                size="icon"
                className="size-11 shrink-0 rounded-full"
              >
                <Link
                  to="/@{$username}"
                  params={{ username: profile.username }}
                  aria-label="Back to profile"
                >
                  <ArrowLeft className="size-4" />
                </Link>
              </Button>
              <div className="min-w-0">
                <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">
                  Settings
                </h1>
                <p className="text-xs text-muted-foreground truncate">
                  Choose a category to manage your Ping account.
                </p>
              </div>
            </div>
            <Link
              to="/@{$username}"
              params={{ username: profile.username }}
              className="hidden sm:inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-border/75 bg-card px-3.5 text-xs font-semibold text-foreground transition-colors hover:bg-secondary"
            >
              View Profile <ArrowUpRight className="size-3.5" />
            </Link>
          </header>

          {/* Compact Account & Quick-Access Strip */}
          <section
            aria-label="Account summary"
            className="surface-card rounded-3xl p-4 sm:p-5 border border-border/75"
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <button
                type="button"
                onClick={() => selectSection("profile")}
                className="flex items-center gap-3.5 min-w-0 text-left group"
              >
                <FounderAvatar
                  name={profile.display_name || profile.username}
                  src={profile.avatar_url}
                  size="md"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-display text-base font-extrabold truncate group-hover:text-primary transition-colors">
                      {profile.display_name || profile.username}
                    </span>
                    <AccountTierBadge tier={entitlements.effectiveTier} size="sm" />
                  </div>
                  <p className="text-xs text-muted-foreground truncate">
                    @{profile.username} · {MEMBERSHIP_TIER_META[entitlements.effectiveTier].label}
                  </p>
                </div>
              </button>

              <div className="flex flex-wrap items-center gap-2">
                <Link
                  to="/balance"
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-2xl border border-border/75 bg-secondary/45 px-3 py-1.5 text-xs font-semibold hover:border-primary/50 transition-colors"
                >
                  <Coins className="size-3.5 text-primary" />
                  <span className="tabular-nums">
                    {(dotSummary?.wallet.balance ?? 0).toLocaleString()} DOT
                  </span>
                </Link>
                <Link
                  to="/analytics"
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-2xl border border-border/75 bg-secondary/45 px-3 py-1.5 text-xs font-semibold hover:border-primary/50 transition-colors"
                >
                  <BarChart3 className="size-3.5 text-primary" />
                  <span>Analytics</span>
                </Link>
                <button
                  type="button"
                  onClick={() => setCloseCircleOpen(true)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-2xl border border-border/75 bg-secondary/45 px-3 py-1.5 text-xs font-semibold hover:border-primary/50 transition-colors"
                >
                  <Users className="size-3.5 text-primary" />
                  <span className="tabular-nums">Circle ({closeCircleMembers.length})</span>
                </button>
              </div>
            </div>
          </section>

          {/* Organised Category Groups */}
          <div className="space-y-5">
            {SETTINGS_GROUPS.map((group) => {
              const items = getSectionsByGroup(group.id);
              return (
                <section key={group.id} aria-labelledby={`settings-group-${group.id}`}>
                  <h2
                    id={`settings-group-${group.id}`}
                    className="mb-2.5 px-1 text-[11px] font-bold uppercase tracking-wider text-muted-foreground"
                  >
                    {group.title}
                  </h2>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {items.map((section) => {
                      const Icon = SETTINGS_ICON_MAP[section.id];
                      const metaDetail =
                        section.id === "membership"
                          ? MEMBERSHIP_TIER_META[entitlements.effectiveTier].label
                          : section.id === "privacy"
                            ? `${blockedUsers.length} blocked · ${mutedUsers.length} muted`
                            : null;
                      return (
                        <button
                          key={section.id}
                          type="button"
                          data-testid={`settings-card-${section.id}`}
                          onClick={() => selectSection(section.id)}
                          className="surface-card flex min-h-[78px] w-full items-center gap-3.5 rounded-2xl border border-border/75 p-4 text-left transition-all hover:border-primary/50 hover:bg-secondary/30 active:scale-[0.99]"
                        >
                          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary/80 text-primary">
                            <Icon className="size-4" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block font-display text-sm font-bold text-foreground">
                              {section.title}
                            </span>
                            <span className="mt-0.5 block text-xs text-muted-foreground line-clamp-1">
                              {metaDetail ?? section.description}
                            </span>
                          </span>
                          <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                        </button>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>

          {/* Account Session Footer */}
          <div className="surface-card flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/75 px-4 py-3.5">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-foreground">Signed in</p>
              <p className="text-xs text-muted-foreground truncate">{user?.email}</p>
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={signOut}
              className="min-h-[40px] rounded-xl gap-1.5 text-xs font-semibold"
            >
              <LogOut className="size-3.5" />
              Log out
            </Button>
          </div>
        </div>
      ) : (
        /* ═══ FOCUSED CATEGORY SCREEN ═══ */
        <div data-testid={`settings-category-${activeSection}`} className="space-y-5">
          {/* Sticky Category Navigation Header */}
          <header className="sticky top-0 z-20 -mx-4 border-b border-border/60 bg-background/95 px-4 py-3 backdrop-blur-md sm:-mx-6 sm:px-6">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  data-testid="settings-back-to-hub"
                  onClick={() => selectSection(null)}
                  className="min-h-[40px] rounded-full px-3 gap-1.5 shrink-0"
                >
                  <ArrowLeft className="size-4" />
                  <span className="text-xs font-semibold">Settings</span>
                </Button>
                <div className="min-w-0">
                  <h1 className="font-display text-lg sm:text-xl font-extrabold tracking-tight truncate">
                    {activeMeta?.title}
                  </h1>
                  <p className="text-[11px] text-muted-foreground">
                    Category {sectionIndex} of {SETTINGS_SECTIONS.length}
                  </p>
                </div>
              </div>

              {adjacent && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    data-testid="settings-prev-category"
                    aria-label={`Previous: ${adjacent.prev.title}`}
                    title={`Previous: ${adjacent.prev.title}`}
                    onClick={() => selectSection(adjacent.prev.id)}
                    className="size-10 rounded-full"
                  >
                    <ChevronLeft className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    data-testid="settings-next-category"
                    aria-label={`Next: ${adjacent.next.title}`}
                    title={`Next: ${adjacent.next.title}`}
                    onClick={() => selectSection(adjacent.next.id)}
                    className="size-10 rounded-full"
                  >
                    <ChevronRight className="size-4" />
                  </Button>
                </div>
              )}
            </div>

            {/* Horizontal Category Switcher Strip */}
            <nav
              aria-label="Settings categories"
              data-swipe-ignore="true"
              className="mt-3 flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar"
            >
              {SETTINGS_SECTIONS.map((item) => {
                const isActive = item.id === activeSection;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={isActive ? "page" : undefined}
                    onClick={() => selectSection(item.id)}
                    className={`min-h-[36px] shrink-0 rounded-xl px-3 text-xs font-semibold transition-colors ${
                      isActive
                        ? "bg-primary text-primary-foreground"
                        : "bg-secondary/60 text-muted-foreground hover:bg-secondary hover:text-foreground"
                    }`}
                  >
                    {item.shortTitle}
                  </button>
                );
              })}
            </nav>
          </header>

          {/* ── 1. PROFILE & IDENTITY ── */}
          {activeSection === "profile" && (
            <form
              onSubmit={save}
              data-testid="settings-profile-studio"
              className="surface-card overflow-hidden rounded-[1.75rem] border border-border/75"
              noValidate
            >
              {/* Live Visual Profile Preview Banner */}
              <div
                data-testid="profile-live-preview"
                className="relative bg-gradient-to-br from-neutral-950 via-emerald-950 to-neutral-900 christmas:from-[#4E0810] christmas:via-[#7C1320] christmas:to-[#520811] px-5 pt-5 pb-4 text-white sm:px-6"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 border-white/20 bg-emerald-900/80 christmas:bg-[#6B0E1A]/90 font-display text-lg font-extrabold text-emerald-200 christmas:text-[#F2D694] shadow-lg">
                      {f.avatar_url ? (
                        <img
                          src={f.avatar_url}
                          alt={f.display_name || f.username}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        getPreviewInitials(f.display_name || f.username || "P")
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="font-display text-lg font-extrabold tracking-tight truncate">
                        {f.display_name.trim() || profile.display_name || "Your Name"}
                      </p>
                      <p className="text-xs text-emerald-200/85 christmas:text-[#F2D694]/90 truncate">
                        @{f.username.trim() || profile.username}
                        {f.location.trim() ? ` · ${f.location.trim()}` : ""}
                        {f.country ? `, ${f.country}` : ""}
                      </p>
                    </div>
                  </div>
                  <Link
                    to="/@{$username}"
                    params={{ username: profile.username }}
                    className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-md hover:bg-white/25 transition-colors"
                  >
                    View <ArrowUpRight className="size-3.5" />
                  </Link>
                </div>

                <p className="mt-3 text-xs leading-relaxed text-white/80 line-clamp-2">
                  {f.bio.trim() || "Add a short bio so builders know what you're working on."}
                </p>

                <div className="mt-2.5 flex flex-wrap items-center gap-3 text-[11px] text-white/65">
                  <span className="capitalize">Visibility: {f.profile_visibility}</span>
                  {f.website_url.trim() && (
                    <span className="truncate max-w-[200px]">{f.website_url}</span>
                  )}
                </div>
              </div>

              {/* Focused Horizontal Sub-Tabs inside Profile */}
              <div
                role="tablist"
                aria-label="Profile editing sections"
                className="flex border-b border-border/60 bg-secondary/25 px-4 pt-2 sm:px-6"
              >
                {[
                  { id: "identity" as const, label: "Identity & Bio" },
                  { id: "visibility" as const, label: "Visibility & Topics" },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={profileSubTab === tab.id}
                    onClick={() => setProfileSubTab(tab.id)}
                    className={`min-h-[44px] border-b-2 px-4 text-xs font-bold transition-colors ${
                      profileSubTab === tab.id
                        ? "border-primary text-foreground"
                        : "border-transparent text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="p-5 sm:p-6 space-y-5">
                {profileSubTab === "identity" ? (
                  <>
                    <ImageUploadField
                      folder="avatars"
                      userId={user?.id}
                      value={f.avatar_url}
                      onChange={(url) => setF({ ...f, avatar_url: url })}
                      label="Profile Picture"
                      placeholder="https://…/me.jpg"
                      fallbackName={f.display_name || f.username || "You"}
                      shape="circle"
                      inputId="av"
                      error={errs.avatar_url}
                      disabled={saving}
                      compact
                    />

                    <InlineFieldGroup>
                      <InlineFieldRow
                        icon={<User className="size-4" />}
                        label="Display Name"
                        htmlFor="dn"
                        error={errs.display_name}
                      >
                        <input
                          id="dn"
                          value={f.display_name}
                          onChange={(e) => setF({ ...f, display_name: e.target.value })}
                          className="w-full bg-transparent text-sm font-bold text-foreground outline-none"
                        />
                      </InlineFieldRow>

                      <InlineFieldRow
                        icon={<AtSign className="size-4" />}
                        label="Username"
                        htmlFor="un"
                        error={errs.username}
                      >
                        <input
                          id="un"
                          value={f.username}
                          onChange={(e) => setF({ ...f, username: e.target.value.toLowerCase() })}
                          className="w-full bg-transparent text-sm font-semibold text-foreground outline-none"
                        />
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          Changing this updates your public profile URL.
                        </p>
                      </InlineFieldRow>

                      <InlineFieldRow
                        icon={<Sparkles className="size-4" />}
                        label="Short Bio"
                        htmlFor="bio"
                        error={errs.bio}
                      >
                        <Textarea
                          id="bio"
                          rows={3}
                          value={f.bio}
                          onChange={(e) => setF({ ...f, bio: e.target.value })}
                          placeholder="Share what you're building, exploring, or how people can connect…"
                          className="min-h-[68px] resize-none border-0 bg-transparent px-0 py-0 text-sm shadow-none focus-visible:ring-0"
                        />
                        <p className="mt-1 text-right text-[11px] tabular-nums text-muted-foreground">
                          {280 - f.bio.length}
                        </p>
                      </InlineFieldRow>

                      <InlineFieldRow
                        icon={<MapPin className="size-4" />}
                        label="City / Location (optional)"
                        htmlFor="settings-location"
                        error={errs.location}
                      >
                        <input
                          id="settings-location"
                          value={f.location}
                          onChange={(e) => setF({ ...f, location: e.target.value })}
                          placeholder="e.g. Lagos, Nairobi, London"
                          maxLength={100}
                          className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground/70 outline-none"
                        />
                      </InlineFieldRow>

                      <InlineFieldRow
                        icon={<Globe className="size-4" />}
                        label="Website (optional)"
                        htmlFor="settings-website"
                        error={errs.website_url}
                      >
                        <input
                          id="settings-website"
                          type="url"
                          value={f.website_url}
                          onChange={(e) => setF({ ...f, website_url: e.target.value })}
                          placeholder="https://yoursite.com"
                          maxLength={300}
                          className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground/70 outline-none"
                        />
                      </InlineFieldRow>
                    </InlineFieldGroup>

                    <div>
                      <Label
                        htmlFor="settings-country"
                        className="px-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
                      >
                        Country (optional)
                      </Label>
                      <select
                        id="settings-country"
                        value={f.country}
                        onChange={(e) => setF({ ...f, country: e.target.value })}
                        className="mt-1.5 h-11 w-full rounded-2xl border border-border/75 bg-secondary/35 px-3.5 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <option value="">Not specified</option>
                        {ONBOARDING_COUNTRIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                      {errs.country && (
                        <p className="mt-1 text-xs text-destructive">{errs.country}</p>
                      )}
                    </div>
                  </>
                ) : (
                  <>
                    <fieldset id="settings-visibility" className="space-y-2">
                      <legend className="px-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Account Visibility
                      </legend>
                      <div className="grid gap-2 sm:grid-cols-3">
                        <VisualOptionCard
                          selected={f.profile_visibility === "public"}
                          onClick={() => setF({ ...f, profile_visibility: "public" })}
                          icon={<Globe className="size-4" />}
                          title="Public"
                          subtitle="Open discovery on Ping"
                        />
                        <VisualOptionCard
                          selected={f.profile_visibility === "followers"}
                          onClick={() => setF({ ...f, profile_visibility: "followers" })}
                          icon={<Users className="size-4" />}
                          title="Followers"
                          subtitle="Limited network reach"
                        />
                        <VisualOptionCard
                          selected={f.profile_visibility === "private"}
                          onClick={() => setF({ ...f, profile_visibility: "private" })}
                          icon={<Lock className="size-4" />}
                          title="Private"
                          subtitle="Approval-first presence"
                        />
                      </div>
                    </fieldset>

                    <div>
                      <Label className="px-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Interests (optional)
                      </Label>
                      <p className="mt-0.5 px-1 text-xs text-muted-foreground">
                        Topics that personalize discovery on your Ping feed.
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {ONBOARDING_INTERESTS.map((interest) => {
                          const active = f.interests.includes(interest.id);
                          return (
                            <button
                              key={interest.id}
                              type="button"
                              aria-pressed={active}
                              onClick={() => toggleInterest(interest.id)}
                              className={`min-h-[36px] rounded-xl border px-3 py-1 text-xs font-semibold transition-colors ${
                                active
                                  ? "border-primary bg-primary/12 text-primary"
                                  : "border-border/75 bg-card text-muted-foreground hover:bg-secondary hover:text-foreground"
                              }`}
                            >
                              {interest.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <Label className="px-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Participation Pathways (optional)
                      </Label>
                      <p className="mt-0.5 px-1 text-xs text-muted-foreground">
                        Optional roles to highlight on your builder card.
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {PARTICIPATION_PATHWAYS.map((pathway) => {
                          const active = f.participation_pathways.includes(pathway.id);
                          return (
                            <button
                              key={pathway.id}
                              type="button"
                              aria-pressed={active}
                              onClick={() => togglePathway(pathway.id)}
                              className={`min-h-[36px] rounded-xl border px-3 py-1 text-xs font-semibold transition-colors ${
                                active
                                  ? "border-primary bg-primary/12 text-primary"
                                  : "border-border/75 bg-card text-muted-foreground hover:bg-secondary hover:text-foreground"
                              }`}
                            >
                              {pathway.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {!entitlements.evaluate("profile.advanced_customization").allowed && (
                      <FeatureGate featureKey="profile.advanced_customization" compact />
                    )}
                  </>
                )}

                <div className="flex justify-end pt-3 border-t border-border/60">
                  <Button
                    type="submit"
                    variant="hero"
                    className="min-h-[46px] rounded-2xl px-7 font-bold shadow-lift"
                    disabled={saving}
                  >
                    {saving ? "Saving…" : "Save profile"}
                  </Button>
                </div>
              </div>
            </form>
          )}

          {/* ── 2. CONNECTIONS & LINKS ── */}
          {activeSection === "connections" && user && (
            <div className="[&>*]:!mt-0">
              <ConnectionsEditor userId={user.id} />
            </div>
          )}

          {/* ── 3. PRIVACY & SAFETY ── */}
          {activeSection === "privacy" && (
            <div className="space-y-4">
              <div
                role="tablist"
                aria-label="Privacy controls"
                className="flex gap-1.5 rounded-2xl border border-border/70 bg-secondary/35 p-1"
              >
                {[
                  { id: "activity" as const, label: "Activity & Close Circle" },
                  {
                    id: "safety" as const,
                    label: `Blocked (${blockedUsers.length}) & Muted (${mutedUsers.length})`,
                  },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={privacySubTab === tab.id}
                    onClick={() => setPrivacySubTab(tab.id)}
                    className={`min-h-[40px] flex-1 rounded-xl px-3 text-xs font-bold transition-colors ${
                      privacySubTab === tab.id
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {privacySubTab === "activity" ? (
                <div className="space-y-4 [&>*]:!mt-0">
                  {user && <PingActivityPrivacy userId={user.id} />}
                  <section className="surface-card flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-border/75 p-5">
                    <div>
                      <p className="font-display text-base font-bold flex items-center gap-2">
                        <Users className="size-4 text-primary" /> Close Circle
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {closeCircleMembers.length} trusted{" "}
                        {closeCircleMembers.length === 1 ? "member" : "members"} for Close Circle
                        Moments.
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setCloseCircleOpen(true)}
                      className="min-h-[42px] rounded-xl text-xs font-semibold"
                    >
                      Manage Close Circle
                    </Button>
                  </section>
                  <DevicePermissionsPrivacyCard />
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2">
                  {/* Blocked Users Manager */}
                  <section className="surface-card rounded-3xl border border-border/75 p-5 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="font-display text-base font-bold flex items-center gap-2">
                          <ShieldBan className="size-4 text-primary" /> Blocked Users
                        </p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Blocked builders cannot message you or interact across private threads.
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-muted-foreground tabular-nums">
                        {blockedUsers.length}
                      </span>
                    </div>

                    {blockedUsers.length === 0 ? (
                      <p className="text-xs text-muted-foreground">
                        You haven&apos;t blocked anyone.
                      </p>
                    ) : (
                      <div className="divide-y divide-border/60">
                        {blockedUsers.map((entry) => {
                          const pName =
                            entry.profile?.display_name ||
                            entry.profile?.username ||
                            "Blocked user";
                          return (
                            <div
                              key={entry.blocked_id}
                              className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <FounderAvatar
                                  name={pName}
                                  src={entry.profile?.avatar_url}
                                  size="sm"
                                />
                                <div className="min-w-0">
                                  <p className="text-sm font-semibold truncate">{pName}</p>
                                  {entry.profile?.username && (
                                    <p className="text-xs text-muted-foreground truncate">
                                      @{entry.profile.username}
                                    </p>
                                  )}
                                </div>
                              </div>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={unblockUser.isPending}
                                onClick={() =>
                                  unblockUser.mutate(entry.blocked_id, {
                                    onSuccess: () => toast.success(`Unblocked ${pName}`),
                                    onError: (e: any) =>
                                      toast.error(e?.message || "Could not unblock user."),
                                  })
                                }
                                className="min-h-[36px] rounded-xl shrink-0"
                              >
                                Unblock
                              </Button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>

                  {/* Muted Accounts Manager */}
                  <section className="surface-card rounded-3xl border border-border/75 p-5 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="font-display text-base font-bold flex items-center gap-2">
                          <VolumeX className="size-4 text-primary" /> Muted Accounts
                        </p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Muted accounts stay quiet in your personal feed without blocking them.
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-muted-foreground tabular-nums">
                        {mutedUsers.length}
                      </span>
                    </div>

                    {mutedUsers.length === 0 ? (
                      <p className="text-xs text-muted-foreground">
                        You haven&apos;t muted any accounts.
                      </p>
                    ) : (
                      <div className="divide-y divide-border/60">
                        {mutedUsers.map((entry) => {
                          const pName =
                            entry.profile?.display_name ||
                            entry.profile?.username ||
                            "Muted account";
                          return (
                            <div
                              key={entry.muted_id}
                              className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <FounderAvatar
                                  name={pName}
                                  src={entry.profile?.avatar_url}
                                  size="sm"
                                />
                                <div className="min-w-0">
                                  <p className="text-sm font-semibold truncate">{pName}</p>
                                  {entry.profile?.username && (
                                    <p className="text-xs text-muted-foreground truncate">
                                      @{entry.profile.username}
                                    </p>
                                  )}
                                </div>
                              </div>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={unmuteUser.isPending || !user}
                                onClick={() =>
                                  user &&
                                  unmuteUser.mutate(
                                    { userId: user.id, targetUserId: entry.muted_id },
                                    {
                                      onSuccess: () => toast.success(`Unmuted ${pName}`),
                                      onError: (e: any) =>
                                        toast.error(e?.message || "Could not unmute user."),
                                    },
                                  )
                                }
                                className="min-h-[36px] rounded-xl shrink-0"
                              >
                                Unmute
                              </Button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                </div>
              )}
            </div>
          )}

          {/* ── 4. ACCOUNT & SECURITY ── */}
          {activeSection === "security" && (
            <div className="space-y-4">
              <div
                role="tablist"
                aria-label="Account and security sections"
                className="flex gap-1.5 rounded-2xl border border-border/70 bg-secondary/35 p-1"
              >
                {[
                  { id: "credentials" as const, label: "Sign-in & Data Export" },
                  { id: "danger" as const, label: "Session & Deletion" },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={securitySubTab === tab.id}
                    onClick={() => setSecuritySubTab(tab.id)}
                    className={`min-h-[40px] flex-1 rounded-xl px-3 text-xs font-bold transition-colors ${
                      securitySubTab === tab.id
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {securitySubTab === "credentials" ? (
                <div className="space-y-4">
                  {user?.app_metadata?.provider === "email" ? (
                    <form
                      onSubmit={changePw}
                      className="surface-card grid gap-4 rounded-3xl border border-border/75 p-5 sm:p-6"
                    >
                      <p className="font-display text-base font-bold">Change Password</p>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <Label htmlFor="cp" className="text-xs">
                            Current password
                          </Label>
                          <Input
                            id="cp"
                            type="password"
                            autoComplete="current-password"
                            value={pw.current}
                            onChange={(e) => setPw({ ...pw, current: e.target.value })}
                            className="mt-1.5 h-11 rounded-xl"
                          />
                        </div>
                        <div>
                          <Label htmlFor="np" className="text-xs">
                            New password
                          </Label>
                          <Input
                            id="np"
                            type="password"
                            autoComplete="new-password"
                            value={pw.next}
                            onChange={(e) => setPw({ ...pw, next: e.target.value })}
                            className="mt-1.5 h-11 rounded-xl"
                          />
                        </div>
                      </div>
                      <Button
                        type="submit"
                        variant="outline"
                        className="min-h-[42px] justify-self-start rounded-xl"
                      >
                        Change password
                      </Button>
                    </form>
                  ) : (
                    <section className="surface-card rounded-3xl border border-border/75 p-5">
                      <p className="font-display text-base font-bold flex items-center gap-2">
                        <ShieldCheck className="size-4 text-primary" /> Connected Sign-In Provider
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Signed in via{" "}
                        <span className="font-semibold capitalize text-foreground">
                          {String(user?.app_metadata?.provider ?? "OAuth")}
                        </span>{" "}
                        ({user?.email}). Password management is handled by your sign-in provider.
                      </p>
                    </section>
                  )}

                  {/* Account Data Export (Self-Service JSON Portability) */}
                  <section className="surface-card rounded-3xl border border-border/75 p-5 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                      <div>
                        <p className="font-display text-base font-bold flex items-center gap-2">
                          <Globe className="size-4 text-primary" /> Your Data &amp; Portability
                        </p>
                        <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                          Download a JSON archive of your Ping profile, Pings, Moments, connections,
                          Hub memberships, privacy preferences, and safety lists.
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isExportingData || !user}
                        onClick={() => void handleExportData()}
                        className="min-h-[42px] rounded-xl shrink-0 gap-1.5"
                      >
                        <Download className="size-4" />
                        {isExportingData ? "Preparing…" : "Export My Data"}
                      </Button>
                    </div>
                  </section>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="surface-card flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-border/75 p-5">
                    <div>
                      <p className="font-semibold text-sm">Signed in as</p>
                      <p className="text-xs text-muted-foreground">{user?.email}</p>
                    </div>
                    <Button variant="outline" onClick={signOut} className="min-h-[42px] rounded-xl">
                      Log out
                    </Button>
                  </div>

                  {/* Danger Zone: Account Deletion (Apple App Store Guideline 5.1.1(v)) */}
                  <div className="surface-card rounded-3xl p-5 border border-destructive/30 bg-destructive/5 space-y-4">
                    <div>
                      <p className="font-display text-base font-bold text-destructive flex items-center gap-2">
                        <ShieldAlert className="size-5" /> Danger Zone
                      </p>
                      <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                        Permanently delete your Ping account, profile, all published Pings,
                        comments, private conversations, and uploaded media. This action is
                        irreversible.
                      </p>
                    </div>

                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button
                          variant="destructive"
                          size="sm"
                          className="min-h-[42px] rounded-xl font-bold"
                        >
                          <Trash2 className="size-4 mr-1.5" /> Delete Account
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent className="rounded-3xl border border-destructive/30 bg-card">
                        <AlertDialogHeader>
                          <AlertDialogTitle className="font-display text-lg font-bold text-destructive flex items-center gap-2">
                            <ShieldAlert className="size-5" /> Permanently Delete Account?
                          </AlertDialogTitle>
                          <AlertDialogDescription className="text-xs text-muted-foreground leading-relaxed">
                            Are you absolutely sure? This will instantly and permanently erase your
                            account credentials, username, profile details, pings, comments, private
                            direct messages, and storage assets. There is no recovery.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter className="mt-4">
                          <AlertDialogCancel className="rounded-xl">Cancel</AlertDialogCancel>
                          <AlertDialogAction
                            onClick={handleDeleteAccount}
                            disabled={isDeletingAccount}
                            className="rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90 font-bold"
                          >
                            {isDeletingAccount ? "Deleting..." : "Yes, Delete Everything"}
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ── 5. NOTIFICATIONS & ALERTS ── */}
          {activeSection === "notifications" && (
            <div className="space-y-4">
              <div
                role="tablist"
                aria-label="Notification settings"
                className="flex gap-1.5 rounded-2xl border border-border/70 bg-secondary/35 p-1"
              >
                {[
                  { id: "preferences" as const, label: "Alert Preferences" },
                  { id: "device" as const, label: "Push Device & History" },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={notifSubTab === tab.id}
                    onClick={() => setNotifSubTab(tab.id)}
                    className={`min-h-[40px] flex-1 rounded-xl px-3 text-xs font-bold transition-colors ${
                      notifSubTab === tab.id
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="space-y-4 [&>*]:!mt-0">
                {notifSubTab === "preferences" ? (
                  <NotificationPreferencesCard userId={user?.id} />
                ) : (
                  <>
                    <MobilePushNotificationsCard userId={user?.id} />
                    <DevicePermissionsPrivacyCard />
                    <section className="surface-card rounded-3xl border border-border/75 p-5">
                      <Notifications compact />
                    </section>
                  </>
                )}
              </div>
            </div>
          )}

          {/* ── 6. APPEARANCE & DEVICE ── */}
          {activeSection === "appearance" && (
            <div className="space-y-4">
              <div
                role="tablist"
                aria-label="Appearance and device controls"
                className="flex gap-1.5 rounded-2xl border border-border/70 bg-secondary/35 p-1"
              >
                {[
                  { id: "theme" as const, label: "Theme & Language" },
                  { id: "device" as const, label: "Haptics & Platform Tools" },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={appearanceSubTab === tab.id}
                    onClick={() => setAppearanceSubTab(tab.id)}
                    className={`min-h-[40px] flex-1 rounded-xl px-3 text-xs font-bold transition-colors ${
                      appearanceSubTab === tab.id
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {appearanceSubTab === "theme" ? (
                <div className="space-y-4 [&>*]:!mt-0">
                  <AppearanceSettings />
                  <LanguageSettings />
                </div>
              ) : (
                <div className="space-y-4 [&>*]:!mt-0">
                  <SettingsGroupSection
                    title="Platform & Device Experience"
                    subtitle="Tactile haptic feedback, GRIOT AI permissions (private DMs permanently excluded), and developer integrations."
                  >
                    <HapticsPreferenceRow />
                    <Link
                      to="/griot"
                      className="flex min-h-[60px] items-center gap-3.5 px-4 py-3.5 transition-colors hover:bg-secondary/45"
                    >
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary/80 text-primary">
                        <Sparkles className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-foreground">
                          GRIOT AI Controls
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          Manage opt-in assistant preferences and privacy boundaries
                        </span>
                      </span>
                      <ChevronRight className="size-4 text-muted-foreground" />
                    </Link>
                    <Link
                      to="/developers"
                      className="flex min-h-[60px] items-center gap-3.5 px-4 py-3.5 transition-colors hover:bg-secondary/45"
                    >
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary/80 text-primary">
                        <Globe className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-foreground">
                          Developer Portal
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          OAuth apps, scoped API keys, and webhooks
                        </span>
                      </span>
                      <ChevronRight className="size-4 text-muted-foreground" />
                    </Link>
                  </SettingsGroupSection>
                  <DevicePermissionsPrivacyCard />
                </div>
              )}
            </div>
          )}

          {/* ── 7. MEMBERSHIP & DOT WALLET ── */}
          {activeSection === "membership" && (
            <div className="space-y-4">
              <section
                data-testid="settings-membership-card"
                aria-label="Membership and usage overview"
                className="surface-card rounded-3xl border border-border/75 p-5 sm:p-6 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      Membership &amp; Entitlements
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <AccountTierBadge tier={entitlements.effectiveTier} size="md" />
                      <h2 className="font-display text-xl font-extrabold">
                        {MEMBERSHIP_TIER_META[entitlements.effectiveTier].label}
                      </h2>
                      <span className="text-xs font-semibold text-primary">
                        · {MEMBERSHIP_STATUS_META[entitlements.status].label}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {MEMBERSHIP_TIER_META[entitlements.effectiveTier].summary}
                    </p>
                  </div>
                  <Button asChild size="sm" variant="hero" className="min-h-[40px] rounded-full px-4 text-xs font-bold">
                    <Link to="/upgrades">
                      {entitlements.effectiveTier === "standard"
                        ? "Compare Plans & Upgrade"
                        : "Manage Membership"}
                    </Link>
                  </Button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                  <div className="rounded-2xl bg-secondary/45 px-3 py-2.5">
                    <span className="text-[10px] text-muted-foreground block">Expiry</span>
                    <span className="font-semibold inline-flex items-center gap-1 mt-0.5">
                      <CalendarClock className="size-3 text-primary" />
                      {entitlements.expiresAt
                        ? format(new Date(entitlements.expiresAt), "MMM d, yyyy")
                        : "No expiry"}
                    </span>
                  </div>
                  <div className="rounded-2xl bg-secondary/45 px-3 py-2.5">
                    <span className="text-[10px] text-muted-foreground block">Profile Links</span>
                    <span className="font-semibold tabular-nums mt-0.5 block">
                      {getFeatureQuotaLimit(
                        "profile.advanced_customization",
                        entitlements.effectiveTier,
                      ) ?? "Unlimited"}
                    </span>
                  </div>
                  <div className="rounded-2xl bg-secondary/45 px-3 py-2.5">
                    <span className="text-[10px] text-muted-foreground block">
                      Analytics Window
                    </span>
                    <span className="font-semibold tabular-nums mt-0.5 block">
                      {getFeatureQuotaLimit("analytics.advanced", entitlements.effectiveTier) ?? 7}{" "}
                      days
                    </span>
                  </div>
                  <div className="rounded-2xl bg-secondary/45 px-3 py-2.5">
                    <span className="text-[10px] text-muted-foreground block">Scheduling</span>
                    <span className="font-semibold mt-0.5 block">
                      {entitlements.evaluate("content.scheduling").allowed
                        ? "Enabled"
                        : "Builder Plus"}
                    </span>
                  </div>
                </div>

                {entitlements.grants.length > 0 && (
                  <p className="text-[11px] text-muted-foreground">
                    Active administrative overrides: {entitlements.grants.length}
                  </p>
                )}
              </section>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Link
                  to="/balance"
                  className="surface-card flex items-center justify-between gap-3 rounded-2xl border border-border/75 p-4 transition-colors hover:border-primary/50"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex size-10 items-center justify-center rounded-xl bg-secondary text-primary">
                      <Coins className="size-4" />
                    </span>
                    <div>
                      <p className="text-xs text-muted-foreground">DOT Wallet Balance</p>
                      <p className="font-display text-lg font-extrabold tabular-nums">
                        {(dotSummary?.wallet.balance ?? 0).toLocaleString()} DOT
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="size-4 text-muted-foreground" />
                </Link>
                <Link
                  to="/analytics"
                  className="surface-card flex items-center justify-between gap-3 rounded-2xl border border-border/75 p-4 transition-colors hover:border-primary/50"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex size-10 items-center justify-center rounded-xl bg-secondary text-primary">
                      <BarChart3 className="size-4" />
                    </span>
                    <div>
                      <p className="text-xs text-muted-foreground">Creator Insights</p>
                      <p className="font-display text-lg font-extrabold">Analytics</p>
                    </div>
                  </div>
                  <ChevronRight className="size-4 text-muted-foreground" />
                </Link>
              </div>
            </div>
          )}

          {/* ── 8. HELP, ABOUT & LEGAL ── */}
          {activeSection === "help" && (
            <div className="[&>*]:!mt-0">
              <SettingsGroupSection
                data-testid="settings-help-about-section"
                title="Help, About & Legal"
                subtitle="Privacy commitments, terms of service, account security, and Ping support."
              >
                <Link
                  to="/privacy"
                  className="flex min-h-[58px] items-center gap-3.5 px-4 py-3 transition-colors hover:bg-secondary/45"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-secondary/80 text-primary">
                    <Shield className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1 text-sm font-semibold text-foreground">
                    Privacy Policy &amp; Data Protection
                  </span>
                  <ChevronRight className="size-4 text-muted-foreground" />
                </Link>
                <Link
                  to="/terms"
                  className="flex min-h-[58px] items-center gap-3.5 px-4 py-3 transition-colors hover:bg-secondary/45"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-secondary/80 text-primary">
                    <FileText className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1 text-sm font-semibold text-foreground">
                    Terms of Service &amp; EULA
                  </span>
                  <ChevronRight className="size-4 text-muted-foreground" />
                </Link>
                <a
                  href="mailto:support@justping.cv?subject=Ping%20Support%20Request"
                  className="flex min-h-[58px] items-center gap-3.5 px-4 py-3 transition-colors hover:bg-secondary/45"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-secondary/80 text-primary">
                    <Mail className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-foreground">
                      Contact Support
                    </span>
                    <span className="block text-xs text-muted-foreground">support@justping.cv</span>
                  </span>
                  <ChevronRight className="size-4 text-muted-foreground" />
                </a>
                <Link
                  to="/download"
                  className="flex min-h-[58px] items-center gap-3.5 px-4 py-3 transition-colors hover:bg-secondary/45"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-secondary/80 text-primary">
                    <Smartphone className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1 text-sm font-semibold text-foreground">
                    About Ping &amp; Mobile Apps
                  </span>
                  <ChevronRight className="size-4 text-muted-foreground" />
                </Link>
                <Link
                  to="/welcome"
                  className="flex min-h-[58px] items-center gap-3.5 px-4 py-3 transition-colors hover:bg-secondary/45"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-secondary/80 text-primary">
                    <HelpCircle className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1 text-sm font-semibold text-foreground">
                    Product Guide &amp; Welcome Tour
                  </span>
                  <ChevronRight className="size-4 text-muted-foreground" />
                </Link>
                <SettingsGroupRow
                  icon={<Info className="size-4 text-primary" />}
                  title="Ping by DOT"
                  subtitle="Core messaging, safety, and account controls always remain Standard."
                />
              </SettingsGroupSection>
            </div>
          )}

          {/* Bottom Previous / Next Category Footer */}
          {adjacent && (
            <nav
              aria-label="Adjacent settings categories"
              className="flex items-center justify-between gap-3 border-t border-border/60 pt-4"
            >
              <button
                type="button"
                onClick={() => selectSection(adjacent.prev.id)}
                className="flex min-h-[48px] flex-1 items-center gap-2 rounded-2xl border border-border/75 bg-card px-3.5 py-2 text-left transition-colors hover:border-primary/50"
              >
                <ChevronLeft className="size-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0">
                  <span className="block text-[10px] uppercase tracking-wider text-muted-foreground">
                    Previous
                  </span>
                  <span className="block truncate text-xs font-bold text-foreground">
                    {adjacent.prev.title}
                  </span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => selectSection(adjacent.next.id)}
                className="flex min-h-[48px] flex-1 items-center justify-end gap-2 rounded-2xl border border-border/75 bg-card px-3.5 py-2 text-right transition-colors hover:border-primary/50"
              >
                <span className="min-w-0">
                  <span className="block text-[10px] uppercase tracking-wider text-muted-foreground">
                    Next
                  </span>
                  <span className="block truncate text-xs font-bold text-foreground">
                    {adjacent.next.title}
                  </span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
              </button>
            </nav>
          )}
        </div>
      )}

      <CloseCircleDialog open={closeCircleOpen} onOpenChange={setCloseCircleOpen} />
    </div>
  );
}
