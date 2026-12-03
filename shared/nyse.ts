/**
 * NYSE full-day closures and 1 pm early closes, by ET date. Only the window the 7-day chart can see needs to
 * be right; extend each year.
 */
const NYSE_HOLIDAYS = new Set([
  '2026-01-01', '2026-01-19', '2026-02-16', '2026-04-03', '2026-05-25', '2026-06-19', '2026-07-03',
  '2026-09-07', '2026-11-26', '2026-12-25',
  '2027-01-01', '2027-01-18', '2027-02-15', '2027-03-26', '2027-05-31', '2027-06-18', '2027-07-05',
  '2027-09-06', '2027-11-25', '2027-12-24',
]);
const NYSE_EARLY_CLOSES = new Set(['2026-11-27', '2026-12-24', '2027-11-26']);

const nyFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  weekday: 'short',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** True during a regular NYSE session: Mon–Fri 09:30 ≤ ET < 16:00 (13:00 on early closes), not on holidays. */
export function isNyseOpen(tsMs: number): boolean {
  const parts: Record<string, string> = {};
  for (const p of nyFormat.formatToParts(new Date(tsMs))) parts[p.type] = p.value;
  if (parts.weekday === 'Sat' || parts.weekday === 'Sun') return false;
  const date = `${parts.year}-${parts.month}-${parts.day}`;
  if (NYSE_HOLIDAYS.has(date)) return false;
  const minutes = (Number(parts.hour) % 24) * 60 + Number(parts.minute);
  const close = NYSE_EARLY_CLOSES.has(date) ? 13 * 60 : 16 * 60;
  return minutes >= 9 * 60 + 30 && minutes < close;
}

const HALF_HOUR_MS = 30 * 60_000;

/** NYSE core sessions clipped to the requested UTC window. Each close is exclusive. */
export function nyseSessionRanges(start: number, end: number): Array<[number, number]> {
  const ranges: Array<[number, number]> = [];
  // US Eastern offsets and NYSE core session boundaries align to UTC half-hours.
  for (let from = start; from < end;) {
    const to = Math.min(end, (Math.floor(from / HALF_HOUR_MS) + 1) * HALF_HOUR_MS);
    if (isNyseOpen(from)) {
      const last = ranges.at(-1);
      if (last?.[1] === from) last[1] = to;
      else ranges.push([from, to]);
    }
    from = to;
  }
  return ranges;
}
