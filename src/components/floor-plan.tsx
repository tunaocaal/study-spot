"use client";

import { Accessibility, ArrowUpDown } from "lucide-react";
import { clsx } from "clsx";
import {
  ACCESSIBLE_ROUTE,
  ELEVATOR,
  ENTRANCE,
  ROOM,
  ROW_Z,
  SEAT_SIZE,
  STRIP_Z,
  TABLES,
  TABLE_HALF_WIDTH,
  TABLE_Z,
  formatClock,
  seatPosition,
  type Seat,
  type SeatState,
  type SeatStatusRow,
} from "@/lib/studyspot";

type Props = {
  seats: Seat[];
  statusOf: (id: string) => { state: SeatState; row: SeatStatusRow | undefined };
  selectedId: string | null;
  mySeatId: string | null;
  showRoute: boolean;
  onSelect: (id: string) => void;
};

/**
 * The plan geometry is kept in the building's world frame (x = east, z = south)
 * and drawn inside a group rotated 90° counter-clockwise, so on screen the
 * window facade is on the left, the bookshelves on top and the entrance at the
 * bottom. Text is drawn outside that group, in screen coordinates, so it stays
 * upright.
 */
const ROTATE = "rotate(-90)";
/** World (x, z) → screen (x', y') under ROTATE. */
const S = (x: number, z: number) => ({ x: z, y: -x });

/** A seat outside the pilot: drawn for context only, not numbered or interactive. */
function InactiveSeat({ seat }: { seat: Seat }) {
  const pos = seatPosition(seat);
  const half = SEAT_SIZE / 2;
  const backX = seat.side === "east" ? pos.x + half + 0.04 : pos.x - half - 0.16;
  return (
    <g aria-hidden className="pointer-events-none">
      <rect x={backX} y={pos.z - half + 0.12} width={0.12} height={SEAT_SIZE - 0.24} rx={0.06} className="fill-zinc-200" />
      <rect
        x={pos.x - half}
        y={pos.z - half}
        width={SEAT_SIZE}
        height={SEAT_SIZE}
        rx={0.18}
        strokeWidth="0.035"
        className="fill-zinc-50 stroke-zinc-200"
      />
    </g>
  );
}

/** Screen-space padding around the room. */
const PAD = { left: 0.95, right: 0.55, top: 0.85, bottom: 1.0 };
const VIEW = {
  x: ROOM.minZ - PAD.left,
  y: -ROOM.maxX - PAD.top,
  w: ROOM.maxZ - ROOM.minZ + PAD.left + PAD.right,
  h: ROOM.maxX - ROOM.minX + PAD.top + PAD.bottom,
};
const WALL = 0.09;
const DOOR = { from: ENTRANCE.z - 0.55, to: ENTRANCE.z + 0.55 };

export function FloorPlan({ seats, statusOf, selectedId, mySeatId, showRoute, onSelect }: Props) {
  const windowLabel = S(0, ROOM.minZ - 0.38);
  const shelfLabel = S(ROOM.maxX + 0.4, -0.8);
  const aisleLabel = S(-0.4, ROOM.maxZ - 0.3);
  const door = S(ROOM.minX, ENTRANCE.z);
  const lift = S(ELEVATOR.x, ELEVATOR.z);

  return (
    <svg
      viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`}
      className="mx-auto h-auto max-h-[78vh] w-full select-none"
      role="group"
      aria-label="Rektörlük Kütüphanesi kat planı"
    >
      <defs>
        <pattern id="floor-grid" width="0.5" height="0.5" patternUnits="userSpaceOnUse">
          <path d="M0.5 0H0V0.5" fill="none" className="stroke-zinc-100" strokeWidth="0.02" />
        </pattern>
      </defs>

      <g transform={ROTATE}>
        {/* Room */}
        <rect
          x={ROOM.minX}
          y={ROOM.minZ}
          width={ROOM.maxX - ROOM.minX}
          height={ROOM.maxZ - ROOM.minZ}
          rx="0.18"
          fill="url(#floor-grid)"
          className="stroke-zinc-300"
          strokeWidth={WALL}
        />

        {/* North windows */}
        {Array.from({ length: 9 }, (_, i) => {
          const w = (ROOM.maxX - ROOM.minX - 1) / 9;
          const x = ROOM.minX + 0.5 + i * w;
          return (
            <line
              key={`nw${i}`}
              x1={x + 0.12}
              x2={x + w - 0.12}
              y1={ROOM.minZ}
              y2={ROOM.minZ}
              className="stroke-sky-300"
              strokeWidth={WALL * 1.6}
              strokeLinecap="round"
            />
          );
        })}

        {/* West windows (glazed facade), interrupted by the entrance */}
        {[
          [ROOM.minZ + 0.5, -1.4],
          [-1.2, 1.6],
          [1.8, DOOR.from - 0.25],
        ].map(([a, b], i) => (
          <line
            key={`ww${i}`}
            x1={ROOM.minX}
            x2={ROOM.minX}
            y1={a + 0.12}
            y2={b - 0.12}
            className="stroke-sky-300"
            strokeWidth={WALL * 1.6}
            strokeLinecap="round"
          />
        ))}

        {/* Entrance */}
        <line x1={ROOM.minX} x2={ROOM.minX} y1={DOOR.from} y2={DOOR.to} className="stroke-white" strokeWidth={WALL * 2.2} />
        <path
          d={`M${ROOM.minX} ${DOOR.from} A ${DOOR.to - DOOR.from} ${DOOR.to - DOOR.from} 0 0 1 ${ROOM.minX + (DOOR.to - DOOR.from)} ${DOOR.to}`}
          fill="none"
          className="stroke-zinc-300"
          strokeWidth="0.03"
          strokeDasharray="0.06 0.06"
        />

        {/* Bookshelves along the east wall */}
        <rect x={ROOM.maxX - 0.55} y={-4.1} width={0.35} height={6.6} rx={0.06} className="fill-stone-100 stroke-stone-300" strokeWidth="0.03" />
        {Array.from({ length: 10 }, (_, i) => (
          <line key={`sh${i}`} x1={ROOM.maxX - 0.55} x2={ROOM.maxX - 0.2} y1={-4.1 + (i + 1) * 0.6} y2={-4.1 + (i + 1) * 0.6} className="stroke-stone-300" strokeWidth="0.025" />
        ))}

        {/* Step-free route to the accessible seat */}
        {showRoute && (
          <polyline
            points={ACCESSIBLE_ROUTE.map(([x, z]) => `${x},${z}`).join(" ")}
            fill="none"
            className="stroke-sky-500"
            strokeWidth="0.07"
            strokeDasharray="0.18 0.12"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <animate attributeName="stroke-dashoffset" from="0.6" to="0" dur="1.2s" repeatCount="indefinite" />
          </polyline>
        )}

        {/* Tables */}
        {TABLES.map((t) => (
          <g key={t.id}>
            <rect
              x={t.x - TABLE_HALF_WIDTH}
              y={TABLE_Z.start}
              width={TABLE_HALF_WIDTH * 2}
              height={TABLE_Z.end - TABLE_Z.start}
              rx={0.14}
              className="fill-zinc-100 stroke-zinc-300"
              strokeWidth="0.035"
            />
            <line x1={t.x} x2={t.x} y1={TABLE_Z.start + 0.2} y2={TABLE_Z.end - 0.2} className="stroke-zinc-200" strokeWidth="0.03" />
            {STRIP_Z.map((z, i) => (
              <g key={t.strips[i]}>
                <title>{`Masa üstü priz ${t.strips[i]}`}</title>
                <rect x={t.x - 0.09} y={z - 0.32} width={0.18} height={0.64} rx={0.05} className="fill-amber-200 stroke-amber-400" strokeWidth="0.025" />
              </g>
            ))}
          </g>
        ))}

        {/* Seats */}
        {seats.map((seat) => {
          const pos = seatPosition(seat);
          if (!seat.is_active) return <InactiveSeat key={seat.id} seat={seat} />;
          const { state, row } = statusOf(seat.id);
          const mine = seat.id === mySeatId;
          const selected = seat.id === selectedId;
          const half = SEAT_SIZE / 2;
          const backX = seat.side === "east" ? pos.x + half + 0.04 : pos.x - half - 0.16;
          const label =
            `Koltuk ${seat.number}, ` +
            (mine
              ? "senin koltuğun"
              : state === "available"
                ? "boş"
                : state === "reported"
                  ? "boş bildirildi"
                  : `dolu${row?.occupied_until ? `, ${formatClock(row.occupied_until)} saatine kadar` : ""}`) +
            (seat.is_accessible ? ", engelli erişimine uygun" : "");

          return (
            <g
              key={seat.id}
              role="button"
              tabIndex={0}
              aria-label={label}
              aria-pressed={selected}
              onClick={() => onSelect(seat.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelect(seat.id);
                }
              }}
              className="group cursor-pointer outline-none"
            >
              <title>{label}</title>
              {/* chair back */}
              <rect
                x={backX}
                y={pos.z - half + 0.12}
                width={0.12}
                height={SEAT_SIZE - 0.24}
                rx={0.06}
                className={clsx(
                  mine ? "fill-indigo-300" : state === "available" ? "fill-emerald-300" : state === "reported" ? "fill-amber-300" : "fill-zinc-300",
                )}
              />
              {selected && (
                <rect
                  x={pos.x - half - 0.11}
                  y={pos.z - half - 0.11}
                  width={SEAT_SIZE + 0.22}
                  height={SEAT_SIZE + 0.22}
                  rx={0.26}
                  fill="none"
                  className="stroke-indigo-500"
                  strokeWidth="0.06"
                />
              )}
              <rect
                x={pos.x - half}
                y={pos.z - half}
                width={SEAT_SIZE}
                height={SEAT_SIZE}
                rx={0.18}
                strokeWidth="0.045"
                className={clsx(
                  "transition-[fill,stroke] duration-300 group-hover:brightness-95 group-focus-visible:stroke-indigo-500",
                  mine
                    ? "fill-indigo-600 stroke-indigo-700"
                    : state === "available"
                      ? "fill-emerald-50 stroke-emerald-400 group-hover:fill-emerald-100"
                      : state === "reported"
                        ? "fill-amber-50 stroke-amber-400"
                        : "fill-zinc-200 stroke-zinc-300",
                )}
              />
              {state === "reported" && !mine && (
                <circle cx={pos.x} cy={pos.z} r={half - 0.05} fill="none" className="stroke-amber-400" strokeWidth="0.04">
                  <animate attributeName="opacity" values="1;0.2;1" dur="1.8s" repeatCount="indefinite" />
                </circle>
              )}
              {/* Counter-rotate the label and badge about the seat centre so they stay upright. */}
              <g transform={`rotate(90 ${pos.x} ${pos.z})`} className="pointer-events-none">
                <text
                  x={pos.x}
                  y={pos.z + 0.11}
                  textAnchor="middle"
                  className={clsx(
                    "text-[0.3px] font-semibold tabular-nums",
                    mine ? "fill-white" : state === "available" ? "fill-emerald-800" : state === "reported" ? "fill-amber-800" : "fill-zinc-500",
                  )}
                >
                  {seat.number}
                </text>
                {seat.is_accessible && (
                  <>
                    <circle cx={pos.x + half - 0.04} cy={pos.z - half + 0.04} r={0.2} className="fill-sky-600 stroke-white" strokeWidth="0.04" />
                    <Accessibility x={pos.x + half - 0.18} y={pos.z - half - 0.1} width={0.28} height={0.28} className="text-white" strokeWidth={2.6} />
                  </>
                )}
              </g>
            </g>
          );
        })}
      </g>

      {/* ---- Screen-space annotations (upright text) ---- */}

      <text
        transform={`translate(${windowLabel.x} ${windowLabel.y}) rotate(-90)`}
        textAnchor="middle"
        dominantBaseline="central"
        className="pointer-events-none fill-zinc-400 text-[0.26px] font-medium tracking-[0.04em]"
      >
        PENCERE CEPHESİ
      </text>
      <text
        x={shelfLabel.x}
        y={shelfLabel.y}
        textAnchor="middle"
        dominantBaseline="central"
        className="pointer-events-none fill-zinc-400 text-[0.24px] font-medium tracking-[0.04em]"
      >
        KİTAP RAFLARI
      </text>
      <text
        transform={`translate(${aisleLabel.x} ${aisleLabel.y}) rotate(-90)`}
        textAnchor="middle"
        dominantBaseline="central"
        className="pointer-events-none fill-zinc-300 text-[0.24px] font-medium tracking-[0.06em]"
      >
        DOLAŞIM ALANI
      </text>

      {/* Table names, at the entrance-side end of each table */}
      {TABLES.map((t) => {
        const p = S(t.x, TABLE_Z.end + 0.22);
        return (
          <text key={t.id} x={p.x} y={p.y} dominantBaseline="central" className="pointer-events-none fill-zinc-500 text-[0.28px] font-semibold">
            {t.id}
          </text>
        );
      })}

      {/* Entrance label */}
      <g transform={`translate(${door.x} ${door.y})`} className="pointer-events-none">
        <path d="M0 0.62 L0 0.3 M-0.1 0.4 L0 0.3 L0.1 0.4" fill="none" className="stroke-zinc-400" strokeWidth="0.04" strokeLinecap="round" />
        <text y={0.86} textAnchor="middle" dominantBaseline="central" className="fill-zinc-500 text-[0.26px] font-semibold">
          GİRİŞ
        </text>
      </g>

      {/* Elevator */}
      <g transform={`translate(${lift.x} ${lift.y})`} className="pointer-events-none">
        <rect x={-0.4} y={-0.4} width={0.8} height={0.8} rx={0.12} className="fill-white stroke-zinc-300" strokeWidth="0.04" />
        <ArrowUpDown x={-0.22} y={-0.22} width={0.44} height={0.44} className="text-zinc-500" strokeWidth={2.2} />
        <text y={0.7} textAnchor="middle" className="fill-zinc-400 text-[0.22px] font-medium">
          Asansör
        </text>
      </g>

      {/* Compass: north now points left */}
      <g transform={`translate(${ROOM.minZ - 0.5} ${-ROOM.maxX - 0.45})`} className="pointer-events-none">
        <path d="M-0.25 0 L0.12 -0.13 L0.05 0 L0.12 0.13 Z" className="fill-zinc-400" />
        <text x={0.34} textAnchor="middle" dominantBaseline="central" className="fill-zinc-400 text-[0.22px] font-semibold">
          K
        </text>
      </g>

      <desc>{`Masalar ${TABLES.map((t) => t.id).join(", ")}; her masada ${ROW_Z.length * 2} koltuk.`}</desc>
    </svg>
  );
}
