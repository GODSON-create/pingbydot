import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  exchangePkceCodeOnce,
  extractAuthCallbackParams,
  formatAuthCallbackError,
} from "@/lib/auth-return";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AuthShell } from "@/components/AuthShell";

export const Route = createFileRoute("/reset-password")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { name: "robots", content: "noindex, nofollow" },
      { title: "Set a new password — Ping" },
      { name: "description", content: "Choose a new password for your Ping account." },
      { property: "og:title", content: "Set a new password — Ping" },
      { property: "og:description", content: "Choose a new Ping password." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Reset,
});

function Reset() {
  const navigate = useNavigate();
  const [pw, setPw] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [verifying, setVerifying] = useState(true);
  const [hasSession, setHasSession] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    let active = true;
    const { code, tokenHash, accessToken, refreshToken, error, errorCode } =
      extractAuthCallbackParams(window.location.search, window.location.hash);

    const cleanRecoveryUrl = () => {
      const cleaned = new URLSearchParams(window.location.search);
      cleaned.delete("code");
      cleaned.delete("state");
      cleaned.delete("token_hash");
      cleaned.delete("type");
      cleaned.delete("error");
      cleaned.delete("error_description");
      cleaned.delete("error_code");
      const nextQs = cleaned.toString();
      window.history.replaceState(
        window.history.state,
        "",
        `${window.location.pathname}${nextQs ? `?${nextQs}` : ""}`,
      );
    };

    const resolveSession = async () => {
      if (error) {
        cleanRecoveryUrl();
        if (active) {
          setErr(formatAuthCallbackError(error, errorCode));
          setVerifying(false);
        }
        return;
      }
      try {
        if (accessToken && refreshToken) {
          const { error: sessionErr } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
          cleanRecoveryUrl();
          if (sessionErr && active) setErr("This reset link may have expired. Request a new one.");
        } else if (tokenHash && typeof supabase.auth.verifyOtp === "function") {
          const { error: otpErr } = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type: "recovery",
          });
          cleanRecoveryUrl();
          if (otpErr && active) {
            setErr("This reset link may have expired. Request a new one.");
          }
        } else if (code) {
          const { data: existing } = await supabase.auth.getSession();
          if (!existing.session) {
            const { error: exchangeErr } = await exchangePkceCodeOnce(code, (authCode) =>
              supabase.auth.exchangeCodeForSession(authCode),
            );
            cleanRecoveryUrl();
            if (exchangeErr && active) {
              setErr("This reset link may have expired. Request a new one.");
            }
          } else {
            cleanRecoveryUrl();
          }
        }
        const { data } = await supabase.auth.getSession();
        if (active) {
          setHasSession(Boolean(data.session));
        }
      } catch {
        cleanRecoveryUrl();
        if (active) {
          setErr("Couldn't verify your reset link. Please request a fresh password reset email.");
        }
      } finally {
        if (active) setVerifying(false);
      }
    };

    void resolveSession();
    return () => {
      active = false;
    };
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (pw.length < 8) return setErr("Use at least 8 characters.");
    setPending(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: pw });
      if (error) {
        const lowerMsg = (error.message || "").toLowerCase();
        if (lowerMsg.includes("different from the old password") || lowerMsg.includes("same password")) {
          return setErr("Please choose a new password different from your previous one.");
        }
        return setErr("This reset link may have expired. Request a new one.");
      }
      toast.success("Password updated");
      navigate({ to: "/", replace: true });
    } catch {
      setErr("Couldn't connect. Please try again.");
    } finally {
      setPending(false);
    }
  };

  return (
    <AuthShell
      title="Set a new password"
      subtitle="Pick something you haven't used before."
      showWelcomeLink={false}
    >
      {verifying ? (
        <p role="status" className="text-sm text-muted-foreground">
          Checking your reset link…
        </p>
      ) : !hasSession ? (
        <div className="space-y-4">
          <p
            role="alert"
            className="rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            {err || "This reset link is missing or expired. Request a fresh password reset email."}
          </p>
          <Button asChild variant="hero" className="w-full">
            <Link to="/forgot-password">Request a new reset link</Link>
          </Button>
          <p className="text-center text-sm text-muted-foreground">
            <Link to="/login" className="underline">
              Back to log in
            </Link>
          </p>
        </div>
      ) : (
        <form onSubmit={submit} className="grid gap-4">
          <div>
            <Label htmlFor="pw">New password</Label>
            <Input
              id="pw"
              type="password"
              autoComplete="new-password"
              value={pw}
              onChange={(e) => setPw(e.target.value)}
              className="mt-1.5 rounded-xl"
            />
          </div>
          {err && (
            <p role="alert" className="text-sm text-destructive">
              {err}
            </p>
          )}
          <Button type="submit" variant="hero" disabled={pending}>
            {pending ? "Saving…" : "Save password"}
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
