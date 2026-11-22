import type { SessionState } from "./auth-session";

/** Only an explicit "unauthenticated" state may send the visitor to sign in. */
export type RouteAccess = "allow" | "redirect" | "recover";

export function resolveRouteAccess(state: SessionState): RouteAccess {
  if (state.status === "authenticated" && state.session) return "allow";
  if (state.status === "unauthenticated") return "redirect";
  return "recover"; // loading that never settled, or a read error: never presume logout
}

/** Accepts only internal relative paths; everything else falls back to "/". */
export function sanitizeRedirect(value: unknown): string {
  if (typeof value !== "string") return "/";
  const target = value.trim();
  if (!target.startsWith("/") || target.startsWith("//") || target.startsWith("/\\")) return "/";
  if (/[\u0000-\u001f\u007f\\]/.test(target)) return "/";
  // Encoded control characters (%00-%1F, %7F) and encoded backslashes (%5C) are never legitimate here.
  if (/%(?:[01][0-9a-f]|7f|5c)/i.test(target)) return "/";
  // An encoded slash right after the leading "/" could become a protocol-relative URL once decoded.
  if (/^\/%2f/i.test(target)) return "/";
  try {
    const parsed = new URL(target, "https://kalyxor.invalid");
    if (parsed.origin !== "https://kalyxor.invalid") return "/";
    if (parsed.pathname === "/auth") return "/";
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return "/";
  }
}

export class AuthRecoveryError extends Error {
  constructor() {
    super("Não foi possível confirmar o seu acesso. Suas credenciais foram preservadas.");
    this.name = "AuthRecoveryError";
  }
}

export const SESSION_TIMEOUT_MS = 10_000;

/** Settles with a recovery-compatible state on timeout or rejection; never rejects, never reports logout. */
export function withTimeout(promise: Promise<SessionState>, ms: number = SESSION_TIMEOUT_MS): Promise<SessionState> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve({ status: "loading", session: null, error: null }), ms);
    promise.then(
      (state) => { clearTimeout(timer); resolve(state); },
      (reason: unknown) => {
        clearTimeout(timer);
        resolve({ status: "error", session: null, error: reason instanceof Error ? reason : new Error("Falha ao ler a sessão.") });
      },
    );
  });
}
