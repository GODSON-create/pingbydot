import { useState } from "react";
import { toast } from "sonner";
import { Eye, Shield, Activity, Clock, MessageSquareLock, Timer } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { useUserPrivacy, type DmPermission } from "@/lib/privacy";
import {
  CHAT_RETENTION_POLICIES,
  formatStorageBytes,
  isPolicyAllowedByMax,
  useMyChatRetentionEntitlement,
  useSetDefaultChatRetention,
  type ChatRetentionPolicy,
} from "@/lib/chat-retention";
import { cn } from "@/lib/utils";
import { SettingsGroupRow, SettingsGroupSection } from "@/components/creation/CreationPrimitives";
import { FeatureGate } from "@/components/entitlements/FeatureGate";
import { useUserEntitlements } from "@/lib/use-entitlements";

interface PingActivityPrivacyProps {
  userId: string;
}

const DM_PERMISSION_OPTIONS: Array<{
  value: DmPermission;
  label: string;
  description: string;
}> = [
  {
    value: "requests",
    label: "Message requests (Recommended)",
    description:
      "Mutual connections message freely. Others send a single text-only request for you to accept or block.",
  },
  {
    value: "mutual_follows",
    label: "Mutual connections only",
    description: "Only people you follow back can start a direct conversation with you.",
  },
  {
    value: "everyone",
    label: "Everyone (public profile)",
    description: "Anyone on Ping can message you directly unless your profile is set to Private.",
  },
  {
    value: "nobody",
    label: "No new direct messages",
    description: "Pause unsolicited conversations. Mutual connections can still message you.",
  },
];

export function PingActivityPrivacy({ userId }: PingActivityPrivacyProps) {
  const { preferences, updatePrivacy, isLoading } = useUserPrivacy(userId);
  const { data: retentionEntitlement } = useMyChatRetentionEntitlement(userId);
  const setDefaultRetention = useSetDefaultChatRetention(userId);
  const entitlements = useUserEntitlements();
  const [updatingField, setUpdatingField] = useState<string | null>(null);

  const advancedPrivacyDecision = entitlements.evaluate("privacy.advanced_controls");

  const handleToggle = async (
    field: "read_receipts_enabled" | "active_presence_enabled" | "last_active_enabled",
    nextVal: boolean,
  ) => {
    try {
      setUpdatingField(field);
      await updatePrivacy({ [field]: nextVal });
      toast.success(
        field === "read_receipts_enabled"
          ? `Read receipts turned ${nextVal ? "ON" : "OFF"}`
          : field === "active_presence_enabled"
            ? `Active reading status turned ${nextVal ? "ON" : "OFF"}`
            : `Last active visibility turned ${nextVal ? "ON" : "OFF"}`,
      );
    } catch {
      toast.error("Failed to update privacy settings. Please try again.");
    } finally {
      setUpdatingField(null);
    }
  };

  const handleDmPermissionChange = async (nextPerm: DmPermission) => {
    try {
      setUpdatingField("dm_permission");
      await updatePrivacy({ dm_permission: nextPerm });
      toast.success("Direct message permissions updated");
    } catch {
      toast.error("Failed to update messaging permission. Please try again.");
    } finally {
      setUpdatingField(null);
    }
  };

  const handleDefaultRetentionChange = async (policy: ChatRetentionPolicy) => {
    try {
      setUpdatingField("chat_retention");
      await setDefaultRetention.mutateAsync(policy);
      toast.success("Default chat retention updated");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update default chat retention.");
    } finally {
      setUpdatingField(null);
    }
  };

  return (
    <SettingsGroupSection
      title="Privacy & Messaging Activity"
      subtitle="Essential privacy controls are always included on Standard. Reciprocal visibility applies to read receipts and presence."
    >
      {/* Direct Message Request Permissions */}
      <div className="p-4 sm:p-5 space-y-3">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary/80 text-primary">
            <MessageSquareLock className="size-4" />
          </span>
          <div>
            <Label className="text-sm font-semibold text-foreground">
              Direct Message Permissions
            </Label>
            <p className="text-xs text-muted-foreground mt-0.5">
              Enforced at the database layer. Private profiles always restrict unsolicited contact.
            </p>
          </div>
        </div>

        <div
          role="radiogroup"
          aria-label="Direct message permissions"
          className="grid gap-2 sm:grid-cols-2"
        >
          {DM_PERMISSION_OPTIONS.map((opt) => {
            const selected = preferences.dm_permission === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={isLoading || updatingField === "dm_permission"}
                onClick={() => void handleDmPermissionChange(opt.value)}
                className={cn(
                  "rounded-2xl border p-3 text-left transition-colors",
                  selected
                    ? "border-primary bg-primary/10"
                    : "border-border/70 bg-secondary/30 hover:bg-secondary/55",
                )}
              >
                <p className="text-xs font-semibold text-foreground">{opt.label}</p>
                <p className="mt-0.5 text-[11px] text-muted-foreground leading-relaxed">
                  {opt.description}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Grouped Switch Rows (Reference 1 style) */}
      <SettingsGroupRow
        icon={<Eye className="size-4 text-primary" />}
        title="Read Receipts"
        subtitle="Reciprocal: disabling hides when you read messages and hides others' receipts."
        trailing={
          <Switch
            id="read-receipts"
            aria-label="Read Receipts"
            checked={preferences.read_receipts_enabled}
            disabled={isLoading || updatingField === "read_receipts_enabled"}
            onCheckedChange={(checked) => handleToggle("read_receipts_enabled", checked)}
          />
        }
      />

      <SettingsGroupRow
        icon={<Activity className="size-4 text-primary" />}
        title="Active Reading Status"
        subtitle="Shows when you have a Hub conversation open in an active foreground tab."
        trailing={
          <Switch
            id="active-presence"
            aria-label="Active Reading Status"
            checked={preferences.active_presence_enabled}
            disabled={isLoading || updatingField === "active_presence_enabled"}
            onCheckedChange={(checked) => handleToggle("active_presence_enabled", checked)}
          />
        }
      />

      <SettingsGroupRow
        icon={<Clock className="size-4 text-primary" />}
        title="Last Active Visibility"
        subtitle="Allows fellow Hub members to see your approximate recent activity."
        trailing={
          <Switch
            id="last-active"
            aria-label="Last Active Visibility"
            checked={preferences.last_active_enabled}
            disabled={isLoading || updatingField === "last_active_enabled"}
            onCheckedChange={(checked) => handleToggle("last_active_enabled", checked)}
          />
        }
      />

      {/* Default Private Chat Retention (Feature-Flagged) */}
      {retentionEntitlement?.feature_enabled && (
        <div className="p-4 sm:p-5 space-y-3" data-testid="default-chat-retention-section">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary/80 text-primary">
                <Timer className="size-4" />
              </span>
              <div>
                <Label className="text-sm font-semibold text-foreground">
                  Default Private Chat Retention
                </Label>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Applies to new private messages and attachments. Saved-in-chat items survive
                  automatic expiry within your storage quota.
                </p>
              </div>
            </div>
            <span className="text-[11px] font-mono text-muted-foreground shrink-0">
              Saved: {formatStorageBytes(retentionEntitlement.saved_storage_used_bytes)} /{" "}
              {formatStorageBytes(retentionEntitlement.saved_storage_quota_bytes)}
            </span>
          </div>

          <div
            role="radiogroup"
            aria-label="Default private chat retention"
            className="grid gap-2 sm:grid-cols-2"
          >
            {CHAT_RETENTION_POLICIES.map((opt) => {
              const allowed = isPolicyAllowedByMax(
                opt.value,
                retentionEntitlement.max_retention_policy,
              );
              const selected = retentionEntitlement.default_chat_retention_policy === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={!allowed || updatingField === "chat_retention"}
                  onClick={() => void handleDefaultRetentionChange(opt.value)}
                  className={cn(
                    "rounded-2xl border p-3 text-left transition-colors",
                    selected
                      ? "border-primary bg-primary/10"
                      : allowed
                        ? "border-border/70 bg-secondary/30 hover:bg-secondary/60"
                        : "border-border/40 bg-muted/30 opacity-60 cursor-not-allowed",
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-foreground">{opt.label}</p>
                    {!allowed && (
                      <span className="text-[10px] font-medium text-muted-foreground">
                        {opt.requiredTierLabel}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[11px] text-muted-foreground leading-relaxed">
                    {opt.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Advanced Privacy Controls (Builder Pro — visibly surfaced, never hidden) */}
      {!advancedPrivacyDecision.allowed && (
        <div className="p-4 sm:p-5 bg-secondary/20">
          <FeatureGate featureKey="privacy.advanced_controls" compact />
        </div>
      )}

      {/* Reciprocal Privacy Note */}
      <div className="px-4 py-3 bg-secondary/25 text-xs text-muted-foreground flex items-center gap-2.5">
        <Shield className="size-4 shrink-0 text-primary" />
        <span>
          <strong className="text-foreground">Reciprocal Privacy:</strong> Essential security and
          mutual visibility rules remain free on every Ping account.
        </span>
      </div>
    </SettingsGroupSection>
  );
}
