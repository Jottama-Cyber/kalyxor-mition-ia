import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Session } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider, useAuth } from "@/lib/auth";
import { disposeAuthSession } from "@/lib/auth-session";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(), onAuthStateChange: vi.fn(), signUp: vi.fn(),
  signInWithPassword: vi.fn(), signOut: vi.fn(), unsubscribe: vi.fn(),
  navigate: vi.fn(), invalidate: vi.fn(),
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: mocks } }));
const router = { navigate: mocks.navigate, invalidate: mocks.invalidate };
vi.mock("@tanstack/react-router", () => ({ useRouter: () => router }));
let auth: ReturnType<typeof useAuth>;
let listener: (event: string, session: Session | null) => void;
const session = { user: { id: "test-user" } } as Session;
function Probe() { auth = useAuth(); return <span>{auth.loading ? "loading" : auth.user?.id ?? "signed-out"}</span>; }
function mount(client = new QueryClient()) {
  return render(<QueryClientProvider client={client}><AuthProvider><Probe /></AuthProvider></QueryClientProvider>);
}
beforeEach(() => {
  disposeAuthSession();
  vi.resetAllMocks();
  mocks.onAuthStateChange.mockImplementation((cb) => { listener = cb; return { data: { subscription: { unsubscribe: mocks.unsubscribe } } }; });
  mocks.getSession.mockResolvedValue({ data: { session: null }, error: null });
  mocks.signUp.mockResolvedValue({ data: { session: null }, error: null });
  mocks.signInWithPassword.mockResolvedValue({ error: null });
  mocks.signOut.mockImplementation(async () => { listener("SIGNED_OUT", null); return { error: null }; });
  mocks.navigate.mockResolvedValue(undefined);
});
afterEach(() => { cleanup(); disposeAuthSession(); });
describe("Global auth lifecycle", () => {
  it("restores the existing session and unsubscribes on unmount", async () => {
    mocks.getSession.mockResolvedValue({ data: { session }, error: null });
    const view = mount();
    await screen.findByText("test-user");
    expect(mocks.getSession).toHaveBeenCalledTimes(1);
    expect(mocks.onAuthStateChange).toHaveBeenCalledTimes(1);
    view.unmount();
    expect(mocks.unsubscribe).toHaveBeenCalledTimes(1);
  });
  it("does not let a late initialization overwrite a new auth event", async () => {
    let resolve: (value: unknown) => void = () => {};
    mocks.getSession.mockReturnValue(new Promise(r => { resolve = r; }));
    mount();
    act(() => listener("SIGNED_IN", session));
    await act(async () => resolve({ data: { session: null }, error: null }));
    expect(screen.getByText("test-user")).toBeInTheDocument();
  });
  it("sends full_name and handles accepted signup without a session", async () => {
    mount(); await screen.findByText("signed-out");
    const result = await auth.signUp("test@example.com", "abcdefgh", "Full Name");
    expect(result.needsConfirmation).toBe(true);
    expect(mocks.signUp).toHaveBeenCalledWith({ email: "test@example.com", password: "abcdefgh", options: { data: { full_name: "Full Name" }, emailRedirectTo: `${window.location.origin}/auth` } });
    expect(auth.user).toBeNull();
  });
  it("uses email/password login and rejects duplicate operations", async () => {
    mount(); await screen.findByText("signed-out");
    let resolve: (value: unknown) => void = () => {};
    mocks.signInWithPassword.mockReturnValue(new Promise(r => { resolve = r; }));
    const first = auth.signIn("test@example.com", "abcdefgh");
    await expect(auth.signIn("test@example.com", "abcdefgh")).rejects.toThrow("Aguarde");
    resolve({ error: null }); await first;
    expect(mocks.signInWithPassword).toHaveBeenCalledTimes(1);
    expect(mocks.signInWithPassword).toHaveBeenCalledWith({ email: "test@example.com", password: "abcdefgh" });
  });
  it("clears session and private cache, retains public data and replaces history", async () => {
    const client = new QueryClient();
    client.setQueryData(["private", "profile"], { id: "test-user" });
    client.setQueryData(["public", "gallery"], [1]);
    mocks.getSession.mockResolvedValue({ data: { session }, error: null });
    mount(client); await screen.findByText("test-user");
    await act(async () => { await auth.signOut(); });
    await waitFor(() => expect(auth.session).toBeNull());
    expect(mocks.signOut).toHaveBeenCalledTimes(1);
    expect(client.getQueryData(["private", "profile"])).toBeUndefined();
    expect(client.getQueryData(["public", "gallery"])).toEqual([1]);
    expect(mocks.navigate).toHaveBeenCalledWith({ to: "/auth", replace: true });
  });
  it("returns a safe login error instead of exposing provider details", async () => {
    mount(); await screen.findByText("signed-out");
    mocks.signInWithPassword.mockResolvedValue({ error: { message: "internal details", code: "invalid_credentials" } });
    await expect(auth.signIn("test@example.com", "abcdefgh")).rejects.toThrow("Confira e-mail e senha");
  });
  it("exposes error and retry without signing out or discarding a known session", async () => {
    mocks.getSession.mockResolvedValue({ data: { session }, error: null });
    mount(); await screen.findByText("test-user");
    mocks.getSession.mockRejectedValueOnce(new Error("storage unavailable"));
    await act(async () => { await auth.retryAuthSession(); });
    expect(auth.status).toBe("error");
    expect(auth.session).toBe(session);
    expect(mocks.signOut).not.toHaveBeenCalled();
    await act(async () => { await auth.retryAuthSession(); });
    expect(auth.status).toBe("authenticated");
    expect(mocks.onAuthStateChange).toHaveBeenCalledTimes(1);
  });
  it("keeps a new identity neutral until private cancellation/removal completes", async () => {
    const client = new QueryClient();
    client.setQueryData(["private", "test-user", "profile"], { owner: "test-user" });
    client.setQueryData(["public", "gallery"], [1]);
    let complete: () => void = () => {};
    const cancel = vi.spyOn(client, "cancelQueries").mockImplementation(() => new Promise<void>(resolve => { complete = resolve; }));
    mocks.getSession.mockResolvedValue({ data: { session }, error: null });
    mount(client); await screen.findByText("test-user");
    act(() => listener("SIGNED_IN", { user: { id: "next-user" } } as Session));
    expect(auth.user).toBeNull();
    expect(auth.status).toBe("loading");
    await waitFor(() => expect(cancel).toHaveBeenCalledTimes(1));
    expect(client.getQueryData(["private", "test-user", "profile"])).toEqual({ owner: "test-user" });
    await act(async () => { complete(); });
    await screen.findByText("next-user");
    expect(client.getQueryData(["private", "test-user", "profile"])).toBeUndefined();
    expect(client.getQueryData(["public", "gallery"])).toEqual([1]);
  });
  it("does not clear cache or re-read for same-user login and token refresh", async () => {
    const client = new QueryClient();
    const cancel = vi.spyOn(client, "cancelQueries");
    mocks.getSession.mockResolvedValue({ data: { session }, error: null });
    mount(client); await screen.findByText("test-user");
    await act(async () => { listener("SIGNED_IN", session); listener("TOKEN_REFRESHED", session); listener("USER_UPDATED", session); });
    expect(auth.user?.id).toBe("test-user");
    expect(cancel).not.toHaveBeenCalled();
    expect(mocks.getSession).toHaveBeenCalledTimes(1);
  });
  it("cancels a real private query and prevents a late result from returning to cache", async () => {
    const client = new QueryClient();
    let resolve: (value: string) => void = () => {};
    let aborted = false;
    const pending = client.fetchQuery({ queryKey: ["private", "test-user", "projects"], queryFn: ({ signal }) => {
      signal.addEventListener("abort", () => { aborted = true; });
      return new Promise<string>(done => { resolve = done; });
    } }).catch(() => undefined);
    mocks.getSession.mockResolvedValue({ data: { session }, error: null });
    mount(client); await screen.findByText("test-user");
    await act(async () => { listener("SIGNED_OUT", null); });
    await waitFor(() => expect(auth.status).toBe("unauthenticated"));
    expect(aborted).toBe(true);
    resolve("old private result");
    await pending;
    expect(client.getQueryData(["private", "test-user", "projects"])).toBeUndefined();
  });
  it("runs private-cache work outside the listener callback stack", async () => {
    const client = new QueryClient();
    const cancel = vi.spyOn(client, "cancelQueries");
    mocks.getSession.mockResolvedValue({ data: { session }, error: null });
    mount(client); await screen.findByText("test-user");
    act(() => {
      listener("SIGNED_OUT", null);
      expect(cancel).not.toHaveBeenCalled();
      expect(mocks.getSession).toHaveBeenCalledTimes(1);
      expect(mocks.signOut).not.toHaveBeenCalled();
    });
    await waitFor(() => expect(cancel).toHaveBeenCalledTimes(1));
  });
  it("retries failed cache coordination before releasing the next identity", async () => {
    const client = new QueryClient();
    client.setQueryData(["private", "test-user", "profile"], { owner: "test-user" });
    const cancel = vi.spyOn(client, "cancelQueries").mockRejectedValueOnce(new Error("cancel failure"));
    const next = { user: { id: "next-user" } } as Session;
    mocks.getSession.mockResolvedValue({ data: { session }, error: null });
    mount(client); await screen.findByText("test-user");
    await act(async () => { listener("SIGNED_IN", next); });
    await waitFor(() => expect(auth.status).toBe("error"));
    expect(auth.user).toBeNull();
    mocks.getSession.mockResolvedValue({ data: { session: next }, error: null });
    await act(async () => { await auth.retryAuthSession(); });
    await screen.findByText("next-user");
    expect(cancel.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(client.getQueryData(["private", "test-user", "profile"])).toBeUndefined();
  });
  it("only releases the latest identity when events arrive during cleanup", async () => {
    const client = new QueryClient();
    let complete: () => void = () => {};
    const cancel = vi.spyOn(client, "cancelQueries").mockImplementationOnce(() => new Promise<void>(resolve => { complete = resolve; }));
    mocks.getSession.mockResolvedValue({ data: { session }, error: null });
    mount(client); await screen.findByText("test-user");
    act(() => listener("SIGNED_IN", { user: { id: "obsolete-user" } } as Session));
    await waitFor(() => expect(cancel).toHaveBeenCalledTimes(1));
    act(() => listener("SIGNED_IN", { user: { id: "latest-user" } } as Session));
    expect(auth.user).toBeNull();
    await act(async () => { complete(); });
    await screen.findByText("latest-user");
    expect(auth.user?.id).toBe("latest-user");
  });
});describe("Auth coordination by generation", () => {
  const user = (id: string) => ({ user: { id } }) as Session;
  function gate() {
    const resolvers: Array<() => void> = [];
    return { resolvers, impl: () => new Promise<void>(r => { resolvers.push(r); }) };
  }
  async function start(client: QueryClient) {
    mocks.getSession.mockResolvedValue({ data: { session }, error: null });
    mount(client); await screen.findByText("test-user");
  }
  it("A → B → C with the first cleanup suspended still cleans C's cache", async () => {
    const client = new QueryClient();
    const g = gate();
    const cancel = vi.spyOn(client, "cancelQueries").mockImplementation(g.impl);
    await start(client);
    act(() => listener("SIGNED_IN", user("B")));
    await waitFor(() => expect(cancel).toHaveBeenCalledTimes(1));
    act(() => listener("SIGNED_IN", user("C")));
    client.setQueryData(["private", "B", "projects"], ["b"]);
    await act(async () => { g.resolvers[0]!(); });
    await waitFor(() => expect(cancel).toHaveBeenCalledTimes(2));
    expect(auth.user).toBeNull();
    await act(async () => { g.resolvers[1]!(); });
    await screen.findByText("C");
    expect(client.getQueryData(["private", "B", "projects"])).toBeUndefined();
  });
  it("A → B → C → D with several pending operations releases only D after all cleanups", async () => {
    const client = new QueryClient();
    const g = gate();
    const cancel = vi.spyOn(client, "cancelQueries").mockImplementation(g.impl);
    await start(client);
    act(() => listener("SIGNED_IN", user("B")));
    await waitFor(() => expect(cancel).toHaveBeenCalledTimes(1));
    act(() => { listener("SIGNED_IN", user("C")); listener("SIGNED_IN", user("D")); });
    client.setQueryData(["private", "C", "x"], 1);
    await act(async () => { g.resolvers[0]!(); });
    await waitFor(() => expect(cancel).toHaveBeenCalledTimes(2));
    expect(auth.user).toBeNull();
    await act(async () => { g.resolvers[1]!(); });
    await screen.findByText("D");
    expect(client.getQueryData(["private", "C", "x"])).toBeUndefined();
  });
  it("logout during an identity change ends signed out with cleanup done", async () => {
    const client = new QueryClient();
    const g = gate();
    const cancel = vi.spyOn(client, "cancelQueries").mockImplementation(g.impl);
    await start(client);
    act(() => listener("SIGNED_IN", user("B")));
    await waitFor(() => expect(cancel).toHaveBeenCalledTimes(1));
    act(() => listener("SIGNED_OUT", null));
    client.setQueryData(["private", "B", "x"], 1);
    await act(async () => { g.resolvers[0]!(); });
    await waitFor(() => expect(cancel).toHaveBeenCalledTimes(2));
    expect(auth.status).toBe("loading");
    await act(async () => { g.resolvers[1]!(); });
    await screen.findByText("signed-out");
    expect(client.getQueryData(["private", "B", "x"])).toBeUndefined();
  });
  it("an old task never releases the wrong user", async () => {
    const client = new QueryClient();
    const g = gate();
    vi.spyOn(client, "cancelQueries").mockImplementation(g.impl);
    await start(client);
    const seen: Array<string | undefined> = [];
    act(() => listener("SIGNED_IN", user("B")));
    await waitFor(() => expect(g.resolvers).toHaveLength(1));
    act(() => listener("SIGNED_IN", user("C")));
    await act(async () => { g.resolvers[0]!(); });
    seen.push(auth.user?.id);
    await waitFor(() => expect(g.resolvers).toHaveLength(2));
    await act(async () => { g.resolvers[1]!(); });
    await screen.findByText("C");
    expect(seen).toEqual([undefined]);
  });
  it("cancelQueries failure keeps the UI protected and the queue usable", async () => {
    const client = new QueryClient();
    client.setQueryData(["private", "test-user", "p"], 1);
    const cancel = vi.spyOn(client, "cancelQueries").mockRejectedValueOnce(new Error("x"));
    await start(client);
    await act(async () => { listener("SIGNED_IN", user("B")); });
    await waitFor(() => expect(auth.status).toBe("error"));
    expect(auth.user).toBeNull();
    await act(async () => { listener("TOKEN_REFRESHED", user("B")); });
    await screen.findByText("B");
    expect(cancel).toHaveBeenCalledTimes(2);
    expect(client.getQueryData(["private", "test-user", "p"])).toBeUndefined();
  });
  it("router.invalidate failure is not marked complete and is retried", async () => {
    const client = new QueryClient();
    await start(client);
    mocks.invalidate.mockRejectedValueOnce(new Error("loader")).mockResolvedValue(undefined);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await act(async () => { listener("SIGNED_IN", user("B")); });
    await screen.findByText("B");
    await waitFor(() => expect(mocks.invalidate).toHaveBeenCalledTimes(1));
    await act(async () => { listener("TOKEN_REFRESHED", user("B")); });
    await waitFor(() => expect(mocks.invalidate).toHaveBeenCalledTimes(2));
    await act(async () => { listener("TOKEN_REFRESHED", user("B")); });
    expect(mocks.invalidate).toHaveBeenCalledTimes(2);
    warn.mockRestore();
  });
  it("preserves the preventive cleanup before supabase signOut", async () => {
    const client = new QueryClient();
    client.setQueryData(["private", "test-user", "p"], 1);
    await start(client);
    let cacheAtSignOut: unknown = "unset";
    mocks.signOut.mockImplementation(async () => {
      cacheAtSignOut = client.getQueryData(["private", "test-user", "p"]);
      listener("SIGNED_OUT", null);
      return { error: null };
    });
    await act(async () => { await auth.signOut(); });
    expect(cacheAtSignOut).toBeUndefined();
    await screen.findByText("signed-out");
  });
});
