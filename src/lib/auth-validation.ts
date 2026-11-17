import { z } from "zod";

export const signInSchema = z.object({
  email: z.string().trim().email("Informe um e-mail válido."),
  password: z.string().min(1, "Informe sua senha."),
});

export const signUpSchema = signInSchema.extend({
  fullName: z.string().trim().min(1, "Informe seu nome completo."),
  password: z.string().min(8, "A senha deve ter pelo menos 8 caracteres."),
  confirmPassword: z.string().min(1, "Confirme sua senha."),
}).refine((value) => value.password === value.confirmPassword, {
  message: "As senhas devem ser iguais.",
  path: ["confirmPassword"],
});

export function isPrivateQuery(query: { meta?: Record<string, unknown> | undefined; queryKey: readonly unknown[] }) {
  return query.meta?.["private"] === true || query.queryKey[0] === "private";
}