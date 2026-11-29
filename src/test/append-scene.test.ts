import { describe, expect, it, vi } from "vitest";

type RpcResult = { data: string | null; error: { message: string } | null };
type RpcCall = (fn: string, args: Record<string, unknown>) => Promise<RpcResult>;
type SceneClient = {
  rest: { rpc: RpcCall };
  calls: [string, Record<string, unknown>][];
  rpc(this: SceneClient, fn: string, args: Record<string, unknown>): Promise<RpcResult>;
};
type SceneInput = {
  workspaceId: string; projectId: string; title: string; visualPrompt: string;
  narration: string; duration: number | null; continuity: string;
};
type SceneHandler = (input: { data: SceneInput; context: { supabase: SceneClient } }) => Promise<unknown>;

const captured = vi.hoisted(() => ({ handlers: [] as SceneHandler[] }));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    const builder = {
      middleware: vi.fn(() => builder),
      inputValidator: vi.fn(() => builder),
      handler: (handler: SceneHandler) => { captured.handlers.push(handler); return handler; },
    };
    return builder;
  },
}));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
import "@/lib/projects.functions";

const data: SceneInput = {
  workspaceId: "8dc2a2b7-927a-408e-b82a-90d36da43ed7",
  projectId: "8929fbf1-6c14-4401-8c0b-dbb6a683d580",
  title: "O amanhecer na cidade",
  visualPrompt: "Plano aberto, luz dourada rasante",
  narration: "A cidade desperta.",
  duration: 6,
  continuity: "Mesmo casaco vermelho",
};

/** Mirrors the real client: rpc reaches the REST transport through `this`. */
function sceneClient(result: RpcResult): SceneClient {
  const calls: [string, Record<string, unknown>][] = [];
  const client: SceneClient = {
    calls,
    rest: { rpc: async (fn, args) => { calls.push([fn, args]); return result; } },
    async rpc(fn, args) { return this.rest.rpc(fn, args); },
  };
  return client;
}

async function run(client: SceneClient, overrides: Partial<SceneInput> = {}) {
  const handler = captured.handlers[4];
  if (!handler) throw new Error("Missing append scene handler");
  return handler({ data: { ...data, ...overrides }, context: { supabase: client } });
}

describe("Appending a scene", () => {
  it("calls rpc on the client itself so the REST transport stays reachable", async () => {
    const client = sceneClient({ data: "7c1f1b6a-3f2e-4c3f-9b2a-6d5e4f3a2b1c", error: null });
    await expect(run(client)).resolves.toEqual({ id: "7c1f1b6a-3f2e-4c3f-9b2a-6d5e4f3a2b1c" });
    expect(client.calls).toEqual([["append_scene", {
      p_workspace_id: data.workspaceId, p_project_id: data.projectId, p_title: data.title,
      p_visual_prompt: data.visualPrompt, p_narration_text: data.narration,
      p_duration_seconds: data.duration, p_continuity_notes: data.continuity,
    }]]);
  });

  it("keeps an empty duration as a null database argument", async () => {
    const client = sceneClient({ data: "7c1f1b6a-3f2e-4c3f-9b2a-6d5e4f3a2b1c", error: null });
    await run(client, { duration: null });
    expect(client.calls[0]?.[1]).toMatchObject({ p_duration_seconds: null });
  });

  it("turns a database rejection into a readable message", async () => {
    const client = sceneClient({ data: null, error: { message: "project_locked" } });
    await expect(run(client)).rejects.toThrow("Este projeto não aceita novas cenas no status atual.");
  });

  it("falls back to a generic failure when the database is silent", async () => {
    const client = sceneClient({ data: null, error: null });
    await expect(run(client)).rejects.toThrow("Não foi possível salvar a cena. Tente novamente.");
  });
});
