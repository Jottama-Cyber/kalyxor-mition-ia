import { describe, expect, it } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { signInSchema, signUpSchema, isPrivateQuery } from "@/lib/auth-validation";

const valid = { fullName: "Teste", email: "teste@example.com", password: "abcdefgh", confirmPassword: "abcdefgh" };
describe("Authentication rules", () => {
  it("requires a name for signup", () => { expect(signUpSchema.safeParse({ ...valid, fullName: " " }).success).toBe(false); });
  it("requires a valid email", () => { expect(signInSchema.safeParse({ email: "invalid", password: "abcdefgh" }).success).toBe(false); });
  it("requires at least 8 password characters for signup", () => {
    expect(signUpSchema.safeParse({ ...valid, password: "abcdefg", confirmPassword: "abcdefg" }).success).toBe(false);
    expect(signUpSchema.safeParse(valid).success).toBe(true);
  });
  it("requires matching passwords", () => { expect(signUpSchema.safeParse({ ...valid, confirmPassword: "different" }).success).toBe(false); });
  it("requires a password for login", () => { expect(signInSchema.safeParse({ email: valid.email, password: "" }).success).toBe(false); });
  it("removes private data while preserving public query cache", async () => {
    const client = new QueryClient();
    client.setQueryData(["private", "profile"], { id: "user" });
    client.setQueryDefaults(["balance"], { meta: { private: true } });
    client.setQueryData(["balance"], 10);
    client.setQueryData(["public", "inspiration"], ["cinema"]);
    await client.cancelQueries({ predicate: isPrivateQuery });
    client.removeQueries({ predicate: isPrivateQuery });
    expect(client.getQueryData(["private", "profile"])).toBeUndefined();
    expect(client.getQueryData(["balance"])).toBeUndefined();
    expect(client.getQueryData(["public", "inspiration"])).toEqual(["cinema"]);
  });
});