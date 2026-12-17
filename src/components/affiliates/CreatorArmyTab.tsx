import { useState } from "react";
import { Globe2, Plus, Search, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  CONTRIBUTION_AREA_META,
  evaluateCreatorArmyDiversity,
  type ContributionArea,
} from "@/lib/affiliates-engine";
import type { AffiliateCreatorProfile, AffiliateWorkspaceState } from "@/lib/affiliates";

interface CreatorArmyTabProps {
  state: AffiliateWorkspaceState;
  onApplyToArmy: (applicant: {
    displayName: string;
    pingHandle: string;
    country: string;
    region: string;
    languages: string[];
    platforms: string[];
    categories: string[];
    audienceSize: number;
    contributionAreas: ContributionArea[];
    voluntaryCommitments: string;
  }) => void;
}

const ALL_CONTRIBUTION_AREAS: ContributionArea[] = [
  "reward_design",
  "creator_analytics",
  "attribution",
  "product_testing",
  "community_feedback",
];

export function CreatorArmyTab({ state, onApplyToArmy }: CreatorArmyTabProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [areaFilter, setAreaFilter] = useState<ContributionArea | "all">("all");
  const [showApplyForm, setShowApplyForm] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [displayName, setDisplayName] = useState("");
  const [pingHandle, setPingHandle] = useState("");
  const [country, setCountry] = useState("Uganda");
  const [region, setRegion] = useState("East Africa");
  const [languages, setLanguages] = useState("English, Luganda");
  const [platforms, setPlatforms] = useState("YouTube, X");
  const [categories, setCategories] = useState("Tech, Education");
  const [audienceSize, setAudienceSize] = useState("24000");
  const [selectedAreas, setSelectedAreas] = useState<ContributionArea[]>([
    "product_testing",
    "community_feedback",
  ]);
  const [commitments, setCommitments] = useState("");

  const foundingMembers = state.creatorArmy.filter((c) => c.isFoundingArmy);
  const diversity = evaluateCreatorArmyDiversity(
    foundingMembers.map((c) => ({
      country: c.country,
      region: c.region,
      platforms: c.socialPlatforms,
      categories: c.contentCategories,
      audienceSize: c.verifiedAudienceSize ?? c.declaredAudienceSize,
      contributionAreas: c.contributionAreas,
    })),
    100,
  );

  const filteredDirectory = state.creatorArmy.filter((creator) => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      creator.displayName.toLowerCase().includes(q) ||
      creator.pingHandle.toLowerCase().includes(q) ||
      creator.country.toLowerCase().includes(q) ||
      creator.contentCategories.some((c) => c.toLowerCase().includes(q));
    const matchesArea =
      areaFilter === "all" || creator.contributionAreas.includes(areaFilter);
    return matchesSearch && matchesArea;
  });

  const toggleArea = (area: ContributionArea) => {
    setSelectedAreas((prev) =>
      prev.includes(area) ? prev.filter((a) => a !== area) : [...prev, area],
    );
  };

  const handleApplySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (displayName.trim().length < 2) {
      setFormError("Creator display name is required.");
      return;
    }
    if (pingHandle.trim().length < 2) {
      setFormError("Ping handle is required.");
      return;
    }
    if (selectedAreas.length === 0) {
      setFormError("Select at least one participation area.");
      return;
    }
    const parsedAudience = Number(audienceSize) || 0;
    if (parsedAudience < 500) {
      setFormError("Please enter a valid declared audience size.");
      return;
    }

    onApplyToArmy({
      displayName: displayName.trim(),
      pingHandle: pingHandle.trim().startsWith("@")
        ? pingHandle.trim()
        : `@${pingHandle.trim()}`,
      country: country.trim(),
      region: region.trim(),
      languages: languages
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      platforms: platforms
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      categories: categories
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      audienceSize: parsedAudience,
      contributionAreas: selectedAreas,
      voluntaryCommitments: commitments.trim(),
    });

    setDisplayName("");
    setPingHandle("");
    setCommitments("");
    setShowApplyForm(false);
  };

  return (
    <div className="space-y-8">
      {/* Header + Apply CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold">The 100 African Creator Army</h2>
          <p className="text-xs text-muted-foreground max-w-2xl">
            Founding cohort of 100 African creators (1,000 to 1M followers) co-designing Ping
            Affiliates rewards, analytics, attribution, product testing, and distribution. Founding
            creators are commercial partners and contributors, not unpaid employees.
          </p>
        </div>
        <Button
          type="button"
          variant="hero"
          onClick={() => setShowApplyForm((prev) => !prev)}
          className="rounded-xl whitespace-nowrap shrink-0"
        >
          <Plus className="mr-1.5 size-4" />
          {showApplyForm ? "Close Application" : "Apply to Creator Army"}
        </Button>
      </div>

      {/* Founding Cohort Application Form */}
      {showApplyForm && (
        <form
          onSubmit={handleApplySubmit}
          className="rounded-2xl border border-border bg-card p-6 space-y-5"
        >
          <div>
            <h3 className="font-display text-lg font-bold">
              Founding Cohort Application (100 African Creator Army)
            </h3>
            <p className="text-xs text-muted-foreground">
              Selection prioritizes audience relevance, authentic engagement, regional
              representation across Africa, credibility, and willingness to test and co-design.
            </p>
          </div>
          {formError && (
            <p role="alert" className="text-sm font-medium text-destructive">
              {formError}
            </p>
          )}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="army-name">Display name</Label>
              <Input
                id="army-name"
                placeholder="e.g. Kofi Mensah"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                required
                className="rounded-xl"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="army-handle">Ping handle</Label>
              <Input
                id="army-handle"
                placeholder="@kofi_builds"
                value={pingHandle}
                onChange={(e) => setPingHandle(e.target.value)}
                required
                className="rounded-xl font-mono"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="army-country">Country</Label>
              <Input
                id="army-country"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                required
                className="rounded-xl"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="army-region">African region</Label>
              <select
                id="army-region"
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                className="flex h-10 w-full rounded-xl border border-input bg-background px-3 text-sm"
              >
                <option value="West Africa">West Africa</option>
                <option value="East Africa">East Africa</option>
                <option value="Southern Africa">Southern Africa</option>
                <option value="North Africa">North Africa</option>
                <option value="Central Africa">Central Africa</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="army-audience">Audience size (1,000 – 1,000,000)</Label>
              <Input
                id="army-audience"
                type="number"
                min="500"
                value={audienceSize}
                onChange={(e) => setAudienceSize(e.target.value)}
                required
                className="rounded-xl font-mono tabular-nums"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="army-languages">Preferred languages</Label>
              <Input
                id="army-languages"
                value={languages}
                onChange={(e) => setLanguages(e.target.value)}
                className="rounded-xl"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="army-platforms">Social platforms</Label>
              <Input
                id="army-platforms"
                value={platforms}
                onChange={(e) => setPlatforms(e.target.value)}
                className="rounded-xl"
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="army-categories">Content categories</Label>
              <Input
                id="army-categories"
                value={categories}
                onChange={(e) => setCategories(e.target.value)}
                className="rounded-xl"
              />
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-foreground">
              Select contribution areas (not exclusive departments — select all you want to help shape)
            </p>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
              {ALL_CONTRIBUTION_AREAS.map((area) => {
                const checked = selectedAreas.includes(area);
                return (
                  <label
                    key={area}
                    className={`flex items-start gap-2 rounded-xl border p-3 text-xs cursor-pointer transition-colors ${
                      checked ? "border-primary bg-primary/10" : "border-border bg-background"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleArea(area)}
                      className="mt-0.5 rounded border-input"
                    />
                    <span>
                      <strong className="block text-foreground">
                        {CONTRIBUTION_AREA_META[area].label}
                      </strong>
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="army-commitments">Voluntary testing &amp; distribution commitments</Label>
            <Textarea
              id="army-commitments"
              rows={2}
              placeholder="Optional: share how you plan to test referral attribution, analytics, or campaigns..."
              value={commitments}
              onChange={(e) => setCommitments(e.target.value)}
              className="rounded-xl"
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowApplyForm(false)}
              className="rounded-xl"
            >
              Cancel
            </Button>
            <Button type="submit" variant="hero" className="rounded-xl">
              Submit Founding Cohort Application
            </Button>
          </div>
        </form>
      )}

      {/* Diversity & Cohort Composition KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-5">
          <p className="text-xs text-muted-foreground">Founding cohort active</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums">
            {diversity.totalMembers} / 100
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {diversity.remainingSlots} founding seats remaining
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-5">
          <p className="text-xs text-muted-foreground">African countries represented</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums">
            {diversity.countriesRepresented}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Top country share: {diversity.topCountrySharePercent}%
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-5">
          <p className="text-xs text-muted-foreground">Platforms represented</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums">
            {diversity.platformsRepresented}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Multi-platform distribution mix
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-5">
          <p className="text-xs text-muted-foreground">1k – 1M audience range</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums">
            {diversity.withinAudienceRangeCount} / {diversity.totalMembers}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Value measured by outcomes, not follower size
          </p>
        </div>
      </div>

      {diversity.concentrationWarning && (
        <div className="rounded-xl border border-border bg-secondary/40 px-4 py-3 text-xs text-foreground flex items-center gap-2">
          <Globe2 className="size-4 text-primary shrink-0" />
          <span>{diversity.concentrationWarning}</span>
        </div>
      )}

      {/* Five Areas of Participation */}
      <section className="rounded-2xl border border-border bg-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-lg font-bold">Five Areas of Participation</h3>
            <p className="text-xs text-muted-foreground">
              Contribution areas — not exclusive departments. Click any area to filter the creator
              directory below.
            </p>
          </div>
          {areaFilter !== "all" && (
            <button
              type="button"
              onClick={() => setAreaFilter("all")}
              className="text-xs font-semibold text-primary hover:underline whitespace-nowrap"
            >
              Show all areas
            </button>
          )}
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {ALL_CONTRIBUTION_AREAS.map((area, idx) => {
            const active = areaFilter === area;
            return (
              <button
                key={area}
                type="button"
                onClick={() => setAreaFilter(active ? "all" : area)}
                className={`text-left rounded-xl border p-4 transition-colors ${
                  active
                    ? "border-primary bg-primary/10"
                    : "border-border bg-background hover:bg-secondary/40"
                }`}
              >
                <div className="flex items-center justify-between text-xs font-mono text-muted-foreground">
                  <span>0{idx + 1}</span>
                  <span className="tabular-nums font-bold text-foreground">
                    {diversity.pillarCoverage[area]} creators
                  </span>
                </div>
                <p className="mt-2 font-display text-sm font-bold text-foreground">
                  {CONTRIBUTION_AREA_META[area].label}
                </p>
                <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                  {CONTRIBUTION_AREA_META[area].summary}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Creator Directory & Cohort Profiles */}
      <section className="rounded-2xl border border-border bg-card p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-bold">
              Creator Directory &amp; Founding Cohort Profiles
            </h3>
            <p className="text-xs text-muted-foreground">
              Post-founding creators beyond the original 100 also join Ping Affiliates under
              standard admission rules.
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
            <Input
              aria-label="Search creators by name, country, or category"
              placeholder="Search name, country, category..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 rounded-xl h-9 text-xs"
            />
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground">
                <th className="py-2.5 pr-4 font-medium">Creator</th>
                <th className="py-2.5 px-3 font-medium">Country &amp; Languages</th>
                <th className="py-2.5 px-3 font-medium">Platforms &amp; Audience</th>
                <th className="py-2.5 px-3 font-medium">Contribution Areas</th>
                <th className="py-2.5 px-3 font-medium">Cohort / Eligibility</th>
                <th className="py-2.5 pl-3 font-medium text-right">Conversions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {filteredDirectory.map((creator: AffiliateCreatorProfile) => (
                <tr key={creator.id} className="hover:bg-secondary/30 transition-colors">
                  <td className="py-3 pr-4">
                    <p className="font-semibold text-foreground">{creator.displayName}</p>
                    <p className="text-xs text-muted-foreground font-mono">
                      {creator.pingHandle} · {creator.contentCategories.slice(0, 2).join(" / ")}
                    </p>
                  </td>
                  <td className="py-3 px-3 text-xs">
                    <p className="font-medium text-foreground">{creator.country}</p>
                    <p className="text-muted-foreground">
                      {creator.region} · {creator.preferredLanguages.join(", ")}
                    </p>
                  </td>
                  <td className="py-3 px-3 text-xs">
                    <p className="text-foreground">{creator.socialPlatforms.join(" · ")}</p>
                    <p className="font-mono text-muted-foreground tabular-nums">
                      {(creator.verifiedAudienceSize ?? creator.declaredAudienceSize).toLocaleString()}{" "}
                      {creator.verifiedAudienceSize ? "verified" : "declared"}
                    </p>
                  </td>
                  <td className="py-3 px-3 text-xs text-muted-foreground">
                    {creator.contributionAreas
                      .map((a) => CONTRIBUTION_AREA_META[a].label)
                      .join(" · ")}
                  </td>
                  <td className="py-3 px-3 text-xs">
                    <p className="font-semibold text-foreground">
                      {creator.isFoundingArmy
                        ? `Founding #${creator.foundingCohortNumber}`
                        : `Cohort: ${creator.cohortStatus}`}
                    </p>
                    <p className="text-muted-foreground">
                      {creator.eligibilityStatus} · KYC {creator.kycStatus}
                    </p>
                  </td>
                  <td className="py-3 pl-3 text-right font-mono font-bold tabular-nums">
                    {creator.qualifiedConversions}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filteredDirectory.length === 0 && (
            <div className="py-8 text-center text-xs text-muted-foreground">
              <Users className="mx-auto size-6 mb-2 opacity-50" />
              No creators match that search or participation filter.
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
