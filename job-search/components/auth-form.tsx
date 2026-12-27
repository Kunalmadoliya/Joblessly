"use client";

import { useForm } from "@tanstack/react-form";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { z } from "zod";
import { signIn, signUp } from "@/lib/auth-client";
import { Button, FieldError, Label, inputCls } from "./ui";

const schemas = {
  "sign-in": z.object({
    name: z.string(),
    email: z.email("Enter a valid email address."),
    password: z.string().min(1, "Enter your password."),
  }),
  "sign-up": z.object({
    name: z.string().trim().min(2, "Enter your name as it should appear in emails."),
    email: z.email("Enter a valid email address."),
    password: z.string().min(10, "Use at least 10 characters."),
  }),
};

const never = () => () => undefined;
/** The query string, read after hydration so the form itself is in the page's HTML. */
const useQueryString = () => useSyncExternalStore(never, () => location.search, () => "");

export function AuthForm({ mode }: { mode: "sign-in" | "sign-up" }) {
  const router = useRouter();
  const params = new URLSearchParams(useQueryString());
  const [error, setError] = useState<string | null>(null);
  const plan = params.get("plan");
  const q = params.get("q");
  const next = params.get("next")?.startsWith("/app") ? params.get("next")! : plan ? `/app/billing?plan=${plan}` : q ? `/app?q=${encodeURIComponent(q)}` : "/app";

  const form = useForm({
    defaultValues: { name: "", email: "", password: "" },
    validators: { onSubmit: schemas[mode] },
    onSubmit: async ({ value }) => {
      setError(null);
      const res =
        mode === "sign-up"
          ? await signUp.email({ name: value.name, email: value.email, password: value.password })
          : await signIn.email({ email: value.email, password: value.password });
      if (res.error) {
        setError(res.error.message ?? "That didn't work. Check your details and try again.");
        return;
      }
      router.push(next);
      router.refresh();
    },
  });

  const google = async () => {
    setError(null);
    const res = await signIn.social({ provider: "google", callbackURL: next });
    if (res.error) setError("Google sign-in isn't set up on this server yet. Use email instead.");
  };

  return (
    <div>
      <h1 className="display text-[44px]">{mode === "sign-up" ? "Start free." : "Welcome back."}</h1>
      <p className="mt-3 text-[15px] text-muted">
        {q ? <>{mode === "sign-up" ? "Create your account" : "Sign in"} to find contacts at <span className="font-medium text-ink [overflow-wrap:anywhere]">{q.slice(0, 60)}</span>.</> : mode === "sign-up" ? "Create your account. Free credits to start." : "Sign in to see who to call today."}
      </p>

      <Button type="button" tone="outline" size="lg" className="mt-8 w-full" onClick={google}>
        Continue with Google
      </Button>
      <div className="my-6 flex items-center gap-3 text-[13px] text-muted"><span className="h-px flex-1 bg-line" />or use email<span className="h-px flex-1 bg-line" /></div>

      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void form.handleSubmit();
        }}
        className="space-y-4"
      >
        {mode === "sign-up" && (
          <form.Field name="name">
            {(f) => (
              <div>
                <Label htmlFor="name">Your name</Label>
                <input id="name" className={inputCls} autoComplete="name" value={f.state.value} onChange={(e) => f.handleChange(e.target.value)} onBlur={f.handleBlur} />
                <FieldError>{f.state.meta.errors[0]?.message}</FieldError>
              </div>
            )}
          </form.Field>
        )}
        <form.Field name="email">
          {(f) => (
            <div>
              <Label htmlFor="email">Email</Label>
              <input id="email" type="email" className={inputCls} autoComplete="email" value={f.state.value} onChange={(e) => f.handleChange(e.target.value)} onBlur={f.handleBlur} />
              <FieldError>{f.state.meta.errors[0]?.message}</FieldError>
            </div>
          )}
        </form.Field>
        <form.Field name="password">
          {(f) => (
            <div>
              <Label htmlFor="password">Password</Label>
              <input
                id="password"
                type="password"
                className={inputCls}
                autoComplete={mode === "sign-up" ? "new-password" : "current-password"}
                value={f.state.value}
                onChange={(e) => f.handleChange(e.target.value)}
                onBlur={f.handleBlur}
              />
              <FieldError>{f.state.meta.errors[0]?.message}</FieldError>
            </div>
          )}
        </form.Field>

        <FieldError>{error}</FieldError>

        <form.Subscribe selector={(s) => s.isSubmitting}>
          {(submitting) => (
            <Button type="submit" size="lg" className="w-full" disabled={submitting}>
              {submitting ? (mode === "sign-up" ? "Creating account…" : "Signing in…") : mode === "sign-up" ? "Create account" : "Sign in"}
            </Button>
          )}
        </form.Subscribe>
      </form>

      <p className="mt-5 text-center text-[14px] text-muted">
        {mode === "sign-up" ? "Already have an account? " : "New here? "}
        <Link className="font-semibold text-ink underline underline-offset-4" href={`/${mode === "sign-up" ? "sign-in" : "sign-up"}?${params.toString()}`}>
          {mode === "sign-up" ? "Sign in" : "Create an account"}
        </Link>
      </p>
    </div>
  );
}
