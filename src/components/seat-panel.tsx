"use client";

import { clsx } from "clsx";
import {
  Accessibility,
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Clock,
  ExternalLink,
  Flag,
  Hand,
  Loader2,
  LogIn,
  Megaphone,
  MessageSquareWarning,
  Plug,
  Plus,
  Timer,
  Volume2,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { useLive } from "@/components/live-provider";
import {
  DURATIONS,
  EXTENSIONS,
  COOLDOWN_MIN,
  REPORT_GRACE_MIN,
  RESERVE_GAP_MIN,
  SURVEY_URL,
  cooldownText,
  formatClock,
  formatCountdown,
  formatDuration,
  minutesLeft,
  seatSideLabel,
  type ReportKind,
  type Seat,
  type SeatNotice,
} from "@/lib/studyspot";

type Notice = { kind: "error" | "success"; text: string } | null;

/** Render with `key={seat.id}` so transient UI resets when the seat changes. */
export function SeatPanel({ seat, onSelectSeat }: { seat: Seat; onSelectSeat?: (id: string) => void }) {
  const { statusOf, user, authReady, me, now, act } = useLive();
  const pathname = usePathname();
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [showSurvey, setShowSurvey] = useState(false);
  const [duration, setDuration] = useState<number>(60);

  const { state, row } = statusOf(seat.id);
  const mine = me?.reservation?.seat_id === seat.id ? me.reservation : null;
  const otherReservation = me?.reservation && !mine ? me.reservation : null;
  const cooldown = me?.cooldown_until && Date.parse(me.cooldown_until) > now ? me.cooldown_until : null;

  async function run(
    key: string,
    fn: string,
    args: Record<string, unknown> | undefined,
    success: string | ((data: unknown) => string),
  ) {
    setBusy(key);
    setNotice(null);
    const { error, data } = await act(fn, args);
    setBusy(null);
    setNotice(error ? { kind: "error", text: error } : { kind: "success", text: typeof success === "string" ? success : success(data) });
    return !error;
  }

  const report = (kind: ReportKind, note: string) =>
    run("report", "report_seat", { p_seat_id: seat.id, p_kind: kind, p_note: note || null }, (result) =>
      result === "released"
        ? "Second “looks empty” report received; the seat has been released. You can reserve it now."
        : result === "opened"
          ? `Thanks. The occupant has ${REPORT_GRACE_MIN} minutes to confirm “I’m here”.`
          : "Your report was passed on to the occupant. Thanks!",
    );

  const loginHref = `/login?next=${encodeURIComponent(pathname === "/" ? `/?seat=${seat.id}` : pathname)}`;

  return (
    <div className="flex flex-col gap-5">
      {/* Header */}
      <div className="flex items-start gap-4">
        <div
          className={clsx(
            "grid size-16 shrink-0 place-items-center rounded-2xl text-2xl font-semibold tabular-nums",
            mine
              ? "bg-indigo-600 text-white"
              : state === "available"
                ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                : state === "reported"
                  ? "bg-amber-50 text-amber-700 ring-1 ring-amber-200"
                  : "bg-zinc-100 text-zinc-500 ring-1 ring-zinc-200",
          )}
        >
          {seat.number}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold text-zinc-900">Seat {seat.number}</h2>
            <StatusBadge state={mine ? "mine" : state} />
          </div>
          <p className="mt-0.5 text-sm text-zinc-500">
            Table {seat.table_id} · {seatSideLabel(seat)}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {seat.has_outlet && (
              <Chip icon={<Plug className="size-3.5" />}>Outlet {seat.power_strip}</Chip>
            )}
            {seat.is_accessible && (
              <Chip icon={<Accessibility className="size-3.5" />} tone="sky">
                Wheelchair accessible
              </Chip>
            )}
            <Chip tone="mono">{seat.id}</Chip>
          </div>
        </div>
      </div>

      {showSurvey && <SurveyCard onDismiss={() => setShowSurvey(false)} />}

      {notice && (
        <div
          role={notice.kind === "error" ? "alert" : "status"}
          className={clsx(
            "flex gap-2 rounded-xl px-3.5 py-3 text-sm",
            notice.kind === "error" ? "bg-rose-50 text-rose-800" : "bg-emerald-50 text-emerald-800",
          )}
        >
          {notice.kind === "error" ? (
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          ) : (
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* Body */}
      {mine ? (
        <MineBody
          reservation={mine}
          now={now}
          busy={busy}
          onConfirm={() => run("confirm", "confirm_presence", undefined, "Thanks! Your seat stays yours.")}
          onExtend={(m) => run(`extend-${m}`, "extend_reservation", { p_minutes: m }, `Extended by ${m} min.`)}
          onRelease={async () => {
            if (await run("release", "end_reservation", undefined, "Seat released.")) {
              // The survey card already says the seat was released.
              setNotice(null);
              setShowSurvey(true);
            }
          }}
        />
      ) : state === "available" ? (
        !authReady ? (
          <div className="h-24 animate-pulse rounded-xl bg-zinc-100" />
        ) : !user ? (
          <div className="rounded-xl bg-zinc-50 p-4 ring-1 ring-zinc-200">
            <p className="text-sm text-zinc-600">This seat is free. Sign in to reserve it.</p>
            <Link href={loginHref} className="btn-primary mt-3 w-full">
              <LogIn className="size-4" /> Sign in to reserve
            </Link>
          </div>
        ) : otherReservation ? (
          <div className="rounded-xl bg-zinc-50 p-4 text-sm text-zinc-600 ring-1 ring-zinc-200">
            You already have seat <strong className="text-zinc-900">{otherReservation.seat_id}</strong>. You can
            only hold one seat at a time.
            {onSelectSeat && (
              <button type="button" onClick={() => onSelectSeat(otherReservation.seat_id)} className="btn-secondary mt-3 w-full">
                Go to my seat
              </button>
            )}
          </div>
        ) : cooldown ? (
          <div className="flex gap-3 rounded-xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-200">
            <Timer className="mt-0.5 size-4 shrink-0" />
            <div>
              <p>{cooldownText(me?.cooldown_reason ?? "recent", null)}</p>
              <p className="mt-1">
                You can take a seat again in <strong className="tabular-nums">{formatCountdown(cooldown, now)}</strong>
                <span className="text-amber-800/80"> · at {formatClock(cooldown)}</span>
              </p>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <fieldset>
              <legend className="mb-2 text-sm font-medium text-zinc-700">How long will you stay?</legend>
              <div className="grid grid-cols-4 gap-1.5">
                {DURATIONS.map((m) => (
                  <label
                    key={m}
                    className={clsx(
                      "cursor-pointer rounded-lg px-2 py-2 text-center text-sm font-medium ring-1 transition has-focus-visible:ring-2 has-focus-visible:ring-indigo-500",
                      duration === m
                        ? "bg-indigo-600 text-white ring-indigo-600"
                        : "bg-white text-zinc-700 ring-zinc-200 hover:bg-zinc-50",
                    )}
                  >
                    <input
                      type="radio"
                      name="duration"
                      value={m}
                      checked={duration === m}
                      onChange={() => setDuration(m)}
                      className="sr-only"
                    />
                    {formatDuration(m)}
                  </label>
                ))}
              </div>
            </fieldset>
            <p className="flex items-center gap-1.5 text-sm text-zinc-500">
              <Clock className="size-4" />
              Until <strong className="font-medium text-zinc-800">{formatClock(new Date(now + duration * 60000))}</strong>
            </p>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => run("reserve", "reserve_seat", { p_seat_id: seat.id, p_minutes: duration }, "The seat is yours! Happy studying.")}
              className="btn-primary w-full"
            >
              {busy === "reserve" ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />}
              Reserve for {formatDuration(duration)}
            </button>
          </div>
        )
      ) : (
        <div className="flex flex-col gap-3">
          {state === "reported" ? (
            <div className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-200">
              <p className="font-medium">This seat was reported as empty.</p>
              <p className="mt-1 text-amber-800">
                The occupant has{" "}
                <strong className="tabular-nums">{row?.report_deadline ? formatCountdown(row.report_deadline, now) : "—"}</strong>{" "}
                left to confirm “I’m here”. If it looks empty to you too, report it; a second report releases the seat immediately.
              </p>
            </div>
          ) : (
            <OccupiedSummary endsAt={row?.occupied_until ?? null} now={now} />
          )}
          <ReportBox
            reported={state === "reported"}
            endsSoon={state === "occupied" && Boolean(row?.occupied_until) && minutesLeft(row!.occupied_until!, now) <= REPORT_GRACE_MIN}
            signedIn={Boolean(user)}
            loginHref={loginHref}
            busy={busy === "report"}
            onSubmit={report}
          />
        </div>
      )}
    </div>
  );
}

function MineBody({
  reservation,
  now,
  busy,
  onConfirm,
  onExtend,
  onRelease,
}: {
  reservation: { starts_at: string; ends_at: string; report_deadline: string | null; notices?: SeatNotice[] };
  now: number;
  busy: string | null;
  onConfirm: () => void;
  onExtend: (m: number) => void;
  onRelease: () => void;
}) {
  const total = Date.parse(reservation.ends_at) - Date.parse(reservation.starts_at);
  const left = Math.max(0, Date.parse(reservation.ends_at) - now);
  const pct = total > 0 ? Math.min(100, (left / total) * 100) : 0;
  const maxEnd = now + 180 * 60000;
  const reported = reservation.report_deadline && Date.parse(reservation.report_deadline) > now;
  const gapUntil = Date.parse(reservation.starts_at) + RESERVE_GAP_MIN * 60000;

  return (
    <div className="flex flex-col gap-4">
      {reported && (
        <div role="alert" className="rounded-xl bg-amber-50 p-4 ring-1 ring-amber-300">
          <div className="flex gap-3">
            <Flag className="mt-0.5 size-5 shrink-0 text-amber-600" />
            <div className="text-sm text-amber-900">
              <p className="font-semibold">Someone reported your seat as empty</p>
              <p className="mt-1">
                If you’re at your seat, confirm within{" "}
                <strong className="tabular-nums">{formatCountdown(reservation.report_deadline!, now)}</strong>. Otherwise the seat is
                released and you can’t reserve again for {COOLDOWN_MIN} min.
              </p>
            </div>
          </div>
          <button type="button" onClick={onConfirm} disabled={busy !== null} className="btn-amber mt-3 w-full">
            {busy === "confirm" ? <Loader2 className="size-4 animate-spin" /> : <Hand className="size-4" />}
            I’m here
          </button>
        </div>
      )}

      {reservation.notices && reservation.notices.length > 0 && (
        <div className="rounded-xl bg-rose-50/70 p-4 ring-1 ring-rose-200">
          <p className="flex items-center gap-2 text-sm font-semibold text-rose-900">
            <Megaphone className="size-4" /> Reports from people nearby
          </p>
          <ul className="mt-2 flex flex-col gap-1.5 text-sm text-rose-900/90">
            {reservation.notices.slice(0, 3).map((n) => (
              <li key={n.created_at + n.kind} className="flex gap-2">
                <span className="shrink-0 tabular-nums text-rose-900/60">{formatClock(n.created_at)}</span>
                <span>{n.kind === "noise" ? "Someone reported noise." : n.note}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-rose-900/70">Please keep it considerate so everyone can study.</p>
        </div>
      )}

      <div className="rounded-xl bg-indigo-50/60 p-4 ring-1 ring-indigo-100">
        <div className="flex items-baseline justify-between">
          <span className="text-sm text-indigo-900/70">Time left</span>
          <span className="text-sm text-indigo-900/70">Until {formatClock(reservation.ends_at)}</span>
        </div>
        <p className="mt-1 text-3xl font-semibold tabular-nums tracking-tight text-indigo-950">
          {formatCountdown(reservation.ends_at, now)}
        </p>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-indigo-100">
          <div className="h-full rounded-full bg-indigo-500 transition-[width] duration-1000" style={{ width: `${pct}%` }} />
        </div>
      </div>

      {!reported && (
        <div>
          <p className="mb-2 text-sm font-medium text-zinc-700">Extend</p>
          <div className="grid grid-cols-3 gap-1.5">
            {EXTENSIONS.map((m) => {
              const disabled = busy !== null || Date.parse(reservation.ends_at) + m * 60000 > maxEnd;
              return (
                <button key={m} type="button" disabled={disabled} onClick={() => onExtend(m)} className="btn-secondary">
                  {busy === `extend-${m}` ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
                  {m} min
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div>
        <button type="button" disabled={busy !== null} onClick={onRelease} className="btn-ghost-danger w-full">
          {busy === "release" && <Loader2 className="size-4 animate-spin" />}
          Release seat
        </button>
        {gapUntil > now && (
          <p className="mt-1 text-center text-xs text-zinc-500">
            If you release it now, you can’t take a new seat until {formatClock(new Date(gapUntil))} ({RESERVE_GAP_MIN}-minute rule).
          </p>
        )}
      </div>
    </div>
  );
}

function OccupiedSummary({ endsAt, now }: { endsAt: string | null; now: number }) {
  const left = endsAt ? minutesLeft(endsAt, now) : 0;
  return (
    <div className="rounded-xl bg-zinc-50 p-4 ring-1 ring-zinc-200">
      <p className="text-sm text-zinc-500">Occupied · free at</p>
      {endsAt && (
        <p className="mt-1 flex items-baseline gap-2 text-zinc-900">
          <strong className="text-xl font-semibold tabular-nums">{formatClock(endsAt)}</strong>
          <span className="text-sm text-zinc-500">{formatDuration(left)} left</span>
        </p>
      )}
    </div>
  );
}

const REPORT_OPTIONS: { kind: ReportKind; title: string; icon: typeof Flag }[] = [
  { kind: "empty", title: "Seat looks empty", icon: Flag },
  { kind: "noise", title: "Someone is being noisy", icon: Volume2 },
  { kind: "other", title: "Something else", icon: MessageSquareWarning },
];

function ReportBox({
  reported,
  endsSoon,
  signedIn,
  loginHref,
  busy,
  onSubmit,
}: {
  reported: boolean;
  endsSoon: boolean;
  signedIn: boolean;
  loginHref: string;
  busy: boolean;
  onSubmit: (kind: ReportKind, note: string) => Promise<boolean>;
}) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<ReportKind>("empty");
  const [note, setNote] = useState("");
  const emptyDisabled = endsSoon && !reported;
  const selected = emptyDisabled && kind === "empty" ? "noise" : kind;

  if (!signedIn) {
    return (
      <p className="text-sm text-zinc-500">
        If the seat looks empty or something’s wrong,{" "}
        <Link href={loginHref} className="font-medium text-indigo-600 hover:underline">
          sign in
        </Link>{" "}
        to report it.
      </p>
    );
  }

  if (!open) {
    return reported ? (
      <div className="grid gap-2">
        <button
          type="button"
          onClick={() => void onSubmit("empty", "")}
          disabled={busy}
          className="btn-amber w-full"
        >
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Flag className="size-4" />}
          It looks empty to me too
        </button>
        <button type="button" onClick={() => { setKind("noise"); setOpen(true); }} className="btn-secondary w-full">
          Report something else
        </button>
      </div>
    ) : (
      <button type="button" onClick={() => setOpen(true)} className="btn-secondary w-full">
        <Flag className="size-4" /> Report a problem
      </button>
    );
  }

  const hint =
    selected === "empty"
      ? reported
        ? "This will be the second report; the seat is released immediately."
        : `Pick this if nobody and nothing is at the seat. The occupant gets ${REPORT_GRACE_MIN} min to confirm; if a second person reports it, the seat is released immediately.`
      : selected === "noise"
        ? "Sent to the occupant as an anonymous warning."
        : "Describe it briefly; it’s sent to the occupant anonymously.";

  return (
    <form
      className="flex flex-col gap-3 rounded-xl bg-white p-4 ring-1 ring-zinc-200"
      onSubmit={async (e) => {
        e.preventDefault();
        if (await onSubmit(selected, selected === "other" ? note.trim() : "")) {
          setOpen(false);
          setNote("");
          setKind("empty");
        }
      }}
    >
      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-sm font-medium text-zinc-700">What’s going on?</legend>
        {REPORT_OPTIONS.map(({ kind: k, title, icon: Icon }) => {
          const disabled = k === "empty" && emptyDisabled;
          return (
            <label
              key={k}
              className={clsx(
                "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm ring-1 transition has-focus-visible:ring-2 has-focus-visible:ring-indigo-500",
                disabled ? "cursor-not-allowed opacity-50 ring-zinc-200" : "cursor-pointer",
                !disabled && selected === k ? "bg-indigo-50 text-indigo-900 ring-indigo-300" : "ring-zinc-200 hover:bg-zinc-50",
              )}
            >
              <input
                type="radio"
                name="report-kind"
                value={k}
                checked={selected === k}
                disabled={disabled}
                onChange={() => setKind(k)}
                className="sr-only"
              />
              <Icon className="size-4 shrink-0" />
              <span className="flex-1">{title}</span>
              {disabled && <span className="text-xs text-zinc-500">ending soon</span>}
            </label>
          );
        })}
      </fieldset>

      {selected === "other" && (
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={200}
          required
          rows={2}
          placeholder="e.g. bags left on the seat"
          className="input resize-none"
        />
      )}

      <p className="text-xs leading-relaxed text-zinc-500">{hint}</p>

      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => setOpen(false)} className="btn-secondary">
          Cancel
        </button>
        <button type="submit" disabled={busy || (selected === "other" && !note.trim())} className="btn-amber">
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Flag className="size-4" />}
          Report
        </button>
      </div>
    </form>
  );
}

function SurveyCard({ onDismiss }: { onDismiss: () => void }) {
  return (
    <div className="rounded-xl bg-indigo-600 p-4 text-white shadow-sm shadow-indigo-600/20">
      <p className="flex items-center gap-2 font-semibold">
        <ClipboardList className="size-4" /> Thanks for using StudySpot!
      </p>
      <p className="mt-1 text-sm text-indigo-100">
        You’ve left your seat. Help us improve the pilot — the survey takes about a minute.
      </p>
      <div className="mt-3 flex gap-2">
        <a
          href={SURVEY_URL}
          target="_blank"
          rel="noopener noreferrer"
          onClick={onDismiss}
          className="btn flex-1 bg-white text-indigo-700 hover:bg-indigo-50"
        >
          Take the survey <ExternalLink className="size-4" />
        </a>
        <button type="button" onClick={onDismiss} className="btn text-indigo-100 hover:bg-indigo-500">
          Not now
        </button>
      </div>
    </div>
  );
}

export function StatusBadge({ state }: { state: "available" | "occupied" | "reported" | "mine" }) {
  const map = {
    available: ["Free", "bg-emerald-100 text-emerald-800"],
    occupied: ["Occupied", "bg-zinc-200 text-zinc-700"],
    reported: ["Reported", "bg-amber-100 text-amber-800"],
    mine: ["Yours", "bg-indigo-100 text-indigo-800"],
  } as const;
  const [text, cls] = map[state];
  return <span className={clsx("rounded-full px-2 py-0.5 text-xs font-medium", cls)}>{text}</span>;
}

function Chip({ children, icon, tone = "zinc" }: { children: ReactNode; icon?: ReactNode; tone?: "zinc" | "sky" | "mono" }) {
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs",
        tone === "sky" && "bg-sky-50 text-sky-800 ring-1 ring-sky-200",
        tone === "zinc" && "bg-zinc-100 text-zinc-700",
        tone === "mono" && "bg-zinc-100 font-mono text-zinc-500",
      )}
    >
      {icon}
      {children}
    </span>
  );
}
