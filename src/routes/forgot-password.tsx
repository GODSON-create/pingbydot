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
    <AuthShell title="Forgot your password?" subtitle="We'll email you a link to set a new one.">
      {sent ? (
        <p className="rounded-2xl bg-accent p-4 text-sm">
          If an account exists for {email}, a reset link is on its way.
        </p>
      ) : (
        <form onSubmit={submit} className="grid gap-4">
          <div>
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1.5 rounded-xl"
            />
          </div>
          {err && (
            <p role="alert" className="text-sm text-destructive">
              {err}
            </p>
          )}
          <Button type="submit" variant="hero" disabled={pending}>
            {pending ? "Sending…" : "Send reset link"}
          </Button>
        </form>
      )}
      <p className="mt-6 text-center text-sm">
        <Link to="/login" className="underline">
          Back to log in
        </Link>
      </p>
    </AuthShell>
  );
}
