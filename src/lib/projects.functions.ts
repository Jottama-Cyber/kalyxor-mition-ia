import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { createProjectSchema, listProjectsSchema, projectRpcArgs, projectPageRange, escapeProjectSearch } from "./projects";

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