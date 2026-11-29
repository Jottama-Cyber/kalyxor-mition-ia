import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import { appendSceneSchema, createProjectSchema, listProjectsSchema, projectDetailSchema, projectRpcArgs, projectPageRange, escapeProjectSearch } from "./projects";

export const createProject = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => createProjectSchema.parse(input))
  .handler(async ({ data, context }) => {
    const result = await context.supabase.rpc("create_project", projectRpcArgs(data));
    if (result.error || !result.data) {
      const message = result.error?.code === "P0001" ? result.error.message : "Não foi possível salvar o projeto. Tente novamente.";
      throw new Error(message);
    }
    return { id: result.data, workspaceId: data.workspaceId };
  });

export const listProjects = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => listProjectsSchema.parse(input))
  .handler(async ({ data, context }) => {
    const [from, to] = projectPageRange(data.page);
    let query = context.supabase.from("projects")
      .select("id, workspace_id, title, description, status, format, language, target_duration_seconds, created_at, updated_at", { count: "exact" })
      .eq("workspace_id", data.workspaceId);
    if (data.search) query = query.ilike("title", `%${escapeProjectSearch(data.search)}%`);
    if (data.status !== "all") query = query.eq("status", data.status);
    const result = await query.order("created_at", { ascending: false }).order("id", { ascending: false }).range(from, to);
    if (result.error) throw new Error("Não foi possível carregar seus projetos. Tente novamente.");
    return { projects: result.data ?? [], count: result.count ?? 0 };
  });

/** Public dashboard invokes this only after client authentication; never from its SSR loader. */
export const countProjects = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const result = await context.supabase.from("projects").select("id", { count: "exact", head: true });
    if (result.error) throw new Error("Não foi possível atualizar a contagem.");
    return result.count ?? 0;
  });

export const getProjectDetail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => projectDetailSchema.parse(input))
  .handler(async ({ data, context }) => {
    const project = await context.supabase.from("projects")
      .select("id, title, description, status, format, language, target_duration_seconds, created_at")
      .eq("workspace_id", data.workspaceId).eq("id", data.projectId).maybeSingle();
    if (project.error) throw new Error("Não foi possível carregar este projeto. Tente novamente.");
    if (!project.data) return null;
    const [from, to] = projectPageRange(data.page);
    const [script, scenes] = await Promise.all([
      context.supabase.from("scripts").select("id, title, content, version_number")
        .eq("workspace_id", data.workspaceId).eq("project_id", data.projectId)
        .order("version_number", { ascending: false }).limit(1).maybeSingle(),
      context.supabase.from("scenes")
        .select("id, title, order_index, visual_prompt, narration_text, duration_seconds, continuity_notes, status", { count: "exact" })
        .eq("workspace_id", data.workspaceId).eq("project_id", data.projectId)
        .order("order_index", { ascending: true }).order("id", { ascending: true }).range(from, to),
    ]);
    if (script.error || scenes.error) throw new Error("Não foi possível carregar o roteiro e as cenas. Tente novamente.");
    return { project: project.data, script: script.data, scenes: scenes.data ?? [], sceneCount: scenes.count ?? 0 };
  });
const appendSceneErrors: Record<string, string> = {
  forbidden: "Você não pode editar este estúdio.",
  invalid_duration: "A duração deve ser maior que zero e no máximo 600 segundos.",
  invalid_title: "Dê um título à cena de até 200 caracteres.",
  not_authenticated: "Faça login para adicionar cenas.",
  project_locked: "Este projeto não aceita novas cenas no status atual.",
  project_not_found: "Projeto não encontrado neste estúdio.",
};

export const appendScene = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => appendSceneSchema.parse(input))
  .handler(async ({ data, context }) => {
    const result = await context.supabase.rpc("append_scene", {
      p_workspace_id: data.workspaceId, p_project_id: data.projectId, p_title: data.title,
      p_visual_prompt: data.visualPrompt, p_narration_text: data.narration,
      p_duration_seconds: data.duration, p_continuity_notes: data.continuity,
    } as Database["public"]["Functions"]["append_scene"]["Args"]);
    if (result.error || !result.data) throw new Error(appendSceneErrors[result.error?.message ?? ""] ?? "Não foi possível salvar a cena. Tente novamente.");
    return { id: result.data };
  });
