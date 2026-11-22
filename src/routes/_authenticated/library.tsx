import { createFileRoute, Link } from "@tanstack/react-router";
import { FolderOpen, Plus, Search } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { StudioShell, PageHeading } from "@/components/studio-shell";
import { studioHead } from "@/lib/studio";
export const Route = createFileRoute("/_authenticated/library")({ head: () => studioHead("Minha biblioteca", "O espaço para seus futuros projetos e vídeos no KALYXOR MOTION IA."), component: LibraryPage });
function LibraryPage() {
 const [filter,setFilter] = useState("Todos");
 const [query,setQuery] = useState("");
 return <StudioShell><PageHeading eyebrow="SUAS HISTÓRIAS, EM UM SÓ LUGAR" title="Minha biblioteca" description="Cada projeto é um novo universo."/><div className="flex flex-wrap justify-between items-center gap-4 mt-8"><div className="flex gap-2">{["Todos","Projetos","Vídeos"].map(tab => <Button key={tab} variant={filter === tab ? "secondary" : "ghost"} aria-pressed={filter === tab} onClick={()=>setFilter(tab)}>{tab}</Button>)}</div><div className="flex items-center gap-2 border border-border rounded-md px-3 py-2"><Search size={15} className="text-muted-foreground"/><input className="bg-transparent text-xs outline-none min-w-0" value={query} onChange={e=>setQuery(e.target.value)} aria-label="Buscar na biblioteca" placeholder="Buscar na biblioteca"/></div></div><div className="empty-state"><FolderOpen size={38} strokeWidth={1}/><h2 className="text-xl">{query ? "Nenhum resultado encontrado" : "Um espaço para grandes histórias."}</h2><p className="page-subtitle">{query ? `Nenhum item corresponde à busca “${query}”.` : "Seus projetos e vídeos aparecerão aqui quando a produção estiver disponível."}</p><Button asChild variant="gold" className="mt-6"><Link to="/create"><Plus/>Explorar criação</Link></Button></div></StudioShell>;
}