import { CatchBoundary, createFileRoute, Link } from "@tanstack/react-router";
import { QueryErrorResetBoundary, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { FolderOpen, Plus, Search, RefreshCw, ChevronLeft, ChevronRight, RectangleVertical, RectangleHorizontal, Square, CircleCheck, LoaderCircle, ArrowUpRight } from "lucide-react";
import { Suspense, useState } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { StudioShell, PageHeading } from "@/components/studio-shell";
import { studioHead } from "@/lib/studio";
import { useWorkspace } from "@/lib/workspace-context";
import { workspaceQueryKey } from "@/lib/workspace-data";
import { listProjects } from "@/lib/projects.functions";
import { PROJECT_PAGE_SIZE, projectStatuses, projectStatusLabels } from "@/lib/projects";

export const Route = createFileRoute("/_authenticated/library")({
  head: () => studioHead("Minha biblioteca", "Seus projetos audiovisuais salvos no estúdio KALYXOR MOTION IA."),
  validateSearch: (search: Record<string, unknown>): { created?: string } => {
    const id = z.string().uuid().safeParse(search["created"]);
    return id.success ? { created: id.data } : {};
  },
  component: LibraryPage,
});
function LibraryPage() {
  const workspace = useWorkspace();
  return <StudioShell><div className="flex flex-wrap items-center justify-between gap-4"><PageHeading eyebrow="SUAS HISTÓRIAS, EM UM SÓ LUGAR" title="Minha biblioteca" description="Cada projeto é um novo universo." />{workspace.canEdit && <Button asChild variant="gold"><Link to="/create"><Plus />Novo projeto</Link></Button>}</div>
    {workspace.userId && workspace.workspaceId && !workspace.isLoadingWorkspaces && !workspace.isSwitchingWorkspace
      ? <LibraryWorkspace key={`${workspace.userId}:${workspace.workspaceId}`} userId={workspace.userId} workspaceId={workspace.workspaceId} canEdit={workspace.canEdit} />
      : <div className="empty-state"><p className="page-subtitle" role="status">{workspace.isLoadingWorkspaces || workspace.isSwitchingWorkspace ? "Carregando seu estúdio…" : "Selecione um estúdio para ver seus projetos."}</p></div>}
  </StudioShell>;
}

function LibraryWorkspace({ userId, workspaceId, canEdit }: { userId: string; workspaceId: string; canEdit: boolean }) {
  const [draftSearch, setDraftSearch] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"all" | typeof projectStatuses[number]>("all");
  const [page, setPage] = useState(0);
  return <>
    <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
      <label className="flex items-center gap-3 text-xs text-muted-foreground">Status<select aria-label="Filtrar por status" className="rounded-md border border-input bg-card px-3 py-2 text-foreground" value={status} onChange={e => { const parsed = z.enum(["all", ...projectStatuses]).safeParse(e.target.value); if (parsed.success) { setStatus(parsed.data); setPage(0); } }}><option value="all">Todos os projetos</option>{projectStatuses.map(value => <option key={value} value={value}>{projectStatusLabels[value]}</option>)}</select></label>
      <form className="flex min-w-0 w-full items-center gap-2 rounded-md border border-border px-3 py-1 sm:w-auto" onSubmit={e => { e.preventDefault(); setSearch(draftSearch.trim()); setPage(0); }}>
        <input className="min-w-0 flex-1 bg-transparent text-xs outline-none" aria-label="Buscar na biblioteca" placeholder="Buscar projeto" maxLength={200} value={draftSearch} onChange={e => setDraftSearch(e.target.value)} /><Button variant="ghost" size="icon" type="submit" aria-label="Buscar projetos" title="Buscar projetos"><Search /></Button>
      </form>
    </div>
    <QueryErrorResetBoundary>{({ reset }) => <CatchBoundary getResetKey={() => `${workspaceId}:${page}:${search}:${status}`} onCatch={reset} errorComponent={({ reset: resetBoundary }) => <div className="empty-state" role="alert"><h2 className="text-lg">Não foi possível carregar seus projetos.</h2><Button variant="outline" className="mt-4" onClick={() => { reset(); resetBoundary(); }}><RefreshCw />Tentar novamente</Button></div>}>
      <Suspense fallback={<div className="empty-state flex items-center justify-center gap-3 text-muted-foreground" role="status"><LoaderCircle className="motion-safe:animate-spin" />Carregando projetos…</div>}>
        <ProjectsList userId={userId} workspaceId={workspaceId} search={search} status={status} page={page} setPage={setPage} canEdit={canEdit} />
      </Suspense>
    </CatchBoundary>}</QueryErrorResetBoundary>
  </>;
}

function ProjectsList({ userId, workspaceId, search, status, page, setPage, canEdit }: { userId: string; workspaceId: string; search: string; status: "all" | typeof projectStatuses[number]; page: number; setPage: (page: number) => void; canEdit: boolean }) {
  const fetchProjects = useServerFn(listProjects);
  const { created } = Route.useSearch();
  const { data, isFetching, refetch } = useSuspenseQuery({
    queryKey: workspaceQueryKey(userId, workspaceId, "projects", { page, search, status }),
    queryFn: () => fetchProjects({ data: { workspaceId, page, search, status } }),
    meta: { private: true },
    staleTime: 0,
    retry: 1,
  });
  const pages = Math.max(1, Math.ceil(data.count / PROJECT_PAGE_SIZE));
  return <>
    {created && data.projects.some(project => project.id === created) && <p role="status" className="mt-6 flex items-center gap-2 text-sm text-success"><CircleCheck size={17} />Projeto salvo na sua biblioteca.</p>}
    <div className="mt-6 flex items-center justify-between gap-3"><p className="text-xs text-muted-foreground" aria-live="polite">{data.count} {data.count === 1 ? "projeto" : "projetos"}</p><Button variant="ghost" size="icon" title="Atualizar projetos" aria-label="Atualizar projetos" disabled={isFetching} onClick={() => void refetch()}><RefreshCw className={isFetching ? "motion-safe:animate-spin" : ""} /></Button></div>
    {data.projects.length ? <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">{data.projects.map(project => {
      const FormatIcon = project.format === "vertical" ? RectangleVertical : project.format === "horizontal" ? RectangleHorizontal : Square;
      return <article key={project.id} className={`min-w-0 rounded-md border bg-card p-5 ${project.id === created ? "border-gold" : "border-border"}`}>
        <div className="mb-5 flex items-center justify-between gap-3"><FormatIcon size={26} strokeWidth={1.5} className="text-gold" /><span className="text-xs text-muted-foreground">{projectStatusLabels[project.status] ?? project.status}</span></div>
        <h2 className="break-words text-base leading-relaxed">{project.title}</h2>
        <p className="mt-2 text-xs text-muted-foreground">{project.format === "vertical" ? "Vertical · 9:16" : project.format === "horizontal" ? "Horizontal · 16:9" : "Quadrado · 1:1"}{project.target_duration_seconds ? ` · ${project.target_duration_seconds}s` : ""}</p>
        {project.description && <p className="mt-4 whitespace-pre-wrap break-words text-xs leading-relaxed text-muted-foreground">{project.description}</p>}
        <p className="mt-5 border-t border-border pt-4 text-[10px] text-muted-foreground">Criado em {new Date(project.created_at).toLocaleDateString("pt-BR")}</p>
        <Button asChild variant="outline" className="mt-4 w-full"><Link to="/projects/$projectId" params={{ projectId: project.id }}>Abrir projeto<ArrowUpRight /></Link></Button>
      </article>;
    })}</div> : <div className="empty-state"><FolderOpen size={38} strokeWidth={1} /><h2 className="text-xl">{search || status !== "all" ? "Nenhum resultado encontrado" : "Um espaço para grandes histórias."}</h2><p className="page-subtitle">{search || status !== "all" ? "Nenhum projeto corresponde aos filtros selecionados." : "Seu primeiro projeto começa com uma ideia."}</p>{canEdit && <Button asChild variant="gold" className="mt-6"><Link to="/create"><Plus />Criar projeto</Link></Button>}</div>}
    {pages > 1 && <nav aria-label="Páginas de projetos" className="mt-6 flex items-center justify-center gap-4"><Button variant="outline" size="icon" disabled={page === 0} onClick={() => setPage(page - 1)} title="Página anterior" aria-label="Página anterior"><ChevronLeft /></Button><span className="text-xs text-muted-foreground">{page + 1} / {pages}</span><Button variant="outline" size="icon" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)} title="Próxima página" aria-label="Próxima página"><ChevronRight /></Button></nav>}
  </>;
}