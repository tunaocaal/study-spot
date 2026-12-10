"use client";

import { clsx } from "clsx";
import { CalendarClock } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useLive } from "@/components/live-provider";
import type { Database } from "@/lib/database.types";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { formatClock, formatDateTime, formatDuration } from "@/lib/studyspot";

type Row = Database["public"]["Tables"]["reservations"]["Row"];

const REASONS: Record<string, [string, string]> = {
  active: ["Aktif", "bg-indigo-100 text-indigo-800"],
  checkout: ["Bırakıldı", "bg-zinc-100 text-zinc-700"],
  expired: ["Süresi doldu", "bg-zinc-100 text-zinc-700"],
  report_timeout: ["Bildirimle sonlandı", "bg-amber-100 text-amber-800"],
  reported_empty: ["2 bildirimle boşaltıldı", "bg-amber-100 text-amber-800"],
};

export function History() {
  const { me, user } = useLive();
  const [rows, setRows] = useState<Row[] | null>(null);
  const activeId = me?.reservation?.id;

  useEffect(() => {
    if (!user) return;
    getSupabaseBrowserClient()
      .from("reservations")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(30)
      .then(({ data }) => setRows(data ?? []));
  }, [user, activeId]);

  if (!rows) {
    return (
      <div className="mt-6 flex flex-col gap-2">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="card h-16 animate-pulse" />
        ))}
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div className="card mt-6 p-10 text-center">
        <CalendarClock className="mx-auto size-9 text-zinc-300" />
        <p className="mt-3 font-medium">Henüz rezervasyonun yok</p>
        <Link href="/" className="btn-primary mt-5">
          Boş koltuk bul
        </Link>
      </div>
    );
  }

  return (
    <ul className="card mt-6 divide-y divide-zinc-100">
      {rows.map((r) => {
        const key = r.ended_at ? (r.end_reason ?? "expired") : "active";
        const [label, cls] = REASONS[key] ?? REASONS.expired;
        const end = r.ended_at ?? r.ends_at;
        const minutes = Math.round((Date.parse(end) - Date.parse(r.starts_at)) / 60000);
        return (
          <li key={r.id}>
            <Link href={`/?seat=${r.seat_id}`} className="flex items-center gap-4 px-4 py-3.5 hover:bg-zinc-50">
              <span className="grid size-10 place-items-center rounded-xl bg-zinc-100 text-sm font-semibold tabular-nums">
                {r.seat_id.replace("RL-", "")}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{formatDateTime(r.starts_at)}</p>
                <p className="text-xs text-zinc-500">
                  {formatClock(r.starts_at)} – {formatClock(end)} · {formatDuration(Math.max(minutes, 1))}
                </p>
              </div>
              <span className={clsx("rounded-full px-2 py-0.5 text-xs font-medium", cls)}>{label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
