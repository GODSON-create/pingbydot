import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useState, useId } from "react";
import { toast } from "sonner";
import {
  Radio,
  ArrowLeft,
  Sparkles,
  AtSign,
  Globe,
  AlignLeft,
  ShieldCheck,
  Building2,
  GraduationCap,
  Landmark,
  Users,
  Briefcase,
  Layers,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { ensureClientProfileRow } from "@/lib/ensure-profile";
import { SLUG_RE } from "@/lib/hubs";
import { ImageUploadField } from "@/components/media/ImageUploadField";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { pageHead, siteUrl } from "@/lib/site";
import { sanitizeErrorMessage } from "@/lib/error-diagnostics";
import type { SignalInstitutionType } from "@/lib/signals";
import {
  InlineFieldGroup,
  InlineFieldRow,
  VisualOptionCard,
} from "@/components/creation/CreationPrimitives";
import { getPreviewInitials, SIGNAL_INSTITUTION_OPTIONS } from "@/lib/creation-helpers";
import { FeatureGate } from "@/components/entitlements/FeatureGate";
import { useUserEntitlements } from "@/lib/use-entitlements";

export const Route = createFileRoute("/signals/create")({
  staticData: { sitemap: false },
  head: () =>
    pageHead({
      title: "Register a Signal Channel — Ping",
      description: "Launch an official broadcast channel for your institution on Ping.",
      path: "/signals/create",
    }),
  component: CreateSignalPage,
});

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const INSTITUTION_ICONS: Record<SignalInstitutionType, typeof Building2> = {
  university: GraduationCap,
  company: Briefcase,
  incubator: Sparkles,
  community: Users,
  government: Landmark,
  organization: Building2,
  association: Users,
  public_institution: Landmark,
  other: Layers,
};

function CreateSignalPage() {
  const { user, ready } = useAuth();
  const navigate = useNavigate();
  const entitlements = useUserEntitlements();

  const nameId = useId();
  const slugId = useId();
  const descId = useId();
  const websiteId = useId();
  const avatarId = useId();

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugModified, setSlugModified] = useState(false);
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<SignalInstitutionType>("university");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const discoveryDecision = entitlements.evaluate("signals.advanced_discovery");

  const focusFirstError = (errs: Record<string, string>) => {
    const idMap: Record<string, string> = {
      name: nameId,
      slug: slugId,
      websiteUrl: websiteId,
      avatarUrl: avatarId,
      description: descId,
    };
    const firstKey = ["name", "slug", "description", "websiteUrl", "avatarUrl"].find(
      (k) => errs[k],
    );
    const elId = firstKey ? idMap[firstKey] : undefined;
    if (elId && typeof document !== "undefined") {
      const el = document.getElementById(elId);
      el?.focus?.();
      el?.scrollIntoView?.({ behavior: "smooth", block: "center" });
    }
  };

  const handleNameChange = (val: string) => {
    setName(val);
    if (!slugModified) {
      setSlug(slugify(val).slice(0, 40).replace(/-+$/g, ""));
    }
  };

  const handleSlugChange = (val: string) => {
    setSlugModified(true);
    setSlug(slugify(val).slice(0, 40));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!user) {
      toast.error("Please sign in to register a Signal channel.");
      return;
    }

    const trimmedName = name.trim();
    const cleanSlug = slug.trim().toLowerCase().replace(/-+$/g, "");
    const trimmedDesc = description.trim();
    const trimmedWebsite = websiteUrl.trim();
    const trimmedAvatar = avatarUrl.trim();

    const errs: Record<string, string> = {};
    if (trimmedName.length < 2 || trimmedName.length > 80) {
      errs["name"] = "Channel name must be between 2 and 80 characters.";
    }
    if (!SLUG_RE.test(cleanSlug)) {
      errs["slug"] = "Use 3–40 lowercase letters, numbers, or dashes (cannot start/end with -).";
    }
    if (trimmedDesc.length > 3000) {
      errs["description"] = "Description must be 3000 characters or fewer.";
    }
    if (trimmedWebsite && !/^https?:\/\/\S+/i.test(trimmedWebsite)) {
      errs["websiteUrl"] = "Enter a valid website link starting with https:// or http://.";
    }
    if (trimmedAvatar && !/^https?:\/\/\S+/i.test(trimmedAvatar)) {
      errs["avatarUrl"] = "Enter a valid image link starting with https:// or upload a logo.";
    }

    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      setFormError("Please fix the highlighted fields before launching your Signal channel.");
      focusFirstError(errs);
      return;
    }

    setErrors({});
    setFormError(null);
    setIsSubmitting(true);

    try {
      await ensureClientProfileRow(user);

      // Check slug availability upfront
      const { data: existingSignal, error: slugCheckErr } = await supabase
        .from("signals")
        .select("id")
        .eq("slug", cleanSlug)
        .maybeSingle();

      if (slugCheckErr) throw slugCheckErr;
      if (existingSignal) {
        const dupErr = { slug: "This channel slug is already claimed. Please choose another." };
        setErrors(dupErr);
        setFormError(dupErr.slug);
        focusFirstError(dupErr);
        return;
      }

      const rpcPayload = {
        _name: trimmedName,
        _slug: cleanSlug,
        _institution_type: category,
        ...(trimmedDesc ? { _description: trimmedDesc } : {}),
        ...(trimmedWebsite ? { _website_url: trimmedWebsite } : {}),
      };

      let createdId: string | undefined;
      let createdSlug: string | undefined;

      let { data, error } = await supabase.rpc("create_signal", rpcPayload);

      if (error && error.code === "23503") {
        const recovered = await ensureClientProfileRow(user);
        if (recovered) {
          const retry = await supabase.rpc("create_signal", rpcPayload);
          data = retry.data;
          error = retry.error;
        }
      }

      if (!error && data) {
        const record = data as { id?: string; slug?: string } | null;
        createdId = record?.id;
        createdSlug = record?.slug || cleanSlug;
      } else if (error) {
        const isMissingRpc =
          error.code === "PGRST202" ||
          error.code === "42883" ||
          error.message?.toLowerCase().includes("does not exist");

        if (error.code === "23505" || error.message?.toLowerCase().includes("unique")) {
          const dupErr = { slug: "This channel slug is already claimed. Please choose another." };
          setErrors(dupErr);
          setFormError(dupErr.slug);
          focusFirstError(dupErr);
          return;
        }

        if (!isMissingRpc) {
          throw error;
        }

        const directInsert = {
          name: trimmedName,
          slug: cleanSlug,
          institution_type: category,
          description: trimmedDesc,
          website_url: trimmedWebsite || null,
          avatar_url: trimmedAvatar || null,
          created_by: user.id,
          verified: false,
          verification_status: "unverified",
        };

        let { data: directSignal, error: directErr } = await supabase
          .from("signals")
          .insert(directInsert)
          .select("id, slug")
          .single();

        if (directErr && directErr.code === "23503") {
          const recovered = await ensureClientProfileRow(user);
          if (recovered) {
            const retry = await supabase
              .from("signals")
              .insert(directInsert)
              .select("id, slug")
              .single();
            directSignal = retry.data;
            directErr = retry.error;
          }
        }

        if (directErr || !directSignal) {
          if (directErr?.message?.includes("unique") || directErr?.code === "23505") {
            const dupErr = { slug: "This channel slug is already claimed. Please choose another." };
            setErrors(dupErr);
            setFormError(dupErr.slug);
            focusFirstError(dupErr);
            return;
          }
          throw directErr ?? new Error("Failed to register Signal channel.");
        }

        createdId = directSignal.id;
        createdSlug = directSignal.slug;
      }

      if (trimmedAvatar && (createdId || createdSlug)) {
        const updateQuery = supabase.from("signals").update({ avatar_url: trimmedAvatar });
        const { error: avErr } = createdId
          ? await updateQuery.eq("id", createdId)
          : await updateQuery.eq("slug", createdSlug!);
        if (avErr) {
          console.warn("Signal created, but logo URL could not be updated:", avErr);
        }
      }

      toast.success("Signal channel successfully registered!");
      navigate({ to: "/signals/$slug", params: { slug: createdSlug || cleanSlug } });
    } catch (err: unknown) {
      console.error("Create signal error:", err);
      const raw = err instanceof Error ? err.message : "Failed to create Signal channel.";
      const friendly = sanitizeErrorMessage(raw);
      setFormError(friendly);
      toast.error(friendly);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!ready) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center text-muted-foreground">
        Checking authentication…
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <Radio className="mx-auto size-12 text-muted-foreground/60" />
        <h1 className="mt-4 font-display text-2xl font-bold">Sign in required</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          You need an active Ping account to register an institutional broadcast channel.
        </p>
        <Button asChild variant="hero" className="mt-6 rounded-2xl">
          <Link to="/login" search={{ next: "/signals/create" }}>
            Sign In to Continue
          </Link>
        </Button>
      </div>
    );
  }

  const selectedOption =
    SIGNAL_INSTITUTION_OPTIONS.find((o) => o.value === category) ?? SIGNAL_INSTITUTION_OPTIONS[0]!;

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 pb-24 sm:px-6 sm:py-10">
      <Link
        to="/inbox"
        search={{ section: "signals" }}
        className="inline-flex min-h-[44px] items-center gap-2 rounded-full px-3 text-sm font-semibold text-muted-foreground hover:bg-secondary/60 hover:text-foreground transition-colors"
      >
        <ArrowLeft className="size-4" /> Signals
      </Link>

      <div className="mt-4 grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
        <form onSubmit={handleSubmit} noValidate className="space-y-6">
          <div>
            <h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
              Launch a Signal Channel
            </h1>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Publish authoritative announcements, releases, grants, and advisories straight to
              subscribers.
            </p>
          </div>

          {/* Mobile Live Broadcast Card Preview */}
          <div className="lg:hidden">
            <SignalLivePreviewCard
              name={name.trim() || "Your Signal Channel"}
              slug={slug.trim() || "your-signal"}
              categoryLabel={selectedOption.label}
              description={description}
              websiteUrl={websiteUrl}
              avatarUrl={avatarUrl}
            />
          </div>

          {/* 1. Channel Emblem */}
          <ImageUploadField
            folder="signals"
            userId={user.id}
            value={avatarUrl}
            onChange={setAvatarUrl}
            label="Channel Emblem / Logo"
            placeholder="https://…/logo.png"
            fallbackName={name || "Signal"}
            shape="rounded"
            inputId={avatarId}
            error={errors["avatarUrl"]}
            disabled={isSubmitting}
          />

          {/* 2. Unified Inline Broadcast Identity Sheet */}
          <InlineFieldGroup>
            <InlineFieldRow
              icon={<Radio className="size-4" />}
              label="Channel or Institution Name"
              htmlFor={nameId}
              error={errors["name"]}
            >
              <input
                id={nameId}
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="e.g. Stanford AI Lab, Vercel Core, Lagos Fintech Guild"
                className="w-full bg-transparent text-base font-bold text-foreground placeholder:text-muted-foreground/70 outline-none"
              />
            </InlineFieldRow>

            <InlineFieldRow
              icon={<AtSign className="size-4" />}
              label="Broadcast Frequency Slug"
              htmlFor={slugId}
              error={errors["slug"]}
            >
              <div className="flex items-center text-sm">
                <span className="text-xs text-muted-foreground select-none shrink-0">
                  {siteUrl("/signals/").replace(/^https?:\/\//, "")}
                </span>
                <input
                  id={slugId}
                  value={slug}
                  onChange={(e) => handleSlugChange(e.target.value)}
                  placeholder="stanford-ai"
                  className="w-full bg-transparent pl-1 font-semibold text-foreground placeholder:text-muted-foreground/60 outline-none"
                />
              </div>
            </InlineFieldRow>

            <InlineFieldRow
              icon={<AlignLeft className="size-4" />}
              label="Broadcast Mission"
              htmlFor={descId}
              error={errors["description"]}
            >
              <Textarea
                id={descId}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                placeholder="Official releases, research grants, events, and critical bulletins from our team."
                className="min-h-[72px] resize-none border-0 bg-transparent px-0 py-0 text-sm shadow-none focus-visible:ring-0"
              />
            </InlineFieldRow>

            <InlineFieldRow
              icon={<Globe className="size-4" />}
              label="Official Website (optional)"
              htmlFor={websiteId}
              error={errors["websiteUrl"]}
            >
              <input
                id={websiteId}
                type="url"
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                placeholder="https://your-org.edu"
                className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground/70 outline-none"
              />
            </InlineFieldRow>
          </InlineFieldGroup>

          {/* 3. Visual Institution Type Cards */}
          <fieldset className="space-y-2.5">
            <legend className="px-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Channel Type
            </legend>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {SIGNAL_INSTITUTION_OPTIONS.map((opt) => {
                const Icon = INSTITUTION_ICONS[opt.value];
                return (
                  <VisualOptionCard
                    key={opt.value}
                    selected={category === opt.value}
                    onClick={() => setCategory(opt.value)}
                    icon={<Icon className="size-4" />}
                    title={opt.label}
                    subtitle={opt.subtitle}
                  />
                );
              })}
            </div>
          </fieldset>

          {/* 4. Verification Independence & Entitlement Transparency */}
          <div className="rounded-2xl border border-border/70 bg-secondary/35 p-4 flex items-start gap-3">
            <ShieldCheck className="size-5 text-primary shrink-0 mt-0.5" />
            <div className="text-xs text-muted-foreground leading-relaxed">
              <strong className="text-foreground">
                Institutional Verification is Independent:
              </strong>{" "}
              You receive the Publisher role immediately to dispatch broadcasts. Official
              verification badges are reviewed separately from paid memberships after launch.
            </div>
          </div>

          {!discoveryDecision.allowed && (
            <FeatureGate featureKey="signals.advanced_discovery" compact />
          )}

          {formError && (
            <div
              role="alert"
              className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-xs font-medium text-destructive"
            >
              {formError}
            </div>
          )}

          <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:items-center sm:justify-between">
            <Button asChild variant="ghost" className="min-h-[48px] rounded-2xl">
              <Link to="/inbox" search={{ section: "signals" }}>
                Cancel
              </Link>
            </Button>
            <Button
              type="submit"
              variant="hero"
              size="lg"
              disabled={isSubmitting}
              className="min-h-[50px] rounded-2xl px-8 font-bold shadow-lift"
            >
              {isSubmitting ? "Registering…" : "Register Signal Channel"}
            </Button>
          </div>
        </form>

        {/* RIGHT COLUMN (Desktop) — Sticky Signal Preview */}
        <aside className="hidden lg:block lg:sticky lg:top-20 space-y-4">
          <p className="px-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Live Channel Preview
          </p>
          <SignalLivePreviewCard
            name={name.trim() || "Your Signal Channel"}
            slug={slug.trim() || "your-signal"}
            categoryLabel={selectedOption.label}
            description={description}
            websiteUrl={websiteUrl}
            avatarUrl={avatarUrl}
          />
        </aside>
      </div>
    </div>
  );
}

function SignalLivePreviewCard({
  name,
  slug,
  categoryLabel,
  description,
  websiteUrl,
  avatarUrl,
}: {
  name: string;
  slug: string;
  categoryLabel: string;
  description: string;
  websiteUrl: string;
  avatarUrl: string;
}) {
  return (
    <div
      data-testid="signal-live-preview"
      className="surface-card overflow-hidden rounded-[1.75rem] border border-border/75"
    >
      <div className="bg-gradient-to-br from-neutral-950 via-emerald-950/90 to-emerald-900/75 christmas:from-[#3d0a0f] christmas:via-[#7a161c] christmas:to-[#9c1d24] p-5 text-white">
        <div className="flex items-start gap-3.5">
          <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-white/15 bg-white/10 font-display text-base font-extrabold text-amber-300">
            {avatarUrl ? (
              <img src={avatarUrl} alt={name} className="h-full w-full object-cover" />
            ) : (
              getPreviewInitials(name, "SG")
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300 christmas:text-[#f7d89c]">
              {categoryLabel} · Signal
            </p>
            <h2 className="mt-0.5 font-display text-lg font-extrabold truncate">{name}</h2>
            <p className="text-[11px] font-mono text-white/65 truncate">/signals/{slug}</p>
          </div>
        </div>
      </div>

      <div className="p-5 space-y-3">
        <p className="text-xs leading-relaxed text-muted-foreground line-clamp-3">
          {description.trim() ||
            "Your official channel mission appears here so subscribers know what broadcasts to expect."}
        </p>
        {websiteUrl.trim() && (
          <p className="text-[11px] font-medium text-primary truncate">{websiteUrl.trim()}</p>
        )}
        <div className="flex items-center justify-between border-t border-border/60 pt-3 text-[11px] text-muted-foreground">
          <span>Publisher ready</span>
          <span className="font-semibold text-foreground">Subscribe</span>
        </div>
      </div>
    </div>
  );
}
