import type { AuthChangeEvent, Session } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAuthSessionStore } from "@/lib/auth-session";

function deferred<T>() {
  let resolve: (value: T) => void = () => {};
  let reject: (reason: Error) => void = () => {};
  const promise = new Promise<T>((done, fail) => { resolve = done; reject = fail; });
  return { promise, resolve, reject };
}
const session = { user: { id: "user-a" }, access_token: "test-token-a" } as Session;
const sessionB = { user: { id: "user-b" }, access_token: "test-token-b" } as Session;
const result = (value: Session | null) => ({ data: { session: value }, error: null });
let listener: (event: AuthChangeEvent, session: Session | null) => void;
const getSession = vi.fn();
const unsubscribe = vi.fn();
const onAuthStateChange = vi.fn((callback: typeof listener) => {
  listener = callback;
  return { data: { subscription: { id: "test-subscription", callback, unsubscribe } } };
});
let store: ReturnType<typeof createAuthSessionStore>;
beforeEach(() => {
  vi.clearAllMocks();
  getSession.mockResolvedValue(result(null));
  store = createAuthSessionStore(() => ({ getSession, onAuthStateChange }));
});
afterEach(() => store.dispose());

describe("Centralized auth session", () => {
  it("initializes without a session", async () => {
    expect(await store.getInitialSession()).toEqual({ status: "unauthenticated", session: null, error: null });
  });
  it("initializes with a valid session and caches the read", async () => {
    getSession.mockResolvedValue(result(session));
    expect((await store.getInitialSession()).session).toBe(session);
    expect((await store.getInitialSession()).status).toBe("authenticated");
    expect(getSession).toHaveBeenCalledTimes(1);
  });
  it("deduplicates simultaneous consumers and keeps exactly one listener", async () => {
    const pending = deferred<ReturnType<typeof result>>();
    getSession.mockReturnValue(pending.promise);
    const first = store.getInitialSession();
    const second = store.getInitialSession();
    const stopA = store.subscribeAuth(vi.fn());
    const stopB = store.subscribeAuth(vi.fn());
    expect(second).toBe(first);
    await Promise.resolve();
    expect(getSession).toHaveBeenCalledTimes(1);
    expect(onAuthStateChange).toHaveBeenCalledTimes(1);
    pending.resolve(result(session));
    await first;
    stopA();
    expect(unsubscribe).not.toHaveBeenCalled();
    stopB();
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });
  it("recovers error explicitly without replacing the listener", async () => {
    getSession.mockRejectedValueOnce(new Error("private storage details"));
    const failure = await store.getInitialSession();
    expect(failure.status).toBe("error");
    expect(failure.error?.message).not.toContain("private storage details");
    await store.getInitialSession();
    expect(getSession).toHaveBeenCalledTimes(1);
    getSession.mockResolvedValue(result(session));
    expect((await store.retryAuthSession()).session).toBe(session);
    expect(onAuthStateChange).toHaveBeenCalledTimes(1);
  });
  it("preserves cached credentials and storage on read failure", async () => {
    const removeItem = vi.spyOn(Storage.prototype, "removeItem");
    getSession.mockResolvedValue(result(session));
    await store.getInitialSession();
    getSession.mockResolvedValue({ data: { session: null }, error: new Error("storage") });
    const state = await store.retryAuthSession();
    expect(state.status).toBe("error");
    expect(state.session).toBe(session);
    expect(state.session?.access_token).toBe("test-token-a");
    expect(removeItem).not.toHaveBeenCalled();
    removeItem.mockRestore();
  });
  it("INITIAL_SESSION with a session defeats an older read", async () => {
    const pending = deferred<ReturnType<typeof result>>();
    getSession.mockReturnValue(pending.promise);
    const first = store.getInitialSession();
    await Promise.resolve();
    listener("INITIAL_SESSION", session);
    expect((await first).session).toBe(session);
    pending.resolve(result(null));
    await pending.promise;
    expect((await store.getInitialSession()).session).toBe(session);
  });
  it("INITIAL_SESSION null during a successful read prevails over the old snapshot", async () => {
    const pending = deferred<ReturnType<typeof result>>();
    getSession.mockReturnValue(pending.promise);
    const first = store.getInitialSession();
    await Promise.resolve();
    listener("INITIAL_SESSION", null);
    pending.resolve(result(session));
    expect((await first).status).toBe("unauthenticated");
  });
  it("does not mistake INITIAL_SESSION null plus a storage rejection for logout", async () => {
    const pending = deferred<ReturnType<typeof result>>();
    getSession.mockReturnValue(pending.promise);
    const first = store.getInitialSession();
    await Promise.resolve();
    listener("INITIAL_SESSION", null);
    pending.reject(new Error("storage"));
    expect((await first).status).toBe("error");
    listener("INITIAL_SESSION", null);
    expect((await store.getInitialSession()).status).toBe("error");
  });
  it("retry invalidates an earlier read even if its response arrives last", async () => {
    const old = deferred<ReturnType<typeof result>>();
    const latest = deferred<ReturnType<typeof result>>();
    getSession.mockReturnValueOnce(old.promise).mockReturnValueOnce(latest.promise);
    const first = store.getInitialSession();
    await Promise.resolve();
    const retry = store.retryAuthSession();
    await Promise.resolve();
    expect((await first).status).toBe("loading");
    latest.resolve(result(sessionB));
    expect((await retry).session).toBe(sessionB);
    old.resolve(result(session));
    await old.promise;
    expect((await store.getInitialSession()).session).toBe(sessionB);
  });
  it("SIGNED_OUT settles a pending read and rejects stale INITIAL_SESSION", async () => {
    const old = deferred<ReturnType<typeof result>>();
    getSession.mockReturnValue(old.promise);
    const first = store.getInitialSession();
    await Promise.resolve();
    listener("SIGNED_OUT", null);
    expect((await first).status).toBe("unauthenticated");
    listener("INITIAL_SESSION", session);
    old.resolve(result(session));
    await old.promise;
    expect((await store.getInitialSession()).session).toBeNull();
  });
  it.each(["SIGNED_IN", "TOKEN_REFRESHED", "USER_UPDATED"] as const)("%s updates synchronously without a new read", async (event) => {
    getSession.mockResolvedValue(result(session));
    await store.getInitialSession();
    const observer = vi.fn();
    const stop = store.subscribeAuth(observer);
    const updated = { ...session, access_token: "updated-test-token" };
    const returned = listener(event, updated);
    expect(returned).toBeUndefined();
    expect(observer).toHaveBeenLastCalledWith({ status: "authenticated", session: updated, error: null }, event);
    expect(getSession).toHaveBeenCalledTimes(1);
    stop();
  });
  it("notifies a real identity change synchronously", async () => {
    await store.getInitialSession();
    const observer = vi.fn();
    store.subscribeAuth(observer);
    listener("SIGNED_IN", session);
    listener("SIGNED_IN", sessionB);
    expect(observer).toHaveBeenLastCalledWith({ status: "authenticated", session: sessionB, error: null }, "SIGNED_IN");
  });
  it("cleans up for remount/HMR and ignores rejected disposed reads", async () => {
    const pending = deferred<ReturnType<typeof result>>();
    getSession.mockReturnValueOnce(pending.promise);
    const first = store.getInitialSession();
    await Promise.resolve();
    store.dispose();
    expect((await first).status).toBe("loading");
    pending.reject(new Error("late failure"));
    expect((await store.getInitialSession()).status).toBe("unauthenticated");
    expect(onAuthStateChange).toHaveBeenCalledTimes(2);
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });
  it("ignores a queued callback belonging to a disposed listener", async () => {
    await store.getInitialSession();
    const oldListener = listener;
    store.dispose();
    await store.getInitialSession();
    oldListener("SIGNED_IN", session);
    expect((await store.getInitialSession()).status).toBe("unauthenticated");
  });
  it("isolates observer failures without stranding initialization", async () => {
    await store.getInitialSession();
    const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
    const observer = vi.fn();
    let first = true;
    store.subscribeAuth(() => { if (!first) throw new Error("observer"); first = false; });
    store.subscribeAuth(observer);
    listener("SIGNED_IN", session);
    expect(observer).toHaveBeenLastCalledWith({ status: "authenticated", session, error: null }, "SIGNED_IN");
    expect((await store.getInitialSession()).session).toBe(session);
    warning.mockRestore();
  });
  it("does not initialize, cache or subscribe in SSR", async () => {
    const getAuth = vi.fn(() => ({ getSession, onAuthStateChange }));
    const serverStore = createAuthSessionStore(getAuth, () => false);
    const observer = vi.fn();
    serverStore.subscribeAuth(observer)();
    const first = await serverStore.getInitialSession();
    first.session = session; // A caller cannot mutate the next request's fallback.
    expect((await serverStore.retryAuthSession()).session).toBeNull();
    expect(getAuth).not.toHaveBeenCalled();
  });
});