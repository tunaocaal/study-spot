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

export type ReleasedReservation = {
  id: string;
  seat_id: string;
  ended_at: string;
  end_reason: "report_timeout" | "reported_empty";
};

export type CooldownReason = "report" | "recent";

export type MyState = {
  reservation: MyReservation | null;
  cooldown_until: string | null;
  /** report: seat was released by reports (60 min). recent: took a seat < 15 min ago. */
  cooldown_reason: CooldownReason | null;
};

export const LIBRARY = {
  name: "Rectorate Library",
  campus: "AGÜ Sümer Campus",
};

/** Reservation lengths offered in the UI (the database allows 30..180 in 15 min steps). */
/** Pilot feedback survey, offered after a user releases their seat. */
export const SURVEY_URL = "https://forms.gle/Q1n99y6CxXuYbqmv7";

/** Only AGÜ accounts may sign in: exactly username@agu.edu.tr. Mirrors public.is_allowed_email(). */
export const EMAIL_DOMAIN = "agu.edu.tr";
export function isAllowedEmail(email: string) {
  return /^[^@\s]+@agu\.edu\.tr$/i.test(email.trim());
}

export const DURATIONS = [30, 45, 60, 90, 120, 150, 180] as const;
export const EXTENSIONS = [15, 30, 60] as const;
export const REPORT_GRACE_MIN = 30;
export const COOLDOWN_MIN = 60;
/** Minimum time between taking two seats (anti-spam). */
export const RESERVE_GAP_MIN = 15;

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
  const side = seat.side === "east" ? "East side" : "West side";
  const end = seat.row_index === 0 ? "window end" : seat.row_index === 3 ? "entrance end" : "middle";
  return `${side}, ${end}`;
}

// ---------------------------------------------------------------------------
// Formatting
// ---------------------------------------------------------------------------

export function minutesLeft(iso: string, now: number) {
  return Math.max(0, Math.ceil((Date.parse(iso) - now) / 60000));
}

export function formatDuration(min: number) {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${m} min` : `${h} ${h === 1 ? "hour" : "hours"}`;
}

export function formatCountdown(iso: string, now: number) {
  const total = Math.max(0, Math.floor((Date.parse(iso) - now) / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => n.toString().padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

const clock = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Istanbul",
});
export function formatClock(iso: string | Date) {
  return clock.format(typeof iso === "string" ? new Date(iso) : iso);
}

const dateTime = new Intl.DateTimeFormat("en-GB", {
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

type RpcError = { message: string; details?: string | null; hint?: string | null } | null | undefined;

export function describeError(error: RpcError): string {
  if (!error) return "Something went wrong.";
  switch (error.message) {
    case "EMAIL_DOMAIN_NOT_ALLOWED":
      return `Only @${EMAIL_DOMAIN} accounts can use StudySpot.`;
    case "NOT_AUTHENTICATED":
      return "Please sign in to do this.";
    case "INVALID_DURATION":
      return "That duration isn’t allowed.";
    case "SEAT_NOT_FOUND":
      return "This seat doesn’t exist or isn’t part of the pilot.";
    case "SEAT_TAKEN":
      return "Someone just took this seat.";
    case "ALREADY_HAS_RESERVATION":
      return "You already have an active reservation. Release it before taking another seat.";
    case "COOLDOWN":
      return cooldownText(error.hint === "report" ? "report" : "recent", error.details ?? null);
    case "NO_ACTIVE_RESERVATION":
      return "You don’t have an active reservation.";
    case "CONFIRM_FIRST":
      return "Confirm that you’re at your seat first.";
    case "EXTEND_LIMIT":
      return "A seat can be held for at most 3 hours from now.";
    case "SEAT_ALREADY_FREE":
      return "This seat is already free.";
    case "OWN_SEAT":
      return "This is your seat. If you’re leaving, use “Release seat”.";
    case "ALREADY_REPORTED_BY_YOU":
      return "You’ve already reported this. Thanks!";
    case "INVALID_KIND":
      return "Unknown report type.";
    case "NOTE_REQUIRED":
      return "Please describe the problem briefly.";
    case "NOTE_TOO_LONG":
      return "The note can be at most 200 characters.";
    case "ENDS_SOON":
      return "This reservation ends within 30 minutes anyway, no need to report it.";
    case "NO_OPEN_REPORT":
      return "There’s no open report on your seat.";
    default:
      return "That didn’t work. Check your connection and try again.";
  }
}

/** Why the user can't book right now, in one sentence. */
export function cooldownText(reason: CooldownReason, until: string | null) {
  const when = until ? ` You can take a seat again at ${formatClock(until)}.` : "";
  return reason === "report"
    ? `Your last reservation was ended by “looks empty” reports.${when}`
    : `To prevent spam, you can’t take a new seat within ${RESERVE_GAP_MIN} minutes of taking one.${when}`;
}
