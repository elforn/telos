import { describe, it, expect } from 'vitest';
import {
  isFrequency, isEntryType, isEntryBased, isDecreasing, isCountdown, isDayCount, isAggregate,
  dayCountValue,
  percentValue, setPercent, clearPercentAt, logEntry, unlogEntry, isLoggedOn,
  isoWeekKey, monthKey, recentPeriods, periodFractions, recentDots, currentPeriodCount,
  weekDayStates, recentWeekStates, isOverAllowance, currentAllowanceSpent,
  countdownValue, countdownDaysRemaining,
  PERIOD_WINDOW, DOT_WINDOW, TARGET_LIMITS, DEFAULT_TARGET,
  targetLimitsFor, completesByScore, isActiveForUrgency,
  resetProgress, hasResettableProgress} from '../../app/utils/tracking.js';

function pct(value) { return { tracking: { type: 'percentage', value } }; }
function weekly(target, entries) { return { tracking: { type: 'weekly', target, entries } }; }
function monthly(target, entries) { return { tracking: { type: 'monthly', target, entries } }; }
function decreasing(target, entries) { return { tracking: { type: 'decreasing', target, entries } }; }
function countdown(startDate, dueDate) { return { dueDate, tracking: { type: 'countdown', startDate } }; }

describe('tracking — isFrequency', () => {
  it('is true only for weekly/monthly', () => {
    expect(isFrequency(pct(50))).toBe(false);
    expect(isFrequency(weekly(3, []))).toBe(true);
    expect(isFrequency(monthly(4, []))).toBe(true);
    expect(isFrequency(decreasing(0, []))).toBe(false); // not a frequency type — see isEntryBased below
    expect(isFrequency({})).toBe(false);
    expect(isFrequency(null)).toBe(false);
  });
});

describe('tracking — isEntryType / isEntryBased / isDecreasing', () => {
  it('isEntryType is true for weekly, monthly, and decreasing only', () => {
    expect(isEntryType('weekly')).toBe(true);
    expect(isEntryType('monthly')).toBe(true);
    expect(isEntryType('decreasing')).toBe(true);
    expect(isEntryType('percentage')).toBe(false);
    expect(isEntryType(undefined)).toBe(false);
  });

  it('isEntryBased reads the goal\'s tracking type through isEntryType', () => {
    expect(isEntryBased(pct(50))).toBe(false);
    expect(isEntryBased(weekly(3, []))).toBe(true);
    expect(isEntryBased(monthly(4, []))).toBe(true);
    expect(isEntryBased(decreasing(0, []))).toBe(true);
    expect(isEntryBased({})).toBe(false);
    expect(isEntryBased(null)).toBe(false);
  });

  it('isDecreasing is true only for the decreasing type', () => {
    expect(isDecreasing(decreasing(0, []))).toBe(true);
    expect(isDecreasing(weekly(3, []))).toBe(false);
    expect(isDecreasing(pct(50))).toBe(false);
    expect(isDecreasing(null)).toBe(false);
  });

  it('isCountdown is true only for the countdown type; countdown is not entry-based (no target/entries concept)', () => {
    expect(isCountdown(countdown('2026-01-01', '2026-12-31'))).toBe(true);
    expect(isCountdown(decreasing(0, []))).toBe(false);
    expect(isCountdown(pct(50))).toBe(false);
    expect(isCountdown(null)).toBe(false);
    expect(isEntryType('countdown')).toBe(false);
    expect(isEntryBased(countdown('2026-01-01', '2026-12-31'))).toBe(false);
  });
});

describe('tracking — percentValue / setPercent (percentage type)', () => {
  it('reads the stored value', () => {
    expect(percentValue(pct(40))).toBe(40);
    expect(percentValue(pct(0))).toBe(0);
    expect(percentValue(pct(100))).toBe(100);
  });

  it('returns 0 for a goal with no tracking', () => {
    expect(percentValue({})).toBe(0);
    expect(percentValue(null)).toBe(0);
  });

  it('setPercent clamps 0–100 and preserves other fields', () => {
    const goal = { id: 'g1', title: 'X', ...pct(10) };
    const today = '2026-09-20';
    expect(setPercent(goal, 150, today).tracking).toEqual({ type: 'percentage', value: 100, history: [{ date: today, value: 100 }] });
    expect(setPercent(goal, -20, today).tracking).toEqual({ type: 'percentage', value: 0, history: [{ date: today, value: 0 }] });
    expect(setPercent(goal, 55, today).id).toBe('g1');
    expect(setPercent(goal, 55, today).title).toBe('X');
  });

  it('setPercent preserves a dormant target/entries from a goal that has previously been weekly/monthly', () => {
    const goal = { id: 'g1', title: 'X', tracking: { type: 'weekly', value: 0, target: 5, entries: ['2026-08-01'] } };
    const today = '2026-09-20';
    expect(setPercent(goal, 75, today).tracking).toEqual({
      type: 'percentage', value: 75, target: 5, entries: ['2026-08-01'], history: [{ date: today, value: 75 }],
    });
  });

  it('setPercent upserts today\'s snapshot — a same-day re-edit overwrites, not appends', () => {
    const goal = pct(10);
    const today = '2026-09-20';
    const once = setPercent(goal, 40, today);
    const again = setPercent(once, 60, today);
    expect(again.tracking.history).toEqual([{ date: today, value: 60 }]);
  });

  it('setPercent keeps prior days\' snapshots and stays ascending-sorted', () => {
    const goal = setPercent(pct(10), 20, '2026-09-01');
    const updated = setPercent(goal, 50, '2026-09-15');
    expect(updated.tracking.history).toEqual([
      { date: '2026-09-01', value: 20 },
      { date: '2026-09-15', value: 50 },
    ]);
  });
});

describe('tracking — logEntry / unlogEntry / isLoggedOn', () => {
  it('logEntry adds a date once and is idempotent on repeat', () => {
    const goal = weekly(3, ['2026-08-10']);
    const once = logEntry(goal, '2026-08-11');
    expect(once.tracking.entries).toEqual(['2026-08-10', '2026-08-11']);
    const twice = logEntry(once, '2026-08-11');
    expect(twice).toBe(once); // no-op returns the same reference
  });

  it('logEntry keeps entries sorted regardless of insertion order', () => {
    const goal = weekly(3, ['2026-08-11']);
    const result = logEntry(goal, '2026-08-09');
    expect(result.tracking.entries).toEqual(['2026-08-09', '2026-08-11']);
  });

  it('unlogEntry removes a date and is a no-op when absent', () => {
    const goal = weekly(3, ['2026-08-10', '2026-08-11']);
    const removed = unlogEntry(goal, '2026-08-10');
    expect(removed.tracking.entries).toEqual(['2026-08-11']);
    const noop = unlogEntry(removed, '2026-08-10');
    expect(noop).toBe(removed);
  });

  it('isLoggedOn reflects entry membership', () => {
    const goal = weekly(3, ['2026-08-10']);
    expect(isLoggedOn(goal, '2026-08-10')).toBe(true);
    expect(isLoggedOn(goal, '2026-08-11')).toBe(false);
  });
});

describe('tracking — isoWeekKey / monthKey', () => {
  it('groups dates within the same Mon–Sun week identically', () => {
    // 2026-08-10 is a Monday, 2026-08-16 is the following Sunday.
    expect(isoWeekKey('2026-08-10')).toBe(isoWeekKey('2026-08-16'));
    expect(isoWeekKey('2026-08-09')).not.toBe(isoWeekKey('2026-08-10')); // Sunday, prior week
  });

  it('handles a year boundary correctly (week belongs to the Thursday-containing year)', () => {
    // 2025-12-29 (Mon) .. 2026-01-04 (Sun) is one ISO week; its Thursday (2026-01-01) is in 2026.
    expect(isoWeekKey('2025-12-29')).toBe(isoWeekKey('2026-01-01'));
    expect(isoWeekKey('2025-12-29')).toBe(isoWeekKey('2026-01-04'));
    expect(isoWeekKey('2026-01-01').startsWith('2026-')).toBe(true);
  });

  it('monthKey groups by calendar month', () => {
    expect(monthKey('2026-08-01')).toBe('2026-08');
    expect(monthKey('2026-08-31')).toBe('2026-08');
    expect(monthKey('2026-09-01')).not.toBe(monthKey('2026-08-31'));
  });
});

describe('tracking — recentPeriods window', () => {
  it('returns PERIOD_WINDOW.weekly keys ending with the current period, oldest first', () => {
    const keys = recentPeriods('weekly', PERIOD_WINDOW.weekly, '2026-08-10');
    expect(keys).toHaveLength(PERIOD_WINDOW.weekly);
    expect(keys[keys.length - 1]).toBe(isoWeekKey('2026-08-10'));
    expect(new Set(keys).size).toBe(PERIOD_WINDOW.weekly); // all distinct
  });

  it('defaults to PERIOD_WINDOW.monthly keys for a monthly goal', () => {
    const keys = recentPeriods('monthly', PERIOD_WINDOW.monthly, '2026-08-10');
    expect(keys).toHaveLength(PERIOD_WINDOW.monthly);
    expect(keys[keys.length - 1]).toBe(monthKey('2026-08-10'));
    expect(new Set(keys).size).toBe(PERIOD_WINDOW.monthly); // all distinct
  });

  it('monthly window spans whole months across a year boundary', () => {
    const keys = recentPeriods('monthly', 3, '2026-01-15');
    expect(keys).toEqual(['2025-11', '2025-12', '2026-01']);
  });

  it('decreasing shares weekly\'s ISO-week buckets, not monthly\'s (regression guard: an unlisted type used to silently fall into the monthly branch)', () => {
    const decreasingKeys = recentPeriods('decreasing', PERIOD_WINDOW.decreasing, '2026-08-10');
    const weeklyKeys = recentPeriods('weekly', PERIOD_WINDOW.weekly, '2026-08-10');
    expect(decreasingKeys).toEqual(weeklyKeys);
  });
});

describe('tracking — periodFractions', () => {
  it('caps each period at 1 even with more entries than target', () => {
    const goal = weekly(2, ['2026-08-10', '2026-08-11', '2026-08-12']); // 3 entries in one week, target 2
    const fractions = periodFractions(goal.tracking, '2026-08-12');
    expect(fractions[fractions.length - 1]).toBe(1);
  });

  it('computes a partial fraction for an under-target period', () => {
    const goal = weekly(4, ['2026-08-10']); // 1 of 4 this week
    const fractions = periodFractions(goal.tracking, '2026-08-10');
    expect(fractions[fractions.length - 1]).toBe(0.25);
  });

  it('empty entries produce an all-zero window', () => {
    const goal = weekly(3, []);
    const fractions = periodFractions(goal.tracking, '2026-08-10');
    expect(fractions.every(f => f === 0)).toBe(true);
    expect(fractions).toHaveLength(PERIOD_WINDOW.weekly);
  });

  it('a monthly goal produces PERIOD_WINDOW.monthly fractions', () => {
    const goal = monthly(4, []);
    const fractions = periodFractions(goal.tracking, '2026-08-10');
    expect(fractions).toHaveLength(PERIOD_WINDOW.monthly);
  });

  it('decreasing: no slips in a week scores that period a full 1', () => {
    const goal = decreasing(0, []);
    const fractions = periodFractions(goal.tracking, '2026-08-10');
    expect(fractions.every(f => f === 1)).toBe(true);
  });

  it('decreasing: slips within the allowance still score 1 — the allowance is free, not discounted', () => {
    const goal = decreasing(2, ['2026-08-10', '2026-08-11']); // 2 slips this week, allowance 2
    const fractions = periodFractions(goal.tracking, '2026-08-11');
    expect(fractions[fractions.length - 1]).toBe(1);
  });

  it('decreasing: a slip past the allowance is weighed against (7 - allowance), not a flat 7', () => {
    // periodFractions always uses the closed-week formula (PERIOD_FRACTION.decreasing)
    // regardless of which period is "current" — the elapsed-day correction for a
    // still-open week is applied separately, only inside decreasingWeightedAverage
    // (see the percentValue describe block below), not here.
    const goal = decreasing(1, ['2026-08-10', '2026-08-11', '2026-08-12']); // 3 slips, allowance 1 → 2 costly
    const fractions = periodFractions(goal.tracking, '2026-08-12');
    expect(fractions[fractions.length - 1]).toBeCloseTo(1 - 2 / (7 - 1), 10);
  });

  it('decreasing: a week fully outside the allowance never scores below 0 (clamped, not negative)', () => {
    const goal = decreasing(0, ['2026-08-10', '2026-08-11', '2026-08-12', '2026-08-13', '2026-08-14', '2026-08-15', '2026-08-16']); // all 7 days
    const fractions = periodFractions(goal.tracking, '2026-08-16');
    expect(fractions[fractions.length - 1]).toBe(0);
  });
});

describe('tracking — recentDots UI classification', () => {
  it('classifies met / partial / missed and flags the current period (oldest period has data, so nothing is trimmed)', () => {
    // DOT_WINDOW.weekly (3) is narrower than PERIOD_WINDOW.weekly (6) — an
    // entry in the oldest of the 3 *displayed* weeks (2026-07-27..08-02)
    // keeps the leading-trim (see below) from kicking in, so this can still
    // assert on the full 3-dot window.
    const goal = weekly(2, ['2026-07-28', '2026-08-10', '2026-08-11']); // oldest displayed week + this week, fully met
    const dots = recentDots(goal, '2026-08-10');
    expect(dots).toHaveLength(DOT_WINDOW.weekly);
    expect(dots[dots.length - 1]).toMatchObject({ state: 'met', current: true, fraction: 1 });
    expect(dots[0].current).toBe(false);
    expect(dots[0].state).not.toBe('missed'); // the trim anchor itself
    expect(dots[1].state).toBe('missed'); // an interior period, no entries, not part of the leading run
  });

  it('a mid-target period classifies as partial', () => {
    const goal = weekly(4, ['2026-08-10']);
    const dots = recentDots(goal, '2026-08-10');
    expect(dots[dots.length - 1].state).toBe('partial');
  });

  it('a monthly goal produces DOT_WINDOW.monthly dots (3) when the oldest is non-empty', () => {
    const goal = monthly(4, ['2026-06-15', '2026-08-10']); // oldest of the 3 shown (June) + current
    const dots = recentDots(goal, '2026-08-10');
    expect(dots).toHaveLength(DOT_WINDOW.monthly);
  });
});

describe('tracking — recentDots trims a leading missed streak (display only — see CLAUDE.md)', () => {
  const TODAY = '2026-08-10'; // Monday — the 3-month display window is Jun..Aug, oldest first
  const MONTHS_OLDEST_FIRST = ['2026-06-15', '2026-07-15', '2026-08-15'];

  // pattern: 3 chars, oldest → current (left to right), 'x' = an entry
  // exists that period, 'o' = none. Case carries no meaning for the entries
  // themselves (only the last position is ever "current") — kept purely so
  // the patterns read identically to how they were specified.
  function goalFor(pattern) {
    const entries = [];
    for (let i = 0; i < 3; i++) {
      if (pattern[i].toLowerCase() === 'x') entries.push(MONTHS_OLDEST_FIRST[i]);
    }
    return monthly(1, entries);
  }

  it.each([
    ['xoX', 3], // oldest has data — nothing trimmed, all 3 shown
    ['oxX', 2], // trims the single leading miss, shows xX
    ['ooX', 1], // trims both leading misses — nothing but the current period has data
    ['ooO', 1], // nothing at all has data — collapses to the current period alone
    ['xxX', 3], // oldest has data — nothing trimmed
  ])('%s → %i dots after trim', (pattern, expectedLength) => {
    const dots = recentDots(goalFor(pattern), TODAY);
    expect(dots).toHaveLength(expectedLength);
    expect(dots[dots.length - 1].current).toBe(true);
  });

  it('an entry inside the scored window but outside the display window still changes percentValue, even though recentDots never shows it', () => {
    // PERIOD_WINDOW.weekly (6) is still wider than DOT_WINDOW.weekly (3).
    // 2026-07-07 falls in the week 5 weeks before TODAY (2026-08-10, a
    // Monday) — inside the 6-week scored window, but outside the 3-week
    // displayed one (which only reaches back to 2026-07-27).
    const withEntry    = weekly(1, ['2026-07-07', '2026-08-10']);
    const withoutEntry = weekly(1, ['2026-08-10']);
    expect(percentValue(withEntry, TODAY)).not.toBe(percentValue(withoutEntry, TODAY));
    // recentDots only ever walks the 3 most recent weeks — 2026-07-07 isn't
    // part of that walk at all, so both goals produce the identical
    // (trimmed-to-just-current) display regardless of that entry.
    expect(recentDots(withEntry, TODAY)).toHaveLength(1);
    expect(recentDots(withoutEntry, TODAY)).toHaveLength(1);
  });
});

describe('tracking — weighted average (percentValue for frequency types, pinned to a fixed "today")', () => {
  const TODAY = '2026-08-10'; // a Monday — the start of its own ISO week

  it('current-period-only weekly goal scores above the flat (unweighted) average', () => {
    const goal = weekly(2, ['2026-08-10', '2026-08-11']); // current week: 2/2 = met, nothing else
    const value = percentValue(goal, TODAY);
    const flatAverage = Math.round((1 / PERIOD_WINDOW.weekly) * 100);
    expect(value).toBeGreaterThan(flatAverage);
    expect(value).toBeLessThan(100);
  });

  it('all periods in the window met returns exactly 100 (weekly)', () => {
    const entries = [];
    for (let i = 0; i < PERIOD_WINDOW.weekly; i++) {
      const d = new Date(2026, 7, 10 - i * 7); // one entry per week, walking back from TODAY
      entries.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
    }
    expect(percentValue(weekly(1, entries), TODAY)).toBe(100);
  });

  it('all periods in the window met returns exactly 100 (monthly)', () => {
    const entries = [];
    for (let i = 0; i < PERIOD_WINDOW.monthly; i++) {
      const d = new Date(2026, 7 - i, 10); // one entry per month, walking back from TODAY
      entries.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
    }
    expect(percentValue(monthly(1, entries), TODAY)).toBe(100);
  });

  it('a flawless brand-new monthly goal (only the current month met) is well short of 100', () => {
    // The regression this session's PERIOD_WINDOW split exists to soften: a
    // goal with history only in the current period still can't show 100%
    // (the other periods in the window are genuinely unmet), but a shorter
    // monthly window means it climbs there much faster than a 6-month one.
    const value = percentValue(monthly(1, [TODAY]), TODAY);
    expect(value).toBeCloseTo(Math.round((PERIOD_WINDOW.monthly / ((PERIOD_WINDOW.monthly * (PERIOD_WINDOW.monthly + 1)) / 2)) * 100), 0);
    expect(value).toBeGreaterThan(0);
    expect(value).toBeLessThan(100);
  });

  it('no entries at all returns 0', () => {
    expect(percentValue(weekly(3, []), TODAY)).toBe(0);
    expect(percentValue(monthly(4, []), TODAY)).toBe(0);
  });

  it('recent periods count more than older ones (recency weighting)', () => {
    // Same achievement — exactly one fully-met period, still inside the six-
    // period window — placed at opposite ends. The recent placement must score
    // higher. TODAY - 5 weeks (35 days) lands in the window's oldest period.
    const oldMet    = weekly(1, ['2026-07-08']); // the oldest period in the window relative to TODAY
    const recentMet = weekly(1, [TODAY]);        // TODAY's own (current) period
    const oldScore    = percentValue(oldMet, TODAY);
    const recentScore = percentValue(recentMet, TODAY);
    expect(oldScore).toBeGreaterThan(0); // confirms it landed inside the window at all
    expect(recentScore).toBeGreaterThan(oldScore);
  });
});

describe('tracking — percentValue (decreasing), pinned to a fixed "today"', () => {
  const TODAY = '2026-08-10'; // Monday — same convention as the frequency weighted-average suite above

  function sevenDaysFrom(mondayIso) {
    const [y, m, d] = mondayIso.split('-').map(Number);
    return Array.from({ length: 7 }, (_, i) => {
      const dt = new Date(y, m - 1, d + i);
      return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    });
  }
  function mondayMinusWeeks(mondayIso, weeksAgo) {
    const [y, m, d] = mondayIso.split('-').map(Number);
    const dt = new Date(y, m - 1, d - weeksAgo * 7);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  }
  function mondayOf(dateIso) {
    const [y, m, d] = dateIso.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    dt.setDate(dt.getDate() - ((dt.getDay() + 6) % 7)); // Mon=0..Sun=6
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  }

  it('no slips at all returns 100', () => {
    expect(percentValue(decreasing(0, []), TODAY)).toBe(100);
  });

  it('a fully-slipped week 5 weeks ago costs far less than the same fully-slipped week right now (the doubling recency curve)', () => {
    // Evaluated on the Sunday of the current week (fully elapsed) specifically
    // so the elapsed-day correction (see the describe block further below) is
    // a no-op here — this isolates the recency curve on its own, the same
    // clean comparison as the original version of this test.
    const SUNDAY = '2026-08-16'; // the Sunday ending TODAY's own ISO week
    const currentMonday = mondayOf(SUNDAY);
    const oldBadWeek = decreasing(0, sevenDaysFrom(mondayMinusWeeks(currentMonday, 5))); // oldest of the 6 tracked weeks
    const recentBadWeek = decreasing(0, sevenDaysFrom(currentMonday)); // current week, all 7 days already elapsed
    const oldScore = percentValue(oldBadWeek, SUNDAY);
    const recentScore = percentValue(recentBadWeek, SUNDAY);
    // weights are 1,2,4,8,16,32 (sum 63): a bad oldest week costs 1/63 ≈ 98,
    // a bad current week costs 32/63 ≈ 49 — not just "some" difference.
    expect(oldScore).toBe(98);
    expect(recentScore).toBe(49);
    expect(oldScore).toBeGreaterThan(recentScore);
  });

  it('slips within the allowance never cost anything, only the excess does', () => {
    const goal = decreasing(2, ['2026-08-10', '2026-08-11']); // 2 slips this week, allowance 2 → free
    expect(percentValue(goal, TODAY)).toBe(100);
  });

  it('the allowance applies per week, not once across the whole 6-week window', () => {
    const entries = [];
    for (let weeksAgo = 0; weeksAgo <= 5; weeksAgo++) {
      const week = sevenDaysFrom(mondayMinusWeeks(TODAY, weeksAgo));
      entries.push(week[0], week[1]); // 2 slips every week — 12 total across the window
    }
    expect(percentValue(decreasing(2, entries), TODAY)).toBe(100); // allowance 2/week absorbs all of them
  });

  it('a slip fully outside the 6-week window contributes nothing — recovers to 100 once it ages out', () => {
    expect(percentValue(decreasing(0, ['2026-01-05']), TODAY)).toBe(100);
  });

  it('weekly/monthly percentValue is unaffected by the decreasing-only recency curve (scope regression guard)', () => {
    // Same shape of test as the existing frequency recency-weighting test above,
    // re-run here to confirm decreasingWeightedAverage is never reached for
    // weekly/monthly — their shared linear weightedAverage is untouched.
    const oldMet = weekly(1, ['2026-07-08']);
    const recentMet = weekly(1, [TODAY]);
    expect(percentValue(recentMet, TODAY)).toBeGreaterThan(percentValue(oldMet, TODAY));
    expect(percentValue(oldMet, TODAY)).toBeGreaterThan(0);
  });
});

describe('tracking — percentValue (decreasing): current-week elapsed-day correction', () => {
  // Mon..Sun of the week containing TODAY above. Every scenario here shares
  // the same 5-fully-failed-prior-weeks base (worked through numerically
  // with the product owner before implementing) so the current week's
  // day-by-day behavior can be checked in isolation from the recency curve
  // covered by the describe block above.
  const DAYS = ['2026-08-10', '2026-08-11', '2026-08-12', '2026-08-13', '2026-08-14', '2026-08-15', '2026-08-16'];

  function priorFiveWeeksFailed() {
    const entries = [];
    for (let weeksAgo = 1; weeksAgo <= 5; weeksAgo++) {
      const d = new Date(2026, 7, 10 - weeksAgo * 7);
      for (let i = 0; i < 7; i++) {
        const day = new Date(d.getFullYear(), d.getMonth(), d.getDate() + i);
        entries.push(`${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`);
      }
    }
    return entries;
  }

  it('failing every day this week too never raises the score — flat at the floor, not a mid-week bump', () => {
    // Without this correction, the growing weight of the current week can
    // briefly out-run a worsening fraction and make the score climb for the
    // first few days despite continued failure — this is the regression
    // guard for that. See decreasingWeightedAverage's comment for the math.
    const base = priorFiveWeeksFailed();
    for (let day = 0; day < 7; day++) {
      const entries = [...base, ...DAYS.slice(0, day + 1)];
      expect(percentValue(decreasing(0, entries), DAYS[day])).toBe(0);
    }
  });

  it('a clean current week climbs smoothly across the week, never jumping straight to the fully-elapsed value', () => {
    const entries = priorFiveWeeksFailed();
    const scores = DAYS.map(day => percentValue(decreasing(0, entries), day));
    expect(scores).toEqual([13, 23, 31, 37, 42, 47, 51]); // Monday -> Sunday
    for (let i = 1; i < scores.length; i++) expect(scores[i]).toBeGreaterThan(scores[i - 1]);
  });

  it('a single Monday slip drops the score immediately, then recovers every clean day after, converging to the standard formula by Sunday', () => {
    const entries = [...priorFiveWeeksFailed(), DAYS[0]]; // only Monday ever slips
    const scores = DAYS.map(day => percentValue(decreasing(0, entries), day));
    expect(scores[0]).toBe(0); // Monday's own slip
    for (let i = 1; i < scores.length; i++) expect(scores[i]).toBeGreaterThan(scores[i - 1]); // recovers every day after
    // By Sunday the week is fully elapsed (elapsedDays=7), so the correction
    // is a no-op and this matches exactly what PERIOD_FRACTION.decreasing
    // alone would give a closed "1 slip this week" period: weights
    // 1,2,4,8,16,32 (sum 63), current week fraction 6/7 -> (6/7*32)/63 ≈ 43.5%.
    expect(scores[scores.length - 1]).toBe(44);
  });

  it('a new slip mid-week causes a visible drop, never a rise, even in the middle of an otherwise-clean recovery', () => {
    const base = priorFiveWeeksFailed();
    const wedScore = percentValue(decreasing(0, base), DAYS[2]); // clean through Wednesday
    const thuScore = percentValue(decreasing(0, [...base, DAYS[3]]), DAYS[3]); // slips Thursday
    expect(thuScore).toBeLessThan(wedScore);
  });
});

describe('tracking — percentValue / countdownValue (countdown), pinned to a fixed "today"', () => {
  it('no startDate and/or no dueDate reads as 0% — a goal mid-switch-to-countdown, not yet fully configured', () => {
    expect(percentValue({ dueDate: '2026-12-31', tracking: { type: 'countdown' } }, '2026-06-01')).toBe(0);
    expect(percentValue({ tracking: { type: 'countdown', startDate: '2026-01-01' } }, '2026-06-01')).toBe(0);
    expect(percentValue(countdown(undefined, undefined), '2026-06-01')).toBe(0);
  });

  it('halfway between start and due reads 50%, routed through percentValue exactly like countdownValue itself', () => {
    const goal = countdown('2026-01-01', '2026-12-31'); // 364 days apart
    const half = '2026-07-02'; // 182 days after start — exactly half of 364
    expect(countdownValue(goal, half)).toBe(50);
    expect(percentValue(goal, half)).toBe(50);
  });

  it('today before the start date clamps to 0%, never negative', () => {
    const goal = countdown('2026-06-01', '2026-12-31');
    expect(countdownValue(goal, '2026-01-01')).toBe(0);
  });

  it('today at or after the due date clamps to 100%, never over', () => {
    const goal = countdown('2026-01-01', '2026-06-30');
    expect(countdownValue(goal, '2026-06-30')).toBe(100);
    expect(countdownValue(goal, '2026-12-31')).toBe(100); // well past due — still just 100, not >100
  });

  it('start date on or after the due date (misconfigured) never divides by zero — resolves by whether today has reached the due date', () => {
    const sameDay = countdown('2026-06-30', '2026-06-30');
    expect(countdownValue(sameDay, '2026-01-01')).toBe(0);
    expect(countdownValue(sameDay, '2026-06-30')).toBe(100);
    const inverted = countdown('2026-12-31', '2026-01-01'); // start after due
    expect(countdownValue(inverted, '2025-06-01')).toBe(0);  // today before the (already-passed) due date
    expect(countdownValue(inverted, '2026-06-01')).toBe(100); // today after due — reads complete regardless of the nonsensical start
  });

  it('today exactly on the start date reads 0%, not a rounding artifact above 0', () => {
    const goal = countdown('2026-01-01', '2026-12-31');
    expect(countdownValue(goal, '2026-01-01')).toBe(0);
  });
});

describe('tracking — countdownDaysRemaining', () => {
  it('no dueDate returns null, distinct from 0 — "not yet configured" vs. "due today"', () => {
    expect(countdownDaysRemaining({ tracking: { type: 'countdown' } }, '2026-06-01')).toBeNull();
  });

  it('counts whole days remaining until the due date', () => {
    const goal = countdown('2026-01-01', '2026-06-30');
    expect(countdownDaysRemaining(goal, '2026-06-01')).toBe(29);
  });

  it('due today reads 0', () => {
    const goal = countdown('2026-01-01', '2026-06-30');
    expect(countdownDaysRemaining(goal, '2026-06-30')).toBe(0);
  });

  it('overdue (due date in the past) floors at 0, never negative', () => {
    const goal = countdown('2026-01-01', '2026-06-30');
    expect(countdownDaysRemaining(goal, '2026-12-31')).toBe(0);
  });
});

describe('tracking — daycount', () => {
  function dayCount(target, entries = []) {
    return { tracking: { type: 'daycount', target, entries } };
  }

  it('percentValue is simply logged days over the target', () => {
    expect(percentValue(dayCount(50, ['2026-01-01', '2026-01-02']), '2026-06-01')).toBe(4);
    expect(percentValue(dayCount(4, ['2026-01-01']), '2026-06-01')).toBe(25);
  });

  it('caps at 100 once the target is passed, never reports more', () => {
    const entries = Array.from({ length: 6 }, (_, i) => `2026-01-0${i + 1}`);
    expect(percentValue(dayCount(4, entries), '2026-06-01')).toBe(100);
  });

  it('an entry from months ago counts exactly as much as today\'s — no recency weighting', () => {
    const old = dayCount(10, ['2026-01-05', '2026-01-06']);
    const recent = dayCount(10, ['2026-05-30', '2026-05-31']);
    expect(percentValue(old, '2026-06-01')).toBe(percentValue(recent, '2026-06-01'));
  });

  it('is unaffected by the date it is read on — there is no window to slide', () => {
    const goal = dayCount(10, ['2026-01-05', '2026-01-06', '2026-01-07']);
    expect(percentValue(goal, '2026-01-07')).toBe(30);
    expect(percentValue(goal, '2029-12-31')).toBe(30);
  });

  it('an unconfigured target reads 0 rather than dividing by zero', () => {
    expect(dayCountValue({ tracking: { type: 'daycount', entries: ['2026-01-01'] } })).toBe(0);
    expect(dayCountValue({ tracking: { type: 'daycount', target: 0, entries: ['2026-01-01'] } })).toBe(0);
  });

  it('no entries yet reads 0', () => {
    expect(percentValue(dayCount(50), '2026-06-01')).toBe(0);
  });

  it('is an entry type (tap/hold toggles a day, Fix-a-day applies)', () => {
    expect(isEntryType('daycount')).toBe(true);
    expect(isEntryBased(dayCount(50))).toBe(true);
    expect(isDayCount(dayCount(50))).toBe(true);
  });

  it('is NOT a frequency type — it has no period, so it must never reach the dot-strip', () => {
    expect(isFrequency(dayCount(50))).toBe(false);
    expect(isDecreasing(dayCount(50))).toBe(false);
    expect(isCountdown(dayCount(50))).toBe(false);
  });

  it('has no period config at all — feeding it to the period machinery would invent a cadence', () => {
    expect(PERIOD_WINDOW.daycount).toBeUndefined();
    expect(DOT_WINDOW.daycount).toBeUndefined();
  });

  it('shares logEntry/unlogEntry/isLoggedOn unchanged with every other entry type', () => {
    let goal = dayCount(50);
    goal = logEntry(goal, '2026-06-01');
    expect(isLoggedOn(goal, '2026-06-01')).toBe(true);
    expect(percentValue(goal, '2026-06-01')).toBe(2);
    goal = logEntry(goal, '2026-06-01'); // same day twice is a no-op
    expect(goal.tracking.entries).toEqual(['2026-06-01']);
    goal = unlogEntry(goal, '2026-06-01');
    expect(percentValue(goal, '2026-06-01')).toBe(0);
  });

  it('DEFAULT_TARGET.daycount is 50', () => {
    expect(DEFAULT_TARGET.daycount).toBe(50);
  });
});

describe('tracking — percentValue (decreasing): the allowance refills weekly', () => {
  const currentMonday = '2026-08-10'; // matches TODAY in the describe blocks above
  const SUNDAY = '2026-08-16'; // fully-elapsed current week, avoids the elapsed-day correction

  function sevenDaysFrom(mondayIso) {
    const [y, m, d] = mondayIso.split('-').map(Number);
    return Array.from({ length: 7 }, (_, i) => {
      const dt = new Date(y, m - 1, d + i);
      return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    });
  }
  function mondayMinusWeeks(mondayIso, weeksAgo) {
    const [y, m, d] = mondayIso.split('-').map(Number);
    const dt = new Date(y, m - 1, d - weeksAgo * 7);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  }

  it('a full allowance spent one week is free again the next', () => {
    const earlierWeek = sevenDaysFrom(mondayMinusWeeks(currentMonday, 3));
    const currentWeek = sevenDaysFrom(currentMonday);
    // 2 slips (the whole allowance) in an earlier week, 1 more in the current
    // one — neither week goes over, so the score is untouched.
    expect(percentValue(decreasing(2, [earlierWeek[0], earlierWeek[1], currentWeek[0]]), SUNDAY)).toBe(100);
  });

  // A pooled multi-week allowance was removed: its blocks were tiled
  // backwards from whatever date was being viewed, so a week's clean/over
  // status changed depending on when you looked. A stray allowancePeriod
  // left on an old record is simply ignored.
  it('ignores a leftover allowancePeriod field entirely', () => {
    const entries = [0, 1, 2].map(w => sevenDaysFrom(mondayMinusWeeks(currentMonday, w))[0]);
    const plain = { tracking: { type: 'decreasing', target: 1, entries } };
    const stale = { tracking: { type: 'decreasing', target: 1, entries, allowancePeriod: '4weeks' } };
    expect(percentValue(stale, SUNDAY)).toBe(percentValue(plain, SUNDAY));
  });

  it('no slips at all still scores 100 — an empty budget has nothing to spend', () => {
    expect(percentValue(decreasing(2, []), SUNDAY)).toBe(100);
  });
});

describe('tracking — weekDayStates / recentWeekStates', () => {
  const TODAY = '2026-08-10'; // Monday

  it('always returns the 7 days of the week, Monday first, in chronological order', () => {
    const days = weekDayStates(decreasing(0, []), TODAY, 0);
    expect(days).toHaveLength(7);
    expect(days.map(d => d.iso)).toEqual([
      '2026-08-10', '2026-08-11', '2026-08-12', '2026-08-13', '2026-08-14', '2026-08-15', '2026-08-16',
    ]);
  });

  it('no entries -> every day is clean', () => {
    const days = weekDayStates(decreasing(1, []), TODAY, 0);
    expect(days.every(d => d.state === 'clean')).toBe(true);
  });

  it('ranks slips chronologically against the allowance: first N within, the rest over', () => {
    const goal = decreasing(2, ['2026-08-10', '2026-08-12', '2026-08-14']); // Mon, Wed, Fri
    const days = weekDayStates(goal, TODAY, 0);
    expect(days.find(d => d.iso === '2026-08-10').state).toBe('within'); // 1st slip
    expect(days.find(d => d.iso === '2026-08-12').state).toBe('within'); // 2nd slip
    expect(days.find(d => d.iso === '2026-08-14').state).toBe('over');   // 3rd slip, past allowance
    expect(days.find(d => d.iso === '2026-08-11').state).toBe('clean');
  });

  it('backfilling an earlier slip re-ranks a later one from within to over (allowance is spent chronologically)', () => {
    const before = decreasing(2, ['2026-08-12', '2026-08-14']); // Wed, Fri — both within (allowance 2)
    const beforeDays = weekDayStates(before, TODAY, 0);
    expect(beforeDays.find(d => d.iso === '2026-08-14').state).toBe('within');

    const backfilled = decreasing(2, ['2026-08-11', '2026-08-12', '2026-08-14']); // add Tue, earlier than both
    const afterDays = weekDayStates(backfilled, TODAY, 0);
    expect(afterDays.find(d => d.iso === '2026-08-11').state).toBe('within'); // now 1st
    expect(afterDays.find(d => d.iso === '2026-08-12').state).toBe('within'); // now 2nd
    expect(afterDays.find(d => d.iso === '2026-08-14').state).toBe('over');   // bumped to 3rd
  });

  it('flags today and future days within the current week', () => {
    const days = weekDayStates(decreasing(0, []), TODAY, 0);
    expect(days.find(d => d.iso === TODAY).today).toBe(true);
    expect(days.find(d => d.iso === '2026-08-16').future).toBe(true); // Sunday, after TODAY (Monday)
    expect(days.find(d => d.iso === TODAY).future).toBe(false);
  });

  it('is correct when todayIso itself is a Sunday (still buckets into the same Mon–Sun week)', () => {
    const sunday = weekDayStates(decreasing(0, []), '2026-08-16', 0);
    const monday = weekDayStates(decreasing(0, []), '2026-08-10', 0);
    expect(sunday.map(d => d.iso)).toEqual(monday.map(d => d.iso));
  });

  it('a week before the goal existed (no entries) comes back all-clean, not a placeholder state', () => {
    const days = weekDayStates(decreasing(0, []), TODAY, 5); // oldest of the 6 tracked weeks
    expect(days.every(d => d.state === 'clean')).toBe(true);
  });

  it('recentWeekStates returns DOT_WINDOW.decreasing weeks (display), oldest first, last one matching weeksAgo=0', () => {
    const goal = decreasing(0, ['2026-08-12']); // a slip in the current week only
    const weeks = recentWeekStates(goal, TODAY);
    expect(weeks).toHaveLength(DOT_WINDOW.decreasing);
    expect(weeks[weeks.length - 1]).toEqual(weekDayStates(goal, TODAY, 0));
    expect(weeks[0]).toEqual(weekDayStates(goal, TODAY, DOT_WINDOW.decreasing - 1));
    // only the current week has the slip — every history week is clean
    expect(weeks.slice(0, -1).every(week => week.every(d => d.state === 'clean'))).toBe(true);
  });

  it('the score still reads the full PERIOD_WINDOW.decreasing (6 weeks) even though the display only shows DOT_WINDOW.decreasing (4)', () => {
    expect(DOT_WINDOW.decreasing).toBeLessThan(PERIOD_WINDOW.decreasing);
  });

  it('an earlier week never affects this one — the allowance resets every Monday', () => {
    const priorWeek = ['2026-08-03', '2026-08-04', '2026-08-05']; // 3 slips the week before
    const goal = decreasing(2, [...priorWeek, '2026-08-10']);     // + 1 slip this week
    expect(weekDayStates(goal, TODAY, 0).find(d => d.iso === '2026-08-10').state).toBe('within');
  });
});

describe('tracking — isOverAllowance', () => {
  const TODAY = '2026-08-10'; // Monday

  it('is false with no slips at all', () => {
    expect(isOverAllowance(decreasing(2, []), TODAY)).toBe(false);
  });

  it('is false exactly at the allowance — the allowance itself is free, not the boundary', () => {
    const goal = decreasing(2, ['2026-08-10', '2026-08-11']); // exactly 2 slips, allowance 2
    expect(isOverAllowance(goal, '2026-08-12')).toBe(false);
  });

  it('is true the moment a slip exceeds the allowance', () => {
    const goal = decreasing(2, ['2026-08-10', '2026-08-11', '2026-08-12']); // 3rd slip past the allowance of 2
    expect(isOverAllowance(goal, '2026-08-12')).toBe(true);
  });

  it('stays true for the rest of the week even on a day with no new entry — spent never decreases', () => {
    const goal = decreasing(1, ['2026-08-10', '2026-08-11']); // over as of Tuesday
    expect(isOverAllowance(goal, '2026-08-14')).toBe(true); // Friday, no entry logged that day
  });

  it('resets every week — a fully-spent allowance in an earlier week does not carry', () => {
    const priorWeekOver = ['2026-08-03', '2026-08-04', '2026-08-05']; // 3 slips, allowance 2, prior week
    const goal = decreasing(2, priorWeekOver);
    expect(isOverAllowance(goal, TODAY)).toBe(false); // nothing logged this week yet
  });

  describe('currentAllowanceSpent (the plain count behind isOverAllowance)', () => {
    it('is 0 with no slips at all', () => {
      expect(currentAllowanceSpent(decreasing(2, []), TODAY)).toBe(0);
    });

    it('counts only the current week\'s slips', () => {
      const goal = decreasing(5, ['2026-08-10', '2026-08-11']);
      expect(currentAllowanceSpent(goal, '2026-08-12')).toBe(2);
      // An earlier week's slips are not carried in.
      const withPrior = decreasing(5, ['2026-07-20', '2026-07-21', '2026-08-10']);
      expect(currentAllowanceSpent(withPrior, TODAY)).toBe(1);
    });
  });
});

describe('tracking — currentPeriodCount', () => {
  const TODAY = '2026-08-10';

  it('counts raw entries in the current period, uncapped by target', () => {
    const tr = weekly(2, ['2026-08-10', '2026-08-11', '2026-08-12']).tracking; // 3 entries, target 2
    expect(currentPeriodCount(tr, TODAY)).toBe(3);
  });

  it('ignores entries from other periods', () => {
    const tr = weekly(3, ['2026-07-08', '2026-08-10']).tracking; // one old, one this week
    expect(currentPeriodCount(tr, TODAY)).toBe(1);
  });

  it('is 0 when nothing logged this period', () => {
    expect(currentPeriodCount(weekly(3, []).tracking, TODAY)).toBe(0);
  });
});

describe('tracking — TARGET_LIMITS / targetLimitsFor', () => {
  it('exposes the exact clamp ranges goal-dialog\'s stepper relies on', () => {
    expect(TARGET_LIMITS).toEqual({
      weekly: [1, 7],
      monthly: [1, 31],
      decreasing: [0, 6],
      daycount: [1, 366],
    });
  });

  it('targetLimitsFor returns each type\'s plain pair', () => {
    expect(targetLimitsFor('weekly')).toEqual([1, 7]);
    expect(targetLimitsFor('monthly')).toEqual([1, 31]);
  });

  it('targetLimitsFor("daycount") reaches a full leap year — a goal lives inside one year', () => {
    expect(targetLimitsFor('daycount')).toEqual([1, 366]);
  });

  it('targetLimitsFor("decreasing") is [0, 6] — one day below the full week, so a day can still cost something', () => {
    expect(targetLimitsFor('decreasing')).toEqual([0, 6]);
  });
});

describe('tracking — decreasing constants', () => {
  it('DEFAULT_TARGET.decreasing is 0 (strict — no free slips unless configured)', () => {
    expect(DEFAULT_TARGET.decreasing).toBe(0);
  });

  it('PERIOD_WINDOW.decreasing is 6, matching weekly\'s window', () => {
    expect(PERIOD_WINDOW.decreasing).toBe(6);
  });

});

describe('tracking — dated percentage edits', () => {
  it('editing a past day leaves the goal\'s current value alone', () => {
    let g = { tracking: { type: 'percentage', value: 0, history: [] } };
    g = setPercent(g, 60, '2026-05-01');
    g = setPercent(g, 42, '2026-09-24');
    const edited = setPercent(g, 5, '2026-03-01');
    // value tracks the NEWEST snapshot, so backfilling history can't drag the
    // goal's present percentage backwards.
    expect(edited.tracking.value).toBe(42);
    expect(edited.tracking.history[0]).toEqual({ date: '2026-03-01', value: 5 });
  });

  it('a second edit on the same day replaces the first', () => {
    let g = { tracking: { type: 'percentage', value: 0, history: [] } };
    g = setPercent(g, 55, '2026-08-25');
    g = setPercent(g, 5, '2026-08-25');
    expect(g.tracking.history).toEqual([{ date: '2026-08-25', value: 5 }]);
  });

  it('clearing a day removes only that record', () => {
    let g = { tracking: { type: 'percentage', value: 0, history: [] } };
    g = setPercent(g, 60, '2026-05-01');
    g = setPercent(g, 42, '2026-09-24');
    const cleared = clearPercentAt(g, '2026-05-01');
    expect(cleared.tracking.history).toEqual([{ date: '2026-09-24', value: 42 }]);
    expect(cleared.tracking.value).toBe(42);
  });

  it('clearing the newest record drops the value back to the previous one', () => {
    let g = { tracking: { type: 'percentage', value: 0, history: [] } };
    g = setPercent(g, 60, '2026-05-01');
    g = setPercent(g, 42, '2026-09-24');
    expect(clearPercentAt(g, '2026-09-24').tracking.value).toBe(60);
  });

  it('clearing the last remaining record leaves nothing recorded', () => {
    let g = setPercent({ tracking: { type: 'percentage', value: 0, history: [] } }, 60, '2026-05-01');
    const empty = clearPercentAt(g, '2026-05-01');
    expect(empty.tracking.history).toEqual([]);
    expect(empty.tracking.value).toBe(0);
  });
});


describe('tracking — aggregate type', () => {
  const agg = extra => ({ id: 'a', title: 'A', tags: [], tracking: { type: 'aggregate', ...extra } });

  it('percentValue reads the stored aggValue', () => {
    expect(percentValue(agg({ aggValue: 38 }))).toBe(38);
  });

  it('reads 0 before the reconciler has ever run', () => {
    expect(percentValue(agg({ members: [] }))).toBe(0);
  });

  it('ignores dormant entries left over from a previous type', () => {
    // The real hazard: without an explicit branch this would fall through to
    // weightedAverage and be scored as a weekly goal from stale entries.
    const goal = agg({ aggValue: 38, target: 3, entries: ['2026-10-01', '2026-10-02', '2026-10-03'] });
    expect(percentValue(goal)).toBe(38);
  });

  it('is recognised by isAggregate and by no other predicate', () => {
    const goal = agg({ aggValue: 10 });
    expect(isAggregate(goal)).toBe(true);
    expect(isFrequency(goal)).toBe(false);
    expect(isEntryBased(goal)).toBe(false);
    expect(isDecreasing(goal)).toBe(false);
    expect(isCountdown(goal)).toBe(false);
    expect(isDayCount(goal)).toBe(false);
  });

  it('has no target limits — it has no target concept', () => {
    expect(targetLimitsFor('aggregate')).toBeUndefined();
    expect(isEntryType('aggregate')).toBe(false);
  });
});

// ── The urgency gate ──────────────────────────────────────────────────────
// Regression cover for the two types whose 100% does NOT mean "achieved".
// Before isActiveForUrgency existed, every urgency consumer gated on a bare
// `percentValue(goal) < 100`, which switched a countdown's and an Avoid
// goal's deadline off exactly when it mattered — see the function's own doc.
describe('tracking — completesByScore / isActiveForUrgency', () => {
  const dated = (tracking, dueDate) => ({ id: 'g', title: 'g', dueDate, tracking });

  it('treats percentage, weekly, monthly, daycount and aggregate as completing by score', () => {
    for (const type of ['percentage', 'weekly', 'monthly', 'daycount', 'aggregate']) {
      expect(completesByScore({ tracking: { type } })).toBe(true);
    }
  });

  it('treats countdown and decreasing as never completing by score', () => {
    expect(completesByScore({ tracking: { type: 'countdown' } })).toBe(false);
    expect(completesByScore({ tracking: { type: 'decreasing' } })).toBe(false);
  });

  it('keeps a countdown active ON its due date, at 100%', () => {
    const g = dated({ type: 'countdown', startDate: '2026-01-01' }, '2026-06-01');
    expect(percentValue(g, '2026-06-01')).toBe(100);
    expect(isActiveForUrgency(g, '2026-06-01')).toBe(true);
  });

  it('treats a countdown PAST its due date as finished, never overdue', () => {
    // A countdown's date is the type's subject, not a commitment it can
    // miss — reaching it is the countdown succeeding. So it is due, then
    // done; it must never go overdue / full-row red.
    const g = dated({ type: 'countdown', startDate: '2026-01-01' }, '2026-06-01');
    expect(isActiveForUrgency(g, '2026-06-02')).toBe(false);
    expect(isActiveForUrgency(g, '2026-09-01')).toBe(false);
  });

  it('treats an Avoid goal past its due date as finished too', () => {
    // The committed window ended. Its real failure signal is the weekly
    // allowance, which frequencyRowUrgencyOf finds without any due date.
    const g = dated({ type: 'decreasing', target: 2, entries: [] }, '2026-06-01');
    expect(isActiveForUrgency(g, '2026-06-01')).toBe(true);
    expect(isActiveForUrgency(g, '2026-06-02')).toBe(false);
  });

  it('keeps a DATELESS countdown or Avoid goal active indefinitely', () => {
    // The common case for Avoid goals — this is what keeps allowance-failure
    // red working for them.
    expect(isActiveForUrgency({ tracking: { type: 'decreasing', target: 2, entries: [] } }, '2026-06-02')).toBe(true);
    expect(isActiveForUrgency({ tracking: { type: 'countdown' } }, '2026-06-02')).toBe(true);
  });

  it('keeps a countdown active through the rounding window BEFORE its due date', () => {
    // percentValue rounds, so a long span reads 100 a day or more early —
    // the original bug silenced today AND tomorrow on year-long countdowns.
    const g = dated({ type: 'countdown', startDate: '2026-01-01' }, '2027-01-01');
    expect(percentValue(g, '2026-12-31')).toBe(100); // 100% a day early
    expect(isActiveForUrgency(g, '2026-12-31')).toBe(true);
  });

  it('keeps an Avoid goal active at 100% — within allowance is its healthy resting state', () => {
    const g = dated({ type: 'decreasing', target: 2, entries: [] }, '2026-08-12');
    expect(percentValue(g, '2026-08-12')).toBe(100);
    expect(isActiveForUrgency(g, '2026-08-12')).toBe(true);
  });

  it('still deactivates a genuinely finished goal of a score-completing type', () => {
    expect(isActiveForUrgency(dated({ type: 'percentage', value: 100 }, '2026-08-12'))).toBe(false);
    expect(isActiveForUrgency(dated({ type: 'percentage', value: 99 }, '2026-08-12'))).toBe(true);
    const done = dated({ type: 'daycount', target: 2, entries: ['2026-01-01', '2026-01-02'] }, '2026-08-12');
    expect(isActiveForUrgency(done, '2026-08-12')).toBe(false);
  });
});

describe('tracking — resetProgress', () => {
  it('clears entries for an entry-based goal, leaving the target behind', () => {
    const g = weekly(3, ['2026-06-01', '2026-06-03']);
    const out = resetProgress(g);
    expect(out.tracking.entries).toEqual([]);
    expect(out.tracking.target).toBe(3);
    expect(out.tracking.type).toBe('weekly');
  });

  it('clears both value and history for a percentage goal', () => {
    const g = setPercent(setPercent(pct(0), 40, '2026-06-01'), 70, '2026-06-02');
    expect(percentValue(g)).toBe(70);
    const out = resetProgress(g);
    expect(out.tracking.value).toBe(0);
    expect(out.tracking.history).toEqual([]);
    expect(percentValue(out)).toBe(0);
  });

  it('clears the dormant side too, so switching type back cannot resurrect it', () => {
    // A goal that has been a percentage and a weekly at different points
    // carries both — a reset that only cleared the live one would silently
    // restore the other on the next type switch.
    const g = { tracking: { type: 'percentage', value: 80, history: [{ date: '2026-06-01', value: 80 }],
                            target: 3, entries: ['2026-06-01'] } };
    const out = resetProgress(g);
    expect(out.tracking.entries).toEqual([]);
    expect(out.tracking.history).toEqual([]);
    expect(out.tracking.value).toBe(0);
  });

  it('leaves everything that defines the goal rather than records it', () => {
    const g = { id: 'a', title: 'Run', notes: 'n', tags: ['fit'], color: '#abc', dueDate: '2026-12-31',
                tracking: { type: 'weekly', target: 5, entries: ['2026-06-01'], reminderDays: ['mon', 'wed'] } };
    const out = resetProgress(g);
    expect(out).toMatchObject({
      id: 'a', title: 'Run', notes: 'n', tags: ['fit'], color: '#abc', dueDate: '2026-12-31',
    });
    expect(out.tracking.target).toBe(5);
    expect(out.tracking.reminderDays).toEqual(['mon', 'wed']);
  });

  it('does not touch aggValue — reconcileAggregates rewrites it from the members', () => {
    const g = { tracking: { type: 'aggregate', members: [{ year: '2026', section: 'focus', goalId: 'x' }], aggValue: 42 } };
    expect(resetProgress(g).tracking.aggValue).toBe(42);
  });

  it('does not mutate the goal it is given', () => {
    const g = weekly(3, ['2026-06-01']);
    resetProgress(g);
    expect(g.tracking.entries).toEqual(['2026-06-01']);
  });

  it('returns the goal untouched when there is no tracking at all', () => {
    const g = { id: 'a', title: 'Run' };
    expect(resetProgress(g)).toBe(g);
  });
});

describe('tracking — hasResettableProgress', () => {
  it('is true for every type that records progress of its own', () => {
    expect(hasResettableProgress(pct(50))).toBe(true);
    expect(hasResettableProgress(weekly(3, []))).toBe(true);
    expect(hasResettableProgress(monthly(4, []))).toBe(true);
    expect(hasResettableProgress(decreasing(1, []))).toBe(true);
    expect(hasResettableProgress({ tracking: { type: 'daycount', target: 50, entries: [] } })).toBe(true);
  });

  it('is false for countdown and aggregate, whose values are derived', () => {
    // Countdown reads startDate -> dueDate; aggregate reads its members. A
    // switch for either would visibly do nothing.
    expect(hasResettableProgress(countdown('2026-01-01', '2026-12-31'))).toBe(false);
    expect(hasResettableProgress({ tracking: { type: 'aggregate', members: [] } })).toBe(false);
  });

  it('is false when there is no tracking at all', () => {
    expect(hasResettableProgress({ id: 'a' })).toBe(false);
    expect(hasResettableProgress(undefined)).toBe(false);
  });
});
