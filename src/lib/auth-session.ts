import type { AuthChangeEvent, Session, SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

export type AuthStatus = "loading" | "authenticated" | "unauthenticated" | "error";
export interface SessionState {
  status: AuthStatus;
  session: Session | null;
  error: Error | null;
}
type Observer = (state: SessionState, event?: AuthChangeEvent) => void;
type AuthSource = Pick<SupabaseClient["auth"], "getSession" | "onAuthStateChange">;
const loadingState = (): SessionState => ({ status: "loading", session: null, error: null });
const readError = () => new Error("Não foi possível recuperar a sessão de autenticação. Tente novamente.");

/** The factory makes lifecycle cleanup and SSR isolation testable without a real session. */
export function createAuthSessionStore(
  getAuth: () => AuthSource,
  isClient: () => boolean = () => typeof window !== "undefined",
) {
  let cachedState = loadingState();
  let currentRevision = 0;
  let subscription: { unsubscribe: () => void } | undefined;
  let registering = false;
  let listenerEpoch = 0;
  let liveEventSeen = false;
  let initialNullRevision: number | undefined;
  let inFlight: { revision: number; promise: Promise<SessionState>; resolve: (state: SessionState) => void } | undefined;
  const observers = new Set<Observer>();

  function notifyObserver(observer: Observer, event?: AuthChangeEvent) {
    try { observer(cachedState, event); }
    catch { console.warn("Um observador de autenticação não pôde ser atualizado."); }
  }
  function notify(event?: AuthChangeEvent) {
    for (const observer of [...observers]) {
      notifyObserver(observer, event);
    }
  }
  function finishPending() {
    const pending = inFlight;
    inFlight = undefined;
    pending?.resolve(cachedState);
  }
  function publish(session: Session | null, event?: AuthChangeEvent) {
    cachedState = { status: session ? "authenticated" : "unauthenticated", session, error: null };
    finishPending();
    notify(event);
  }
  function fail() {
    // Keep the last session, and never remove storage or sign the user out on a read error.
    cachedState = { status: "error", session: cachedState.session, error: readError() };
    finishPending();
    notify();
  }
  function ensureListener() {
    if (subscription || registering) return;
    registering = true;
    const epoch = listenerEpoch;
    try {
      subscription = getAuth().onAuthStateChange((event, session) => {
        if (epoch !== listenerEpoch) return;
        // This callback is strictly synchronous: no Supabase calls, awaits or cache work.
        if (event === "INITIAL_SESSION") {
          if (liveEventSeen) return; // A bootstrap snapshot cannot undo a later identity event.
          if (!session && inFlight) {
            // Auth JS also emits INITIAL_SESSION(null) when its storage read fails.
            // Wait for the explicit read to distinguish no session from a read failure.
            initialNullRevision = ++currentRevision;
            return;
          }
          if (!session && cachedState.status === "error") return;
        } else {
          liveEventSeen = true;
        }
        currentRevision += 1;
        initialNullRevision = undefined;
        publish(session, event);
      }).data.subscription;
    } finally {
      registering = false;
    }
  }
  function startRead(): Promise<SessionState> {
    const revision = ++currentRevision;
    initialNullRevision = undefined;
    let resolve: (state: SessionState) => void = () => {};
    const promise = new Promise<SessionState>((done) => { resolve = done; });
    const pending = { revision, promise, resolve };
    inFlight = pending;
    try { ensureListener(); }
    catch { fail(); return promise; }
    // Even a synchronous test adapter/registration event must settle before reading.
    if (inFlight !== pending) return promise;
    void Promise.resolve().then(() => inFlight === pending ? getAuth().getSession() : undefined).then((result) => {
      if (inFlight !== pending || !result) return;
      const initialNullIsLatest = initialNullRevision === currentRevision;
      if (revision !== currentRevision && !initialNullIsLatest) return;
      if (result.error) fail();
      else publish(initialNullIsLatest ? null : result.data.session);
    }).catch(() => {
      if (inFlight !== pending) return;
      fail();
    });
    return promise;
  }
  function getInitialSession(): Promise<SessionState> {
    // Never touch a browser client, listener or mutable session cache during SSR.
    if (!isClient()) return Promise.resolve(loadingState());
    if (inFlight) return inFlight.promise;
    if (cachedState.status !== "loading") return Promise.resolve(cachedState);
    return startRead();
  }
  function retryAuthSession(): Promise<SessionState> {
    if (!isClient()) return Promise.resolve(loadingState());
    currentRevision += 1;
    cachedState = { status: "loading", session: cachedState.session, error: null };
    finishPending(); // Superseded callers settle; their transport can no longer commit.
    const promise = startRead();
    notify();
    return promise;
  }
  function dispose() {
    currentRevision += 1;
    listenerEpoch += 1;
    subscription?.unsubscribe();
    subscription = undefined;
    liveEventSeen = false;
    initialNullRevision = undefined;
    cachedState = loadingState();
    finishPending();
    observers.clear();
  }
  function subscribeAuth(observer: Observer) {
    if (!isClient()) { observer(loadingState()); return () => {}; }
    observers.add(observer);
    notifyObserver(observer);
    void getInitialSession();
    return () => {
      observers.delete(observer);
      if (observers.size === 0) dispose();
    };
  }
  return { getInitialSession, retryAuthSession, subscribeAuth, dispose };
}

// Mutable singleton is created only by client-side calls, never on the server.
let browserStore: ReturnType<typeof createAuthSessionStore> | undefined;
function getBrowserStore() {
  if (typeof window === "undefined") return undefined;
  browserStore ??= createAuthSessionStore(() => supabase.auth);
  return browserStore;
}
export function getInitialSession() {
  return getBrowserStore()?.getInitialSession() ?? Promise.resolve(loadingState());
}
export function retryAuthSession() {
  return getBrowserStore()?.retryAuthSession() ?? Promise.resolve(loadingState());
}
export function subscribeAuth(observer: Observer) {
  const store = getBrowserStore();
  if (!store) { observer(loadingState()); return () => {}; }
  return store.subscribeAuth(observer);
}
/** Test teardown and HMR invalidate pending reads as well as the sole subscription. */
export function disposeAuthSession() {
  browserStore?.dispose();
  browserStore = undefined;
}
if (import.meta.hot) import.meta.hot.dispose(disposeAuthSession);