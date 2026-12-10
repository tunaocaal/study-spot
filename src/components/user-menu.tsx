"use client";

import { History, LogOut, QrCode } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useLive } from "@/components/live-provider";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export function UserMenu() {
  const { user, authReady } = useLive();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  if (!authReady) return <div className="h-8 w-20 animate-pulse rounded-lg bg-zinc-200/70" />;

  if (!user) {
    return (
      <Link href="/login" className="btn-secondary py-1.5!">
        Giriş yap
      </Link>
    );
  }

  const name = (user.user_metadata?.full_name as string | undefined) || user.email || "";
  const initial = name.trim().charAt(0).toLocaleUpperCase("tr-TR") || "?";

  async function signOut() {
    setOpen(false);
    await getSupabaseBrowserClient().auth.signOut();
    router.push("/");
    router.refresh();
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex items-center gap-2 rounded-full py-1 pr-1 pl-3 text-sm text-zinc-700 ring-1 ring-zinc-200 transition outline-none hover:bg-white focus-visible:ring-2 focus-visible:ring-indigo-500"
      >
        <span className="hidden max-w-40 truncate sm:inline">{name}</span>
        <span className="grid size-7 place-items-center rounded-full bg-indigo-100 text-xs font-semibold text-indigo-700">
          {initial}
        </span>
      </button>
      {open && (
        <div role="menu" className="card absolute right-0 mt-2 w-60 overflow-hidden p-1.5 shadow-lg">
          <div className="px-2.5 py-2">
            <p className="truncate text-sm font-medium">{name}</p>
            {user.email && name !== user.email && <p className="truncate text-xs text-zinc-500">{user.email}</p>}
          </div>
          <div className="my-1 h-px bg-zinc-100" />
          <MenuLink href="/me" onClick={() => setOpen(false)} icon={<History className="size-4" />}>
            Rezervasyonlarım
          </MenuLink>
          <MenuLink href="/qr" onClick={() => setOpen(false)} icon={<QrCode className="size-4" />}>
            QR etiketleri
          </MenuLink>
          <div className="my-1 h-px bg-zinc-100" />
          <button
            role="menuitem"
            type="button"
            onClick={signOut}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-rose-600 hover:bg-rose-50"
          >
            <LogOut className="size-4" /> Çıkış yap
          </button>
        </div>
      )}
    </div>
  );
}

function MenuLink({ href, onClick, icon, children }: { href: string; onClick: () => void; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <Link
      role="menuitem"
      href={href}
      onClick={onClick}
      className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-zinc-700 hover:bg-zinc-50"
    >
      {icon}
      {children}
    </Link>
  );
}
