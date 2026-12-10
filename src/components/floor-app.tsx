"use client";

import { clsx } from "clsx";
import { Accessibility, ArrowRight, MousePointerClick, QrCode, Timer, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { FloorPlan } from "@/components/floor-plan";
import { useLive } from "@/components/live-provider";
import { SeatPanel } from "@/components/seat-panel";
import { LIBRARY, formatCountdown } from "@/lib/studyspot";

export function FloorApp() {
  const { seats, allSeats, statusOf, me, now, loading, live } = useLive();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const selectedId = searchParams.get("seat");
  const [showRoute, setShowRoute] = useState(false);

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
            <p className="mt-1 text-sm text-zinc-500">Pilot bölge: Masa M-03, 21–24 numaralı koltuklar</p>
          </div>
          <LiveDot live={live} />
        </div>

        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <Stat label="Boş" value={counts.available} total={total} tone="emerald" loading={loading} />
          <Stat label="Dolu" value={counts.occupied} total={total} tone="zinc" loading={loading} />
          <Stat label="Bildirilen" value={counts.reported} total={total} tone="amber" loading={loading} />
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
                  <strong>{mine.seat_id}</strong> boş bildirildi — onaylamak için{" "}
                  <strong className="tabular-nums">{formatCountdown(mine.report_deadline, now)}</strong>
                </>
              ) : (
                <>
                  Koltuğun <strong>{mine.seat_id}</strong> · kalan{" "}
                  <strong className="tabular-nums">{formatCountdown(mine.ends_at, now)}</strong>
                </>
              )}
            </span>
            <ArrowRight className="size-4 transition group-hover:translate-x-0.5" />
          </button>
        )}

        <div className="card relative overflow-hidden p-3 sm:p-5">
          {loading && <div className="absolute inset-0 z-10 animate-pulse bg-white/60" />}
          <FloorPlan
            seats={allSeats}
            statusOf={statusOf}
            selectedId={selectedId}
            mySeatId={mine?.seat_id ?? null}
            showRoute={showRoute}
            onSelect={(id) => select(id === selectedId ? null : id)}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <ul className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-zinc-600">
            <Legend swatch="bg-emerald-50 ring-emerald-400">Boş</Legend>
            <Legend swatch="bg-zinc-200 ring-zinc-300">Dolu</Legend>
            <Legend swatch="bg-amber-50 ring-amber-400">Boş bildirildi</Legend>
            <Legend swatch="bg-indigo-600 ring-indigo-700">Senin koltuğun</Legend>
            <Legend swatch="bg-amber-200 ring-amber-400">Masa üstü priz</Legend>
            <Legend swatch="bg-zinc-50 ring-zinc-200">Pilot dışı</Legend>
          </ul>
          <button
            type="button"
            onClick={() => setShowRoute((v) => !v)}
            aria-pressed={showRoute}
            className={clsx(
              "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium ring-1 transition",
              showRoute ? "bg-sky-600 text-white ring-sky-600" : "bg-white text-sky-700 ring-sky-200 hover:bg-sky-50",
            )}
          >
            <Accessibility className="size-3.5" /> Engelsiz rota
          </button>
        </div>
      </section>

      {/* Desktop: sticky sidebar. Mobile: bottom sheet when a seat is selected. */}
      <aside className="lg:sticky lg:top-20 lg:self-start">
        {selected ? (
          <div className="fixed inset-x-0 bottom-0 z-40 max-h-[85dvh] overflow-y-auto rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-[0_-8px_30px_rgba(0,0,0,0.12)] ring-1 ring-zinc-200 lg:static lg:max-h-none lg:rounded-2xl lg:p-6 lg:shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
            <div className="mx-auto -mt-2 mb-3 h-1 w-10 rounded-full bg-zinc-200 lg:hidden" />
            <button
              type="button"
              onClick={() => select(null)}
              aria-label="Paneli kapat"
              className="absolute top-4 right-4 grid size-8 place-items-center rounded-full text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600"
            >
              <X className="size-4" />
            </button>
            <SeatPanel key={selected.id} seat={selected} onSelectSeat={select} />
          </div>
        ) : (
          <HowItWorks />
        )}
      </aside>
    </main>
  );
}

function HowItWorks() {
  const steps = [
    { icon: MousePointerClick, title: "Koltuğu seç", text: "Haritada yeşil koltuklar boş. Birine dokunup detayları gör." },
    { icon: QrCode, title: "Ya da QR'ı okut", text: "Masadaki etiketi telefonunla okut, doğrudan o koltuğa git." },
    { icon: Timer, title: "Süreni belirle", text: "30 dk – 3 saat arası rezerve et; gerekirse uzat ya da erken bırak." },
  ];
  return (
    <div className="card hidden p-6 lg:block">
      <h2 className="font-semibold">Nasıl çalışır?</h2>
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
        Dolu görünen bir masa aslında boşsa ya da gürültü varsa <strong className="text-zinc-700">sorun bildirebilirsin</strong>.
        Bir “boş” bildiriminde sahibinin onay için 30 dakikası olur; ikinci bir kişi daha “boş” derse koltuk hemen boşalır.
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
      {live ? "Canlı" : "Bağlanıyor…"}
    </span>
  );
}
