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
    let transitioning = false;
    let needsCleanup = false;
    let needsInvalidation = false;
    let coordination: Promise<void> = Promise.resolve();
    const unsubscribe = subscribeAuth((nextState, event) => {
      if (!active) return;
      const nextUserId = nextState.session?.user.id;
      const identityChanged = Boolean(previousUserId && nextUserId && previousUserId !== nextUserId);
      const signedOut = event === "SIGNED_OUT" || Boolean(previousUserId && !nextUserId && nextState.status === "unauthenticated");
      previousUserId = nextUserId;
      const ownRevision = ++revision;
      const clean = identityChanged || signedOut;
      needsCleanup ||= clean;
      needsInvalidation ||= event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED";
      if (needsCleanup || transitioning) {
        transitioning = true;
        setState({ status: "loading", session: null, error: null });
      } else {
        setState(nextState);
      }
      // Observers are synchronous; cache cancellation and router work run after the listener stack.
      queueMicrotask(() => {
        if (!active) return;
        coordination = coordination.then(async () => {
          if (!active) return;
          if (needsCleanup) {
            await queryClient.cancelQueries({ predicate: isPrivateQuery });
            queryClient.removeQueries({ predicate: isPrivateQuery });
            needsCleanup = false;
          }
          if (!active || ownRevision !== revision) return;
          transitioning = false;
          setState(nextState);
          if (needsInvalidation) {
            needsInvalidation = false;
            await router.invalidate();
          }
        }).catch(() => {
          if (!active || ownRevision !== revision) return;
          // Do not expose the next identity if private-cache coordination failed.
          transitioning = false;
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