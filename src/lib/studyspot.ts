import type { Database } from "@/lib/database.types";

export type Seat = Database["public"]["Tables"]["seats"]["Row"];
export type SeatStatusRow = Database["public"]["Tables"]["seat_status"]["Row"];
export type SeatState = "available" | "occupied" | "reported";

export type MyReservation = {
  id: string;
  seat_id: string;
  starts_at: string;
  ends_at: string;
  report_deadline: string | null;
  notices: SeatNotice[];
};

export type ReportKind = "empty" | "noise" | "other";
export type SeatNotice = { kind: Exclude<ReportKind, "empty">; note: string | null; created_at: string };

export type MyState = {
  reservation: MyReservation | null;
  cooldown_until: string | null;
};

export const LIBRARY = {
  name: "Rektörlük Kütüphanesi",
  campus: "AGÜ Sümer Kampüsü",
};

/** Reservation lengths offered in the UI (the database allows 30..180 in 15 min steps). */
export const DURATIONS = [30, 45, 60, 90, 120, 150, 180] as const;
export const EXTENSIONS = [15, 30, 60] as const;
export const REPORT_GRACE_MIN = 30;
export const COOLDOWN_MIN = 60;

/**
 * Status as the user should see it right now. The database sweep runs every
 * minute, so between sweeps we hide holds whose time has already passed.
 */
export function effectiveState(row: SeatStatusRow | undefined, now: number): SeatState {
  if (!row || row.status === "available") return "available";
  if (row.occupied_until && Date.parse(row.occupied_until) <= now) return "available";
  if (row.status === "reported" && row.report_deadline && Date.parse(row.report_deadline) <= now) {
    return "available";
  }
  return row.status as SeatState;
}

// ---------------------------------------------------------------------------
// Floor plan geometry (metres, same frame as the GLB300 3D model).
// x grows east, z grows south. Row 0 is the window (north) end.
// ---------------------------------------------------------------------------

export const ROOM = { minX: -6.8, maxX: 6.8, minZ: -4.7, maxZ: 4.9 };
export const TABLES = [
  { id: "M-01", x: -4.0, strips: ["P-02", "P-01"] },
  { id: "M-02", x: -0.4, strips: ["P-04", "P-03"] },
  { id: "M-03", x: 3.2, strips: ["P-06", "P-05"] },
] as const;
export const TABLE_HALF_WIDTH = 0.5;
export const TABLE_Z = { start: -3.15, end: 2.4 };
export const ROW_Z = [-2.4, -1.05, 0.3, 1.65];
export const STRIP_Z = [-1.72, 0.98];
export const SEAT_OFFSET = 1.1;
export const SEAT_SIZE = 0.82;
export const ENTRANCE = { x: ROOM.minX, z: 4.1 };
export const ELEVATOR = { x: -4.9, z: 3.35 };
/** Step-free route from the entrance to the accessible seat (RL-24). */
export const ACCESSIBLE_ROUTE: [number, number][] = [
  [ROOM.minX + 0.2, 4.1],
  [5.75, 4.1],
  [5.75, 1.65],
  [3.2 + SEAT_OFFSET + SEAT_SIZE / 2, 1.65],
];

export function seatPosition(seat: Pick<Seat, "table_id" | "side" | "row_index">) {
  const table = TABLES.find((t) => t.id === seat.table_id) ?? TABLES[0];
  return {
    x: table.x + (seat.side === "east" ? SEAT_OFFSET : -SEAT_OFFSET),
    z: ROW_Z[seat.row_index] ?? 0,
  };
}

export function seatSideLabel(seat: Pick<Seat, "side" | "row_index">) {
  const side = seat.side === "east" ? "Doğu tarafı" : "Batı tarafı";
  const end = seat.row_index === 0 ? "pencere ucu" : seat.row_index === 3 ? "giriş ucu" : "orta";
  return `${side}, ${end}`;
}

// ---------------------------------------------------------------------------
// Formatting
// ---------------------------------------------------------------------------

export function minutesLeft(iso: string, now: number) {
  return Math.max(0, Math.ceil((Date.parse(iso) - now) / 60000));
}

export function formatDuration(min: number) {
  if (min < 60) return `${min} dk`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} sa ${m} dk` : `${h} saat`;
}

export function formatCountdown(iso: string, now: number) {
  const total = Math.max(0, Math.floor((Date.parse(iso) - now) / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => n.toString().padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

const clock = new Intl.DateTimeFormat("tr-TR", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Istanbul",
});
export function formatClock(iso: string | Date) {
  return clock.format(typeof iso === "string" ? new Date(iso) : iso);
}

const dateTime = new Intl.DateTimeFormat("tr-TR", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Istanbul",
});
export function formatDateTime(iso: string) {
  return dateTime.format(new Date(iso));
}

// ---------------------------------------------------------------------------
// Errors raised by the database functions
// ---------------------------------------------------------------------------

type RpcError = { message: string; details?: string | null } | null | undefined;

export function describeError(error: RpcError): string {
  if (!error) return "Bilinmeyen bir hata oluştu.";
  switch (error.message) {
    case "NOT_AUTHENTICATED":
      return "Bu işlem için giriş yapmalısın.";
    case "INVALID_DURATION":
      return "Geçersiz süre seçildi.";
    case "SEAT_NOT_FOUND":
      return "Bu koltuk bulunamadı ya da kullanıma kapalı.";
    case "SEAT_TAKEN":
      return "Bu koltuk az önce başkası tarafından alındı.";
    case "ALREADY_HAS_RESERVATION":
      return "Zaten aktif bir rezervasyonun var. Yeni koltuk almadan önce onu bırakmalısın.";
    case "COOLDOWN":
      return error.details
        ? `Son rezervasyonun “boş” bildirimiyle sonlandı. Bekleme süren saat ${formatClock(error.details)} itibarıyla bitiyor.`
        : "Şu an bekleme süresindesin, kısa bir süre sonra tekrar dene.";
    case "NO_ACTIVE_RESERVATION":
      return "Aktif bir rezervasyonun yok.";
    case "CONFIRM_FIRST":
      return "Önce masada olduğunu onaylamalısın.";
    case "EXTEND_LIMIT":
      return "Koltuk şu andan itibaren en fazla 3 saat tutulabilir.";
    case "SEAT_ALREADY_FREE":
      return "Bu koltuk zaten boş görünüyor.";
    case "OWN_SEAT":
      return "Bu senin koltuğun. Ayrılıyorsan “Koltuğu bırak”ı kullan.";
    case "ALREADY_REPORTED_BY_YOU":
      return "Bu rezervasyonu bu konuda zaten bildirdin. Teşekkürler!";
    case "INVALID_KIND":
      return "Geçersiz bildirim türü.";
    case "NOTE_REQUIRED":
      return "Lütfen sorunu kısaca yaz.";
    case "NOTE_TOO_LONG":
      return "Not en fazla 200 karakter olabilir.";
    case "ENDS_SOON":
      return "Bu rezervasyon 30 dakika içinde zaten sona eriyor, bildirime gerek yok.";
    case "NO_OPEN_REPORT":
      return "Koltuğun için açık bir bildirim yok.";
    default:
      return "İşlem tamamlanamadı. Bağlantını kontrol edip tekrar dene.";
  }
}
