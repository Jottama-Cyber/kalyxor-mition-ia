import { supabase } from "@/integrations/supabase/client";

export type WorkspaceRole = "owner" | "admin" | "editor" | "viewer";
export type WorkspaceStatus = "active" | "archived";
export type MemberStatus = "active" | "invited" | "suspended";
export type WorkspaceType = "personal" | "team" | "business";

export interface Workspace {
  id: string;
  name: string;
  workspace_type: WorkspaceType;
  owner_id: string;
  status: WorkspaceStatus;
  settings: unknown;
  created_at: string;
  updated_at: string;
}

export interface WorkspaceMembership {
  workspace: Workspace;
  role: WorkspaceRole;
  memberStatus: MemberStatus;
  joinedAt: string;
}

const ROLES: readonly string[] = ["owner", "admin", "editor", "viewer"];
const MEMBER_STATUSES: readonly string[] = ["active", "invited", "suspended"];
const WORKSPACE_STATUSES: readonly string[] = ["active", "archived"];
const TYPES: readonly string[] = ["personal", "team", "business"];

// Only real columns of public.workspace_members and public.workspaces.
const MEMBERSHIP_COLUMNS =
  "role, status, joined_at, workspaces!inner(id, name, workspace_type, owner_id, status, settings, created_at, updated_at)";

/** Rejects rows whose values fall outside the database CHECK constraints. */
export function toMembership(row: unknown): WorkspaceMembership | null {
  if (!row || typeof row !== "object") return null;
  const r = row as Record<string, unknown>;
  const w = r["workspaces"] as Record<string, unknown> | null | undefined;
  if (!w || typeof w !== "object") return null;
  const role = r["role"], status = r["status"], wsStatus = w["status"], type = w["workspace_type"];
  if (typeof role !== "string" || !ROLES.includes(role)) return null;
  if (typeof status !== "string" || !MEMBER_STATUSES.includes(status)) return null;
  if (typeof wsStatus !== "string" || !WORKSPACE_STATUSES.includes(wsStatus)) return null;
  if (typeof type !== "string" || !TYPES.includes(type)) return null;
  if (typeof w["id"] !== "string" || typeof w["name"] !== "string") return null;
  return {
    role: role as WorkspaceRole,
    memberStatus: status as MemberStatus,
    joinedAt: String(r["joined_at"] ?? ""),
    workspace: {
      id: w["id"] as string,
      name: w["name"] as string,
      workspace_type: type as WorkspaceType,
      owner_id: String(w["owner_id"] ?? ""),
      status: wsStatus as WorkspaceStatus,
      settings: w["settings"] ?? null,
      created_at: String(w["created_at"] ?? ""),
      updated_at: String(w["updated_at"] ?? ""),
    },
  };
}

/** Active memberships of the signed-in user; RLS still decides what is visible. */
export async function fetchActiveMemberships(userId: string): Promise<WorkspaceMembership[]> {
  const { data, error } = await supabase
    .from("workspace_members")
    .select(MEMBERSHIP_COLUMNS)
    .eq("user_id", userId)
    .eq("status", "active");
  if (error || !data) throw new Error("Não foi possível carregar seus estúdios.");
  return (data as unknown[]).map(toMembership).filter((m): m is WorkspaceMembership => m !== null && m.memberStatus === "active");
}

export async function fetchActiveMembership(userId: string, workspaceId: string): Promise<WorkspaceMembership | null> {
  const { data, error } = await supabase
    .from("workspace_members")
    .select(MEMBERSHIP_COLUMNS)
    .eq("user_id", userId)
    .eq("workspace_id", workspaceId)
    .eq("status", "active")
    .maybeSingle();
  if (error) throw new Error("Não foi possível confirmar seu acesso a este estúdio.");
  const membership = toMembership(data);
  return membership && membership.memberStatus === "active" ? membership : null;
}

/** Canonical private key: logout cleanup and identity isolation rely on this prefix. */
export function workspaceQueryKey(userId: string, workspaceId: string, ...parts: unknown[]) {
  return ["private", userId, "workspaces", workspaceId, ...parts] as const;
}

export const workspaceStorageKey = (userId: string) => `kalyxor_active_workspace_${userId}`;

export function readSavedWorkspace(userId: string): string | null {
  try { return window.localStorage.getItem(workspaceStorageKey(userId)); } catch { return null; }
}
export function writeSavedWorkspace(userId: string, workspaceId: string) {
  try { window.localStorage.setItem(workspaceStorageKey(userId), workspaceId); } catch { /* memory selection still works */ }
}
export function clearSavedWorkspace(userId: string) {
  try { window.localStorage.removeItem(workspaceStorageKey(userId)); } catch { /* ignore */ }
}

/** Frontend gate only; the database remains the real authority. */
export function canEditContent(role: WorkspaceRole | null, status: WorkspaceStatus | null) {
  return status === "active" && (role === "owner" || role === "admin" || role === "editor");
}
