import { createFileRoute } from "@tanstack/react-router";
import { ShieldCheck } from "lucide-react";
import { StudioShell, PageHeading } from "@/components/studio-shell";
import { studioHead } from "@/lib/studio";
export const Route = createFileRoute("/admin")({ head: () => studioHead("Administração", "Espaço reservado para a futura administração do KALYXOR MOTION IA."), component: AdminPage });
function AdminPage() { return <StudioShell><PageHeading eyebrow="GESTÃO DO ESTÚDIO" title="Administração" description="Um novo espaço para acompanhar o crescimento da plataforma."/><div className="empty-state"><ShieldCheck size={38} strokeWidth={1}/><h2 className="text-xl">Área reservada para uma próxima etapa.</h2><p className="page-subtitle">Nenhum dado administrativo está disponível nesta apresentação.<br/>O acesso será restrito após a definição das permissões.</p></div></StudioShell>; }