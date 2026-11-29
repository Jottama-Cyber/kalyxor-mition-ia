import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";

export const projectStatuses = ["draft", "in_progress", "paused", "completed", "archived"] as const;
export const projectStatusLabels: Record<string, string> = {
  draft: "Rascunho", in_progress: "Em andamento", paused: "Pausado", completed: "Concluído", archived: "Arquivado",
};
export const PROJECT_PAGE_SIZE = 12;
export const projectDetailSchema = z.object({
  workspaceId: z.string().uuid(),
  projectId: z.string().uuid(),
  page: z.number().int().min(0).max(100000).default(0),
});
export const createProjectSchema = z.object({
  workspaceId: z.string().uuid(),
  title: z.string().trim().min(1, "Dê um título ao projeto.").max(200, "Use até 200 caracteres no título."),
  idea: z.string().trim().max(5000, "Use até 5.000 caracteres na ideia."),
  mode: z.enum(["automatic", "assisted"]),
  format: z.enum(["9:16", "16:9"]),
  direction: z.string().trim().max(1000, "Use até 1.000 caracteres na direção visual."),
});
export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export const listProjectsSchema = z.object({
  workspaceId: z.string().uuid(),
  page: z.number().int().min(0).max(100000).default(0),
  search: z.string().trim().max(200).default(""),
  status: z.enum(["all", ...projectStatuses]).default("all"),
});

/** Preserve the existing RPC signature; creative choices are readable project description. */
export function projectRpcArgs(input: CreateProjectInput): Database["public"]["Functions"]["create_project"]["Args"] {
  const data = createProjectSchema.parse(input);
  return {
    p_workspace_id: data.workspaceId,
    p_title: data.title,
    p_format: data.format === "9:16" ? "vertical" : "horizontal",
    p_language: "pt-BR",
    p_description: `Modo: ${data.mode === "automatic" ? "Automático" : "Assistido"}${data.mode === "assisted" && data.direction ? `\nDireção visual: ${data.direction}` : ""}`,
    ...(data.idea ? { p_initial_idea: data.idea } : {}),
  };
}

export function escapeProjectSearch(search: string) {
  return search.replace(/[\\%_]/g, "\\$&");
}
export function projectPageRange(page: number): [number, number] {
  return [page * PROJECT_PAGE_SIZE, (page + 1) * PROJECT_PAGE_SIZE - 1];
}
export const appendSceneSchema = z.object({
  workspaceId: z.string().uuid(),
  projectId: z.string().uuid(),
  title: z.string().trim().min(1, "Dê um título à cena.").max(200, "Use até 200 caracteres no título."),
  visualPrompt: z.string().trim().max(5000, "Use até 5.000 caracteres na direção visual."),
  narration: z.string().trim().max(5000, "Use até 5.000 caracteres na narração."),
  duration: z.number().positive("A duração deve ser maior que zero.").max(600, "Use no máximo 600 segundos.").nullable(),
  continuity: z.string().trim().max(2000, "Use até 2.000 caracteres nas notas."),
});
export type AppendSceneInput = z.infer<typeof appendSceneSchema>;
