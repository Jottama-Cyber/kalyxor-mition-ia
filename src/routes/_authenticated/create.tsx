import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Sparkles, SlidersHorizontal, RectangleHorizontal, RectangleVertical, CircleCheck, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StudioShell, PageHeading } from "@/components/studio-shell";
import { studioHead, type CreationMode, type VideoFormat } from "@/lib/studio";

export const Route = createFileRoute("/_authenticated/create")({
  validateSearch: (search: Record<string, unknown>): { mode?: CreationMode | undefined; idea?: string | undefined } => ({ mode: search["mode"] === "assisted" ? "assisted" : search["mode"] === "automatic" ? "automatic" : undefined, idea: typeof search["idea"] === "string" ? search["idea"] : undefined }),
  head: () => studioHead("Criar vídeo", "Prepare sua ideia, escolha criação automática ou assistida e o formato do seu futuro vídeo."),
  component: CreatePage,
});

function CreatePage() {
  const search = Route.useSearch();
  const [mode, setMode] = useState<CreationMode>(search.mode ?? "automatic");
  const [format, setFormat] = useState<VideoFormat>("9:16");
  const [idea, setIdea] = useState(search.idea ?? "");
  return <StudioShell><PageHeading eyebrow="DA IMAGINAÇÃO À TELA" title="Dê o primeiro passo." description="O seu próximo filme começa com uma ideia."/>
    <div className="workspace"><label className="field-label" htmlFor="idea">Qual é a sua ideia?</label><textarea id="idea" className="field min-h-40 resize-y" value={idea} maxLength={5000} onChange={e => setIdea(e.target.value)} placeholder="Um filme sobre uma viagem, uma campanha para sua marca, uma história que merece ser contada…"/><p className="mt-2 text-right text-[10px] text-muted-foreground">{idea.length} / 5.000</p>
      <h2 className="field-label mt-8">Modo de criação</h2><div className="selection-grid">{[{value:"automatic" as const,label:"AUTOMÁTICO",icon:Sparkles,description:"Sua ideia. A IA na produção."},{value:"assisted" as const,label:"ASSISTIDO",icon:SlidersHorizontal,description:"Sua visão. Você na direção."}].map(item => <Button variant="ghost" key={item.value} className="choice" aria-pressed={mode === item.value} onClick={() => setMode(item.value)}><item.icon/><span className="flex-1"><span className="block text-xs">{item.label}</span><span className="block text-[10px] text-muted-foreground mt-2">{item.description}</span></span>{mode === item.value && <CircleCheck/>}</Button>)}</div>
      {mode === "assisted" && <div className="mt-6"><label className="field-label" htmlFor="direction">Direção visual</label><input id="direction" className="field" placeholder="Ex.: cinematográfico, luz natural, ritmo contemplativo"/></div>}
      <h2 className="field-label mt-8">Formato do vídeo</h2><div className="selection-grid">{[{value:"9:16" as const,label:"Vertical",icon:RectangleVertical,description:"Reels, Shorts e TikTok"},{value:"16:9" as const,label:"Horizontal",icon:RectangleHorizontal,description:"YouTube, filmes e apresentações"}].map(item => <Button variant="ghost" className="choice" key={item.value} aria-pressed={format === item.value} onClick={() => setFormat(item.value)}><item.icon/><span className="flex-1"><span className="block text-xs">{item.label} · {item.value}</span><span className="block text-[10px] text-muted-foreground mt-2">{item.description}</span></span>{format === item.value && <CircleCheck/>}</Button>)}</div>
      <div className="notice"><Info className="shrink-0 mt-1 text-gold" size={17}/><div><p className="text-foreground">A produção audiovisual está em preparação.</p><p>Você pode explorar as opções. A geração e o salvamento de vídeos serão disponibilizados após a conexão do motor de produção.</p></div></div><Button variant="gold" disabled className="w-full h-12"><Sparkles/> Gerar vídeo · Em breve</Button>
    </div></StudioShell>;
}