"use client";

import { Printer } from "lucide-react";
import QRCode from "qrcode";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useLive } from "@/components/live-provider";
import { LIBRARY, seatSideLabel, type Seat } from "@/lib/studyspot";

const noopSubscribe = () => () => {};

export function QrSheet() {
  const { seats, loading } = useLive();
  const origin = useSyncExternalStore(
    noopSubscribe,
    () => window.location.origin,
    () => "",
  );
  const [baseInput, setBase] = useState<string | null>(null);
  const base = baseInput ?? (process.env.NEXT_PUBLIC_SITE_URL || origin);
  const [table, setTable] = useState("all");

  const tables = [...new Set(seats.map((s) => s.table_id))];
  const shown = seats.filter((s) => table === "all" || s.table_id === table);
  const cleanBase = base.replace(/\/+$/, "");

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6 lg:py-10 print:max-w-none print:p-0">
      <div className="flex flex-wrap items-end justify-between gap-4 print:hidden">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">QR etiketleri</h1>
          <p className="mt-1 text-sm text-zinc-500">Yazdırıp her koltuğun önüne yapıştır. Okutan kişi doğrudan o koltuğun sayfasına gider.</p>
        </div>
        <button type="button" onClick={() => window.print()} className="btn-primary">
          <Printer className="size-4" /> Yazdır
        </button>
      </div>

      <div className="card mt-6 grid gap-4 p-4 sm:grid-cols-[1fr_auto] print:hidden">
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-zinc-700">Adres (Base URL)</span>
          <input value={base} onChange={(e) => setBase(e.target.value)} className="input font-mono" spellCheck={false} />
          <span className="text-xs text-zinc-500">
            Telefonla yerel ağda denemek için bilgisayarının LAN IP’sini yaz, ör. <code>http://192.168.1.20:3000</code>
          </span>
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-zinc-700">Masa</span>
          <select value={table} onChange={(e) => setTable(e.target.value)} className="input">
            <option value="all">Tümü</option>
            {tables.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 print:mt-0 print:grid-cols-3 print:gap-3">
        {loading
          ? Array.from({ length: 8 }, (_, i) => <div key={i} className="card aspect-[3/4] animate-pulse" />)
          : shown.map((seat) => <Label key={seat.id} seat={seat} url={`${cleanBase}/s/${seat.id}`} />)}
      </div>
    </main>
  );
}

function Label({ seat, url }: { seat: Seat; url: string }) {
  const [svg, setSvg] = useState<string>("");

  useEffect(() => {
    let cancelled = false;
    QRCode.toString(url, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#18181b", light: "#ffffff" } }).then(
      (s) => !cancelled && setSvg(s),
    );
    return () => {
      cancelled = true;
    };
  }, [url]);

  return (
    <article className="card flex break-inside-avoid flex-col items-center p-4 text-center print:rounded-xl print:shadow-none">
      <p className="text-[10px] font-semibold tracking-[0.14em] text-indigo-600 uppercase">StudySpot</p>
      <p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums">{seat.number}</p>
      <p className="text-xs text-zinc-500">
        Masa {seat.table_id} · {seatSideLabel(seat)}
      </p>
      <div
        className="mt-3 aspect-square w-full max-w-40 [&>svg]:h-full [&>svg]:w-full"
        aria-label={`${seat.id} için QR kod`}
        role="img"
        dangerouslySetInnerHTML={{ __html: svg }}
      />
      <p className="mt-3 text-xs font-medium text-zinc-700">Okut, koltuğu rezerve et</p>
      <p className="mt-0.5 max-w-full truncate font-mono text-[10px] text-zinc-400">{url.replace(/^https?:\/\//, "")}</p>
      <p className="mt-2 text-[10px] text-zinc-400">{LIBRARY.name}</p>
    </article>
  );
}
