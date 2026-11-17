import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { isPrivateQuery } from "./auth-validation";

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  loading: boolean;
  signUp: (email: string, password: string, fullName: string) => Promise<{ needsConfirmation: boolean }>;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const mounted = useRef(false);
  const busy = useRef(false);
  const queryClient = useQueryClient();
  const router = useRouter();

  useEffect(() => {
    mounted.current = true;
    let active = true;
    let revision = 0;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      revision += 1;
      if (!active) return;
      setSession(nextSession);
      setLoading(false);
      // Never await or call another auth method inside Supabase's callback.
      if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") {
        queueMicrotask(() => {
          if (!active) return;
          void router.invalidate();
          if (event === "SIGNED_OUT") {
            void queryClient.cancelQueries({ predicate: isPrivateQuery }).then(() => {
              if (active) queryClient.removeQueries({ predicate: isPrivateQuery });
            });
          }
        });
      }
    });
    const initialRevision = revision;
    void supabase.auth.getSession().then(({ data, error }) => {
      if (!active || revision !== initialRevision) return;
      setSession(error ? null : data.session);
      setLoading(false);
    }).catch(() => {
      if (!active || revision !== initialRevision) return;
      setSession(null);
      setLoading(false);
    });
    return () => {
      active = false;
      mounted.current = false;
      subscription.unsubscribe();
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
      if (mounted.current) setSession(null);
      await router.navigate({ to: "/auth", replace: true });
    });
  }

  return <AuthContext.Provider value={{ session, user: session?.user ?? null, loading, signUp, signIn, signOut }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth requires AuthProvider");
  return context;
}