import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { subscribeAuth } from "./auth-session";
import {
  canEditContent, clearSavedWorkspace, fetchActiveMembership, fetchActiveMemberships, readSavedWorkspace,
  writeSavedWorkspace, type MemberStatus, type Workspace, type WorkspaceMembership, type WorkspaceRole, type WorkspaceStatus,
} from "./workspace-data";

export interface WorkspaceContextValue {
  userId: string | null;
  workspaceId: string | null;
  activeWorkspace: Workspace | null;
  userRole: WorkspaceRole | null;
  memberStatus: MemberStatus | null;
  workspaceStatus: WorkspaceStatus | null;
  isArchived: boolean;
  canEdit: boolean;
  workspaces: WorkspaceMembership[];
  isLoadingWorkspaces: boolean;
  isSwitchingWorkspace: boolean;
  error: string | null;
  selectWorkspace: (workspaceId: string) => Promise<void>;
  refreshWorkspaces: () => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);
type Active = { membership: WorkspaceMembership | null };

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [userId, setUserId] = useState<string | null>(null);
  const [identityRevision, setIdentityRevision] = useState(0);
  const [active, setActive] = useState<Active>({ membership: null });
  const [workspaces, setWorkspaces] = useState<WorkspaceMembership[]>([]);
  const [isLoadingWorkspaces, setIsLoadingWorkspaces] = useState(true);
  const [isSwitchingWorkspace, setIsSwitchingWorkspace] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Per-instance generations: no module globals, and no counter is ever reset.
  const identityRef = useRef<{ userId: string | null; identityRevision: number }>({ userId: null, identityRevision: 0 });
  const activeWorkspaceRef = useRef<WorkspaceMembership | null>(null);
  const selectionRevisionRef = useRef(0);
  const initRevisionRef = useRef(0);
  const refreshRevisionRef = useRef(0);
  const inFlightSelectionRef = useRef<number | null>(null);

  const commit = useCallback((membership: WorkspaceMembership | null) => {
    activeWorkspaceRef.current = membership;
    setActive({ membership });
  }, []);

  // Identity is observed synchronously from the single auth store; no second session manager.
  useEffect(() => {
    return subscribeAuth((state) => {
      if (state.status === "loading" || state.status === "error") return;
      const nextUserId = state.session?.user.id ?? null;
      if (nextUserId === identityRef.current.userId) return;
      identityRef.current = { userId: nextUserId, identityRevision: identityRef.current.identityRevision + 1 };
      selectionRevisionRef.current += 1;
      initRevisionRef.current += 1;
      refreshRevisionRef.current += 1;
      inFlightSelectionRef.current = null;
      commit(null);
      setWorkspaces([]);
      setIsSwitchingWorkspace(false);
      setError(null);
      setIsLoadingWorkspaces(Boolean(nextUserId));
      setUserId(nextUserId);
      setIdentityRevision(identityRef.current.identityRevision);
    });
  }, [commit]);

  const sameIdentity = (uid: string, idRev: number) =>
    identityRef.current.userId === uid && identityRef.current.identityRevision === idRev;

  const selectWorkspace = useCallback(async (targetId: string) => {
    const { userId: uid, identityRevision: idRev } = identityRef.current;
    if (!uid) return;
    const rev = ++selectionRevisionRef.current;
    inFlightSelectionRef.current = rev;
    const current = () => sameIdentity(uid, idRev) && selectionRevisionRef.current === rev;
    setIsSwitchingWorkspace(true);
    setError(null);
    const previousId = activeWorkspaceRef.current?.workspace.id;
    try {
      if (previousId && previousId !== targetId) {
        try { await queryClient.cancelQueries({ queryKey: ["private", uid, "workspaces", previousId] }); }
        catch { /* cancellation failure must not block the switch */ }
      }
      if (!current()) return;
      const membership = await fetchActiveMembership(uid, targetId);
      if (!current()) return;
      if (!membership) throw new Error("Você não possui acesso ativo a este estúdio.");
      commit(membership);
      writeSavedWorkspace(uid, targetId);
    } catch (err) {
      if (current()) setError(err instanceof Error ? err.message : "Não foi possível trocar de estúdio.");
    } finally {
      if (current()) {
        inFlightSelectionRef.current = null;
        setIsSwitchingWorkspace(false);
      }
    }
  }, [queryClient, commit]);

  const refreshWorkspaces = useCallback(async () => {
    const { userId: uid, identityRevision: idRev } = identityRef.current;
    if (!uid) return;
    const rev = ++refreshRevisionRef.current;
    const selectionAtStart = selectionRevisionRef.current;
    try {
      const list = await fetchActiveMemberships(uid);
      if (!sameIdentity(uid, idRev) || refreshRevisionRef.current !== rev) return;
      setWorkspaces(list);
      // A manual selection started or finished meanwhile: it wins over this snapshot.
      if (selectionRevisionRef.current !== selectionAtStart || inFlightSelectionRef.current !== null) return;
      const currentActive = activeWorkspaceRef.current;
      if (!currentActive) return;
      const match = list.find((m) => m.workspace.id === currentActive.workspace.id);
      if (match) commit(match);
      else { commit(null); clearSavedWorkspace(uid); }
    } catch (err) {
      if (sameIdentity(uid, idRev) && refreshRevisionRef.current === rev) {
        setError(err instanceof Error ? err.message : "Não foi possível atualizar seus estúdios.");
      }
    }
  }, [commit]);

  // Initial load per identity; its completion is independent from selection revisions.
  useEffect(() => {
    const uid = identityRef.current.userId;
    const idRev = identityRef.current.identityRevision;
    if (!uid || idRev !== identityRevision) return;
    const initRev = ++initRevisionRef.current;
    const selectionAtStart = selectionRevisionRef.current;
    let effectActive = true;
    const current = () => effectActive && sameIdentity(uid, idRev) && initRevisionRef.current === initRev;
    setIsLoadingWorkspaces(true);
    void (async () => {
      try {
        const list = await fetchActiveMemberships(uid);
        if (!current()) return;
        setWorkspaces(list);
        if (selectionRevisionRef.current !== selectionAtStart) return; // manual choice wins
        const saved = readSavedWorkspace(uid);
        const target = list.find((m) => m.workspace.id === saved) ?? (list.length === 1 ? list[0] : undefined);
        if (saved && !list.some((m) => m.workspace.id === saved)) clearSavedWorkspace(uid);
        if (target) {
          // The list row was just validated; commit it directly without another round trip.
          selectionRevisionRef.current += 1;
          commit(target);
          writeSavedWorkspace(uid, target.workspace.id);
        }
      } catch (err) {
        if (current()) setError(err instanceof Error ? err.message : "Não foi possível carregar seus estúdios.");
      } finally {
        if (current()) setIsLoadingWorkspaces(false);
      }
    })();
    return () => { effectActive = false; };
  }, [userId, identityRevision, commit]);

  const membership = active.membership;
  const workspaceStatus = membership?.workspace.status ?? null;
  const userRole = membership?.role ?? null;
  return <WorkspaceContext.Provider value={{
    userId,
    workspaceId: membership?.workspace.id ?? null,
    activeWorkspace: membership?.workspace ?? null,
    userRole,
    memberStatus: membership?.memberStatus ?? null,
    workspaceStatus,
    isArchived: workspaceStatus === "archived",
    canEdit: canEditContent(userRole, workspaceStatus),
    workspaces,
    isLoadingWorkspaces,
    isSwitchingWorkspace,
    error,
    selectWorkspace,
    refreshWorkspaces,
  }}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace() {
  const context = useContext(WorkspaceContext);
  if (!context) throw new Error("useWorkspace requires WorkspaceProvider");
  return context;
}

/** For shared chrome that also renders on public pages. */
export function useOptionalWorkspace() {
  return useContext(WorkspaceContext);
}
