import { StrictMode, type ReactNode } from "react";
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Session } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { disposeAuthSession } from "@/lib/auth-session";
import { WorkspaceProvider, useWorkspace, type WorkspaceContextValue } from "@/lib/workspace-context";
import type { WorkspaceMembership, WorkspaceRole } from "@/lib/workspace-data";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(), onAuthStateChange: vi.fn(), unsubscribe: vi.fn(),
  fetchActiveMemberships: vi.fn(), fetchActiveMembership: vi.fn(),
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { getSession: mocks.getSession, onAuthStateChange: mocks.onAuthStateChange } } }));
vi.mock("@/lib/workspace-data", async (orig) => ({
  ...(await orig<typeof import("@/lib/workspace-data")>()),
  fetchActiveMemberships: mocks.fetchActiveMemberships,
  fetchActiveMembership: mocks.fetchActiveMembership,
}));

let listener: (event: string, session: Session | null) => void;
let ctx: WorkspaceContextValue;
const sessionFor = (id: string) => ({ user: { id } }) as Session;
const ws = (id: string, role: WorkspaceRole = "editor", status: "active" | "archived" = "active"): WorkspaceMembership => ({
  role, memberStatus: "active", joinedAt: "",
  workspace: { id, name: `Estúdio ${id}`, workspace_type: "team", owner_id: "o", status, settings: {}, created_at: "", updated_at: "" },
});
function deferred<T>() { let resolve!: (v: T) => void, reject!: (e: unknown) => void; const promise = new Promise<T>((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; }
function Probe() { ctx = useWorkspace(); return null; }
function mount(client = new QueryClient(), wrap: (n: ReactNode) => ReactNode = (n) => n) {
  return render(<>{wrap(<QueryClientProvider client={client}><WorkspaceProvider><Probe /></WorkspaceProvider></QueryClientProvider>)}</>);
}
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

beforeEach(() => {
  disposeAuthSession();
  vi.resetAllMocks();
  localStorage.clear();
  mocks.onAuthStateChange.mockImplementation((cb) => { listener = cb; return { data: { subscription: { unsubscribe: mocks.unsubscribe } } }; });
  mocks.getSession.mockResolvedValue({ data: { session: sessionFor("user-a") }, error: null });
});
afterEach(() => { cleanup(); disposeAuthSession(); vi.restoreAllMocks(); });

describe("WorkspaceProvider", () => {
  it("auto-selects the only workspace and persists it per user", async () => {
    mocks.fetchActiveMemberships.mockResolvedValue([ws("w1")]);
    mount(); await settle();
    expect(ctx.workspaceId).toBe("w1");
    expect(ctx.isLoadingWorkspaces).toBe(false);
    expect(localStorage.getItem("kalyxor_active_workspace_user-a")).toBe("w1");
  });

  it("waits for a manual choice with several workspaces, and restores a saved one", async () => {
    mocks.fetchActiveMemberships.mockResolvedValue([ws("w1"), ws("w2")]);
    const view = mount(); await settle();
    expect(ctx.workspaceId).toBeNull();
    expect(ctx.isLoadingWorkspaces).toBe(false);
    view.unmount(); disposeAuthSession();
    localStorage.setItem("kalyxor_active_workspace_user-a", "w2");
    mount(); await settle();
    expect(ctx.workspaceId).toBe("w2");
  });

  it("1. rapid switching keeps the last selection (LWW)", async () => {
    mocks.fetchActiveMemberships.mockResolvedValue([ws("w1"), ws("w2"), ws("w3")]);
    mount(); await settle();
    const slow = deferred<WorkspaceMembership>(), fast = deferred<WorkspaceMembership>();
    mocks.fetchActiveMembership.mockReturnValueOnce(slow.promise).mockReturnValueOnce(fast.promise);
    let p1!: Promise<void>, p2!: Promise<void>;
    act(() => { p1 = ctx.selectWorkspace("w2"); p2 = ctx.selectWorkspace("w3"); });
    await act(async () => { fast.resolve(ws("w3")); await p2; });
    await act(async () => { slow.resolve(ws("w2")); await p1; });
    expect(ctx.workspaceId).toBe("w3");
    expect(ctx.isSwitchingWorkspace).toBe(false);
    expect(localStorage.getItem("kalyxor_active_workspace_user-a")).toBe("w3");
  });

  it("2. logout during a pending selection publishes nothing", async () => {
    mocks.fetchActiveMemberships.mockResolvedValue([ws("w1"), ws("w2")]);
    mount(); await settle();
    const pending = deferred<WorkspaceMembership>();
    mocks.fetchActiveMembership.mockReturnValueOnce(pending.promise);
    let p!: Promise<void>;
    act(() => { p = ctx.selectWorkspace("w2"); });
    act(() => listener("SIGNED_OUT", null));
    await act(async () => { pending.resolve(ws("w2")); await p; });
    expect(ctx.userId).toBeNull();
    expect(ctx.workspaceId).toBeNull();
    expect(ctx.workspaces).toEqual([]);
    expect(ctx.isSwitchingWorkspace).toBe(false);
    expect(localStorage.getItem("kalyxor_active_workspace_user-a")).toBeNull();
  });

  it("3. a user switch during selection never leaks the previous account's workspace", async () => {
    mocks.fetchActiveMemberships.mockResolvedValueOnce([ws("a1"), ws("a2")]);
    mount(); await settle();
    const pending = deferred<WorkspaceMembership>();
    mocks.fetchActiveMembership.mockReturnValueOnce(pending.promise);
    mocks.fetchActiveMemberships.mockResolvedValueOnce([ws("b1")]);
    let p!: Promise<void>;
    act(() => { p = ctx.selectWorkspace("a2"); });
    act(() => listener("SIGNED_IN", sessionFor("user-b")));
    await settle();
    await act(async () => { pending.resolve(ws("a2")); await p; });
    expect(ctx.userId).toBe("user-b");
    expect(ctx.workspaceId).toBe("b1");
    expect(localStorage.getItem("kalyxor_active_workspace_user-a")).toBeNull();
    expect(localStorage.getItem("kalyxor_active_workspace_user-b")).toBe("b1");
  });

  it("4. a manual selection during initialization wins and loading still ends", async () => {
    localStorage.setItem("kalyxor_active_workspace_user-a", "w1");
    const list = deferred<WorkspaceMembership[]>();
    mocks.fetchActiveMemberships.mockReturnValueOnce(list.promise);
    mocks.fetchActiveMembership.mockResolvedValueOnce(ws("w2"));
    mount(); await settle();
    await act(async () => { await ctx.selectWorkspace("w2"); });
    await act(async () => { list.resolve([ws("w1"), ws("w2")]); });
    await settle();
    expect(ctx.workspaceId).toBe("w2");
    expect(ctx.isLoadingWorkspaces).toBe(false);
  });

  it("5. a stale refresh cannot overwrite a newer manual selection", async () => {
    mocks.fetchActiveMemberships.mockResolvedValueOnce([ws("w1"), ws("w2")]);
    localStorage.setItem("kalyxor_active_workspace_user-a", "w1");
    mount(); await settle();
    const refresh = deferred<WorkspaceMembership[]>();
    mocks.fetchActiveMemberships.mockReturnValueOnce(refresh.promise);
    mocks.fetchActiveMembership.mockResolvedValueOnce(ws("w2"));
    let r!: Promise<void>;
    act(() => { r = ctx.refreshWorkspaces(); });
    await act(async () => { await ctx.selectWorkspace("w2"); });
    await act(async () => { refresh.resolve([ws("w1", "viewer"), ws("w2")]); await r; });
    expect(ctx.workspaceId).toBe("w2");
    expect(ctx.userRole).toBe("editor");
  });

  it("6. refresh reflects a role change from editor to viewer", async () => {
    mocks.fetchActiveMemberships.mockResolvedValueOnce([ws("w1", "editor")]);
    mount(); await settle();
    expect(ctx.canEdit).toBe(true);
    mocks.fetchActiveMemberships.mockResolvedValueOnce([ws("w1", "viewer")]);
    await act(async () => { await ctx.refreshWorkspaces(); });
    expect(ctx.userRole).toBe("viewer");
    expect(ctx.canEdit).toBe(false);
  });

  it("7. removal or suspension clears the selection and its authorization", async () => {
    mocks.fetchActiveMemberships.mockResolvedValueOnce([ws("w1", "admin")]);
    mount(); await settle();
    mocks.fetchActiveMemberships.mockResolvedValueOnce([]);
    await act(async () => { await ctx.refreshWorkspaces(); });
    expect(ctx.activeWorkspace).toBeNull();
    expect(ctx.userRole).toBeNull();
    expect(ctx.memberStatus).toBeNull();
    expect(localStorage.getItem("kalyxor_active_workspace_user-a")).toBeNull();
  });

  it("8. an archived workspace is selectable but read-only", async () => {
    mocks.fetchActiveMemberships.mockResolvedValueOnce([ws("w1"), ws("old", "owner", "archived")]);
    mocks.fetchActiveMembership.mockResolvedValueOnce(ws("old", "owner", "archived"));
    mount(); await settle();
    await act(async () => { await ctx.selectWorkspace("old"); });
    expect(ctx.workspaceId).toBe("old");
    expect(ctx.isArchived).toBe(true);
    expect(ctx.memberStatus).toBe("active");
    expect(ctx.userRole).toBe("owner");
    expect(ctx.canEdit).toBe(false);
  });

  it("9. localStorage read and write failures do not break selection", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked"); });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("quota"); });
    mocks.fetchActiveMemberships.mockResolvedValue([ws("w1")]);
    mount(); await settle();
    expect(ctx.workspaceId).toBe("w1");
    expect(ctx.error).toBeNull();
  });

  it("10. Strict Mode effect replays end in one consistent state", async () => {
    mocks.fetchActiveMemberships.mockResolvedValue([ws("w1")]);
    mount(new QueryClient(), (n) => <StrictMode>{n}</StrictMode>);
    await waitFor(() => expect(ctx.workspaceId).toBe("w1"));
    expect(ctx.isLoadingWorkspaces).toBe(false);
    expect(ctx.isSwitchingWorkspace).toBe(false);
  });

  it("cancels the previous workspace's private queries on switch", async () => {
    const client = new QueryClient();
    const cancel = vi.spyOn(client, "cancelQueries");
    mocks.fetchActiveMemberships.mockResolvedValue([ws("w1"), ws("w2")]);
    localStorage.setItem("kalyxor_active_workspace_user-a", "w1");
    mocks.fetchActiveMembership.mockResolvedValueOnce(ws("w2"));
    mount(client); await settle();
    await act(async () => { await ctx.selectWorkspace("w2"); });
    expect(cancel).toHaveBeenCalledWith({ queryKey: ["private", "user-a", "workspaces", "w1"] });
  });
});
