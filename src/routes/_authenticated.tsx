import { createFileRoute, Outlet, redirect, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { useState } from "react";
import { LoaderCircle, RefreshCw, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getInitialSession, retryAuthSession } from "@/lib/auth-session";
import { WorkspaceProvider } from "@/lib/workspace-context";
import { AuthRecoveryError, resolveRouteAccess, sanitizeRedirect, withTimeout } from "@/lib/route-guard";

export const Route = createFileRoute("/_authenticated")({
  // The session lives in browser storage, so this gate only runs in the browser.
  ssr: false,
  beforeLoad: async ({ location }) => {
    const state = await withTimeout(getInitialSession());
    const access = resolveRouteAccess(state);
    if (access === "redirect") {
      throw redirect({ to: "/auth", search: { redirect: sanitizeRedirect(location.href) } });
    }
    if (access === "recover") throw new AuthRecoveryError();
  },
  pendingComponent: AuthPending,
  pendingMs: 0,
  errorComponent: AuthRecovery,
  component: () => <WorkspaceProvider><Outlet /></WorkspaceProvider>,
});

function AuthPending() {
  return <div className="auth-gate" role="status" aria-live="polite">
    <div className="auth-gate-card">
      <span className="brand-symbol">K</span>
      <LoaderCircle className="text-gold animate-spin motion-reduce:animate-none" />
      <p className="eyebrow">KALYXOR MOTION IA</p>
      <p className="text-sm text-muted-foreground">Confirmando seu acesso ao estúdio…</p>
    </div>
  </div>;
}

function AuthRecovery({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  const [retrying, setRetrying] = useState(false);
  const recoverable = error instanceof AuthRecoveryError;
  async function retry() {
    setRetrying(true);
    try {
      if (recoverable) await retryAuthSession();
      reset();
      await router.invalidate();
    } finally {
      setRetrying(false);
    }
  }
  return <div className="auth-gate" role="alert">
    <div className="auth-gate-card">
      <ShieldAlert className="text-gold" />
      <h1 className="text-xl">{recoverable ? "Não conseguimos confirmar seu acesso." : "Esta página não carregou."}</h1>
      <p className="text-sm text-muted-foreground">{recoverable ? "Sua sessão foi preservada. Tente novamente em instantes." : "Tente novamente em instantes."}</p>
      <Button variant="gold" onClick={retry} disabled={retrying}>{retrying ? <LoaderCircle className="animate-spin motion-reduce:animate-none" /> : <RefreshCw />}Tentar novamente</Button>
    </div>
  </div>;
}
