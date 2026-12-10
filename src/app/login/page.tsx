import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthForm } from "./auth-form";

export const metadata: Metadata = { title: "Giriş yap" };

export default function LoginPage() {
  return (
    <main className="flex flex-1 items-start justify-center px-4 py-10 sm:items-center sm:py-16">
      <Suspense fallback={<div className="card h-[420px] w-full max-w-sm animate-pulse" />}>
        <AuthForm />
      </Suspense>
    </main>
  );
}
