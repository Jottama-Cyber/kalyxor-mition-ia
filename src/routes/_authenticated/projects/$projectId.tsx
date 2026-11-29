import { CatchBoundary, createFileRoute, Link } from "@tanstack/react-router";
import { QueryErrorResetBoundary, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Suspense, useRef, useState, type FormEvent } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight, Clapperboard, FileText, LoaderCircle, Plus, RefreshCw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StudioShell, PageHeading } from "@/components/studio-shell";
import { studioHead } from "@/lib/studio";
import { useWorkspace } from "@/lib/workspace-context";
import { workspaceQueryKey } from "@/lib/workspace-data";
import { appendScene, getProjectDetail } from "@/lib/projects.functions";
import { appendSceneSchema, PROJECT_PAGE_SIZE, projectStatusLabels } from "@/lib/projects";

export const Route = createFileRoute("/_authenticated/projects/$projectId")({
  head: () => studioHead("Estúdio do projeto", "Roteiro e sequência de cenas do seu projeto no KALYXOR MOTION IA."),
  component: ProjectPage,
});

function ProjectPage() {
  const workspace = useWorkspace();
  const { projectId } = Route.useParams();
  return <StudioShell>
    <Button asChild variant="ghost" className="mb-6"><Link to="/library"><ArrowLeft />Minha biblioteca</Link></Button>
    {workspace.userId && workspace.workspaceId && !workspace.isLoadingWorkspaces && !workspace.isSwitchingWorkspace ? <ProjectWorkspace key={`${workspace.userId}:${workspace.workspaceId}:${projectId}`} userId={workspace.userId} workspaceId={workspace.workspaceId} projectId={projectId} canEdit={workspace.canEdit} />
      : <div className="empty-state" role="status">{workspace.isLoadingWorkspaces || workspace.isSwitchingWorkspace ? "Carregando seu estúdio…" : "Selecione um estúdio para ver este projeto."}</div>}
  </StudioShell>;
}

function ProjectWorkspace({ userId, workspaceId, projectId, canEdit }: { userId: string; workspaceId: string; projectId: string; canEdit: boolean }) {
  const [page, setPage] = useState(0);
  return <QueryErrorResetBoundary>{({ reset }) => <CatchBoundary getResetKey={() => `${workspaceId}:${projectId}:${page}`} onCatch={reset}
    errorComponent={({ reset: retry }) => <div className="empty-state" role="alert"><h1 className="text-xl">Não foi possível abrir este projeto.</h1><Button variant="outline" className="mt-4" onClick={() => { reset(); retry(); }}><RefreshCw />Tentar novamente</Button></div>}>
    <Suspense fallback={<div className="empty-state flex items-center justify-center gap-3" role="status"><LoaderCircle className="motion-safe:animate-spin" />Carregando projeto…</div>}>
      <ProjectContent userId={userId} workspaceId={workspaceId} projectId={projectId} page={page} setPage={setPage} canEdit={canEdit} />
    </Suspense>
  </CatchBoundary>}</QueryErrorResetBoundary>;
}

function ProjectContent({ userId, workspaceId, projectId, page, setPage, canEdit }: { userId: string; workspaceId: string; projectId: string; page: number; setPage: (page: number) => void; canEdit: boolean }) {
  const [adding, setAdding] = useState(false);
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
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4"><h2 id="scenes-heading" className="flex items-center gap-2 text-lg"><Clapperboard size={18} className="text-gold" />Sequência de cenas</h2><div className="flex items-center gap-3"><span className="text-xs text-muted-foreground">{sceneCount} {sceneCount === 1 ? "cena" : "cenas"}</span>{canEdit && ["draft", "in_progress"].includes(project.status) && !adding && <Button variant="gold" size="sm" onClick={() => setAdding(true)}><Plus />Nova cena</Button>}</div></div>
        {adding && <SceneForm userId={userId} workspaceId={workspaceId} projectId={projectId} onDone={(lastPage) => { setAdding(false); if (lastPage !== null) setPage(lastPage); }} sceneCount={sceneCount} />}
        {scenes.length ? <ol className="space-y-4">{scenes.map(scene => <li key={scene.id} className="min-w-0 rounded-md border border-border bg-card p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground"><span className="text-gold">CENA {String(scene.order_index + 1).padStart(2, "0")}</span>{scene.duration_seconds !== null && <span>{scene.duration_seconds}s</span>}</div>
          <h3 className="break-words text-base">{scene.title}</h3>
          {scene.visual_prompt && <div className="mt-4"><h4 className="text-xs text-gold">Direção visual</h4><p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-muted-foreground">{scene.visual_prompt}</p></div>}
          {scene.narration_text && <div className="mt-4"><h4 className="text-xs text-gold">Narração</h4><p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-muted-foreground">{scene.narration_text}</p></div>}
          {scene.continuity_notes && <div className="mt-4"><h4 className="text-xs text-gold">Continuidade</h4><p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-muted-foreground">{scene.continuity_notes}</p></div>}
        </li>)}</ol> : <div className="py-12 text-center"><Clapperboard className="mx-auto mb-4 text-gold" size={32} strokeWidth={1} /><h3 className="text-lg">As cenas ainda estão em branco.</h3><p className="mt-3 text-sm text-muted-foreground">{canEdit ? "Clique em “Nova cena” para começar a sequência do seu filme." : "Nenhuma cena foi adicionada a este projeto."}</p></div>}
        {pages > 1 && <nav aria-label="Páginas de cenas" className="mt-6 flex items-center justify-center gap-4"><Button variant="outline" size="icon" disabled={page === 0} onClick={() => setPage(page - 1)} aria-label="Cenas anteriores" title="Cenas anteriores"><ChevronLeft /></Button><span className="text-xs text-muted-foreground">{page + 1} / {pages}</span><Button variant="outline" size="icon" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)} aria-label="Próximas cenas" title="Próximas cenas"><ChevronRight /></Button></nav>}
      </section>
    </div>
  </>;
}

function SceneForm({ userId, workspaceId, projectId, sceneCount, onDone }: { userId: string; workspaceId: string; projectId: string; sceneCount: number; onDone: (page: number | null) => void }) {
  const save = useServerFn(appendScene);
  const queryClient = useQueryClient();
  const busy = useRef(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? "");
    const durationRaw = text("duration").trim().replace(",", ".");
    const parsed = appendSceneSchema.safeParse({ workspaceId, projectId, title: text("title"), visualPrompt: text("visual"), narration: text("narration"), continuity: text("continuity"), duration: durationRaw ? Number(durationRaw) : null });
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? "Revise os campos."); return; }
    busy.current = true; setSaving(true); setError(null);
    try {
      await save({ data: parsed.data });
      await queryClient.invalidateQueries({ queryKey: workspaceQueryKey(userId, workspaceId, "project", projectId) });
      onDone(Math.floor(sceneCount / PROJECT_PAGE_SIZE));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível salvar a cena.");
    } finally { busy.current = false; setSaving(false); }
  }
  const field = "w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus:border-gold focus:outline-none";
  return <form onSubmit={submit} className="mb-6 space-y-4 rounded-md border border-gold/40 bg-card p-5" aria-label="Nova cena">
    <div className="flex items-center justify-between"><h3 className="text-base text-gold">CENA {String(sceneCount + 1).padStart(2, "0")}</h3><Button type="button" variant="ghost" size="icon" aria-label="Cancelar" title="Cancelar" onClick={() => onDone(null)}><X /></Button></div>
    <fieldset disabled={saving} className="space-y-4">
      <label className="block text-xs text-muted-foreground">Título da cena<input name="title" required maxLength={200} className={`${field} mt-1`} placeholder="Ex.: O amanhecer na cidade" /></label>
      <label className="block text-xs text-muted-foreground">Direção visual<textarea name="visual" rows={3} maxLength={5000} className={`${field} mt-1`} placeholder="O que a câmera mostra: enquadramento, luz, movimento…" /></label>
      <label className="block text-xs text-muted-foreground">Narração<textarea name="narration" rows={3} maxLength={5000} className={`${field} mt-1`} placeholder="O texto falado nesta cena" /></label>
      <div className="grid gap-4 sm:grid-cols-[8rem_1fr]">
        <label className="block text-xs text-muted-foreground">Duração (s)<input name="duration" inputMode="decimal" className={`${field} mt-1`} placeholder="5" /></label>
        <label className="block text-xs text-muted-foreground">Continuidade<input name="continuity" maxLength={2000} className={`${field} mt-1`} placeholder="Detalhes que devem se manter entre cenas" /></label>
      </div>
    </fieldset>
    {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
    <Button type="submit" variant="gold" className="w-full" disabled={saving}>{saving ? <LoaderCircle className="motion-safe:animate-spin" /> : <Plus />}{saving ? "Salvando cena…" : "Adicionar cena"}</Button>
  </form>;
}
