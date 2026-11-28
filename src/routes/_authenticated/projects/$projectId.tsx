import { CatchBoundary, createFileRoute, Link } from "@tanstack/react-router";
import { QueryErrorResetBoundary, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Suspense, useState } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight, Clapperboard, FileText, LoaderCircle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StudioShell, PageHeading } from "@/components/studio-shell";
import { studioHead } from "@/lib/studio";
import { useWorkspace } from "@/lib/workspace-context";
import { workspaceQueryKey } from "@/lib/workspace-data";
import { getProjectDetail } from "@/lib/projects.functions";
import { PROJECT_PAGE_SIZE, projectStatusLabels } from "@/lib/projects";

export const Route = createFileRoute("/_authenticated/projects/$projectId")({
  head: () => studioHead("Estúdio do projeto", "Roteiro e sequência de cenas do seu projeto no KALYXOR MOTION IA."),
  component: ProjectPage,
});

function ProjectPage() {
  const workspace = useWorkspace();
  const { projectId } = Route.useParams();
  return <StudioShell>
    <Button asChild variant="ghost" className="mb-6"><Link to="/library"><ArrowLeft />Minha biblioteca</Link></Button>
    {workspace.userId && workspace.workspaceId && !workspace.isLoadingWorkspaces && !workspace.isSwitchingWorkspace ? <ProjectWorkspace key={`${workspace.userId}:${workspace.workspaceId}:${projectId}`} userId={workspace.userId} workspaceId={workspace.workspaceId} projectId={projectId} />
      : <div className="empty-state" role="status">{workspace.isLoadingWorkspaces || workspace.isSwitchingWorkspace ? "Carregando seu estúdio…" : "Selecione um estúdio para ver este projeto."}</div>}
  </StudioShell>;
}

function ProjectWorkspace({ userId, workspaceId, projectId }: { userId: string; workspaceId: string; projectId: string }) {
  const [page, setPage] = useState(0);
  return <QueryErrorResetBoundary>{({ reset }) => <CatchBoundary getResetKey={() => `${workspaceId}:${projectId}:${page}`} onCatch={reset}
    errorComponent={({ reset: retry }) => <div className="empty-state" role="alert"><h1 className="text-xl">Não foi possível abrir este projeto.</h1><Button variant="outline" className="mt-4" onClick={() => { reset(); retry(); }}><RefreshCw />Tentar novamente</Button></div>}>
    <Suspense fallback={<div className="empty-state flex items-center justify-center gap-3" role="status"><LoaderCircle className="motion-safe:animate-spin" />Carregando projeto…</div>}>
      <ProjectContent userId={userId} workspaceId={workspaceId} projectId={projectId} page={page} setPage={setPage} />
    </Suspense>
  </CatchBoundary>}</QueryErrorResetBoundary>;
}

function ProjectContent({ userId, workspaceId, projectId, page, setPage }: { userId: string; workspaceId: string; projectId: string; page: number; setPage: (page: number) => void }) {
  const fetchProject = useServerFn(getProjectDetail);
  const { data, isFetching, refetch } = useSuspenseQuery({
    queryKey: workspaceQueryKey(userId, workspaceId, "project", projectId, { page }),
    queryFn: () => fetchProject({ data: { workspaceId, projectId, page } }),
    meta: { private: true }, staleTime: 0, retry: 1,
  });
  if (!data) return <div className="empty-state"><Clapperboard size={38} /><h1 className="text-xl">Projeto não encontrado neste estúdio.</h1><p className="page-subtitle">Ele pode ter sido removido ou pertencer a outro estúdio.</p></div>;
  const { project, script, scenes, sceneCount } = data;
  const pages = Math.max(1, Math.ceil(sceneCount / PROJECT_PAGE_SIZE));
  return <>
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0 break-words"><PageHeading eyebrow="ESTÚDIO DO PROJETO" title={project.title} description={`${projectStatusLabels[project.status] ?? project.status} · ${project.format === "vertical" ? "Vertical · 9:16" : project.format === "horizontal" ? "Horizontal · 16:9" : "Quadrado · 1:1"} · ${project.language}`} /></div>
      <Button variant="ghost" size="icon" title="Atualizar projeto" aria-label="Atualizar projeto" disabled={isFetching} onClick={() => void refetch()}><RefreshCw className={isFetching ? "motion-safe:animate-spin" : ""} /></Button>
    </div>
    {project.description && <p className="mt-4 whitespace-pre-wrap break-words text-sm leading-relaxed text-muted-foreground">{project.description}</p>}
    <div className="mt-8 grid min-w-0 gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <section className="min-w-0" aria-labelledby="script-heading">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4"><h2 id="script-heading" className="flex items-center gap-2 text-lg"><FileText size={18} className="text-gold" />Roteiro</h2>{script && <span className="text-xs text-muted-foreground">Versão {script.version_number}</span>}</div>
        {script?.content ? <><h3 className="mb-4 break-words text-sm text-gold">{script.title}</h3><p className="whitespace-pre-wrap break-words text-sm leading-7 text-muted-foreground">{script.content}</p></> : <p className="text-sm text-muted-foreground">Este projeto ainda não tem conteúdo de roteiro.</p>}
      </section>
      <section className="min-w-0" aria-labelledby="scenes-heading">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4"><h2 id="scenes-heading" className="flex items-center gap-2 text-lg"><Clapperboard size={18} className="text-gold" />Sequência de cenas</h2><span className="text-xs text-muted-foreground">{sceneCount} {sceneCount === 1 ? "cena" : "cenas"}</span></div>
        {scenes.length ? <ol className="space-y-4">{scenes.map(scene => <li key={scene.id} className="min-w-0 rounded-md border border-border bg-card p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground"><span className="text-gold">CENA {String(scene.order_index + 1).padStart(2, "0")}</span>{scene.duration_seconds !== null && <span>{scene.duration_seconds}s</span>}</div>
          <h3 className="break-words text-base">{scene.title}</h3>
          {scene.visual_prompt && <div className="mt-4"><h4 className="text-xs text-gold">Direção visual</h4><p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-muted-foreground">{scene.visual_prompt}</p></div>}
          {scene.narration_text && <div className="mt-4"><h4 className="text-xs text-gold">Narração</h4><p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-muted-foreground">{scene.narration_text}</p></div>}
          {scene.continuity_notes && <div className="mt-4"><h4 className="text-xs text-gold">Continuidade</h4><p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-muted-foreground">{scene.continuity_notes}</p></div>}
        </li>)}</ol> : <div className="py-12 text-center"><Clapperboard className="mx-auto mb-4 text-gold" size={32} strokeWidth={1} /><h3 className="text-lg">As cenas ainda estão em branco.</h3><p className="mt-3 text-sm text-muted-foreground">Nenhuma cena foi adicionada a este projeto.</p></div>}
        {pages > 1 && <nav aria-label="Páginas de cenas" className="mt-6 flex items-center justify-center gap-4"><Button variant="outline" size="icon" disabled={page === 0} onClick={() => setPage(page - 1)} aria-label="Cenas anteriores" title="Cenas anteriores"><ChevronLeft /></Button><span className="text-xs text-muted-foreground">{page + 1} / {pages}</span><Button variant="outline" size="icon" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)} aria-label="Próximas cenas" title="Próximas cenas"><ChevronRight /></Button></nav>}
      </section>
    </div>
  </>;
}