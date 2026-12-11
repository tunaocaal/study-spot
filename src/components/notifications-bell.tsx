"use client";

import { clsx } from "clsx";
import { Bell, Clock, Flag, Hand, Loader2, Megaphone, TimerOff } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useLive } from "@/components/live-provider";
import { COOLDOWN_MIN, REPORT_GRACE_MIN, formatClock, formatCountdown } from "@/lib/studyspot";

type Item = {
  id: string;
  tone: "urgent" | "warning" | "info";
  icon: ReactNode;
  title: string;
  body: ReactNode;
  time: string;
  action?: ReactNode;
};

const SEEN_KEY = "studyspot:seen-notifications";
const ENDING_SOON_MIN = 10;

// "Seen" ids live in localStorage so the badge only counts new things.
const seenListeners = new Set<() => void>();
function readSeen(): string {
  try {
    return localStorage.getItem(SEEN_KEY) ?? "[]";
  } catch {
    return "[]";
  }
}
function writeSeen(ids: string[]) {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify(ids.slice(-100)));
  } catch {
    // Private mode etc.: the badge just won't remember.
  }
  seenListeners.forEach((l) => l());
}
function subscribeSeen(listener: () => void) {
  seenListeners.add(listener);
  return () => seenListeners.delete(listener);
}

export function NotificationsBell() {
  const { user, me, releasedByReports, now, act } = useLive();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const seenRaw = useSyncExternalStore(subscribeSeen, readSeen, () => "[]");
  const seen = useMemo(() => new Set<string>(JSON.parse(seenRaw) as string[]), [seenRaw]);

  const reservation = me?.reservation ?? null;
  const reportOpen = Boolean(reservation?.report_deadline && Date.parse(reservation.report_deadline) > now);

  const items = useMemo<Item[]>(() => {
    if (!now) return [];
    const list: Item[] = [];

    if (reservation && reportOpen) {
      list.push({
        id: `report:${reservation.id}:${reservation.report_deadline}`,
        tone: "urgent",
        icon: <Flag className="size-4" />,
        title: `Your seat ${reservation.seat_id} was reported as empty`,
        body: (
          <>
            Confirm you’re there within{" "}
            <strong className="tabular-nums">{formatCountdown(reservation.report_deadline!, now)}</strong>, or the seat is
            released and you can’t book again for {COOLDOWN_MIN} minutes.
          </>
        ),
        time: reservation.report_deadline!,
        action: (
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setError(null);
              const { error } = await act("confirm_presence");
              setBusy(false);
              if (error) setError(error);
            }}
            className="btn-amber mt-2 w-full py-2"
          >
            {busy ? <Loader2 className="size-4 animate-spin" /> : <Hand className="size-4" />}
            I’m here
          </button>
        ),
      });
    }

    if (reservation) {
      for (const n of reservation.notices ?? []) {
        list.push({
          id: `notice:${reservation.id}:${n.created_at}:${n.kind}`,
          tone: "warning",
          icon: <Megaphone className="size-4" />,
          title: n.kind === "noise" ? "Someone nearby reported noise" : "Someone nearby reported a problem",
          body: n.kind === "noise" ? "Please keep it down so everyone can study." : `“${n.note}”`,
          time: n.created_at,
        });
      }

      const left = Date.parse(reservation.ends_at) - now;
      if (!reportOpen && left > 0 && left <= ENDING_SOON_MIN * 60_000) {
        list.push({
          id: `ending:${reservation.id}:${reservation.ends_at}`,
          tone: "info",
          icon: <Clock className="size-4" />,
          title: `Your seat ${reservation.seat_id} is ending soon`,
          body: (
            <>
              Your reservation ends at {formatClock(reservation.ends_at)}.{" "}
              <Link href={`/?seat=${reservation.seat_id}`} onClick={() => setOpen(false)} className="font-medium text-indigo-600 hover:underline">
                Extend it
              </Link>
            </>
          ),
          time: reservation.ends_at,
        });
      }
    }

    for (const r of releasedByReports) {
      const cooldownActive = me?.cooldown_reason === "report" && me.cooldown_until && Date.parse(me.cooldown_until) > now;
      list.push({
        id: `released:${r.id}`,
        tone: "warning",
        icon: <TimerOff className="size-4" />,
        title: `Your seat ${r.seat_id} was released`,
        body: (
          <>
            {r.end_reason === "reported_empty"
              ? "Two people reported it as empty."
              : `It was reported as empty and not confirmed within ${REPORT_GRACE_MIN} minutes.`}
            {cooldownActive && ` You can take a seat again at ${formatClock(me!.cooldown_until!)}.`}
          </>
        ),
        time: r.ended_at,
      });
    }

    return list.sort((a, b) => (a.tone === "urgent" ? -1 : b.tone === "urgent" ? 1 : Date.parse(b.time) - Date.parse(a.time)));
  }, [reservation, reportOpen, releasedByReports, me, now, busy, act]);

  const unseen = items.filter((i) => !seen.has(i.id)).length;
  const urgent = items.some((i) => i.tone === "urgent");

  // Opening the panel marks everything as seen.
  useEffect(() => {
    if (!open || items.length === 0) return;
    const ids = items.map((i) => i.id).filter((id) => !seen.has(id));
    if (ids.length) writeSeen([...seen, ...ids]);
  }, [open, items, seen]);

  // Close on outside click / Escape.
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

  // Make an open report visible from other tabs too.
  useEffect(() => {
    if (!urgent) return;
    const original = document.title;
    document.title = `(!) Confirm your seat · ${original.replace(/^\(!\) Confirm your seat · /, "")}`;
    return () => {
      document.title = original;
    };
  }, [urgent]);

  if (!user) return null;

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={unseen ? `Notifications, ${unseen} new` : "Notifications"}
        className={clsx(
          "relative grid size-9 place-items-center rounded-full ring-1 transition outline-none focus-visible:ring-2 focus-visible:ring-indigo-500",
          urgent ? "bg-amber-50 text-amber-700 ring-amber-300" : "text-zinc-600 ring-zinc-200 hover:bg-white",
        )}
      >
        <Bell className={clsx("size-4", urgent && "animate-wiggle")} />
        {(unseen > 0 || urgent) && (
          <span
            className={clsx(
              "absolute -top-1 -right-1 grid min-w-4.5 place-items-center rounded-full px-1 text-[10px] leading-4.5 font-semibold text-white ring-2 ring-zinc-50",
              urgent ? "bg-amber-500" : "bg-rose-500",
            )}
          >
            {unseen > 0 ? unseen : "!"}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className="card fixed inset-x-3 top-16 z-50 max-h-[75dvh] overflow-y-auto p-2 shadow-xl sm:absolute sm:inset-x-auto sm:top-auto sm:right-0 sm:mt-2 sm:w-96"
        >
          <p className="px-2.5 pt-1.5 pb-2 text-sm font-semibold">Notifications</p>
          {error && <p className="mx-2.5 mb-2 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</p>}
          {items.length === 0 ? (
            <div className="px-2.5 pt-4 pb-6 text-center">
              <Bell className="mx-auto size-6 text-zinc-300" />
              <p className="mt-2 text-sm text-zinc-500">No notifications</p>
              <p className="mt-0.5 text-xs text-zinc-400">You’ll see here if someone reports your seat.</p>
            </div>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {items.map((item) => (
                <li
                  key={item.id}
                  className={clsx(
                    "flex gap-3 rounded-xl p-3",
                    item.tone === "urgent" && "bg-amber-50 ring-1 ring-amber-200",
                    item.tone === "warning" && "bg-zinc-50",
                    item.tone === "info" && "bg-indigo-50/60",
                  )}
                >
                  <span
                    className={clsx(
                      "mt-0.5 grid size-7 shrink-0 place-items-center rounded-full",
                      item.tone === "urgent" && "bg-amber-500 text-white",
                      item.tone === "warning" && "bg-zinc-200 text-zinc-700",
                      item.tone === "info" && "bg-indigo-100 text-indigo-700",
                    )}
                  >
                    {item.icon}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-sm font-medium text-zinc-900">{item.title}</p>
                      {item.tone !== "urgent" && (
                        <span className="shrink-0 text-xs text-zinc-400 tabular-nums">{formatClock(item.time)}</span>
                      )}
                    </div>
                    <p className="mt-0.5 text-sm text-zinc-600">{item.body}</p>
                    {item.action}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
