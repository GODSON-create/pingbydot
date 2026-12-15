import { useCallback, useEffect, useState } from "react";
import {
  Bell,
  BellOff,
  Camera,
  Database,
  Mic,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  clearNonAuthLocalCache,
  formatStorageByteEstimate,
  inspectDevicePermissions,
  inspectLocalStoragePrivacy,
  requestContextualPermission,
  setDeviceNotificationMuted,
  useDeviceNotificationMuted,
  type DevicePermissionKey,
  type DevicePermissionSnapshot,
  type DevicePermissionStatus,
  type LocalStoragePrivacySummary,
} from "@/lib/device-privacy";
import { cn } from "@/lib/utils";

function statusBadgeMeta(status: DevicePermissionStatus): { label: string; className: string } {
  switch (status) {
    case "granted":
      return {
        label: "Allowed",
        className: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
      };
    case "denied":
      return {
        label: "Blocked",
        className: "bg-destructive/15 text-destructive border-destructive/30",
      };
    case "prompt":
      return {
        label: "Ask when used",
        className: "bg-primary/10 text-primary border-primary/25",
      };
    default:
      return {
        label: "Unavailable",
        className: "bg-muted text-muted-foreground border-border/70",
      };
  }
}

export function DevicePermissionsPrivacyCard({
  compact = false,
  className,
}: {
  compact?: boolean;
  className?: string;
}) {
  const deviceMuted = useDeviceNotificationMuted();
  const [permissions, setPermissions] = useState<DevicePermissionSnapshot>({
    notifications: "prompt",
    microphone: "prompt",
    camera: "prompt",
  });
  const [requestingKey, setRequestingKey] = useState<DevicePermissionKey | null>(null);
  const [storageSummary, setStorageSummary] = useState<LocalStoragePrivacySummary>(() =>
    inspectLocalStoragePrivacy(),
  );

  const refreshState = useCallback(async () => {
    const [nextPerms] = await Promise.all([inspectDevicePermissions()]);
    setPermissions(nextPerms);
    setStorageSummary(inspectLocalStoragePrivacy());
  }, []);

  useEffect(() => {
    void refreshState();
  }, [refreshState]);

  const handleRequestPermission = async (key: DevicePermissionKey, label: string) => {
    setRequestingKey(key);
    try {
      const next = await requestContextualPermission(key);
      setPermissions((prev) => ({ ...prev, [key]: next }));
      if (next === "granted") {
        toast.success(`${label} permission granted on this device`);
      } else if (next === "denied") {
        toast.error(
          `${label} permission is blocked. You can re-enable it anytime in your browser or OS settings.`,
        );
      } else if (next === "unsupported") {
        toast.info(`${label} permission is not supported in this browser.`);
      }
    } finally {
      setRequestingKey(null);
    }
  };

  const handleClearCache = () => {
    const result = clearNonAuthLocalCache();
    setStorageSummary(inspectLocalStoragePrivacy());
    toast.success(
      `Cleared ${result.removedKeys} cached ${result.removedKeys === 1 ? "item" : "items"} (your sign-in session was kept safe).`,
    );
  };

  const permissionItems: Array<{
    key: DevicePermissionKey;
    label: string;
    context: string;
    icon: typeof Bell;
  }> = [
    {
      key: "notifications",
      label: "Notifications",
      context: "Only requested when you enable alerts for messages, replies, or Hubs.",
      icon: Bell,
    },
    {
      key: "microphone",
      label: "Microphone",
      context: "Only used when you tap to record a voice note in Chats or Hubs.",
      icon: Mic,
    },
    {
      key: "camera",
      label: "Camera",
      context: "Only used when you capture a photo or video for a Ping, Moment, or Clip.",
      icon: Camera,
    },
  ];

  return (
    <section
      aria-label="Device permissions and storage privacy"
      data-testid="device-permissions-privacy-card"
      className={cn(
        "surface-card rounded-3xl border border-border/75",
        compact ? "p-4 space-y-4" : "p-5 sm:p-6 space-y-5",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-sm sm:text-base font-bold text-foreground flex items-center gap-2">
            <ShieldCheck className="size-4 text-primary shrink-0" />
            <span>Device Permissions &amp; Storage Privacy</span>
          </h3>
          <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
            Ping never prompts for hardware permissions on launch. Grant or review access here only
            when you need it, and inspect what is stored locally on this device.
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => void refreshState()}
          aria-label="Refresh device permission status"
          title="Refresh status"
          className="size-8 rounded-full shrink-0"
        >
          <RefreshCw className="size-3.5 text-muted-foreground" />
        </Button>
      </div>

      {/* Per-device notification mute override */}
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-border/70 bg-secondary/35 px-3.5 py-3">
        <div className="flex items-start gap-2.5 min-w-0">
          {deviceMuted ? (
            <BellOff className="size-4 text-muted-foreground shrink-0 mt-0.5" />
          ) : (
            <Bell className="size-4 text-primary shrink-0 mt-0.5" />
          )}
          <div className="min-w-0">
            <p className="text-xs font-semibold text-foreground">
              Mute alerts on this device only
            </p>
            <p className="text-[11px] text-muted-foreground leading-relaxed">
              Silences notification chimes and floating chat sounds on this device without changing
              your account-wide notification preferences.
            </p>
          </div>
        </div>
        <Switch
          data-testid="device-mute-override-switch"
          aria-label="Mute alerts on this device only"
          checked={deviceMuted}
          onCheckedChange={(checked) => {
            setDeviceNotificationMuted(checked);
            toast.success(
              checked
                ? "Alerts muted on this device"
                : "Device alert sounds restored",
            );
          }}
        />
      </div>

      {/* Contextual permissions list */}
      <div className="space-y-2">
        <p className="px-1 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
          Contextual Device Permissions
        </p>
        <div className="space-y-2">
          {permissionItems.map((item) => {
            const Icon = item.icon;
            const status = permissions[item.key];
            const badge = statusBadgeMeta(status);
            return (
              <div
                key={item.key}
                data-testid={`device-permission-row-${item.key}`}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/65 bg-card/60 px-3.5 py-3"
              >
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-secondary/80 text-primary">
                    <Icon className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-semibold text-foreground">{item.label}</span>
                      <span
                        data-testid={`device-permission-status-${item.key}`}
                        className={cn(
                          "inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                          badge.className,
                        )}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-muted-foreground leading-snug">
                      {item.context}
                    </p>
                  </div>
                </div>

                {status === "prompt" && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    data-testid={`device-permission-request-${item.key}`}
                    disabled={requestingKey === item.key}
                    onClick={() => void handleRequestPermission(item.key, item.label)}
                    className="h-8 rounded-xl px-3 text-xs font-semibold shrink-0"
                  >
                    {requestingKey === item.key ? "Requesting…" : "Allow"}
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* On-device storage transparency & cache clear */}
      <div
        data-testid="device-storage-privacy-summary"
        className="rounded-2xl border border-border/65 bg-secondary/25 p-3.5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Database className="size-4 text-primary shrink-0" />
            <p className="text-xs font-semibold text-foreground">On-Device Storage Transparency</p>
          </div>
          <span className="text-[11px] font-mono text-muted-foreground tabular-nums">
            {storageSummary.cacheKeys} cache · {storageSummary.authKeys} session ·{" "}
            {formatStorageByteEstimate(storageSummary.estimatedBytes)}
          </span>
        </div>

        <p className="text-[11px] text-muted-foreground leading-relaxed">
          Ping stores your offline snapshots, chat drafts, theme preference, and floating launcher
          position locally on this device. Clearing local cache keeps your active sign-in session
          intact.
        </p>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-muted-foreground">
            {storageSummary.cacheKeys > 0
              ? `${storageSummary.cacheKeys} local cache ${storageSummary.cacheKeys === 1 ? "entry" : "entries"} stored`
              : "No extra local cache stored"}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            data-testid="device-storage-clear-cache"
            disabled={storageSummary.cacheKeys === 0}
            onClick={handleClearCache}
            className="h-8 rounded-xl px-3 text-xs font-semibold gap-1.5"
          >
            <Trash2 className="size-3.5" />
            Clear local cache
          </Button>
        </div>
      </div>
    </section>
  );
}
