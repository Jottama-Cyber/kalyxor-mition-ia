import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowRight, LoaderCircle, LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { StudioShell, PageHeading } from "@/components/studio-shell";
import { useAuth } from "@/lib/auth";
import { signInSchema, signUpSchema } from "@/lib/auth-validation";
import { studioHead } from "@/lib/studio";
import { sanitizeRedirect } from "@/lib/route-guard";

export const Route = createFileRoute("/auth")({
  validateSearch: (search: Record<string, unknown>): { redirect?: string | undefined } => ({ redirect: search["redirect"] === undefined ? undefined : sanitizeRedirect(search["redirect"]) }),
  head: () => studioHead("Entrar ou criar conta", "Entre ou crie sua conta no estúdio KALYXOR MOTION IA."),
  component: AuthPage,
});

function AuthPage() {
  const { user, loading, signIn, signUp } = useAuth();
  const navigate = useNavigate();
  const search = Route.useSearch();
  const destination = sanitizeRedirect(search.redirect);
  const [mode, setMode] = useState("signin");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const submitting = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || loading) return;
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    const parsed = (mode === "signup" ? signUpSchema : signInSchema).safeParse(values);
    setError(""); setSuccess(""); setFields({});
    if (!parsed.success) {
      const errors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (typeof key === "string" && !errors[key]) errors[key] = issue.message;
      }
      setFields(errors);
      return;
    }
    submitting.current = true; setPending(true);
    try {
      if (mode === "signup") {
        const fullName = typeof values["fullName"] === "string" ? values["fullName"].trim() : "";
        const result = await signUp(parsed.data.email, parsed.data.password, fullName);
        if (!mounted.current) return;
        form.reset();
        if (result.needsConfirmation) setSuccess("Cadastro recebido. Verifique seu e-mail para confirmar sua conta antes de entrar.");
        else await navigate({ href: destination, replace: true });
      } else {
        await signIn(parsed.data.email, parsed.data.password);
        form.reset();
        if (mounted.current) await navigate({ href: destination, replace: true });
      }
    } catch (failure) {
      if (mounted.current) setError(failure instanceof Error ? failure.message : "Não foi possível concluir. Tente novamente.");
    } finally {
      submitting.current = false;
      if (mounted.current) setPending(false);
    }
  }

  const field = (name: string, label: string, type: string, autoComplete: string) => <div className="space-y-2">
    <Label htmlFor={`auth-${name}`}>{label}</Label>
    <Input id={`auth-${name}`} name={name} type={type} autoComplete={autoComplete} required disabled={pending || loading} aria-invalid={Boolean(fields[name])} aria-describedby={fields[name] ? `error-${name}` : undefined} />
    {fields[name] && <p id={`error-${name}`} className="text-sm text-destructive" role="alert">{fields[name]}</p>}
  </div>;

  return <StudioShell>
    <PageHeading eyebrow="BEM-VINDO À KALYXOR" title="O seu universo criativo espera." description="Uma ideia entra. Um vídeo pronto sai." />
    <div className="mx-auto mt-10 w-full max-w-md pb-10">
      {loading ? <div className="flex items-center justify-center gap-3 py-12 text-muted-foreground" role="status"><LoaderCircle className="animate-spin motion-reduce:animate-none" /> Recuperando acesso…</div>
        : user ? <div className="space-y-6"><LockKeyhole className="text-gold" /><h2 className="text-xl">Você já está conectado.</h2><p className="break-all text-muted-foreground">{user.email}</p><Button variant="gold" onClick={() => void navigate({ href: destination, replace: true })}>Ir para o estúdio<ArrowRight /></Button></div>
        : <Tabs value={mode} onValueChange={(value) => { if (pending) return; setMode(value); setError(""); setSuccess(""); setFields({}); }}>
          <TabsList className="grid w-full grid-cols-2"><TabsTrigger value="signin" disabled={pending}>Entrar</TabsTrigger><TabsTrigger value="signup" disabled={pending}>Criar conta</TabsTrigger></TabsList>
          {["signin", "signup"].map(tab => <TabsContent key={tab} value={tab} className="mt-7">
            <form onSubmit={submit} noValidate className="space-y-5">
              {tab === "signup" && field("fullName", "Nome completo", "text", "name")}
              {field("email", "E-mail", "email", "email")}
              {field("password", "Senha", "password", tab === "signup" ? "new-password" : "current-password")}
              {tab === "signup" && field("confirmPassword", "Confirmação de senha", "password", "new-password")}
              {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
              {success && <Alert><AlertDescription><span role="status">{success}</span></AlertDescription></Alert>}
              <Button type="submit" variant="gold" className="w-full" disabled={pending || Boolean(success)}>{pending ? <><LoaderCircle className="animate-spin motion-reduce:animate-none" />Aguarde…</> : <>{tab === "signup" ? "Criar conta" : "Entrar"}<ArrowRight /></>}</Button>
            </form>
          </TabsContent>)}
        </Tabs>}
    </div>
  </StudioShell>;
}
