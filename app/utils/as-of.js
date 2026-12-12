// ── The as-of date ───────────────────────────────────────────────────────
// Every scorer in tracking.js is pure over (goal, todayIso) and measures
// backwards from that date. Read live, that is exactly right while a year
// is running and exactly wrong once it is over: a 3x/week goal's six-week
// window slides off the end of December and decays to 0%, and an Avoid
// goal's does the opposite — empty weeks read as clean ones, so it inflates
// to 100%. Both report a year that never happened.
//
// This module answers "what date should year Y's goals be scored at", and
// is the single source for it (the same role deadline-visibility.js plays
// for urgency visibility). It is a clamp, nothing more:
//
//   today inside Y   → today            (live, unchanged)
//   today after Y    → Y's freeze date  (frozen, see below)
//   today before Y   → today            (a future year scores live)
//
// A future year deliberately gets no special case. Scoring it as
// not-yet-started was considered and rejected: a percentage goal you have
// deliberately dragged to 40% while planning next year would read 0%, which
// hides data the user entered rather than merely stopping a clock. Stale
// data in a year is the user's to delete.
//
// Nothing here is stored. The alternative — writing a final score onto the
// goal when its year lapses — would be a second source of truth that goes
// stale the moment someone backfills a day in December (which "Fix a day"
// explicitly allows). Clamping recomputes correctly instead, and keeps the
// row, the analytics charts and the markdown export agreeing with each
// other for free.
import { todayISO } from './today-iso.js';

// Types whose score is built out of ISO weeks (Mon–Sun). They freeze at the
// end of the last week *wholly inside* the year rather than at Dec 31,
// because Dec 31 usually lands mid-week and that stub is the single
// heaviest-weighted period in the window — a 3x/week goal frozen on a
// Thursday would permanently keep a 0-of-3 week as its final word, and
// decreasingWeightedAverage would prorate its last week to a fraction of
// the weight it deserves. Freezing on the Sunday drops 1–6 days of
// December, which is the lesser distortion by a wide margin: those days
// cannot change a complete week's verdict, only dilute it.
const WEEK_SCORED = new Set(['weekly', 'decreasing']);

// Year keys arrive as strings from the store, as numbers from
// home-page.js, and as null/undefined from any UI-tier component mounted
// without one (tests, a picker row for a goal with no year to hand). Only a
// plausible calendar year clamps anything; everything else reads as "no
// year", which every caller below turns into "don't clamp at all".
//
// Number() alone is not enough here, and getting it wrong is not a subtle
// failure: Number(null) and Number('') are both 0, so a missing year became
// year 0, which is closed forever, which froze every such goal's score at
// `0-12-31` and read every score as 0%. The range check is what makes an
// absent year fall through to live today instead.
const MIN_YEAR = 1900, MAX_YEAR = 2500; // mirrors home-page.js's own route-param guard

function yearNumber(year) {
  if (year === null || year === undefined || year === '') return null;
  const y = Number(year);
  if (!Number.isInteger(y) || y < MIN_YEAR || y > MAX_YEAR) return null;
  return y;
}

function pad(n) { return String(n).padStart(2, '0'); }

function iso(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// The last date that can still affect year `year`'s score for a goal of
// `type`. Monthly needs no stub handling (December is always a complete
// month) and the date-independent types — percentage reads a stored value,
// aggregate reads a stored one its members feed — would be unaffected
// either way; they get Dec 31 so every type has an answer and callers never
// branch on type themselves.
export function freezeDateFor(year, type) {
  const y = yearNumber(year);
  if (y === null) return null; // not a year key — nothing to clamp to
  if (!WEEK_SCORED.has(type)) return `${y}-12-31`;
  const dec31 = new Date(y, 11, 31);
  // Sun=0, so getDay() is exactly how many days back the last Sunday is;
  // a Dec 31 that *is* a Sunday subtracts nothing and keeps its own week.
  return iso(new Date(y, 11, 31 - dec31.getDay()));
}

// Is year `year` over? Deliberately measured against Dec 31 and NOT against
// freezeDateFor's week-aware date: comparing against the latter would call
// 2026 "closed" on Dec 28 and freeze a goal that is still very much running,
// so the last few days of December would stop counting the moment they were
// lived. Closed-ness is a calendar fact; the freeze date is a scoring
// detail, and they are not the same question.
export function isYearClosed(year, todayIso = todayISO()) {
  const y = yearNumber(year);
  if (y === null) return false;
  return todayIso > `${y}-12-31`; // lexical compare == chronological for YYYY-MM-DD
}

// The date year `year`'s goals of `type` should be scored at — today while
// the year runs (including its stub final days, see isYearClosed), its
// freeze date forever after.
//
// There is a small discontinuity at midnight on New Year's Eve for the
// week-scored types: Dec 31 still counts the partial final week at full
// window weight, and Jan 1 drops it. That is the intended direction — the
// frozen reading is the fairer of the two (see WEEK_SCORED) — but it does
// mean a score can shift by a few points as the year turns, with nothing
// having been logged.
export function asOfFor(year, type, todayIso = todayISO()) {
  if (!isYearClosed(year, todayIso)) return todayIso;
  return freezeDateFor(year, type) ?? todayIso;
}

// What almost every caller actually wants: they hold a goal and the year
// key it was found under, not a bare type string.
export function asOfForGoal(year, goal, todayIso = todayISO()) {
  return asOfFor(year, goal?.tracking?.type, todayIso);
}

// Is this as-of date a frozen one, i.e. does it belong to a year that has
// closed? True exactly when it trails today, since asOfFor returns today
// itself for every year that is still running or has yet to start.
//
// Exists so a component handed nothing but an `asOf` date can still tell
// the two situations apart without being told its year as well. The
// distinction matters for *prospective* urgency: pace urgency (see
// frequency-urgency.js) says "log something today or fall behind", which is
// a nag with no addressee in a year that is over — a goal that ended short
// would otherwise claim overdue forever, and feed the notification digest
// for a year nobody can act on. Retrospective urgency is left alone: a
// deadline that was missed stays missed, and urgencyOf is honest about it
// at any date.
export function isFrozen(asOf, todayIso = todayISO()) {
  return Boolean(asOf) && asOf < todayIso;
}
