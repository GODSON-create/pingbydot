# Google OAuth: read-only diagnostic findings

No code, environment variables, backend settings, migrations, connections, or production data were changed. Only this diagnostic report was saved.

## 1. Backend identity

**This project uses Lovable Cloud, not a user-connected external backend.**

Evidence from the current project's `project_info` metadata:
- `Managed by Lovable: true`.
- Backend identity is explicitly **Lovable Cloud**.
- The instance identifier, session-tool binding, and client configuration all match the production backend identifier you supplied—not the other project where you entered Google credentials.
- `supabase/config.toml:1` independently identifies that same backend.

The Cloud health check reports database and auth reachable. That does **not** establish that Google sign-in works.

## 2. Supported Google credentials UI

Open **this Ping project** in Lovable:

**More → Users → Auth settings → Sign In Methods → Google → Google settings**.

Use the Google provider's own-client credential controls for the Client ID and Client Secret. Use the callback URL displayed there when configuring Google; do not substitute the callback from the other backend.

There is no separate Cloud icon in the current interface. On mobile, start in **Chat → bottom-right … → More**, then open **Users → Auth settings**.

This path is documented by Lovable's Google-auth and editor-navigation guidance. I cannot see your account's rendered settings panel or confirm your permission to edit it.

## 3. Backend association and ownership

**The supplied production backend is verified as the backend managed for this Lovable project.** Current metadata binds both the available backend tools and client configuration to it.

That confirms the project/backend association and Lovable management—not the legal owner or membership of a separate provider organization. I cannot verify an external dashboard ownership relationship or the ownership of the other backend. Its credentials are not evidence that this project's Google configuration was updated.

## 4. Correction without database migration

**The supported credential-management flow does not require migrating data or changing the production backend identifier.** Configure the Google provider on this project's existing Lovable Cloud backend.

Important distinction: this checkout deliberately uses two sign-in paths:
- Lovable-hosted domains can use managed Google sign-in.
- `www.justping.cv` uses direct backend OAuth (`src/components/AuthShell.tsx:128–150, 228–237`; `src/lib/google-oauth-helpers.ts:340–371`).

Therefore, successful sign-in in the Lovable preview would not prove the Vercel-hosted path works. Your reported `external.google=true` says the provider is enabled; the reported “missing OAuth secret” says the failing authorization path lacks usable provider credentials. I did not independently inspect private credential values or reproduce that authorization request.

## 5. Source versus deployed release

**The live site is Vercel-hosted; it is not this project's listed Lovable deployment.**

Verified public request: `https://www.justping.cv/app` returned HTTP 200 with `server: Vercel` and an `x-vercel-id` header.

Lovable's `get_urls` metadata lists `https://justping.lovable.app` as published/primary, plus this project's Lovable preview; it does not list `www.justping.cv`.

This repository is clearly intended for that app: `src/lib/site.ts:3–4` defaults to `https://www.justping.cv` and `/app`; `vite.config.ts` configures the `/app` base; `docs/VERCEL_DEPLOYMENT_RUNBOOK.md` describes Vercel deployment.

**I cannot verify that the current checkout is the exact source revision deployed on Vercel.** The checkout is commit `3f66a51` on a local edit branch; its visible remotes are Lovable-internal, not evidence of a GitHub release branch. The runbook describes a proposed `main` production policy, not verified live settings, and contains stale configuration details. No authenticated Vercel deployment metadata or Git-sync branch status was available.

## Safest next action

Inspect **Google settings inside this Ping project's Lovable Users panel** first; do not reconnect a backend or replace the production identifier. If making changes is later authorized, save the credentials there and test the actual Vercel site's sign-in path, not only the preview.

Separately, obtain the Vercel production deployment's **Git repository, branch, and commit SHA**, and compare them with Lovable **Project settings → Git**. Those non-secret details are needed to establish exact release provenance.

Any follow-up remains diagnostic-only unless you explicitly authorize changes. No deployment or backend migration is proposed.
