import { beforeEach, describe, expect, it, vi } from "vitest";

type QueryResult = { data: unknown; error: unknown; count?: number };
type Query = {
  select: ReturnType<typeof vi.fn>;
  eq: ReturnType<typeof vi.fn>;
  order: ReturnType<typeof vi.fn>;
  limit: ReturnType<typeof vi.fn>;
  maybeSingle: ReturnType<typeof vi.fn>;
  range: ReturnType<typeof vi.fn>;
};
type DetailHandler = (input: {
  data: { workspaceId: string; projectId: string; page: number };
  context: { supabase: { from: (table: string) => Query } };
}) => Promise<unknown>;
const captured = vi.hoisted(() => ({ handlers: [] as DetailHandler[] }));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    const builder = {
      middleware: vi.fn(() => builder),
      inputValidator: vi.fn(() => builder),
      handler: (handler: DetailHandler) => { captured.handlers.push(handler); return handler; },
    };
    return builder;
  },
}));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
import "@/lib/projects.functions";

function query(result: QueryResult): Query {
  const q: Query = {
    select: vi.fn(), eq: vi.fn(), order: vi.fn(), limit: vi.fn(),
    maybeSingle: vi.fn().mockResolvedValue(result), range: vi.fn().mockResolvedValue(result),
  };
  for (const method of [q.select, q.eq, q.order, q.limit]) method.mockReturnValue(q);
  return q;
}
const data = {
  workspaceId: "8dc2a2b7-927a-408e-b82a-90d36da43ed7",
  projectId: "8929fbf1-6c14-4401-8c0b-dbb6a683d580", page: 1,
};
async function run(from: (table: string) => Query) {
  const handler = captured.handlers.at(-1);
  if (!handler) throw new Error("Missing project detail handler");
  return handler({ data, context: { supabase: { from } } });
}

describe("Project detail reads", () => {
  beforeEach(() => vi.clearAllMocks());
  it("scopes every read to the selected workspace and project and bounds scene pages", async () => {
    const project = query({ data: { id: data.projectId }, error: null });
    const script = query({ data: { content: "A jornada", version_number: 2 }, error: null });
    const scenes = query({ data: [{ id: "scene" }], count: 13, error: null });
    const from = vi.fn((table: string) => table === "projects" ? project : table === "scripts" ? script : scenes);
    await expect(run(from)).resolves.toMatchObject({ sceneCount: 13, script: { version_number: 2 } });
    for (const q of [project, script, scenes]) expect(q.eq).toHaveBeenCalledWith("workspace_id", data.workspaceId);
    expect(project.eq).toHaveBeenCalledWith("id", data.projectId);
    for (const q of [script, scenes]) expect(q.eq).toHaveBeenCalledWith("project_id", data.projectId);
    expect(script.order).toHaveBeenCalledWith("version_number", { ascending: false });
    expect(script.limit).toHaveBeenCalledWith(1);
    expect(scenes.order).toHaveBeenCalledWith("order_index", { ascending: true });
    expect(scenes.range).toHaveBeenCalledWith(12, 23);
  });
  it("does not read scripts or scenes when the project is absent or invisible", async () => {
    const from = vi.fn(() => query({ data: null, error: null }));
    await expect(run(from)).resolves.toBeNull();
    expect(from).toHaveBeenCalledTimes(1);
    expect(from).toHaveBeenCalledWith("projects");
  });
  it("reports a related-read failure instead of presenting incomplete content", async () => {
    const from = vi.fn((table: string) => query(table === "scripts"
      ? { data: null, error: { message: "private error" } }
      : { data: table === "projects" ? { id: data.projectId } : [], error: null }));
    await expect(run(from)).rejects.toThrow("Não foi possível carregar o roteiro e as cenas.");
  });
});