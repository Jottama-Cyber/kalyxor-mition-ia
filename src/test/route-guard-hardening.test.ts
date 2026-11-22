import { afterEach, describe, expect, it, vi } from "vitest";
import type { Session } from "@supabase/supabase-js";
import type { SessionState } from "@/lib/auth-session";
import { resolveRouteAccess, sanitizeRedirect, SESSION_TIMEOUT_MS, withTimeout } from "@/lib/route-guard";

const authed: SessionState = { status: "authenticated", session: { access_token: "t" } as Session, error: null };

afterEach(() => { vi.useRealTimers(); });

describe("withTimeout", () => {
  it("returns the session state when the read resolves", async () => {
    expect(await withTimeout(Promise.resolve(authed))).toBe(authed);
  });
  it("turns a rejected read into a recoverable error, never into logout", async () => {
    const state = await withTimeout(Promise.reject(new Error("storage")));
    expect(state.status).toBe("error");
    expect(resolveRouteAccess(state)).toBe("recover");
  });
  it("uses a 10 second timeout that yields a recoverable loading state", async () => {
    expect(SESSION_TIMEOUT_MS).toBe(10_000);
    vi.useFakeTimers();
    const result = withTimeout(new Promise<SessionState>(() => {}));
    await vi.advanceTimersByTimeAsync(9_999);
    let settled = false; void result.then(() => { settled = true; });
    await Promise.resolve();
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    const state = await result;
    expect(state.status).toBe("loading");
    expect(resolveRouteAccess(state)).toBe("recover");
  });
  it("clears the timer on success and on rejection", async () => {
    vi.useFakeTimers();
    await withTimeout(Promise.resolve(authed));
    await withTimeout(Promise.reject(new Error("x")));
    expect(vi.getTimerCount()).toBe(0);
  });
  it("leaves no unhandled rejection", async () => {
    const unhandled = vi.fn();
    process.on("unhandledRejection", unhandled);
    await withTimeout(Promise.reject(new Error("x")));
    await new Promise((r) => setTimeout(r, 20));
    process.off("unhandledRejection", unhandled);
    expect(unhandled).not.toHaveBeenCalled();
  });
  it("does not touch stored credentials on failure", async () => {
    localStorage.setItem("sb-test-auth-token", "keep");
    await withTimeout(Promise.reject(new Error("x")));
    expect(localStorage.getItem("sb-test-auth-token")).toBe("keep");
  });
});

describe("sanitizeRedirect hardening", () => {
  const bad = ["/test%00admin", "/test%0Aadmin", "/test%0dadmin", "/test%1Fx", "/test%7Fadmin", "/test%5Cadmin", "/test%5cadmin",
    "/%5Cevil.com", "/%2Fevil.com", "/%2fevil.com", "//evil.com", "/\\evil.com", "https://evil.com", "javascript:alert(1)",
    "data:text/html,x", " //evil.com", "/a\tb", ["/create"], null, {}];
  for (const value of bad) it(`blocks ${JSON.stringify(value)}`, () => { expect(sanitizeRedirect(value)).toBe("/"); });
  const good = ["/create?mode=assisted#preview", "/library?sort=desc&page=2", "/settings", "/test%20space", "/a/%2Fb"];
  for (const value of good) it(`keeps ${value}`, () => { expect(sanitizeRedirect(value)).toBe(value); });
  it("never yields another origin", () => {
    for (const value of [...bad, ...good]) {
      expect(new URL(sanitizeRedirect(value), "https://kalyxor.app").origin).toBe("https://kalyxor.app");
    }
  });
});

describe("sanitizeRedirect auth loop guard", () => {
  for (const value of ["/auth", "/auth?tab=signup", "/auth?redirect=/create"]) {
    it(`sends ${value} to /`, () => { expect(sanitizeRedirect(value)).toBe("/"); });
  }
  for (const value of ["/create?mode=assisted#preview", "/library?sort=desc&page=2"]) {
    it(`keeps ${value}`, () => { expect(sanitizeRedirect(value)).toBe(value); });
  }
});
