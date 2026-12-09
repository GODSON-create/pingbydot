export type SettingsSectionId =
  | "profile"
  | "connections"
  | "privacy"
  | "security"
  | "notifications"
  | "appearance"
  | "membership"
  | "help";

export type SettingsGroupId =
  | "identity"
  | "safety"
  | "preferences"
  | "membership_support";

export interface SettingsSectionMeta {
  id: SettingsSectionId;
  group: SettingsGroupId;
  title: string;
  shortTitle: string;
  description: string;
}

export interface SettingsGroupMeta {
  id: SettingsGroupId;
  title: string;
  description: string;
}

export const SETTINGS_GROUPS: readonly SettingsGroupMeta[] = [
  {
    id: "identity",
    title: "Profile & Identity",
    description: "How people recognise and reach you on Ping.",
  },
  {
    id: "safety",
    title: "Privacy & Security",
    description: "Visibility, Close Circle, password, and your data.",
  },
  {
    id: "preferences",
    title: "Notifications & Experience",
    description: "Alerts, push history, theme, haptics, and language.",
  },
  {
    id: "membership_support",
    title: "Membership & Support",
    description: "Standard, Plus, Pro plans, legal, and help.",
  },
] as const;

export const SETTINGS_SECTIONS: readonly SettingsSectionMeta[] = [
  {
    id: "profile",
    group: "identity",
    title: "Profile & Bio",
    shortTitle: "Profile",
    description: "Name, handle, avatar, interests, and profile visibility.",
  },
  {
    id: "connections",
    group: "identity",
    title: "Connected Accounts",
    shortTitle: "Connections",
    description: "WhatsApp, X, Instagram, and LinkedIn links on your profile.",
  },
  {
    id: "privacy",
    group: "safety",
    title: "Privacy & Safety",
    shortTitle: "Privacy",
    description: "Read receipts, presence, Close Circle, blocked and muted lists.",
  },
  {
    id: "security",
    group: "safety",
    title: "Security & Account",
    shortTitle: "Security",
    description: "Password, data export, sign out, and permanent deletion.",
  },
  {
    id: "notifications",
    group: "preferences",
    title: "Notifications",
    shortTitle: "Alerts",
    description: "Alert toggles, mobile push channels, and history export.",
  },
  {
    id: "appearance",
    group: "preferences",
    title: "Appearance & Device",
    shortTitle: "Appearance",
    description: "Light/dark theme, language, haptics, and platform tools.",
  },
  {
    id: "membership",
    group: "membership_support",
    title: "Membership & Verification",
    shortTitle: "Membership",
    description: "Standard, Plus, and Pro plan status and allowances.",
  },
  {
    id: "help",
    group: "membership_support",
    title: "Help, About & Legal",
    shortTitle: "Help & About",
    description: "Support, mobile apps, Privacy Policy, and Terms.",
  },
] as const;

const VALID_SECTIONS = new Set<string>(SETTINGS_SECTIONS.map((s) => s.id));

export function parseSettingsSection(raw: unknown): SettingsSectionId | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim().toLowerCase();
  if (trimmed === "account") return "security";
  if (trimmed === "theme" || trimmed === "themes") return "appearance";
  if (trimmed === "about" || trimmed === "support") return "help";
  if (trimmed === "upgrades" || trimmed === "verification") return "membership";
  return VALID_SECTIONS.has(trimmed) ? (trimmed as SettingsSectionId) : null;
}

export function getSettingsSectionMeta(id: SettingsSectionId): SettingsSectionMeta {
  return SETTINGS_SECTIONS.find((section) => section.id === id) ?? SETTINGS_SECTIONS[0]!;
}

export function getAdjacentSettingsSections(id: SettingsSectionId): {
  prev: SettingsSectionMeta;
  next: SettingsSectionMeta;
  index: number;
  total: number;
} {
  const total = SETTINGS_SECTIONS.length;
  const rawIndex = SETTINGS_SECTIONS.findIndex((section) => section.id === id);
  const index = rawIndex === -1 ? 0 : rawIndex;
  const prev = SETTINGS_SECTIONS[(index - 1 + total) % total]!;
  const next = SETTINGS_SECTIONS[(index + 1) % total]!;
  return { prev, next, index, total };
}

export function getSectionsByGroup(group: SettingsGroupId): SettingsSectionMeta[] {
  return SETTINGS_SECTIONS.filter((section) => section.group === group);
}

/**
 * Product-wide vertical scrolling policy (Phase 2).
 * Only content discovery feeds and scalable message/hub lists permit long vertical scrolling;
 * configuration, profile management, wallet, membership, and menus use cards, tabs, or pagination.
 */
export const PERMITTED_VERTICAL_SCROLL_SURFACES = [
  "explore",
  "clips",
  "inbox_conversations",
  "hubs_list",
] as const;

export type PermittedScrollSurface = (typeof PERMITTED_VERTICAL_SCROLL_SURFACES)[number];

export function isVerticalScrollFeedSurface(surface: string): surface is PermittedScrollSurface {
  return (PERMITTED_VERTICAL_SCROLL_SURFACES as readonly string[]).includes(surface);
}
