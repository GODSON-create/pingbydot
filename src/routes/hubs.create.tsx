import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, useEffect } from "react";
import {
  Plus,
  Trash2,
  Globe,
  Lock,
  ArrowLeft,
  AlignLeft,
  AtSign,
  Sparkles,
  BookOpen,
  Link2,
  ChevronDown,
  ChevronUp,
  Users,
  ShieldCheck,
  Crown,
} from "lucide-react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { ensureClientProfileRow } from "@/lib/ensure-profile";
import { slugify, hubSchema, HUB_CATEGORIES, type HubCategory, type HubResource } from "@/lib/hubs";
import { ImageUploadField } from "@/components/media/ImageUploadField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { pageHead, siteUrl } from "@/lib/site";
import { hubError } from "@/lib/hub-queries";
import {
  InlineFieldGroup,
  InlineFieldRow,
  SettingTileCard,
  VisualOptionCard,
} from "@/components/creation/CreationPrimitives";
import { getPreviewInitials } from "@/lib/creation-helpers";
import { FeatureGate } from "@/components/entitlements/FeatureGate";
import { useUserEntitlements } from "@/lib/use-entitlements";
import { verifyFeatureAccess } from "@/lib/entitlements.functions";

export const Route = createFileRoute("/hubs/create")({
  staticData: { sitemap: false },
  head: () =>
    pageHead({
      title: "Create a Hub — Ping by DOT",
      description: "Create a dedicated space for your organization, university, or collective.",
      path: "/hubs/create",
    }),
  component: CreateHub,
});

function CreateHub() {
  const { user, ready } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const entitlements = useUserEntitlements();
  const checkServerFeature = useServerFn(verifyFeatureAccess);

  // Protect route
  useEffect(() => {
    if (ready && !user) {
      navigate({ to: "/login", search: { next: "/hubs/create" } });
    }
  }, [ready, user, navigate]);

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [manualSlug, setManualSlug] = useState(false);
  const [tagline, setTagline] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<HubCategory>("community");
  const [access, setAccess] = useState<"public" | "private">("public");
  const [rules, setRules] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [resources, setResources] = useState<HubResource[]>([]);
  const [showGuidelines, setShowGuidelines] = useState(false);
  const [showResources, setShowResources] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const hubCreateDecision = entitlements.evaluate("hubs.create");
  const hubManageDecision = entitlements.evaluate("hubs.manage");

  const HUB_LEGACY_CATEGORY_MAP: Partial<Record<HubCategory, HubCategory>> = {
    university: "school",
    company: "organization",
    government: "organization",
    ngo: "organization",
    association: "organization",
    other: "community",
  };

  const focusFirstError = (fieldErrors: Record<string, string>) => {
    const order = ["name", "slug", "tagline", "category", "description", "rules", "resources"];
    const firstKey = order.find((k) => fieldErrors[k]) ?? Object.keys(fieldErrors)[0];
    if (firstKey && typeof document !== "undefined") {
      const el = document.getElementById(firstKey);
      el?.focus?.();
      el?.scrollIntoView?.({ behavior: "smooth", block: "center" });
    }
  };

  const onNameChange = (val: string) => {
    setName(val);
    if (!manualSlug) {
      setSlug(slugify(val));
    }
  };

  const addResource = () => {
    if (resources.length >= 10) return;
    setShowResources(true);
    setResources([...resources, { label: "", url: "" }]);
  };

  const updateResource = (idx: number, field: "label" | "url", val: string) => {
    setResources(resources.map((r, i) => (i === idx ? { ...r, [field]: val } : r)));
  };

  const removeResource = (idx: number) => {
    setResources(resources.filter((_, i) => i !== idx));
  };

  const mutation = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Please log in first.");

      // Server-verified entitlement enforcement for Hub creation
      const serverGate = await checkServerFeature({
        data: { featureKey: "hubs.create", surface: "create_hub" },
      });
      if (!serverGate.allowed) {
        throw new Error(
          serverGate.reason ||
            "Creating a new Hub requires an active Builder Plus or Builder Pro membership.",
        );
      }

      // Filter and trim resources
      const validResources = resources
        .map((r) => ({ label: r.label.trim(), url: r.url.trim() }))
        .filter((r) => r.label && r.url);

      const parsed = hubSchema.safeParse({
        name,
        slug,
        tagline: tagline.trim() || undefined,
        description: description.trim() || undefined,
        rules: rules.trim() || undefined,
        category,
        access,
        resources: validResources,
      });

      if (!parsed.success) {
        const fieldErrors: Record<string, string> = {};
        parsed.error.issues.forEach((issue) => {
          const key = String(issue.path[0] ?? "general");
          fieldErrors[key] = issue.message;
        });
        setErrors(fieldErrors);
        setFormError("Please fix the highlighted details before launching your Hub.");
        focusFirstError(fieldErrors);
        throw new Error("Validation failed. Please correct the highlighted fields.");
      }

      setErrors({});
      setFormError(null);

      // Ensure authenticated profile row exists even if migration 0022 is not applied yet
      await ensureClientProfileRow(user);

      // Check slug uniqueness
      const { data: existing, error: checkError } = await supabase
        .from("hubs")
        .select("id")
        .eq("slug", parsed.data.slug)
        .maybeSingle();

      if (checkError) {
        throw checkError;
      }
      if (existing) {
        const slugErr = { slug: "This URL handle is already taken. Please pick another." };
        setErrors(slugErr);
        setFormError(slugErr.slug);
        focusFirstError(slugErr);
        throw new Error("Slug taken.");
      }

      const invokeCreateHub = (cat: HubCategory) =>
        (supabase.rpc as any)("create_hub", {
          _name: parsed.data.name,
          _slug: parsed.data.slug,
          _tagline: parsed.data.tagline || "",
          _description: parsed.data.description || "",
          _rules: parsed.data.rules || "",
          _category: cat,
          _access: parsed.data.access,
          _resources: parsed.data.resources,
        });

      let mappedNotice: string | null = null;
      let { data: rpcHub, error: rpcError } = await invokeCreateHub(parsed.data.category);

      if (
        rpcError &&
        (rpcError.code === "23514" || /hubs_category_check/i.test(rpcError.message || "")) &&
        HUB_LEGACY_CATEGORY_MAP[parsed.data.category]
      ) {
        const fallbackCategory = HUB_LEGACY_CATEGORY_MAP[parsed.data.category]!;
        const retry = await invokeCreateHub(fallbackCategory);
        rpcHub = retry.data;
        rpcError = retry.error;
        if (!rpcError) {
          mappedNotice = `Created under '${fallbackCategory}' category (legacy database category schema).`;
        }
      }

      if (rpcError && rpcError.code === "23503") {
        const recovered = await ensureClientProfileRow(user);
        if (recovered) {
          const retry = await invokeCreateHub(parsed.data.category);
          rpcHub = retry.data;
          rpcError = retry.error;
        }
      }

      let createdSlug: string | null =
        !rpcError && rpcHub && typeof rpcHub === "object" && "slug" in rpcHub
          ? String((rpcHub as { slug: string }).slug)
          : null;

      if (!createdSlug) {
        const rpcErrMsg = (rpcError as { message?: string; code?: string } | null)?.message ?? "";
        const rpcErrCode = (rpcError as { code?: string } | null)?.code ?? "";
        const rpcMissing =
          rpcErrCode === "42883" ||
          rpcErrCode === "PGRST202" ||
          /could not find the function|function .* does not exist/i.test(rpcErrMsg);

        if (rpcError && !rpcMissing) {
          throw rpcError;
        }

        const insertPayload = (cat: HubCategory) => ({
          name: parsed.data.name,
          slug: parsed.data.slug,
          tagline: parsed.data.tagline,
          description: parsed.data.description,
          rules: parsed.data.rules,
          category: cat,
          access: parsed.data.access,
          resources: parsed.data.resources,
          owner_id: user.id,
        });

        let { data: newHub, error: insertError } = await supabase
          .from("hubs")
          .insert(insertPayload(parsed.data.category))
          .select("id, slug")
          .single();

        if (
          insertError &&
          (insertError.code === "23514" ||
            /hubs_category_check/i.test(insertError.message || "")) &&
          HUB_LEGACY_CATEGORY_MAP[parsed.data.category]
        ) {
          const fallbackCategory = HUB_LEGACY_CATEGORY_MAP[parsed.data.category]!;
          const retry = await supabase
            .from("hubs")
            .insert(insertPayload(fallbackCategory))
            .select("id, slug")
            .single();
          newHub = retry.data;
          insertError = retry.error;
        }

        if (insertError || !newHub) {
          throw insertError ?? new Error("Hub creation returned no record.");
        }

        createdSlug = newHub.slug;
      }

      if (avatarUrl.trim() && createdSlug) {
        const { error: avatarErr } = await supabase
          .from("hubs")
          .update({ avatar_url: avatarUrl.trim() } as any)
          .eq("slug", createdSlug);
        if (avatarErr && avatarErr.code !== "42703" && avatarErr.code !== "PGRST204") {
          console.warn("Hub created, but hub image metadata could not be saved yet:", avatarErr);
        }
      }

      return { slug: createdSlug, mappedNotice };
    },
    onSuccess: ({ slug: newSlug, mappedNotice }) => {
      qc.invalidateQueries({ queryKey: ["hubs"] });
      qc.invalidateQueries({ queryKey: ["my-hubs"] });
      if (mappedNotice) {
        toast.success(`Hub created! ${mappedNotice}`);
      } else {
        toast.success("Hub created successfully!");
      }
      navigate({ to: "/hubs/$slug", params: { slug: newSlug } });
    },
    onError: (err: any) => {
      if (
        err.message !== "Slug taken." &&
        err.message !== "Validation failed. Please correct the highlighted fields."
      ) {
        const msg = hubError(err, "Couldn't create hub. Please try again.");
        setFormError(msg);
        toast.error(msg);
      }
    },
  });

  if (!ready || !user) {
    return (
      <div className="mx-auto max-w-md px-5 py-20 text-center">
        <p className="text-muted-foreground">Redirecting to login…</p>
      </div>
    );
  }

  const selectedCategoryMeta =
    HUB_CATEGORIES.find((c) => c.value === category) ?? HUB_CATEGORIES[0]!;
  const previewName = name.trim() || "Your Builder Hub";
  const previewSlug = slug.trim() || "your-hub";

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 pb-24 sm:px-6 sm:py-10">
      {/* Top Studio Header */}
      <div className="flex items-center justify-between gap-3">
        <Link
          to="/hubs"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-full px-3 text-sm font-semibold text-muted-foreground hover:bg-secondary/60 hover:text-foreground transition-colors"
        >
          <ArrowLeft className="size-4" /> Hubs
        </Link>
        <span className="text-xs font-semibold text-muted-foreground">
          {hubCreateDecision.allowed
            ? hubCreateDecision.quotaLimit
              ? `Allowance: up to ${hubCreateDecision.quotaLimit} Hubs`
              : "Hub Creation Active"
            : "Builder Plus Required"}
        </span>
      </div>

      <div className="mt-4 grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
        {/* LEFT COLUMN — Tactile Room Creation Canvas */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            mutation.mutate();
          }}
          noValidate
          className="space-y-6"
        >
          <div>
            <h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
              Create a Hub
            </h1>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Launch a living community space with group chat, forums, events, and broadcasts.
            </p>
          </div>

          {/* Mobile Live Preview Strip */}
          <div className="lg:hidden">
            <HubLivePreviewCard
              name={previewName}
              slug={previewSlug}
              tagline={tagline}
              description={description}
              avatarUrl={avatarUrl}
              categoryLabel={selectedCategoryMeta.label}
              categoryEmoji={selectedCategoryMeta.emoji}
              access={access}
              resourceCount={resources.filter((r) => r.label.trim() && r.url.trim()).length}
            />
          </div>

          {/* 1. Hub Emblem Picker */}
          <ImageUploadField
            folder="hubs"
            userId={user.id}
            value={avatarUrl}
            onChange={setAvatarUrl}
            label="Hub Identity Emblem"
            placeholder="https://…/hub-logo.png"
            fallbackName={name || "Hub"}
            shape="rounded"
            inputId="hub-avatar"
            disabled={mutation.isPending}
          />

          {/* 2. Unified Inline Identity Sheet (Reference 3 pattern: soft container, hairline dividers) */}
          <InlineFieldGroup>
            <InlineFieldRow
              icon={<Sparkles className="size-4" />}
              label="Hub Name"
              htmlFor="name"
              error={errors["name"]}
            >
              <input
                id="name"
                value={name}
                onChange={(e) => onNameChange(e.target.value)}
                placeholder="e.g. Lagos AI Builders or YC W26 Cohort"
                maxLength={60}
                className="w-full bg-transparent text-base font-bold text-foreground placeholder:text-muted-foreground/70 outline-none"
              />
            </InlineFieldRow>

            <InlineFieldRow
              icon={<AtSign className="size-4" />}
              label="Hub Handle"
              htmlFor="slug"
              error={errors["slug"]}
            >
              <div className="flex items-center text-sm">
                <span className="text-muted-foreground shrink-0 select-none text-xs">
                  {siteUrl("/hubs/").replace(/^https?:\/\//, "")}
                </span>
                <input
                  id="slug"
                  value={slug}
                  onChange={(e) => {
                    setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""));
                    setManualSlug(true);
                  }}
                  placeholder="your-hub"
                  maxLength={40}
                  className="min-w-0 flex-1 bg-transparent px-1 font-semibold text-foreground placeholder:text-muted-foreground/60 outline-none"
                />
              </div>
            </InlineFieldRow>

            <InlineFieldRow
              icon={<AlignLeft className="size-4" />}
              label="One-line Tagline"
              htmlFor="tagline"
              error={errors["tagline"]}
            >
              <input
                id="tagline"
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                placeholder="Who builds here and what brings you together"
                maxLength={120}
                className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground/70 outline-none"
              />
            </InlineFieldRow>

            <InlineFieldRow
              icon={<BookOpen className="size-4" />}
              label="About this Hub"
              htmlFor="description"
              error={errors["description"]}
            >
              <Textarea
                id="description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                placeholder="Describe your discussions, weekly demos, or community mission…"
                maxLength={2000}
                className="min-h-[76px] resize-none border-0 bg-transparent px-0 py-0 text-sm shadow-none focus-visible:ring-0"
              />
            </InlineFieldRow>
          </InlineFieldGroup>

          {/* 3. Visual Category Cards */}
          <fieldset className="space-y-2.5">
            <legend className="px-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Community Focus
            </legend>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {HUB_CATEGORIES.map((c) => (
                <VisualOptionCard
                  key={c.value}
                  selected={category === c.value}
                  onClick={() => setCategory(c.value)}
                  icon={<span className="text-lg leading-none">{c.emoji}</span>}
                  title={c.label}
                />
              ))}
            </div>
            {errors["category"] && (
              <p className="text-xs font-medium text-destructive">{errors["category"]}</p>
            )}
          </fieldset>

          {/* 4. Contextual Settings Tiles (Reference 3 horizontal/grid cards with inline switches) */}
          <section className="space-y-2.5">
            <p className="px-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Privacy &amp; Space Controls
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <SettingTileCard
                icon={
                  access === "private" ? <Lock className="size-4" /> : <Globe className="size-4" />
                }
                title={access === "private" ? "Private Community" : "Public Community"}
                description={
                  access === "private"
                    ? "Visible only to approved or invited members."
                    : "Anyone on Ping can discover and join immediately."
                }
                active={access === "private"}
                control={
                  <Switch
                    id="hub-private-switch"
                    aria-label="Make this Hub private"
                    checked={access === "private"}
                    onCheckedChange={(checked) => setAccess(checked ? "private" : "public")}
                  />
                }
              />

              <SettingTileCard
                icon={<Users className="size-4" />}
                title="Instant Rooms Included"
                description="Live group chat, threaded feed, events, and member directory launch automatically."
                active
                control={
                  <span className="text-[11px] font-bold uppercase tracking-wider text-primary">
                    Ready
                  </span>
                }
              />
            </div>
          </section>

          {/* 5. Progressive Disclosure: Guidelines & Resource Links */}
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => setShowGuidelines((v) => !v)}
              aria-expanded={showGuidelines}
              className="flex min-h-[52px] w-full items-center justify-between gap-3 rounded-2xl border border-border/70 bg-card/80 px-4 py-3 text-left transition-colors hover:bg-secondary/40"
            >
              <span className="flex items-center gap-3">
                <span className="flex size-8 items-center justify-center rounded-xl bg-secondary text-primary">
                  <ShieldCheck className="size-4" />
                </span>
                <span>
                  <span className="block text-sm font-semibold text-foreground">
                    Community Guidelines
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {rules.trim() ? "Custom guidelines added" : "Optional rules for new members"}
                  </span>
                </span>
              </span>
              {showGuidelines ? (
                <ChevronUp className="size-4 text-muted-foreground" />
              ) : (
                <ChevronDown className="size-4 text-muted-foreground" />
              )}
            </button>

            {showGuidelines && (
              <div className="rounded-2xl border border-border/70 bg-secondary/30 p-4">
                <Textarea
                  id="rules"
                  value={rules}
                  onChange={(e) => setRules(e.target.value)}
                  rows={3}
                  placeholder="e.g. Share real progress, help peers ship, zero unsolicited spam."
                  className="rounded-xl bg-card resize-y text-sm"
                  maxLength={2000}
                />
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowResources((v) => !v)}
              aria-expanded={showResources}
              className="flex min-h-[52px] w-full items-center justify-between gap-3 rounded-2xl border border-border/70 bg-card/80 px-4 py-3 text-left transition-colors hover:bg-secondary/40"
            >
              <span className="flex items-center gap-3">
                <span className="flex size-8 items-center justify-center rounded-xl bg-secondary text-primary">
                  <Link2 className="size-4" />
                </span>
                <span>
                  <span className="block text-sm font-semibold text-foreground">
                    Pinned Resource Links
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {resources.length > 0
                      ? `${resources.length} link${resources.length === 1 ? "" : "s"} attached`
                      : "Optional handbook, GitHub, or portal links (up to 10)"}
                  </span>
                </span>
              </span>
              {showResources ? (
                <ChevronUp className="size-4 text-muted-foreground" />
              ) : (
                <ChevronDown className="size-4 text-muted-foreground" />
              )}
            </button>

            {showResources && (
              <div className="rounded-2xl border border-border/70 bg-secondary/30 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-muted-foreground">
                    Links must begin with <code className="font-mono">https://</code>.
                  </p>
                  {resources.length < 10 && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={addResource}
                      className="rounded-xl h-8 text-xs gap-1"
                    >
                      <Plus className="size-3.5" /> Add link
                    </Button>
                  )}
                </div>
                {errors["resources"] && (
                  <p className="text-xs text-destructive">{errors["resources"]}</p>
                )}
                <div className="space-y-2.5">
                  {resources.map((res, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <Input
                        placeholder="Label (e.g. Docs)"
                        value={res.label}
                        onChange={(e) => updateResource(i, "label", e.target.value)}
                        className="w-1/3 rounded-xl bg-card text-xs"
                        maxLength={40}
                      />
                      <Input
                        type="url"
                        placeholder="https://…"
                        value={res.url}
                        onChange={(e) => updateResource(i, "url", e.target.value)}
                        className="flex-1 rounded-xl bg-card text-xs"
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => removeResource(i)}
                        className="size-9 shrink-0 text-muted-foreground hover:text-destructive"
                        aria-label="Remove link"
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  ))}
                  {resources.length === 0 && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={addResource}
                      className="w-full rounded-xl border-dashed text-xs gap-1.5"
                    >
                      <Plus className="size-3.5" /> Add your first Hub link
                    </Button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* 6. Visible Entitlement Clarity (Locked features stay visible!) */}
          {!hubCreateDecision.allowed ? (
            <FeatureGate featureKey="hubs.create" />
          ) : !hubManageDecision.allowed ? (
            <FeatureGate featureKey="hubs.manage" compact />
          ) : null}

          {formError && (
            <div
              role="alert"
              className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-xs font-medium text-destructive"
            >
              {formError}
            </div>
          )}

          {/* Primary CTA Bar */}
          <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:items-center sm:justify-between">
            <Button asChild variant="ghost" className="min-h-[48px] rounded-2xl">
              <Link to="/hubs">Cancel</Link>
            </Button>
            <Button
              type="submit"
              variant="hero"
              size="lg"
              disabled={mutation.isPending || !hubCreateDecision.allowed}
              className="min-h-[50px] rounded-2xl px-8 font-bold shadow-lift sm:min-w-[200px]"
            >
              {mutation.isPending ? "Creating Hub…" : "Create Hub"}
            </Button>
          </div>
        </form>

        {/* RIGHT COLUMN (Desktop) — Sticky Live Hub Card Preview */}
        <aside className="hidden lg:block lg:sticky lg:top-20 space-y-4">
          <p className="px-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Live Community Preview
          </p>
          <HubLivePreviewCard
            name={previewName}
            slug={previewSlug}
            tagline={tagline}
            description={description}
            avatarUrl={avatarUrl}
            categoryLabel={selectedCategoryMeta.label}
            categoryEmoji={selectedCategoryMeta.emoji}
            access={access}
            resourceCount={resources.filter((r) => r.label.trim() && r.url.trim()).length}
          />
          <div className="rounded-2xl border border-border/70 bg-secondary/35 p-4 text-xs text-muted-foreground space-y-1.5">
            <p className="font-semibold text-foreground flex items-center gap-1.5">
              <Crown className="size-3.5 text-gold" /> Membership &amp; Roles
            </p>
            <p className="leading-relaxed">
              You start as Hub Owner with full chat, broadcast, and member controls. Expanded Hub
              governance scales with Builder Plus and Builder Pro.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}

function HubLivePreviewCard({
  name,
  slug,
  tagline,
  description,
  avatarUrl,
  categoryLabel,
  categoryEmoji,
  access,
  resourceCount,
}: {
  name: string;
  slug: string;
  tagline: string;
  description: string;
  avatarUrl: string;
  categoryLabel: string;
  categoryEmoji: string;
  access: "public" | "private";
  resourceCount: number;
}) {
  return (
    <div
      data-testid="hub-live-preview"
      className="surface-card overflow-hidden rounded-[1.75rem] border border-border/75 shadow-sm"
    >
      {/* Atmospheric Emerald-Obsidian Banner */}
      <div className="relative h-24 bg-gradient-to-br from-emerald-950 via-emerald-900/90 to-neutral-950 christmas:from-[#530d14] christmas:via-[#7a161c] christmas:to-[#3a090e] p-4">
        <div className="flex items-center justify-between text-[11px] font-semibold text-emerald-100/85 christmas:text-[#fff1dd]/90">
          <span>
            {categoryEmoji} {categoryLabel}
          </span>
          <span className="inline-flex items-center gap-1">
            {access === "private" ? <Lock className="size-3" /> : <Globe className="size-3" />}
            {access === "private" ? "Private" : "Public"}
          </span>
        </div>
      </div>

      {/* Overlapping Emblem + Identity */}
      <div className="px-5 pb-5">
        <div className="-mt-9 flex items-end justify-between gap-3">
          <div className="flex size-16 items-center justify-center overflow-hidden rounded-2xl border-2 border-card bg-emerald-950 font-display text-lg font-extrabold text-emerald-200 christmas:bg-[#5e1016] christmas:text-[#f7d89c] shadow-md">
            {avatarUrl ? (
              <img src={avatarUrl} alt={name} className="h-full w-full object-cover" />
            ) : (
              getPreviewInitials(name, "HB")
            )}
          </div>
          <span className="text-[11px] font-mono text-muted-foreground truncate">/hubs/{slug}</span>
        </div>

        <h2 className="mt-3 font-display text-xl font-extrabold tracking-tight text-foreground truncate">
          {name}
        </h2>
        <p className="mt-1 text-xs font-medium text-foreground/80 line-clamp-2">
          {tagline.trim() || "Add a short tagline so builders know what this Hub is about."}
        </p>
        {description.trim() && (
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground line-clamp-3">
            {description.trim()}
          </p>
        )}

        <div className="mt-4 flex items-center justify-between border-t border-border/60 pt-3 text-[11px] text-muted-foreground">
          <span>1 member · Founder</span>
          <span>
            {resourceCount > 0 ? `${resourceCount} resource links` : "Chat · Feed · Events"}
          </span>
        </div>
      </div>
    </div>
  );
}
