"use client";

import { clsx } from "clsx";
import { AlertTriangle, Loader2, MailCheck } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { safeNext } from "@/lib/redirect";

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

    setPending(true);
    setError(null);

    if (mode === "signin") {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        setPending(false);
        setError(error.code === "invalid_credentials" ? "E-posta ya da şifre hatalı." : error.message);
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
            ? "Bu e-posta ile zaten bir hesap var. Giriş yapmayı dene."
            : error.code === "weak_password"
              ? "Şifre en az 6 karakter olmalı."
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
        <h1 className="mt-4 text-lg font-semibold">E-postanı kontrol et</h1>
        <p className="mt-2 text-sm text-zinc-500">Hesabını doğrulamak için gönderdiğimiz bağlantıya tıkla.</p>
      </div>
    );
  }

  return (
    <div className="card w-full max-w-sm p-6 sm:p-8">
      <h1 className="text-xl font-semibold tracking-tight">{mode === "signin" ? "Tekrar hoş geldin" : "Hesap oluştur"}</h1>
      <p className="mt-1 text-sm text-zinc-500">
        {seatHint
          ? `${seatHint} koltuğunu rezerve etmek için ${mode === "signin" ? "giriş yap" : "kaydol"}.`
          : "Kütüphanede koltuk rezerve etmek için devam et."}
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
            {m === "signin" ? "Giriş yap" : "Kaydol"}
          </button>
        ))}
      </div>

      <form onSubmit={onSubmit} className="mt-5 flex flex-col gap-3.5">
        {mode === "signup" && (
          <Field label="Ad soyad">
            <input name="full_name" required autoComplete="name" className="input" placeholder="Ayşe Yılmaz" />
          </Field>
        )}
        <Field label="E-posta">
          <input name="email" type="email" required autoComplete="email" className="input" placeholder="ad.soyad@agu.edu.tr" />
        </Field>
        <Field label="Şifre">
          <input
            name="password"
            type="password"
            required
            minLength={6}
            autoComplete={mode === "signin" ? "current-password" : "new-password"}
            className="input"
            placeholder="En az 6 karakter"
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
          {mode === "signin" ? "Giriş yap" : "Hesap oluştur"}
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
