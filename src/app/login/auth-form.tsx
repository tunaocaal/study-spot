"use client";

import { clsx } from "clsx";
import { AlertTriangle, Loader2, MailCheck } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { safeNext } from "@/lib/redirect";
import { EMAIL_DOMAIN, isAllowedEmail } from "@/lib/studyspot";

type Mode = "signin" | "signup";

export function AuthForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const seatHint = next.match(/(?:\/s\/|seat=)(RL-\d{2})/)?.[1];
  const [mode, setMode] = useState<Mode>("signin");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checkEmail, setCheckEmail] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    const fullName = String(form.get("full_name") ?? "").trim();
    const supabase = getSupabaseBrowserClient();

    if (!isAllowedEmail(email)) {
      setError(`Use your AGÜ email address (username@${EMAIL_DOMAIN}).`);
      return;
    }

    setPending(true);
    setError(null);

    if (mode === "signin") {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        setPending(false);
        setError(error.code === "invalid_credentials" ? "Wrong email or password." : error.message);
        return;
      }
    } else {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { full_name: fullName },
          emailRedirectTo: `${window.location.origin}/auth/confirm?next=${encodeURIComponent(next)}`,
        },
      });
      if (error) {
        setPending(false);
        setError(
          error.code === "user_already_exists"
            ? "An account with this email already exists. Try signing in."
            : error.code === "weak_password"
              ? "Password must be at least 6 characters."
              : // The database rejects non-AGÜ addresses with a generic error.
                (error.message.includes("EMAIL_DOMAIN_NOT_ALLOWED") || error.message.includes("Database error"))
                ? `Use your AGÜ email address (username@${EMAIL_DOMAIN}).`
                : error.message,
        );
        return;
      }
      if (!data.session) {
        // Email confirmation is enabled (e.g. production).
        setPending(false);
        setCheckEmail(true);
        return;
      }
    }

    router.replace(next);
    router.refresh();
  }

  if (checkEmail) {
    return (
      <div className="card w-full max-w-sm p-8 text-center">
        <MailCheck className="mx-auto size-10 text-indigo-600" />
        <h1 className="mt-4 text-lg font-semibold">Check your email</h1>
        <p className="mt-2 text-sm text-zinc-500">Click the link we sent you to verify your account.</p>
      </div>
    );
  }

  return (
    <div className="card w-full max-w-sm p-6 sm:p-8">
      <h1 className="text-xl font-semibold tracking-tight">{mode === "signin" ? "Welcome back" : "Create an account"}</h1>
      <p className="mt-1 text-sm text-zinc-500">
        {seatHint
          ? `${mode === "signin" ? "Sign in" : "Sign up"} to reserve seat ${seatHint}.`
          : "Continue to reserve a seat in the library."}
      </p>

      <div className="mt-6 grid grid-cols-2 rounded-xl bg-zinc-100 p-1 text-sm font-medium">
        {(["signin", "signup"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => {
              setMode(m);
              setError(null);
            }}
            className={clsx(
              "rounded-lg py-1.5 transition",
              mode === m ? "bg-white text-zinc-900 shadow-sm" : "text-zinc-500 hover:text-zinc-700",
            )}
          >
            {m === "signin" ? "Sign in" : "Sign up"}
          </button>
        ))}
      </div>

      <form onSubmit={onSubmit} className="mt-5 flex flex-col gap-3.5">
        {mode === "signup" && (
          <Field label="Full name">
            <input name="full_name" required autoComplete="name" className="input" placeholder="Jane Doe" />
          </Field>
        )}
        <Field label="AGÜ email">
          <input
            name="email"
            type="email"
            required
            autoComplete="email"
            className="input"
            placeholder={`username@${EMAIL_DOMAIN}`}
          />
          <span className="text-xs text-zinc-500">Only @{EMAIL_DOMAIN} addresses can sign in.</span>
        </Field>
        <Field label="Password">
          <input
            name="password"
            type="password"
            required
            minLength={6}
            autoComplete={mode === "signin" ? "current-password" : "new-password"}
            className="input"
            placeholder="At least 6 characters"
          />
        </Field>

        {error && (
          <p role="alert" className="flex gap-2 rounded-xl bg-rose-50 px-3 py-2.5 text-sm text-rose-800">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            {error}
          </p>
        )}

        <button type="submit" disabled={pending} className="btn-primary mt-1 w-full">
          {pending && <Loader2 className="size-4 animate-spin" />}
          {mode === "signin" ? "Sign in" : "Create account"}
        </button>
      </form>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-medium text-zinc-700">{label}</span>
      {children}
    </label>
  );
}
