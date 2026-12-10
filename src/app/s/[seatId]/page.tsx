import type { Metadata } from "next";
import { Suspense } from "react";
import { SeatScreen } from "./seat-screen";

export const metadata: Metadata = { title: "Koltuk rezervasyonu" };

/** Pilot seat codes printed on the QR labels; prerendered at build time. */
export function generateStaticParams() {
  return ["RL-21", "RL-22", "RL-23", "RL-24"].map((seatId) => ({ seatId }));
}

export default function SeatPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 py-6 sm:py-10">
      <Suspense fallback={<div className="card h-96 animate-pulse" />}>
        <SeatScreen />
      </Suspense>
    </main>
  );
}
