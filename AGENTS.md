<!-- LOVABLE:BEGIN -->

> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

<!-- LOVABLE:END -->

- Public feed, Ping and profile reads use anonymous server functions with an explicit author foreign key, so SSR share pages never depend on browser sessions or ambiguous joins.
- Feed pagination belongs in validated URL search parameters so older Pings remain reachable and shareable.
- Share artwork uses one Satori tree with embedded font and CSS artwork tokens; browser PNG previews are the exported files, while public social PNGs use the same full card scaled to fit without cropping.
- Public social images read only public Ping fields, never fetch arbitrary remote media server-side, and use short caching plus content-derived ETags so edits and deletions revalidate.
- Navigation and share artwork use the shared brand asset registry; logo artwork is embedded for rendering, and missing assets use text fallback so neither path invents a mark or fetches remote media server-side.
- Administrator functions verify the caller's database role before importing privileged clients; roles are grantable only through trusted manual operations, not app endpoints.
- Moderation changes and audit entries commit atomically through a service-role-only database function; hidden Pings have owner reads but public readers and social images explicitly exclude them.
- Public origin, canonical/OG helpers and site JSON-LD live in src/lib/site.ts (VITE_SITE_ORIGIN override) so a custom-domain move changes one value.
- Sitemap is router-derived (staticData.sitemap on every route) plus paginated public Ping/profile queries with the publishable client; private sections use exclude-subtree and noindex.
- Connections use a SECURITY INVOKER owner-scoped atomic save RPC to switch primary without partial writes; public profile SSR explicitly selects only public connections and validates destinations again.
- Public profile and social-edge reads must follow visible Ping or discussion activity, with owners retaining access to their own rows; media object reads stay owner-folder scoped while the media bucket is private.
