import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AuthShell } from "@/components/AuthShell";
import { getPasswordResetRedirectUri } from "@/lib/native";

export const Route = createFileRoute("/forgot-password")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { name: "robots", content: "noindex, nofollow" },
      { title: "Reset your password — Ping" },
      { name: "description", content: "Get a link to reset your Ping password." },
      { property: "og:title", content: "Reset your password — Ping" },
      { property: "og:description", content: "Reset your Ping password." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Forgot,
});

function Forgot() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setPending(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: getPasswordResetRedirectUri(),
      });
      if (error) {
        return setErr(error.message);
      }
      setSent(true);
    } catch {
      setErr("Couldn't connect. Please try again.");
    } finally {
      setPending(false);
    }
  };
  return (
    <AuthShell
      mode="recovery"
      title="Forgot your password?"
      subtitle="We'll email you a link to set a new one."
      showWelcomeLink={false}
      footer={
        <Link
          to="/login"
          className="font-semibold text-[#138A4B] hover:underline underline-offset-4 dark:text-[#C7F36B] christmas:text-[#8A1826]"
        >
          Back to sign in
        </Link>
      }
    >
      {sent ? (
        <div className="space-y-4 text-center">
          <p className="rounded-2xl border border-[#138A4B]/25 bg-[#138A4B]/10 p-4 text-sm text-foreground christmas:border-[#8A1826]/25 christmas:bg-[#8A1826]/8">
            If an account exists for <span className="font-semibold">{email}</span>, a reset link is
            on its way.
          </p>
          <Button
            asChild
            className="h-12 w-full rounded-full bg-[#101B17] text-white hover:bg-[#173C32] dark:bg-[#C7F36B] dark:text-[#0B221A] christmas:bg-[#7C1320] christmas:text-white christmas:hover:bg-[#5E0D17]"
          >
            <Link to="/login">Return to sign in</Link>
          </Button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="email" className="text-xs font-semibold text-foreground/80">
              Email address
            </Label>
            <Input
              id="email"
              type="email"
              required
              autoComplete="email"
              placeholder="Email address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-12 rounded-2xl border-border/80 bg-secondary/35 px-4 text-sm focus-visible:bg-background"
            />
          </div>
          {err && (
            <p
              role="alert"
              className="rounded-2xl border border-destructive/25 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive"
            >
              {err}
            </p>
          )}
          <Button
            type="submit"
            size="lg"
            disabled={pending}
            className="h-12 w-full rounded-full bg-[#101B17] text-sm font-semibold text-white hover:bg-[#173C32] dark:bg-[#C7F36B] dark:text-[#0B221A] christmas:bg-[#7C1320] christmas:text-white christmas:hover:bg-[#5E0D17]"
          >
            {pending ? "Sending…" : "Send reset link"}
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
