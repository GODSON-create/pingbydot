import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  Bell,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Download,
  Heart,
  MessageCircle,
  Radio,
  Settings2,
  Sparkles,
  Trash2,
  UserPlus,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { SwipeableNotificationItem } from "@/components/notifications/SwipeableNotificationItem";
import { Button } from "@/components/ui/button";
import {
  setDeviceNotificationMuted,
  useDeviceNotificationMuted,
} from "@/lib/device-privacy";
import {
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_SOUNDS,
  buildNotificationExportFilename,
  clearStoredPushAlerts,
  filterPushAlertsByCategory,
  formatExactPushTimestamp,
  formatRelativePushTimestamp,
  getNotificationCategoryLabel,
  getNotificationSoundOption,
  hydrateStoredPushAlerts,
  markAllPushAlertsRead,
  markPushAlertRead,
  playChimePreview,
  removePushAlert,
  resolvePushAlertCategory,
  serializePushAlertsToCsv,
  serializePushAlertsToJson,
  setNotificationSound,
  usePushNotificationState,
  type IncomingPushAlert,
  type NotificationCategory,
  type NotificationExportFormat,
  type NotificationSoundId,
  type PushCategoryFilter,
} from "@/lib/push-notifications";
import { buildInternalNavigateOptions } from "@/lib/site";
import { cn } from "@/lib/utils";

export type PushNotificationFilter = PushCategoryFilter;

export interface NotificationsProps {
  /** Optional callback invoked after an alert routes the user (e.g., closing a drawer/sheet). */
  onNavigate?: () => void;
  /** Optional callback invoked after Mark all read completes (e.g., auto-collapsing a drawer/sheet). */
  onAfterMarkAllRead?: () => void;
  /** Optional custom navigation handler (defaults to TanStack Router navigation). */
  navigateTo?: (path: string) => void;
  /** Optional initial alerts (useful for testing or standalone embedding). */
  initialAlerts?: IncomingPushAlert[];
  /** Compact mode for embedding inside drawers or settings cards. */
  compact?: boolean;
  className?: string;
}

const FILTER_OPTIONS: readonly { id: PushNotificationFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "unread", label: "Unread" },
  ...NOTIFICATION_CATEGORIES,
];

function getAlertIcon(kind: IncomingPushAlert["kind"], category: NotificationCategory) {
  if (category === "promotional") {
    return Sparkles;
  }
  switch (kind) {
    case "message":
    case "reply":
    case "comment":
      return MessageCircle;
    case "follow":
      return UserPlus;
    case "like":
    case "reaction":
      return Heart;
    case "hub_activity":
    case "event":
      return Radio;
    case "system":
      return Settings2;
    default:
      return Bell;
  }
}

function getCategoryBadgeClasses(category: NotificationCategory, read: boolean): string {
  if (read) {
    return "bg-muted text-muted-foreground";
  }
  switch (category) {
    case "social":
      return "bg-primary/15 text-primary";
    case "promotional":
      return "bg-amber-500/15 text-amber-800 dark:text-amber-300";
    case "system":
    default:
      return "bg-secondary text-foreground/80";
  }
}

function getAlertCategory(alert: IncomingPushAlert): NotificationCategory {
  return (
    alert.category ??
    resolvePushAlertCategory(alert.kind, alert.data?.["category"], alert.channelId)
  );
}

const RELATIVE_TIME_TICK_MS = 30_000;
const NOTIFICATIONS_PAGE_SIZE = 8;

export function Notifications({
  onNavigate,
  onAfterMarkAllRead,
  navigateTo,
  initialAlerts,
  compact = false,
  className,
}: NotificationsProps) {
  const routerNavigate = useNavigate();
  const pushState = usePushNotificationState();
  const deviceMuted = useDeviceNotificationMuted();
  const [filter, setFilter] = useState<PushNotificationFilter>("all");
  const [page, setPage] = useState(1);
  const [hydrated, setHydrated] = useState(false);
  const [clearedInitial, setClearedInitial] = useState(false);
  const [localReadIds, setLocalReadIds] = useState<Record<string, true>>({});
  const [localRemovedIds, setLocalRemovedIds] = useState<Record<string, true>>({});
  const [revealedAlertId, setRevealedAlertId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    hydrateStoredPushAlerts();
    setHydrated(true);
    setNowMs(Date.now());
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, RELATIVE_TIME_TICK_MS);
    return () => window.clearInterval(timer);
  }, []);

  const alerts = useMemo(() => {
    const base =
      !clearedInitial && initialAlerts && initialAlerts.length > 0 && pushState.alerts.length === 0
        ? initialAlerts
        : pushState.alerts;

    return base
      .filter((alert) => !localRemovedIds[alert.id])
      .map((alert) => ({
        ...alert,
        category: getAlertCategory(alert),
        read: localReadIds[alert.id] ? true : alert.read,
      }));
  }, [clearedInitial, initialAlerts, localReadIds, localRemovedIds, pushState.alerts]);

  const unreadCount = useMemo(() => alerts.filter((a) => !a.read).length, [alerts]);

  const filteredAlerts = useMemo(
    () => filterPushAlertsByCategory(alerts, filter),
    [alerts, filter],
  );

  const totalPages = Math.max(1, Math.ceil(filteredAlerts.length / NOTIFICATIONS_PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginatedAlerts = useMemo(() => {
    const start = (currentPage - 1) * NOTIFICATIONS_PAGE_SIZE;
    return filteredAlerts.slice(start, start + NOTIFICATIONS_PAGE_SIZE);
  }, [currentPage, filteredAlerts]);

  useEffect(() => {
    setPage(1);
  }, [filter]);

  const handleMarkRead = (alertId: string) => {
    setLocalReadIds((prev) => (prev[alertId] ? prev : { ...prev, [alertId]: true }));
    markPushAlertRead(alertId);
  };

  const handleMarkAllRead = () => {
    setLocalReadIds((prev) => {
      const next = { ...prev };
      for (const alert of alerts) {
        next[alert.id] = true;
      }
      return next;
    });
    markAllPushAlertsRead();
    onAfterMarkAllRead?.();
  };

  const handleRemoveAlert = (alertId: string) => {
    setRevealedAlertId((prev) => (prev === alertId ? null : prev));
    setLocalRemovedIds((prev) => ({ ...prev, [alertId]: true }));
    removePushAlert(alertId);
  };

  const handleClearAll = async () => {
    setClearedInitial(true);
    setLocalReadIds({});
    setLocalRemovedIds({});
    setRevealedAlertId(null);
    setFilter("all");
    await clearStoredPushAlerts();
    toast.success("Notification history cleared");
  };

  const handleExportHistory = (format: NotificationExportFormat) => {
    if (alerts.length === 0) return;
    try {
      const content =
        format === "json" ? serializePushAlertsToJson(alerts) : serializePushAlertsToCsv(alerts);
      const mimeType =
        format === "json" ? "application/json;charset=utf-8" : "text/csv;charset=utf-8";
      const filename = buildNotificationExportFilename(format);
      const blob = new Blob([content], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success(
        `Exported ${alerts.length} ${alerts.length === 1 ? "notification" : "notifications"} as ${format.toUpperCase()}`,
      );
    } catch {
      toast.error(`Couldn't export notification history as ${format.toUpperCase()}`);
    }
  };

  const handleOpenAlert = (alert: IncomingPushAlert) => {
    if (!alert.read) {
      handleMarkRead(alert.id);
    }
    if (alert.route) {
      if (navigateTo) {
        navigateTo(alert.route);
      } else {
        void routerNavigate(buildInternalNavigateOptions(alert.route) as any);
      }
      onNavigate?.();
    }
  };

  const [previewingSound, setPreviewingSound] = useState(false);

  const selectedSound = pushState.selectedSound;
  const selectedSoundOption = useMemo(
    () => getNotificationSoundOption(selectedSound),
    [selectedSound],
  );

  const handleSelectSound = async (nextSound: NotificationSoundId) => {
    const saved = await setNotificationSound(nextSound);
    if (saved !== "silent") {
      setPreviewingSound(true);
      await playChimePreview(saved);
      window.setTimeout(() => setPreviewingSound(false), 380);
    }
  };

  const handlePreviewSound = async () => {
    if (selectedSound === "silent") return;
    setPreviewingSound(true);
    await playChimePreview(selectedSound);
    window.setTimeout(() => setPreviewingSound(false), 380);
  };

  const activeFilterLabel =
    FILTER_OPTIONS.find((option) => option.id === filter)?.label ?? "matching";

  return (
    <section
      aria-label="Received push notifications"
      data-testid="push-notifications-list"
      data-hydrated={hydrated ? "true" : "false"}
      className={cn(
        compact ? "space-y-3" : "surface-card rounded-3xl p-5 sm:p-6 space-y-4",
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="font-display text-sm font-bold text-foreground flex items-center gap-2">
            <Bell className="size-4 text-primary" />
            <span>Push Alerts</span>
          </h2>
          {unreadCount > 0 && (
            <span
              data-testid="push-notifications-unread-count"
              className="rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-semibold text-primary"
            >
              {unreadCount} unread
            </span>
          )}
        </div>

        {alerts.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {unreadCount > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleMarkAllRead}
                className="h-7 rounded-lg px-2 text-[11px] text-primary hover:text-primary"
              >
                <CheckCheck className="size-3.5 mr-1" />
                Mark all read
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-testid="push-notifications-export-json"
              onClick={() => handleExportHistory("json")}
              aria-label="Export notification history as JSON"
              className="h-7 rounded-lg border-border/70 px-2 text-[11px] font-semibold text-muted-foreground hover:text-foreground"
            >
              <Download className="size-3 mr-1" />
              JSON
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-testid="push-notifications-export-csv"
              onClick={() => handleExportHistory("csv")}
              aria-label="Export notification history as CSV"
              className="h-7 rounded-lg border-border/70 px-2 text-[11px] font-semibold text-muted-foreground hover:text-foreground"
            >
              <Download className="size-3 mr-1" />
              CSV
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-testid="push-notifications-clear-all"
              onClick={() => void handleClearAll()}
              className="h-7 rounded-lg border-border/70 px-2.5 text-[11px] font-semibold text-muted-foreground hover:border-destructive/40 hover:bg-destructive/10 hover:text-destructive"
            >
              <Trash2 className="size-3.5 mr-1" />
              Clear All
            </Button>
          </div>
        )}
      </div>

      <div
        data-testid="push-sound-selector-bar"
        className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border/60 bg-secondary/35 px-3 py-2"
      >
        <div className="flex items-center gap-2 min-w-0">
          {selectedSound === "silent" ? (
            <VolumeX className="size-3.5 shrink-0 text-muted-foreground" />
          ) : (
            <Volume2 className="size-3.5 shrink-0 text-primary" />
          )}
          <label
            htmlFor="push-alert-sound-select"
            className="text-xs font-medium text-foreground shrink-0"
          >
            Alert chime
          </label>
        </div>

        <div className="flex items-center gap-1.5">
          <select
            id="push-alert-sound-select"
            data-testid="push-sound-select"
            aria-label="Notification alert chime"
            value={selectedSound}
            onChange={(e) => void handleSelectSound(e.target.value as NotificationSoundId)}
            className="h-7 rounded-lg border border-border/70 bg-background px-2 text-xs font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {NOTIFICATION_SOUNDS.map((sound) => (
              <option key={sound.id} value={sound.id}>
                {sound.label}
              </option>
            ))}
          </select>
          <Button
            type="button"
            variant="outline"
            size="sm"
            data-testid="push-sound-preview-btn"
            disabled={selectedSound === "silent" || deviceMuted}
            onClick={() => void handlePreviewSound()}
            aria-label={`Preview ${selectedSoundOption.label} chime`}
            className="h-7 rounded-lg border-border/70 px-2.5 text-[11px] font-medium"
          >
            {previewingSound ? "Playing…" : "Preview"}
          </Button>
          <Button
            type="button"
            variant={deviceMuted ? "secondary" : "outline"}
            size="sm"
            data-testid="push-device-mute-toggle"
            aria-pressed={deviceMuted}
            onClick={() => {
              const next = setDeviceNotificationMuted(!deviceMuted);
              toast.success(next ? "Muted alerts on this device" : "Unmuted alerts on this device");
            }}
            className="h-7 rounded-lg border-border/70 px-2.5 text-[11px] font-medium"
          >
            {deviceMuted ? "Muted on device" : "Mute device"}
          </Button>
        </div>
      </div>

      {alerts.length > 0 && (
        <div
          role="tablist"
          aria-label="Filter notifications by category"
          data-testid="push-category-filter-chips"
          className="flex flex-wrap items-center gap-1.5"
        >
          {FILTER_OPTIONS.map((option) => {
            const active = filter === option.id;
            const count = filterPushAlertsByCategory(alerts, option.id).length;
            return (
              <button
                key={option.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`push-filter-chip-${option.id}`}
                onClick={() => setFilter(option.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                  active
                    ? "border-primary bg-primary text-primary-foreground shadow-xs"
                    : "border-border/60 bg-secondary/70 text-muted-foreground hover:border-border hover:text-foreground",
                )}
              >
                <span>{option.label}</span>
                {option.id !== "all" && count > 0 && (
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.25 text-[10px] font-semibold leading-tight",
                      active
                        ? "bg-primary-foreground/20 text-primary-foreground"
                        : "bg-background/80 text-foreground/75",
                    )}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {alerts.length === 0 ? (
        <div
          data-testid="push-notifications-empty"
          className="rounded-2xl border border-border/60 bg-card/40 px-5 py-7 text-center"
        >
          <Bell className="mx-auto size-7 text-muted-foreground/45" />
          <p className="mt-2.5 text-sm font-semibold text-foreground">No push alerts yet</p>
          <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
            Push notifications received on this device are saved here so you can review or revisit
            them anytime.
          </p>
        </div>
      ) : filteredAlerts.length === 0 ? (
        <div
          data-testid="push-notifications-filtered-empty"
          className="rounded-2xl border border-border/60 bg-card/40 px-5 py-6 text-center space-y-2.5"
        >
          <p className="text-xs font-medium text-muted-foreground">
            No {activeFilterLabel.toLowerCase()} notifications right now.
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setFilter("all")}
            className="h-7 rounded-full px-3 text-[11px]"
          >
            Show all
          </Button>
        </div>
      ) : (
        <>
          <ul role="list" className="space-y-2">
            {paginatedAlerts.map((alert) => {
            const category = getAlertCategory(alert);
            const categoryLabel = getNotificationCategoryLabel(category);
            const Icon = getAlertIcon(alert.kind, category);
            return (
              <SwipeableNotificationItem
                key={alert.id}
                alertId={alert.id}
                alertTitle={alert.title}
                read={alert.read}
                category={category}
                isRevealed={revealedAlertId === alert.id}
                onRevealChange={setRevealedAlertId}
                onDelete={handleRemoveAlert}
                cardClassName={cn(
                  alert.read
                    ? "border-border/50 bg-muted/35 opacity-75 hover:opacity-100 hover:bg-muted/55"
                    : "border-primary/45 bg-primary/[0.08] shadow-xs hover:bg-primary/[0.12]",
                )}
              >
                <button
                  type="button"
                  onClick={() => handleOpenAlert(alert)}
                  data-testid={`push-alert-trigger-${alert.id}`}
                  aria-label={`${alert.title} (${categoryLabel}, ${alert.read ? "Read" : "Unread"})`}
                  className="flex min-w-0 flex-1 items-start gap-3 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <div className="relative mt-0.5 shrink-0">
                    <div
                      className={cn(
                        "flex size-8 items-center justify-center rounded-full transition-colors",
                        alert.read
                          ? "bg-muted text-muted-foreground/80"
                          : category === "promotional"
                            ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                            : "bg-primary/15 text-primary",
                      )}
                    >
                      <Icon className="size-4" />
                    </div>
                    {!alert.read && (
                      <span
                        data-testid={`push-alert-unread-dot-${alert.id}`}
                        aria-hidden="true"
                        className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-primary ring-2 ring-background"
                      />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p
                        className={cn(
                          "truncate text-xs transition-colors",
                          alert.read
                            ? "font-medium text-muted-foreground"
                            : "font-bold text-foreground",
                        )}
                      >
                        {alert.title}
                      </p>
                      {!alert.read && (
                        <span
                          aria-label="Unread"
                          className="shrink-0 rounded-full bg-primary/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary"
                        >
                          New
                        </span>
                      )}
                    </div>
                    {alert.body && (
                      <p
                        className={cn(
                          "mt-1 text-xs leading-relaxed line-clamp-2 transition-colors",
                          alert.read ? "text-muted-foreground/80" : "text-foreground/85",
                        )}
                      >
                        {alert.body}
                      </p>
                    )}
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                      <span
                        data-testid={`push-alert-category-${alert.id}`}
                        className={cn(
                          "rounded-md px-1.5 py-0.5 text-[10px] font-semibold leading-none",
                          getCategoryBadgeClasses(category, alert.read),
                        )}
                      >
                        {categoryLabel}
                      </span>
                      <span aria-hidden="true">·</span>
                      <time
                        dateTime={alert.receivedAt}
                        title={formatExactPushTimestamp(alert.receivedAt)}
                        data-testid={`push-alert-time-${alert.id}`}
                      >
                        {formatRelativePushTimestamp(alert.receivedAt, nowMs)}
                      </time>
                      {alert.read && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span
                            data-testid={`push-alert-read-label-${alert.id}`}
                            className="font-medium text-muted-foreground/80"
                          >
                            Read
                          </span>
                        </>
                      )}
                      {alert.route && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-primary">Open</span>
                        </>
                      )}
                    </div>
                  </div>
                </button>

                <div className="flex shrink-0 items-center gap-0.5" data-swipe-ignore="true">
                  {!alert.read && (
                    <button
                      type="button"
                      onClick={() => handleMarkRead(alert.id)}
                      aria-label={`Mark "${alert.title}" as read`}
                      title="Mark as read"
                      className="flex size-7 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                    >
                      <Check className="size-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleRemoveAlert(alert.id)}
                    aria-label={`Remove notification "${alert.title}"`}
                    title="Remove notification"
                    className="flex size-7 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-destructive"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
              </SwipeableNotificationItem>
            );
          })}
          </ul>
          {totalPages > 1 && (
            <nav
              aria-label="Notification pages"
              data-testid="push-notifications-pagination"
              className="flex items-center justify-between gap-2 border-t border-border/60 pt-3"
            >
              <Button
                type="button"
                variant="outline"
                size="sm"
                data-testid="push-notifications-prev-page"
                disabled={currentPage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="min-h-[38px] rounded-xl px-3 text-xs font-semibold"
              >
                <ChevronLeft className="size-3.5 mr-1" />
                Previous
              </Button>
              <span className="text-xs font-medium text-muted-foreground tabular-nums">
                Page {currentPage} of {totalPages}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                data-testid="push-notifications-next-page"
                disabled={currentPage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="min-h-[38px] rounded-xl px-3 text-xs font-semibold"
              >
                Next
                <ChevronRight className="size-3.5 ml-1" />
              </Button>
            </nav>
          )}
        </>
      )}
    </section>
  );
}
