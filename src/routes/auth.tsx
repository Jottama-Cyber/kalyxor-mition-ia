import { createFileRoute, Link } from "@tanstack/react-router";
import { LockKeyhole, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StudioShell, PageHeading } from "@/components/studio-shell";
import { studioHead } from "@/lib/studio";
export const Route = createFileRoute("/auth")({ head: () => studioHead("Entrar", "O acesso ao estúdio KALYXOR MOTION IA está em preparação."), component: AuthPage });
function AuthPage() { return <StudioShell><PageHeading eyebrow="BEM-VINDO À KALYXOR" title="O seu universo criativo espera." description="Uma ideia entra. Um vídeo pronto sai."/><div className="empty-state"><LockKeyhole size={38} strokeWidth={1}/><h2 className="text-xl">Acesso à plataforma em preparação.</h2><p className="page-subtitle">Cadastro e entrada ainda não foram ativados.<br/>Por enquanto, conheça o estúdio sem informar dados pessoais.</p><Button asChild variant="gold" className="mt-6"><Link to="/">Conhecer o estúdio<ArrowRight/></Link></Button></div></StudioShell>; }