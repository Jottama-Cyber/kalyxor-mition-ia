import { describe, expect, it } from "vitest";
import { createProjectSchema, projectDetailSchema, projectRpcArgs, projectPageRange, escapeProjectSearch } from "@/lib/projects";

const input = {
  workspaceId: "8dc2a2b7-927a-408e-b82a-90d36da43ed7", title: "Meu filme", idea: "Uma jornada cinematográfica",
  mode: "automatic" as const, format: "9:16" as const, direction: "",
};

describe("Project creation contracts", () => {
  it("rejects an empty title", () => expect(createProjectSchema.safeParse({ ...input, title: "   " }).success).toBe(false));
  it("accepts exactly 200 title characters", () => expect(createProjectSchema.safeParse({ ...input, title: "a".repeat(200) }).success).toBe(true));
  it("rejects 201 title characters", () => expect(createProjectSchema.safeParse({ ...input, title: "a".repeat(201) }).success).toBe(false));
  it("uses the existing RPC workspace and idea arguments", () => {
    const args = projectRpcArgs(input);
    expect(args.p_workspace_id).toBe(input.workspaceId);
    expect(args.p_initial_idea).toBe("Uma jornada cinematográfica");
    expect(args.p_title).toBe("Meu filme");
  });
  it("maps vertical format to the database value", () => expect(projectRpcArgs(input).p_format).toBe("vertical"));
  it("maps horizontal format to the database value", () => expect(projectRpcArgs({ ...input, format: "16:9" }).p_format).toBe("horizontal"));
  it("persists assisted mode and direction in description", () => expect(projectRpcArgs({ ...input, mode: "assisted", direction: "Luz natural" }).p_description).toBe("Modo: Assistido\nDireção visual: Luz natural"));
  it("does not persist stale assisted direction in automatic mode", () => expect(projectRpcArgs({ ...input, direction: "Luz natural" }).p_description).toBe("Modo: Automático"));
  it("omits blank initial idea, leaving initial script creation to RPC", () => expect(projectRpcArgs({ ...input, idea: "  " })).not.toHaveProperty("p_initial_idea"));
  it("uses the twelve-item first page without an unbounded query", () => expect(projectPageRange(0)).toEqual([0, 11]));
  it("does not skip or repeat rows between pages", () => expect(projectPageRange(1)).toEqual([12, 23]));
  it("escapes wildcard search characters", () => expect(escapeProjectSearch("100%_filme\\" )).toBe("100\\%\\_filme\\\\"));
  it("requires a valid project UUID for detail reads", () => expect(projectDetailSchema.safeParse({ workspaceId: input.workspaceId, projectId: "invalid" }).success).toBe(false));
  it("requires a valid workspace UUID for detail reads", () => expect(projectDetailSchema.safeParse({ workspaceId: "invalid", projectId: input.workspaceId }).success).toBe(false));
  it("rejects negative scene pages", () => expect(projectDetailSchema.safeParse({ workspaceId: input.workspaceId, projectId: input.workspaceId, page: -1 }).success).toBe(false));
});
import { appendSceneSchema } from "@/lib/projects";
describe("appendSceneSchema", () => {
  const base = { workspaceId: "11111111-1111-4111-8111-111111111111", projectId: "22222222-2222-4222-8222-222222222222", title: "Cena", visualPrompt: "", narration: "", continuity: "", duration: 5 };
  it("rejects empty title", () => { expect(appendSceneSchema.safeParse({ ...base, title: "  " }).success).toBe(false); });
  it("rejects title over 200 chars", () => { expect(appendSceneSchema.safeParse({ ...base, title: "a".repeat(201) }).success).toBe(false); });
  it("rejects duration over 600s and zero", () => {
    expect(appendSceneSchema.safeParse({ ...base, duration: 601 }).success).toBe(false);
    expect(appendSceneSchema.safeParse({ ...base, duration: 0 }).success).toBe(false);
  });
  it("accepts missing duration", () => { expect(appendSceneSchema.safeParse({ ...base, duration: null }).success).toBe(true); });
});
