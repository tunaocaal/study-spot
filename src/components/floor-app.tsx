"use client";

import { clsx } from "clsx";
import { Accessibility, ArrowRight, Maximize2, Minimize2, MousePointerClick, QrCode, Timer, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FloorPlan } from "@/components/floor-plan";
import { useLive } from "@/components/live-provider";
import { SeatPanel } from "@/components/seat-panel";
import { LIBRARY, formatCountdown, type Seat } from "@/lib/studyspot";

export function FloorApp() {
  const { seats, allSeats, statusOf, me, now, loading, live } = useLive();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const selectedId = searchParams.get("seat");
  const [showRoute, setShowRoute] = useState(false);
  const mapRef = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(false);
  const nativeFull = useRef(false);

  const toggleFull = useCallback(async () => {
    if (full) {
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
      nativeFull.current = false;
      setFull(false);
      return;
    }
    setFull(true);
    // Real full screen where supported (not on iPhone Safari); otherwise the
    // fixed overlay above still covers the whole page.
    try {
      await mapRef.current?.requestFullscreen?.();
      nativeFull.current = Boolean(document.fullscreenElement);
    } catch {
      nativeFull.current = false;
    }
  }, [full]);

  useEffect(() => {
    if (!full) return;
    const onFsChange = () => {
      if (nativeFull.current && !document.fullscreenElement) {
        nativeFull.current = false;
        setFull(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !nativeFull.current) setFull(false);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("fullscreenchange", onFsChange);
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("fullscreenchange", onFsChange);
      document.removeEventListener("keydown", onKey);
    };
  }, [full]);

  const select = useCallback(
    (id: string | null) => {
      router.replace(id ? `${pathname}?seat=${id}` : pathname, { scroll: false });
    },
    [router, pathname],
  );

  const counts = useMemo(() => {
    const c = { available: 0, occupied: 0, reported: 0 };
    for (const s of seats) c[statusOf(s.id).state]++;
    return c;
  }, [seats, statusOf]);

  const selected = seats.find((s) => s.id === selectedId) ?? null;
  const mine = me?.reservation ?? null;
  const total = seats.length || 4;

  return (
    <main className="mx-auto grid w-full max-w-6xl flex-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:py-10">
      <section className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-indigo-600">{LIBRARY.campus}</p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">{LIBRARY.name}</h1>
            <p className="mt-1 text-sm text-zinc-500">Pilot area: Table M-03, seats 21–24</p>
          </div>
          <LiveDot live={live} />
        </div>

        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <Stat label="Free" value={counts.available} total={total} tone="emerald" loading={loading} />
          <Stat label="Occupied" value={counts.occupied} total={total} tone="zinc" loading={loading} />
          <Stat label="Reported" value={counts.reported} total={total} tone="amber" loading={loading} />
        </div>

        {mine && selectedId !== mine.seat_id && (
          <button
            type="button"
            onClick={() => select(mine.seat_id)}
            className={clsx(
              "group flex items-center gap-3 rounded-2xl px-4 py-3 text-left text-white shadow-sm transition",
              mine.report_deadline ? "bg-amber-500 hover:bg-amber-400" : "bg-indigo-600 hover:bg-indigo-500",
            )}
          >
            <Timer className="size-5 shrink-0" />
            <span className="flex-1 text-sm">
              {mine.report_deadline ? (
                <>
                  <strong>{mine.seat_id}</strong> was reported as empty — confirm within{" "}
                  <strong className="tabular-nums">{formatCountdown(mine.report_deadline, now)}</strong>
                </>
              ) : (
                <>
                  Your seat <strong>{mine.seat_id}</strong> · time left{" "}
                  <strong className="tabular-nums">{formatCountdown(mine.ends_at, now)}</strong>
                </>
              )}
            </span>
            <ArrowRight className="size-4 transition group-hover:translate-x-0.5" />
          </button>
        )}

        <div
          ref={mapRef}
          className={clsx(
            full
              ? "fixed inset-0 z-50 flex flex-col bg-zinc-50 p-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:p-6"
              : "card relative overflow-hidden p-3 sm:p-5",
          )}
        >
          {full && (
            <div className="mb-3 flex shrink-0 items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate font-semibold tracking-tight">{LIBRARY.name}</p>
                <p className="text-xs text-zinc-500">
                  {counts.available} free · {counts.occupied} occupied
                  {counts.reported > 0 && ` · ${counts.reported} reported`}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <RouteToggle on={showRoute} onToggle={() => setShowRoute((v) => !v)} />
                <span className="hidden sm:inline-flex">
                  <LiveDot live={live} />
                </span>
                <button
                  type="button"
                  onClick={toggleFull}
                  aria-label="Exit full screen"
                  title="Exit full screen (Esc)"
                  className="grid size-9 place-items-center rounded-xl bg-white text-zinc-600 ring-1 ring-zinc-200 transition hover:text-zinc-900"
                >
                  <Minimize2 className="size-4" />
                </button>
              </div>
            </div>
          )}

          <div className={clsx("relative", full && "min-h-0 flex-1")}>
            {loading && <div className="absolute inset-0 z-10 animate-pulse bg-white/60" />}
            <FloorPlan
              seats={allSeats}
              statusOf={statusOf}
              selectedId={selectedId}
              mySeatId={mine?.seat_id ?? null}
              showRoute={showRoute}
              onSelect={(id) => select(id === selectedId ? null : id)}
              fill={full}
            />
          </div>

          {!full && (
            <button
              type="button"
              onClick={toggleFull}
              aria-label="Show map full screen"
              title="Full screen"
              className="absolute top-3 right-3 z-20 grid size-9 place-items-center rounded-xl bg-white/90 text-zinc-600 ring-1 ring-zinc-200 backdrop-blur transition hover:bg-white hover:text-zinc-900 sm:top-4 sm:right-4"
            >
              <Maximize2 className="size-4" />
            </button>
          )}

          {full && selected && (
            <SeatSheet seat={selected} onClose={() => select(null)} onSelectSeat={select} overlay />
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <ul className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-zinc-600">
            <Legend swatch="bg-emerald-50 ring-emerald-400">Free</Legend>
            <Legend swatch="bg-zinc-200 ring-zinc-300">Occupied</Legend>
            <Legend swatch="bg-amber-50 ring-amber-400">Reported empty</Legend>
            <Legend swatch="bg-indigo-600 ring-indigo-700">Your seat</Legend>
            <Legend swatch="bg-amber-200 ring-amber-400">Table outlet</Legend>
            <Legend swatch="bg-zinc-50 ring-zinc-200">Not in pilot</Legend>
          </ul>
          <RouteToggle on={showRoute} onToggle={() => setShowRoute((v) => !v)} />
        </div>
      </section>

      {/* Desktop: sticky sidebar. Mobile: bottom sheet when a seat is selected. */}
      <aside className="lg:sticky lg:top-20 lg:self-start">
        {selected && !full ? (
          <SeatSheet seat={selected} onClose={() => select(null)} onSelectSeat={select} />
        ) : (
          <HowItWorks />
        )}
      </aside>
    </main>
  );
}

function SeatSheet({
  seat,
  onClose,
  onSelectSeat,
  overlay = false,
}: {
  seat: Seat;
  onClose: () => void;
  onSelectSeat: (id: string) => void;
  /** Floating over the full-screen map instead of in the sidebar. */
  overlay?: boolean;
}) {
  return (
    <div
      className={clsx(
        "z-40 overflow-y-auto bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] ring-1 ring-zinc-200",
        overlay
          ? "absolute inset-x-0 bottom-0 max-h-[70%] rounded-t-3xl shadow-[0_-8px_30px_rgba(0,0,0,0.15)] lg:inset-x-auto lg:top-20 lg:right-6 lg:bottom-auto lg:max-h-[calc(100%-6.5rem)] lg:w-[380px] lg:rounded-2xl lg:p-6 lg:shadow-xl"
          : "fixed inset-x-0 bottom-0 max-h-[85dvh] rounded-t-3xl shadow-[0_-8px_30px_rgba(0,0,0,0.12)] lg:static lg:max-h-none lg:rounded-2xl lg:p-6 lg:shadow-[0_1px_2px_rgba(0,0,0,0.04)]",
      )}
    >
      <div className="mx-auto -mt-2 mb-3 h-1 w-10 rounded-full bg-zinc-200 lg:hidden" />
      <button
        type="button"
        onClick={onClose}
        aria-label="Close panel"
        className="absolute top-4 right-4 grid size-8 place-items-center rounded-full text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600"
      >
        <X className="size-4" />
      </button>
      <SeatPanel key={seat.id} seat={seat} onSelectSeat={onSelectSeat} />
    </div>
  );
}

function RouteToggle({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={on}
      className={clsx(
        "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium ring-1 transition",
        on ? "bg-sky-600 text-white ring-sky-600" : "bg-white text-sky-700 ring-sky-200 hover:bg-sky-50",
      )}
    >
      <Accessibility className="size-3.5" /> Engelsiz rota
    </button>
  );
}

function HowItWorks() {
  const steps = [
    { icon: MousePointerClick, title: "Pick a seat", text: "Green seats on the map are free. Tap one to see details." },
    { icon: QrCode, title: "Or scan the QR", text: "Scan the label on the table with your phone to jump straight to that seat." },
    { icon: Timer, title: "Choose your time", text: "Reserve for 30 min to 3 hours; extend or leave early if you need to." },
  ];
  return (
    <div className="card hidden p-6 lg:block">
      <h2 className="font-semibold">How it works</h2>
      <ol className="mt-5 flex flex-col gap-5">
        {steps.map(({ icon: Icon, title, text }, i) => (
          <li key={title} className="flex gap-3.5">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-600">
              <Icon className="size-4.5" />
            </span>
            <div>
              <p className="text-sm font-medium">
                <span className="text-zinc-400">{i + 1}.</span> {title}
              </p>
              <p className="mt-0.5 text-sm text-zinc-500">{text}</p>
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-6 rounded-xl bg-zinc-50 p-4 text-xs leading-relaxed text-zinc-500">
        If an occupied seat is actually empty, or someone is being noisy, <strong className="text-zinc-700">you can report it</strong>.
        After a “looks empty” report the occupant has 30 minutes to confirm; if a second person reports it, the seat is released immediately.
      </div>
    </div>
  );
}

function Stat({ label, value, total, tone, loading }: { label: string; value: number; total: number; tone: "emerald" | "zinc" | "amber"; loading: boolean }) {
  return (
    <div className="card px-4 py-3">
      <p className="flex items-center gap-1.5 text-xs font-medium text-zinc-500">
        <span
          className={clsx(
            "size-2 rounded-full",
            tone === "emerald" && "bg-emerald-500",
            tone === "zinc" && "bg-zinc-400",
            tone === "amber" && "bg-amber-500",
          )}
        />
        {label}
      </p>
      <p className="mt-1 text-2xl font-semibold tabular-nums tracking-tight">
        {loading ? <span className="inline-block h-7 w-8 animate-pulse rounded bg-zinc-100 align-middle" /> : value}
        <span className="ml-1 text-sm font-normal text-zinc-400">/ {total}</span>
      </p>
    </div>
  );
}

function Legend({ swatch, children }: { swatch: string; children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-1.5">
      <span className={clsx("size-3 rounded ring-1", swatch)} />
      {children}
    </li>
  );
}

function LiveDot({ live }: { live: boolean }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-xs font-medium text-zinc-600 ring-1 ring-zinc-200">
      <span className="relative flex size-2">
        {live && <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-75" />}
        <span className={clsx("relative inline-flex size-2 rounded-full", live ? "bg-emerald-500" : "bg-zinc-300")} />
      </span>
      {live ? "Live" : "Connecting…"}
    </span>
  );
}
