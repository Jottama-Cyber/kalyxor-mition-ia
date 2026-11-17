import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Session } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider, useAuth } from "@/lib/auth";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(), onAuthStateChange: vi.fn(), signUp: vi.fn(),
  signInWithPassword: vi.fn(), signOut: vi.fn(), unsubscribe: vi.fn(),
  navigate: vi.fn(), invalidate: vi.fn(),
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: mocks } }));
const router = { navigate: mocks.navigate, invalidate: mocks.invalidate };
vi.mock("@tanstack/react-router", () => ({ useRouter: () => router }));
let auth: ReturnType<typeof useAuth>;
let listener: (event: string, session: Session | null) => void;
const session = { user: { id: "test-user" } } as Session;
function Probe() { auth = useAuth(); return <span>{auth.loading ? "loading" : auth.user?.id ?? "signed-out"}</span>; }
function mount(client = new QueryClient()) {
  return render(<QueryClientProvider client={client}><AuthProvider><Probe /></AuthProvider></QueryClientProvider>);
}
beforeEach(() => {
  vi.resetAllMocks();
  mocks.onAuthStateChange.mockImplementation((cb) => { listener = cb; return { data: { subscription: { unsubscribe: mocks.unsubscribe } } }; });
  mocks.getSession.mockResolvedValue({ data: { session: null }, error: null });
  mocks.signUp.mockResolvedValue({ data: { session: null }, error: null });
  mocks.signInWithPassword.mockResolvedValue({ error: null });
  mocks.signOut.mockImplementation(async () => { listener("SIGNED_OUT", null); return { error: null }; });
  mocks.navigate.mockResolvedValue(undefined);
});
afterEach(cleanup);
describe("Global auth lifecycle", () => {
  it("restores the existing session and unsubscribes on unmount", async () => {
    mocks.getSession.mockResolvedValue({ data: { session }, error: null });
    const view = mount();
    await screen.findByText("test-user");
    expect(mocks.getSession).toHaveBeenCalledTimes(1);
    expect(mocks.onAuthStateChange).toHaveBeenCalledTimes(1);
    view.unmount();
    expect(mocks.unsubscribe).toHaveBeenCalledTimes(1);
  });
  it("does not let a late initialization overwrite a new auth event", async () => {
    let resolve: (value: unknown) => void = () => {};
    mocks.getSession.mockReturnValue(new Promise(r => { resolve = r; }));
    mount();
    act(() => listener("SIGNED_IN", session));
    await act(async () => resolve({ data: { session: null }, error: null }));
    expect(screen.getByText("test-user")).toBeInTheDocument();
  });
  it("sends full_name and handles accepted signup without a session", async () => {
    mount(); await screen.findByText("signed-out");
    const result = await auth.signUp("test@example.com", "abcdefgh", "Full Name");
    expect(result.needsConfirmation).toBe(true);
    expect(mocks.signUp).toHaveBeenCalledWith({ email: "test@example.com", password: "abcdefgh", options: { data: { full_name: "Full Name" }, emailRedirectTo: `${window.location.origin}/auth` } });
    expect(auth.user).toBeNull();
  });
  it("uses email/password login and rejects duplicate operations", async () => {
    mount(); await screen.findByText("signed-out");
    let resolve: (value: unknown) => void = () => {};
    mocks.signInWithPassword.mockReturnValue(new Promise(r => { resolve = r; }));
    const first = auth.signIn("test@example.com", "abcdefgh");
    await expect(auth.signIn("test@example.com", "abcdefgh")).rejects.toThrow("Aguarde");
    resolve({ error: null }); await first;
    expect(mocks.signInWithPassword).toHaveBeenCalledTimes(1);
    expect(mocks.signInWithPassword).toHaveBeenCalledWith({ email: "test@example.com", password: "abcdefgh" });
  });
  it("clears session and private cache, retains public data and replaces history", async () => {
    const client = new QueryClient();
    client.setQueryData(["private", "profile"], { id: "test-user" });
    client.setQueryData(["public", "gallery"], [1]);
    mocks.getSession.mockResolvedValue({ data: { session }, error: null });
    mount(client); await screen.findByText("test-user");
    await act(async () => { await auth.signOut(); });
    await waitFor(() => expect(auth.session).toBeNull());
    expect(mocks.signOut).toHaveBeenCalledTimes(1);
    expect(client.getQueryData(["private", "profile"])).toBeUndefined();
    expect(client.getQueryData(["public", "gallery"])).toEqual([1]);
    expect(mocks.navigate).toHaveBeenCalledWith({ to: "/auth", replace: true });
  });
  it("returns a safe login error instead of exposing provider details", async () => {
    mount(); await screen.findByText("signed-out");
    mocks.signInWithPassword.mockResolvedValue({ error: { message: "internal details", code: "invalid_credentials" } });
    await expect(auth.signIn("test@example.com", "abcdefgh")).rejects.toThrow("Confira e-mail e senha");
  });
});