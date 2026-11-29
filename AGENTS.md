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
- Use public top-level routes and authenticated child routes with the reusable StudioShell; tenant content belongs only in the authenticated subtree.
- Keep browser-safe production contracts in src/lib/studio.ts and add future engine access through server-side adapters; never call privileged production services from browser code.
- The browser-only auth-session store owns the single Supabase subscriber and revision-controlled reads; AuthProvider observes it inside QueryClientProvider so SSR never shares session state.
- Mark private React Query data with meta.private=true or a query key starting with "private"; logout cancels and removes only those queries to preserve public cache.
- Private pages live under the ssr:false `_authenticated` layout whose beforeLoad uses only getInitialSession(); only an explicit unauthenticated state redirects (loading/error show recovery), redirects pass sanitizeRedirect, and the UI gate never replaces server-side auth/RLS. Database provisioning stays in existing signup triggers.
- Identity changes keep AuthProvider neutral until private-query cancellation/removal finishes; future private query keys must include userId to prevent cross-identity reuse. Query cancellation is not token revocation and only aborts transport when that transport consumes its signal.
- WorkspaceProvider (src/lib/workspace-context.tsx) wraps only the `_authenticated` subtree, observes identity through subscribeAuth, and guards every async publish with per-instance identity/selection/init/refresh revisions; tenant data access lives in src/lib/workspace-data.ts and workspace queries use `["private", userId, "workspaces", workspaceId, ...]` without keepPreviousData, so stale tenant data can never render.
- Project reads and creation use authenticated TanStack server functions and the existing RPC with the user-scoped client; never use admin or direct inserts, preserving database authorization and atomic initial scripts.
- Resolve the workspace before mounting keyed project forms/lists; suspense queries start inside that scope rather than a route loader because workspace selection is asynchronous and client-owned.
- Store creative mode and assisted direction as readable project description through the existing RPC; do not add metadata arguments or mutate database signatures to store these choices.
- The public dashboard loads only an authenticated client-side exact count across the user's visible workspaces; never fetch private data in its SSR loader or mount WorkspaceProvider outside the authenticated subtree.
- Project detail reads scope the project, latest script and paginated scenes by both workspace and project through user-authenticated server functions; this keeps detail views tenant-isolated without introducing write permissions.
- Scene creation goes through the append_scene RPC (SECURITY DEFINER with internal role/status checks) via an authenticated server function; authenticated keeps no direct write grants on scenes.
