import { createFileRoute, Link } from "@tanstack/react-router";
import { UserRound, ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StudioShell, PageHeading } from "@/components/studio-shell";
import { studioHead } from "@/lib/studio";
export const Route = createFileRoute("/_authenticated/settings")({ head: () => studioHead("Configurações", "Sua conta e preferências no estúdio audiovisual KALYXOR."), component: SettingsPage });
function SettingsPage() { return <StudioShell><PageHeading eyebrow="SEU ESPAÇO, SUA IDENTIDADE" title="Configurações da conta" description="Um estúdio que acompanha a sua visão."/><div className="empty-state"><UserRound size={38} strokeWidth={1}/><h2 className="text-xl">Sua conta, em breve.</h2><p className="page-subtitle">Perfil e preferências serão disponibilizados com a ativação do acesso à plataforma.</p><Button asChild variant="outline" className="mt-6"><Link to="/auth">Área de entrada<ArrowUpRight/></Link></Button></div></StudioShell>; }