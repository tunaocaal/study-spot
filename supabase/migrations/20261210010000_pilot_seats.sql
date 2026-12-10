-- Pilot scope: only seats 21–24 (Table M-03, east side) are bookable.
-- The other seats stay in the floor plan as inactive context seats.

update public.seats set is_active = (number between 21 and 24);

-- Close anything still open on seats that just left the pilot.
update public.reservations r
   set ended_at = now(), end_reason = 'checkout'
  from public.seats s
 where s.id = r.seat_id and not s.is_active and r.ended_at is null;
