"use client";

import { ArrowLeft, Map, QrCode } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useLive } from "@/components/live-provider";
import { SeatPanel } from "@/components/seat-panel";
import { LIBRARY } from "@/lib/studyspot";

export function SeatScreen() {
  const { seatId } = useParams<{ seatId: string }>();
  const id = decodeURIComponent(seatId).toUpperCase();
  const { seats, loading } = useLive();
  const seat = seats.find((s) => s.id === id);

  if (loading) return <div className="card h-96 animate-pulse" />;

  if (!seat) {
    return (
      <div className="card p-8 text-center">
        <QrCode className="mx-auto size-10 text-zinc-300" />
        <h1 className="mt-4 font-semibold">Koltuk bulunamadı</h1>
        <p className="mt-1 text-sm text-zinc-500">“{id}” kodlu bir koltuk yok ya da kullanıma kapalı.</p>
        <Link href="/" className="btn-secondary mt-5">
          Kat planına git
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between text-sm">
        <Link href="/" className="inline-flex items-center gap-1.5 text-zinc-500 hover:text-zinc-800">
          <ArrowLeft className="size-4" /> Tüm koltuklar
        </Link>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-xs text-zinc-500 ring-1 ring-zinc-200">
          <QrCode className="size-3.5" /> QR ile açıldı
        </span>
      </div>
      <div className="card p-5 sm:p-6">
        <p className="mb-4 text-xs font-medium tracking-wide text-indigo-600 uppercase">{LIBRARY.name}</p>
        <SeatPanel seat={seat} />
      </div>
      <Link href={`/?seat=${seat.id}`} className="btn-secondary">
        <Map className="size-4" /> Haritada gör
      </Link>
    </div>
  );
}
