import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Sparkles, SlidersHorizontal, RectangleHorizontal, RectangleVertical, CircleCheck, Info, FolderPlus, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StudioShell, PageHeading } from "@/components/studio-shell";
import { studioHead, type CreationMode, type VideoFormat } from "@/lib/studio";
import { useWorkspace } from "@/lib/workspace-context";
import { createProject } from "@/lib/projects.functions";
import { createProjectSchema } from "@/lib/projects";
import { workspaceQueryKey } from "@/lib/workspace-data";
import { getInitialSession } from "@/lib/auth-session";

export const Route = createFileRoute("/_authenticated/create")({
  validateSearch: (search: Record<string, unknown>): { mode?: CreationMode | undefined; idea?: string | undefined } => ({ mode: search["mode"] === "assisted" ? "assisted" : search["mode"] === "automatic" ? "automatic" : undefined, idea: typeof search["idea"] === "string" ? search["idea"] : undefined }),
  head: () => studioHead("Criar projeto", "Salve sua ideia e prepare um projeto audiovisual no seu estúdio KALYXOR."),
  component: CreatePage,
});

function CreatePage() {
  const workspace = useWorkspace();
  const ready = workspace.userId && workspace.workspaceId && !workspace.isLoadingWorkspaces && !workspace.isSwitchingWorkspace;
  return <StudioShell><PageHeading eyebrow="DA IMAGINAÇÃO À TELA" title="Dê o primeiro passo." description="O seu próximo filme começa com uma ideia." />
    {ready ? <CreateForm key={`${workspace.userId}:${workspace.workspaceId}`} userId={workspace.userId} workspaceId={workspace.workspaceId} canEdit={workspace.canEdit} /> : <div className="empty-state"><p className="page-subtitle" role="status">{workspace.isLoadingWorkspaces || workspace.isSwitchingWorkspace ? "Carregando seu estúdio…" : "Selecione um estúdio para criar seu projeto."}</p></div>}
  </StudioShell>;
}

function CreateForm({ userId, workspaceId, canEdit }: { userId: string; workspaceId: string; canEdit: boolean }) {
  const search = Route.useSearch();
  const [mode, setMode] = useState<CreationMode>(search.mode ?? "automatic");
  const [format, setFormat] = useState<VideoFormat>("9:16");
  const [idea, setIdea] = useState(search.idea ?? "");
  const [title, setTitle] = useState("");
  const [direction, setDirection] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const alive = useRef(true);
  const busy = useRef(false);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const save = useServerFn(createProject);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current || !canEdit || savedId) return;
    const parsed = createProjectSchema.safeParse({ workspaceId, title, idea, mode, format, direction });
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? "Confira os campos do projeto."); return; }
    busy.current = true;
    setSaving(true);
    setError(null);
    try {
      const result = await save({ data: parsed.data });
      const session = await getInitialSession();
      if (!alive.current || session.session?.user.id !== userId) return;
      setSavedId(result.id);
      void queryClient.invalidateQueries({ queryKey: workspaceQueryKey(userId, workspaceId, "projects") });
      void queryClient.invalidateQueries({ queryKey: ["private", userId, "project-count"] });
      await navigate({ to: "/library", search: { created: result.id } });
    } catch (err) {
      if (alive.current) setError(err instanceof Error ? err.message : "Não foi possível salvar o projeto.");
    } finally {
      busy.current = false;
      if (alive.current) setSaving(false);
    }
  }
  return <form className="workspace" onSubmit={submit}>
    <fieldset disabled={!canEdit || saving || Boolean(savedId)} className="min-w-0">
      <label className="field-label" htmlFor="title">Título do projeto</label><input id="title" className="field" required maxLength={200} value={title} onChange={e => setTitle(e.target.value)} placeholder="Ex.: Uma viagem além do imaginável" />
      <label className="field-label mt-6" htmlFor="idea">Qual é a sua ideia?</label><textarea id="idea" className="field min-h-40 resize-y" value={idea} maxLength={5000} onChange={e => setIdea(e.target.value)} placeholder="Um filme sobre uma viagem, uma campanha para sua marca, uma história que merece ser contada…"/><p className="mt-2 text-right text-[10px] text-muted-foreground">{idea.length} / 5.000</p>
      <h2 className="field-label mt-8">Modo de criação</h2><div className="selection-grid">{[{value:"automatic" as const,label:"AUTOMÁTICO",icon:Sparkles,description:"Sua ideia. A IA na produção."},{value:"assisted" as const,label:"ASSISTIDO",icon:SlidersHorizontal,description:"Sua visão. Você na direção."}].map(item => <Button type="button" variant="ghost" key={item.value} className="choice" aria-pressed={mode === item.value} onClick={() => setMode(item.value)}><item.icon/><span className="min-w-0 flex-1"><span className="block text-xs">{item.label}</span><span className="block text-[10px] text-muted-foreground mt-2">{item.description}</span></span>{mode === item.value && <CircleCheck/>}</Button>)}</div>
      {mode === "assisted" && <div className="mt-6"><label className="field-label" htmlFor="direction">Direção visual</label><input id="direction" className="field" maxLength={1000} value={direction} onChange={e => setDirection(e.target.value)} placeholder="Ex.: cinematográfico, luz natural, ritmo contemplativo"/></div>}
      <h2 className="field-label mt-8">Formato do vídeo</h2><div className="selection-grid">{[{value:"9:16" as const,label:"Vertical",icon:RectangleVertical,description:"Reels, Shorts e TikTok"},{value:"16:9" as const,label:"Horizontal",icon:RectangleHorizontal,description:"YouTube, filmes e apresentações"}].map(item => <Button type="button" variant="ghost" className="choice" key={item.value} aria-pressed={format === item.value} onClick={() => setFormat(item.value)}><item.icon/><span className="min-w-0 flex-1"><span className="block text-xs">{item.label} · {item.value}</span><span className="block text-[10px] text-muted-foreground mt-2">{item.description}</span></span>{format === item.value && <CircleCheck/>}</Button>)}</div>
    </fieldset>
    <div className="notice"><Info className="shrink-0 mt-1 text-gold" size={17}/><div><p className="text-foreground">{canEdit ? "Seu filme começa aqui." : "Este estúdio está disponível somente para consulta."}</p><p>{canEdit ? "O projeto será salvo na sua biblioteca. A geração de vídeos ainda não está disponível." : "Você não pode criar projetos neste estúdio."}</p></div></div>
    {error && <p className="mb-4 text-sm text-destructive" role="alert">{error}</p>}
    {savedId ? <div role="status"><p className="mb-4 text-success">Projeto salvo.</p><Button asChild variant="gold" className="w-full"><Link to="/library" search={{ created: savedId }}>Ver na biblioteca</Link></Button></div> : <Button type="submit" variant="gold" disabled={!canEdit || saving} className="w-full h-12">{saving ? <LoaderCircle className="motion-safe:animate-spin" /> : <FolderPlus/>}{saving ? "Salvando projeto…" : "Criar projeto"}</Button>}
  </form>;
}