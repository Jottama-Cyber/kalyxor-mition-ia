import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { isPrivateQuery } from "./auth-validation";
import { subscribeAuth, retryAuthSession, type SessionState, type AuthStatus } from "./auth-session";

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  loading: boolean;
  status: AuthStatus;
  error: Error | null;
  retryAuthSession: () => Promise<SessionState>;
  signUp: (email: string, password: string, fullName: string) => Promise<{ needsConfirmation: boolean }>;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>({ status: "loading", session: null, error: null });
  const busy = useRef(false);
  const queryClient = useQueryClient();
  const router = useRouter();

  useEffect(() => {
    let active = true;
    let revision = 0;
    let previousUserId: string | undefined;
    // Monotonic generations: a task only records the generation it actually processed,
    // so an older task can never consume a request that belongs to a newer event.
    let requestedCleanupRevision = 0;
    let completedCleanupRevision = 0;
    let requestedInvalidationRevision = 0;
    let completedInvalidationRevision = 0;
    let coordination: Promise<void> = Promise.resolve();
    const cleanupPending = () => completedCleanupRevision < requestedCleanupRevision;
    const unsubscribe = subscribeAuth((nextState, event) => {
      if (!active) return;
      const nextUserId = nextState.session?.user.id;
      const identityChanged = Boolean(previousUserId && nextUserId && previousUserId !== nextUserId);
      const signedOut = event === "SIGNED_OUT" || Boolean(previousUserId && !nextUserId && nextState.status === "unauthenticated");
      previousUserId = nextUserId;
      const ownRevision = ++revision;
      if (identityChanged || signedOut) requestedCleanupRevision = ownRevision;
      if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") requestedInvalidationRevision = ownRevision;
      // Neutral while any cleanup generation is still unprocessed.
      setState(cleanupPending() ? { status: "loading", session: null, error: null } : nextState);
      // Observers are synchronous; cache cancellation and router work run after the listener stack.
      queueMicrotask(() => {
        if (!active) return;
        coordination = coordination.then(async () => {
          while (active && cleanupPending()) {
            const target = requestedCleanupRevision;
            await queryClient.cancelQueries({ predicate: isPrivateQuery });
            queryClient.removeQueries({ predicate: isPrivateQuery });
            completedCleanupRevision = Math.max(completedCleanupRevision, target);
          }
          if (!active || ownRevision !== revision || cleanupPending()) return;
          setState(nextState);
          if (completedInvalidationRevision < requestedInvalidationRevision) {
            const target = requestedInvalidationRevision;
            try {
              await router.invalidate();
              completedInvalidationRevision = Math.max(completedInvalidationRevision, target);
            } catch {
              // Not marked complete: the next coordination task retries the invalidation.
              console.warn("Não foi possível atualizar as páginas após a mudança de acesso.");
            }
          }
        }).catch(() => {
          // Queue stays usable; the unprocessed cleanup generation keeps the next identity hidden.
          if (!active || ownRevision !== revision) return;
          setState({ status: "error", session: null, error: new Error("Não foi possível atualizar o acesso. Tente novamente.") });
        });
      });
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [queryClient, router]);

  async function run<T>(operation: () => Promise<T>): Promise<T> {
    if (busy.current) throw new Error("Aguarde a operação em andamento.");
    busy.current = true;
    try { return await operation(); }
    finally { busy.current = false; }
  }

  async function signUp(email: string, password: string, fullName: string) {
    return run(async () => {
      const { data, error } = await supabase.auth.signUp({
        email, password,
        options: { data: { full_name: fullName }, emailRedirectTo: `${window.location.origin}/auth` },
      });
      if (error) throw new Error("Não foi possível criar a conta. Tente novamente em instantes.");
      return { needsConfirmation: data.session === null };
    });
  }

  async function signIn(email: string, password: string) {
    return run(async () => {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw new Error(error.code === "email_not_confirmed"
        ? "Confirme seu e-mail antes de entrar. Verifique também a pasta de spam."
        : "Não foi possível entrar. Confira e-mail e senha e tente novamente.");
    });
  }

  async function signOut() {
    return run(async () => {
      await queryClient.cancelQueries({ predicate: isPrivateQuery });
      queryClient.removeQueries({ predicate: isPrivateQuery });
      const { error } = await supabase.auth.signOut();
      if (error) throw new Error("Não foi possível sair. Tente novamente.");
      await router.navigate({ to: "/auth", replace: true });
    });
  }

  const session = state.session;
  return <AuthContext.Provider value={{ session, user: session?.user ?? null, loading: state.status === "loading", status: state.status, error: state.error, retryAuthSession, signUp, signIn, signOut }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth requires AuthProvider");
  return context;
}