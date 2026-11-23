<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Studio architecture
- Use top-level TanStack content routes and the reusable StudioShell for the presentation workspace; no route currently exposes private data.
- Keep browser-safe production contracts in src/lib/studio.ts and add future engine access through server-side adapters; never call privileged production services from browser code.
- The browser-only auth-session store owns the single Supabase subscriber and revision-controlled reads; AuthProvider observes it inside QueryClientProvider so SSR never shares session state.
- Mark private React Query data with meta.private=true or a query key starting with "private"; logout cancels and removes only those queries to preserve public cache.
- Private pages live under the ssr:false `_authenticated` layout whose beforeLoad uses only getInitialSession(); only an explicit unauthenticated state redirects (loading/error show recovery), redirects pass sanitizeRedirect, and the UI gate never replaces server-side auth/RLS. Database provisioning stays in existing signup triggers.
- Identity changes keep AuthProvider neutral until private-query cancellation/removal finishes; future private query keys must include userId to prevent cross-identity reuse. Query cancellation is not token revocation and only aborts transport when that transport consumes its signal.
- WorkspaceProvider (src/lib/workspace-context.tsx) wraps only the `_authenticated` subtree, observes identity through subscribeAuth, and guards every async publish with per-instance identity/selection/init/refresh revisions; tenant data access lives in src/lib/workspace-data.ts and workspace queries use `["private", userId, "workspaces", workspaceId, ...]` without keepPreviousData, so stale tenant data can never render.
