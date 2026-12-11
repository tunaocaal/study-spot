"use client";

import type { User } from "@supabase/supabase-js";
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  describeError,
  effectiveState,
  type MyState,
  type ReleasedReservation,
  type Seat,
  type SeatState,
  type SeatStatusRow,
} from "@/lib/studyspot";

type LiveContextValue = {
  loading: boolean;
  live: boolean;
  /** Bookable (pilot) seats. */
  seats: Seat[];
  /** Every seat in the room, including inactive context seats drawn on the plan. */
  allSeats: Seat[];
  statusOf: (seatId: string) => { state: SeatState; row: SeatStatusRow | undefined };
  now: number;
  user: User | null;
  authReady: boolean;
  me: MyState | null;
  /** The user's reservations released by reports in the last 24 h (for notifications). */
  releasedByReports: ReleasedReservation[];
  /** Runs a database function and refreshes state. `error` is a user-facing message. */
  act: (fn: string, args?: Record<string, unknown>) => Promise<{ error: string | null; data: unknown }>;
};

const LiveContext = createContext<LiveContextValue | null>(null);

export function useLive() {
  const value = use(LiveContext);
  if (!value) throw new Error("useLive must be used inside <LiveProvider>");
  return value;
}

export function LiveProvider({ children }: { children: ReactNode }) {
  const supabase = getSupabaseBrowserClient();
  const [allSeats, setAllSeats] = useState<Seat[]>([]);
  const seats = useMemo(() => allSeats.filter((s) => s.is_active), [allSeats]);
  const [status, setStatus] = useState<Record<string, SeatStatusRow>>({});
  const [loading, setLoading] = useState(true);
  const [live, setLive] = useState(false);
  // 0 until mounted: the clock must not be read while prerendering.
  const [now, setNow] = useState(0);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [me, setMe] = useState<MyState | null>(null);
  const [releasedByReports, setReleased] = useState<ReleasedReservation[]>([]);
  const userRef = useRef<User | null>(null);

  const loadFloor = useCallback(
    () =>
      Promise.all([
        supabase.from("seats").select("*").order("number"),
        supabase.from("seat_status").select("*"),
      ]).then(([seatRes, statusRes]) => {
        if (seatRes.data) setAllSeats(seatRes.data);
        if (statusRes.data) setStatus(Object.fromEntries(statusRes.data.map((r) => [r.seat_id, r])));
        setLoading(false);
      }),
    [supabase],
  );

  const loadMe = useCallback(
    () =>
      userRef.current
        ? Promise.all([
            supabase.rpc("get_my_state"),
            supabase
              .from("reservations")
              .select("id, seat_id, ended_at, end_reason")
              .in("end_reason", ["report_timeout", "reported_empty"])
              .gt("ended_at", new Date(Date.now() - 24 * 3600_000).toISOString())
              .order("ended_at", { ascending: false })
              .limit(5),
          ]).then(([state, released]) => {
            if (!userRef.current) return;
            if (state.data) setMe(state.data as unknown as MyState);
            if (released.data) setReleased(released.data as ReleasedReservation[]);
          })
        : Promise.resolve().then(() => {
            setMe(null);
            setReleased([]);
          }),
    [supabase],
  );

  // Auth
  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      const next = session?.user ?? null;
      const changed = next?.id !== userRef.current?.id;
      userRef.current = next;
      setUser(next);
      setAuthReady(true);
      if (changed) void loadMe();
    });
    return () => sub.subscription.unsubscribe();
  }, [supabase, loadMe]);

  // Floor + realtime
  useEffect(() => {
    void loadFloor();
    const channel = supabase
      .channel("seat-status")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "seat_status" },
        (payload) => {
          const row = payload.new as SeatStatusRow;
          if (!row?.seat_id) return;
          setStatus((prev) => ({ ...prev, [row.seat_id]: row }));
          // Someone may have reported (or released) our seat.
          void loadMe();
        },
      )
      .subscribe((state) => {
        setLive(state === "SUBSCRIBED");
        // Catch up on anything missed while disconnected.
        if (state === "SUBSCRIBED") void loadFloor();
      });

    const onVisible = () => {
      if (document.visibilityState === "visible") {
        void loadFloor();
        void loadMe();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    // Safety net in case a Realtime message is ever missed.
    const poll = window.setInterval(() => {
      if (document.visibilityState === "visible") void loadFloor();
    }, 60_000);
    // Noise / other reports don't change the public seat status, so the
    // occupant picks them up by polling their own (private) state.
    const pollMe = window.setInterval(() => {
      if (document.visibilityState === "visible" && userRef.current) void loadMe();
    }, 20_000);
    return () => {
      window.clearInterval(poll);
      window.clearInterval(pollMe);
      document.removeEventListener("visibilitychange", onVisible);
      void supabase.removeChannel(channel);
    };
  }, [supabase, loadFloor, loadMe]);

  // Clock for countdowns
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = window.setTimeout(tick, 0);
    const id = window.setInterval(tick, 1000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, []);

  const act = useCallback<LiveContextValue["act"]>(
    async (fn, args) => {
      // The function name is one of ours; the generated types are too strict for a generic helper.
      const { error, data } = await supabase.rpc(fn as "end_reservation", args as never);
      await Promise.all([loadMe(), loadFloor()]);
      return { error: error ? describeError(error) : null, data };
    },
    [supabase, loadMe, loadFloor],
  );

  const statusOf = useCallback(
    (seatId: string) => {
      const row = status[seatId];
      return { state: effectiveState(row, now), row };
    },
    [status, now],
  );

  const value = useMemo<LiveContextValue>(
    () => ({ loading, live, seats, allSeats, statusOf, now, user, authReady, me, releasedByReports, act }),
    [loading, live, seats, allSeats, statusOf, now, user, authReady, me, releasedByReports, act],
  );

  return <LiveContext value={value}>{children}</LiveContext>;
}
