import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight, CheckCircle2, Clock, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PingMark } from "@/components/BrandLogo";
import { recordAffiliateReferralClick } from "@/lib/affiliates";
import { sanitizeAffiliateDestinationPath } from "@/lib/affiliates-engine";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/r/$creatorCode/$campaignCode")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { name: "robots", content: "noindex, nofollow" },
      { title: "Creator Referral — Ping Affiliates" },
      {
        name: "description",
        content: "Verified Ping Affiliates creator referral attribution.",
      },
    ],
  }),
  component: AffiliateReferralLanding,
});

function AffiliateReferralLanding() {
  const { creatorCode, campaignCode } = Route.useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [status, setStatus] = useState<{
    loading: boolean;
    found: boolean;
    campaignName: string;
    destinationPath: string;
    attributionWindowDays: number;
  }>({
    loading: true,
    found: true,
    campaignName: "Ping Affiliates Campaign",
    destinationPath: "/upgrades",
    attributionWindowDays: 30,
  });

  useEffect(() => {
    let active = true;
    void recordAffiliateReferralClick({ creatorCode, campaignCode }).then((res) => {
      if (!active) return;
      setStatus({
        loading: false,
        found: res.found,
        campaignName: res.campaignName,
        destinationPath: sanitizeAffiliateDestinationPath(res.destinationPath),
        attributionWindowDays: res.attributionWindowDays,
      });
    });
    return () => {
      active = false;
    };
  }, [creatorCode, campaignCode]);

  const handleContinue = () => {
    const safeDest = sanitizeAffiliateDestinationPath(status.destinationPath);
    if (user) {
      navigate({ to: safeDest as any });
    } else {
      navigate({ to: "/signup", search: { next: safeDest } });
    }
  };

  return (
    <div className="mx-auto flex min-h-[75vh] max-w-2xl flex-col justify-center px-5 py-16">
      <div className="rounded-3xl border border-border bg-card p-7 sm:p-9 shadow-soft overflow-hidden">
        <div className="flex items-center justify-between gap-3">
          <PingMark size="md" alt="Ping by DOT" />
          <span className="text-xs font-medium text-muted-foreground tabular-nums">
            Ping Affiliates · Verified Link
          </span>
        </div>

        <h1 className="mt-6 font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-balance">
          {status.loading ? "Recording creator referral..." : status.campaignName}
        </h1>

        <p className="mt-3 text-sm text-muted-foreground leading-relaxed">
          You arrived via creator partner{" "}
          <span className="font-mono font-semibold text-foreground">{creatorCode}</span> for
          campaign <span className="font-mono font-semibold text-foreground">{campaignCode}</span>.
        </p>

        <div className="mt-6 space-y-3 border-y border-border/70 py-5 text-sm">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" />
            <p className="text-muted-foreground">
              <strong className="text-foreground">First-party attribution saved.</strong> Your
              referral stays attached through registration and login.
            </p>
          </div>
          <div className="flex items-start gap-3">
            <Clock className="mt-0.5 size-4 shrink-0 text-primary" />
            <p className="text-muted-foreground">
              <strong className="text-foreground">
                {status.attributionWindowDays}-day attribution window.
              </strong>{" "}
              Last eligible creator link locks to your account for the first qualifying conversion.
            </p>
          </div>
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
            <p className="text-muted-foreground">
              <strong className="text-foreground">Privacy protected.</strong> Creators never see
              your personal email, account details, or payment method.
            </p>
          </div>
        </div>

        <div className="mt-7 flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3">
          <Button
            type="button"
            variant="hero"
            onClick={handleContinue}
            className="sm:flex-1 rounded-xl px-5 whitespace-nowrap"
          >
            {user ? "Continue to Offer" : "Create Account & Continue"}
            <ArrowRight className="ml-2 size-4" />
          </Button>
          <Button asChild variant="outline" className="rounded-xl px-5 whitespace-nowrap shrink-0">
            <Link to="/affiliates">Explore Ping Affiliates</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
