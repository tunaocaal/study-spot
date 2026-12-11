import type { Metadata } from "next";
import { History } from "./history";

export const metadata: Metadata = { title: "My reservations" };

export default function MePage() {
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-6 sm:px-6 lg:py-10">
      <h1 className="text-2xl font-semibold tracking-tight">My reservations</h1>
      <p className="mt-1 text-sm text-zinc-500">Your last 30 reservations.</p>
      <History />
    </main>
  );
}
