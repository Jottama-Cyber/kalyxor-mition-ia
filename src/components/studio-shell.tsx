import { Link, useLocation } from "@tanstack/react-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { LayoutDashboard, Clapperboard, FolderOpen, Coins, Settings2, ShieldCheck, ArrowUpRight, Menu, X, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useOptionalWorkspace, type WorkspaceContextValue } from "@/lib/workspace-context";

const nav = [
  { to: "/", label: "Visão geral", icon: LayoutDashboard },
  { to: "/create", label: "Criar vídeo", icon: Clapperboard },
  { to: "/library", label: "Minha biblioteca", icon: FolderOpen },
  { to: "/credits", label: "Créditos", icon: Coins },
] as const;

export function StudioShell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const { user, loading, signOut } = useAuth();
  const ws = useOptionalWorkspace();
  const [signingOut, setSigningOut] = useState(false);
  const [authError, setAuthError] = useState("");
  const mounted = useRef(true);
  const leaving = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  async function handleSignOut() {
    if (leaving.current) return;
    leaving.current = true;
    setSigningOut(true); setAuthError("");
    try { await signOut(); }
    catch { if (mounted.current) setAuthError("Não foi possível sair. Tente novamente."); }
    finally { leaving.current = false; if (mounted.current) setSigningOut(false); }
  }
  const current = [...nav, { to: "/settings", label: "Configurações" }, { to: "/admin", label: "Administração" }, { to: "/auth", label: "Entrar na plataforma" }].find(item => item.to === pathname);
  return <div className="studio-shell">
    <aside className="studio-sidebar" data-open={open}>
      <div className="flex items-center justify-between"><Link to="/" className="brand" onClick={() => setOpen(false)} aria-label="KALYXOR, início"><span className="brand-symbol">K</span><div><div className="brand-name">KALYXOR</div><div className="brand-sub">MOTION IA</div></div></Link><Button variant="ghost" size="icon" className="mobile-menu" aria-label="Fechar menu" onClick={() => setOpen(false)}><X /></Button></div>
      <div className="nav-label">WORKSPACE</div>
      <nav className="studio-nav" aria-label="Navegação principal">{nav.map(item => <Button key={item.to} variant="ghost" asChild className="nav-item" data-active={pathname === item.to}><Link to={item.to} onClick={() => setOpen(false)}><item.icon size={17}/>{item.label}</Link></Button>)}</nav>
      <div className="nav-label">PREFERÊNCIAS</div>
      <nav className="studio-nav" aria-label="Conta"><Button variant="ghost" asChild className="nav-item" data-active={pathname === "/settings"}><Link to="/settings" onClick={() => setOpen(false)}><Settings2/>Configurações</Link></Button><Button variant="ghost" asChild className="nav-item" data-active={pathname === "/admin"}><Link to="/admin" onClick={() => setOpen(false)}><ShieldCheck/>Administração <span className="ml-auto text-[8px]">EM BREVE</span></Link></Button></nav>
      <div className="sidebar-bottom"><div className="border-t border-border px-3 pt-5"><div className="flex items-center gap-2 text-xs text-gold"><Sparkles size={14}/> Seu próximo grande filme.</div><p className="mt-2 text-[10px] leading-5 text-muted-foreground">Tudo começa com uma ideia.</p><Button asChild variant="outline" className="mt-4 w-full text-[11px]"><Link to="/create" onClick={() => setOpen(false)}>Explorar o estúdio <ArrowUpRight/></Link></Button></div><div className="mt-6 border-t border-border pt-5 flex items-center gap-3 px-3"><div className="h-8 w-8 rounded-full bg-secondary flex items-center justify-center text-xs text-gold">K</div><div className="min-w-0"><p className="truncate text-[11px]">{ws?.activeWorkspace?.name ?? "Workspace criativo"}</p><p className="mt-1 text-[9px] text-muted-foreground">{ws?.activeWorkspace ? `${ROLE_LABEL[ws.userRole ?? "viewer"]}${ws.isArchived ? " · Arquivado" : ""}` : "Acesso de apresentação"}</p></div></div>{ws && ws.workspaces.length > 1 && <WorkspaceSwitcher ws={ws} />}</div>
    </aside>
    <div className="studio-main"><header className="studio-header"><div className="flex min-w-0 items-center gap-3"><Button variant="ghost" size="icon" className="mobile-menu" aria-label="Abrir menu" onClick={() => setOpen(true)}><Menu/></Button><span className="text-xs text-muted-foreground">Estúdio <span className="mx-3 text-border">/</span><span className="text-foreground">{current?.label}</span></span></div><div className="flex shrink-0 items-center gap-2"><span className="hidden sm:flex items-center gap-2 text-[10px] text-muted-foreground"><span className="h-1.5 w-1.5 rounded-full bg-gold"/> Edição inicial</span>{loading ? <span className="text-xs text-muted-foreground" role="status">Aguarde…</span> : user ? <><Button asChild variant="outline" size="sm"><Link to="/settings">Conta</Link></Button><Button variant="ghost" size="sm" disabled={signingOut} onClick={handleSignOut}>{signingOut ? "Saindo…" : "Sair"}</Button></> : <Button asChild variant="outline" size="sm"><Link to="/auth">Entrar <ArrowUpRight/></Link></Button>}</div></header><main className="studio-content appear">{authError && <Alert variant="destructive" className="mb-5"><AlertDescription>{authError}</AlertDescription></Alert>}{ws ? <WorkspaceGate ws={ws}>{children}</WorkspaceGate> : children}<footer className="studio-footer"><span>© 2026 KALYXOR MOTION IA</span><span>Imaginação sem limites. Criação com propósito.</span></footer></main></div>
  </div>;
}

export function PageHeading({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) {
  return <div><p className="eyebrow">{eyebrow}</p><h1 className="page-heading">{title}</h1><p className="page-subtitle">{description}</p></div>;
}
const ROLE_LABEL = { owner: "Proprietário", admin: "Administrador", editor: "Editor", viewer: "Leitor" } as const;

function WorkspaceSwitcher({ ws }: { ws: WorkspaceContextValue }) {
  return <label className="mt-4 block px-3"><span className="nav-label !p-0">ESTÚDIO</span>
    <select className="mt-2 w-full rounded-md border border-border bg-background px-2 py-2 text-[11px]" aria-label="Selecionar estúdio" value={ws.workspaceId ?? ""} disabled={ws.isSwitchingWorkspace} onChange={(e) => { if (e.target.value) void ws.selectWorkspace(e.target.value); }}>
      <option value="" disabled>Escolha um estúdio</option>
      {ws.workspaces.map((m) => <option key={m.workspace.id} value={m.workspace.id}>{m.workspace.name}{m.workspace.status === "archived" ? " (Arquivado)" : ""}</option>)}
    </select></label>;
}

/** Neutral screen while the tenant resolves, so no page shows another studio's data. */
function WorkspaceGate({ ws, children }: { ws: WorkspaceContextValue; children: ReactNode }) {
  if (ws.isLoadingWorkspaces || ws.isSwitchingWorkspace) {
    return <div className="empty-state" role="status" aria-live="polite"><p className="eyebrow">KALYXOR MOTION IA</p><p className="page-subtitle">{ws.isSwitchingWorkspace ? "Abrindo o estúdio…" : "Carregando seus estúdios…"}</p></div>;
  }
  if (!ws.activeWorkspace) {
    return <div className="empty-state">
      {ws.error && <Alert variant="destructive" className="mb-5"><AlertDescription>{ws.error}</AlertDescription></Alert>}
      <h2 className="text-xl">{ws.workspaces.length ? "Escolha um estúdio" : "Nenhum estúdio disponível"}</h2>
      {ws.workspaces.length ? <div className="mt-6 flex flex-wrap justify-center gap-2">{ws.workspaces.map((m) => <Button key={m.workspace.id} variant="outline" onClick={() => void ws.selectWorkspace(m.workspace.id)}>{m.workspace.name}{m.workspace.status === "archived" ? " · Arquivado" : ""}</Button>)}</div>
        : <p className="page-subtitle">Sua conta ainda não participa de nenhum estúdio ativo.</p>}
    </div>;
  }
  return <>
    {ws.error && <Alert variant="destructive" className="mb-5"><AlertDescription>{ws.error}</AlertDescription></Alert>}
    {ws.isArchived && <Alert className="mb-5"><AlertDescription>Este estúdio está arquivado. Você pode consultar o histórico, mas não pode criar, editar ou excluir conteúdo.</AlertDescription></Alert>}
    {children}
  </>;
}
