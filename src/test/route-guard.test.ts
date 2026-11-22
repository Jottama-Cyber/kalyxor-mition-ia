import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory, createRouter } from "@tanstack/react-router";
import type { Session } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SessionState } from "@/lib/auth-session";
import { AuthRecoveryError, resolveRouteAccess, sanitizeRedirect } from "@/lib/route-guard";

const mocks = vi.hoisted(() => ({ getInitialSession: vi.fn(), retryAuthSession: vi.fn() }));
vi.mock("@/lib/auth-session", async (original) => ({ ...(await original<object>()), ...mocks }));
const { routeTree } = await import("@/routeTree.gen");

const session = { user: { id: "user-a" }, access_token: "t" } as Session;
const authed: SessionState = { status: "authenticated", session, error: null };
const anon: SessionState = { status: "unauthenticated", session: null, error: null };
const failed: SessionState = { status: "error", session, error: new Error("read") };

async function visit(path: string) {
  const router = createRouter({ routeTree, context: { queryClient: new QueryClient() }, history: createMemoryHistory({ initialEntries: [path] }) });
  await router.load();
  const leaf = router.state.matches.at(-1);
  const guard = router.state.matches.find((m) => m.routeId === "/_authenticated");
  return { pathname: router.state.location.pathname, search: (leaf?.search ?? {}) as Record<string, unknown>, leaf: leaf?.routeId, guardError: guard?.error };
}

beforeEach(() => { vi.resetAllMocks(); });

describe("Protected route gate", () => {
  it("keeps / public for anonymous visitors", async () => {
    mocks.getInitialSession.mockResolvedValue(anon);
    expect((await visit("/")).pathname).toBe("/");
  });
  it("keeps /auth public for anonymous visitors", async () => {
    mocks.getInitialSession.mockResolvedValue(anon);
    expect((await visit("/auth")).pathname).toBe("/auth");
  });
  for (const path of ["/create", "/library", "/credits", "/settings", "/admin"]) {
    it(`redirects an anonymous visitor from ${path} to /auth keeping the destination`, async () => {
      mocks.getInitialSession.mockResolvedValue(anon);
      const result = await visit(path);
      expect(result.pathname).toBe("/auth");
      expect(result.search["redirect"]).toBe(path);
    });
  }
  for (const path of ["/create", "/library", "/credits", "/settings"]) {
    it(`lets a signed-in user open ${path}`, async () => {
      mocks.getInitialSession.mockResolvedValue(authed);
      const result = await visit(path);
      expect(result.pathname).toBe(path);
      expect(result.leaf).toBe(`/_authenticated${path}`);
    });
  }
  it("an error state never redirects to /auth", async () => {
    mocks.getInitialSession.mockResolvedValue(failed);
    const result = await visit("/create");
    expect(result.pathname).toBe("/create");
    expect(result.guardError).toBeInstanceOf(AuthRecoveryError);
  });
  it("a loading state never redirects to /auth", async () => {
    mocks.getInitialSession.mockResolvedValue({ status: "loading", session: null, error: null });
    const result = await visit("/library");
    expect(result.pathname).toBe("/library");
    expect(result.guardError).toBeInstanceOf(AuthRecoveryError);
  });
  it("after a failed read, a successful retry lets navigation continue", async () => {
    mocks.getInitialSession.mockResolvedValueOnce(failed).mockResolvedValueOnce(authed);
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() }, history: createMemoryHistory({ initialEntries: ["/create"] }) });
    await router.load();
    expect(router.state.matches.find((m) => m.routeId === "/_authenticated")?.error).toBeInstanceOf(AuthRecoveryError);
    await router.invalidate();
    expect(router.state.location.pathname).toBe("/create");
    expect(router.state.matches.at(-1)?.routeId).toBe("/_authenticated/create");
    expect(router.state.matches.find((m) => m.routeId === "/_authenticated")?.error).toBeUndefined();
  });
  it("a refreshed private page with a stored session stays on that page", async () => {
    mocks.getInitialSession.mockResolvedValue(authed);
    expect((await visit("/settings?tab=perfil")).pathname).toBe("/settings");
  });
  it("/admin shows only the restricted area to ordinary signed-in users", async () => {
    mocks.getInitialSession.mockResolvedValue(authed);
    const result = await visit("/admin");
    expect(result.leaf).toBe("/_authenticated/admin");
  });
});

describe("Sign-in destination", () => {
  it("keeps an internal destination for after login", async () => {
    mocks.getInitialSession.mockResolvedValue(anon);
    expect((await visit("/auth?redirect=%2Flibrary")).search["redirect"]).toBe("/library");
  });
  it("replaces an external destination with /", async () => {
    mocks.getInitialSession.mockResolvedValue(anon);
    expect((await visit("/auth?redirect=https%3A%2F%2Fevil.com")).search["redirect"]).toBe("/");
  });
});

describe("Access decision", () => {
  it("only unauthenticated redirects", () => {
    expect(resolveRouteAccess(anon)).toBe("redirect");
    expect(resolveRouteAccess(authed)).toBe("allow");
    expect(resolveRouteAccess(failed)).toBe("recover");
    expect(resolveRouteAccess({ status: "loading", session: null, error: null })).toBe("recover");
  });
});

describe("Safe redirect", () => {
  it("keeps internal destinations", () => {
    expect(sanitizeRedirect("/create?mode=assisted")).toBe("/create?mode=assisted");
    expect(sanitizeRedirect("/library")).toBe("/library");
  });
  it("rejects external and malformed destinations", () => {
    for (const bad of ["https://evil.com", "//evil.com", "/\\evil.com", "javascript:alert(1)", "evil.com", "", "/auth", 42, undefined, "/a\nb"]) {
      expect(sanitizeRedirect(bad)).toBe("/");
    }
  });
});
