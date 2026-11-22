import { createFileRoute } from "@tanstack/react-router";
import { ShieldCheck } from "lucide-react";
import { StudioShell, PageHeading } from "@/components/studio-shell";
import { studioHead } from "@/lib/studio";
export const Route = createFileRoute("/_authenticated/admin")({ head: () => studioHead("Administração", "Espaço reservado para a futura administração do KALYXOR MOTION IA."), component: AdminPage });
// No platform-admin mechanism exists yet: every signed-in user sees only the restricted notice.
function AdminPage() { return <StudioShell><PageHeading eyebrow="GESTÃO DO ESTÚDIO" title="Administração" description="Um novo espaço para acompanhar o crescimento da plataforma."/><div className="empty-state"><ShieldCheck size={38} strokeWidth={1}/><h2 className="text-xl">Acesso restrito.</h2><p className="page-subtitle">Esta área é reservada à administração da plataforma.<br/>Sua conta não possui permissão administrativa.</p></div></StudioShell>; }