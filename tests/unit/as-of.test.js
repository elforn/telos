import { describe, it, expect } from 'vitest';
import { freezeDateFor, asOfFor, asOfForGoal, isYearClosed } from '../../app/utils/as-of.js';
import { percentValue, dayCountValue } from '../../app/utils/tracking.js';

const goal = (type, extra = {}) => ({ id: 'g', tracking: { type, ...extra } });

describe('freezeDateFor', () => {
  it('freezes week-scored types at the last Sunday wholly inside the year', () => {
    expect(freezeDateFor(2026, 'weekly')).toBe('2026-12-27');     // Dec 31 is a Thursday
    expect(freezeDateFor(2026, 'decreasing')).toBe('2026-12-27');
    expect(freezeDateFor(2025, 'weekly')).toBe('2025-12-28');     // Wednesday
    expect(freezeDateFor(2027, 'weekly')).toBe('2027-12-26');     // Friday
  });

  it('keeps the whole year when Dec 31 is itself a Sunday', () => {
    expect(freezeDateFor(2028, 'weekly')).toBe('2028-12-31');
  });

  it('freezes every other type at Dec 31', () => {
    for (const type of ['monthly', 'percentage', 'countdown', 'daycount', 'aggregate', undefined]) {
      expect(freezeDateFor(2026, type)).toBe('2026-12-31');
    }
  });

  it('has nothing to clamp to for a non-year key', () => {
    expect(freezeDateFor('capstone', 'weekly')).toBeNull();
    expect(freezeDateFor(undefined, 'weekly')).toBeNull();
  });
});

describe('isYearClosed', () => {
  it('measures against Dec 31, not the (earlier) week freeze date', () => {
    // The trap this exists to avoid: Dec 28–31 are past freezeDateFor's own
    // Sunday, and must still count as a running year.
    expect(isYearClosed(2026, '2026-12-27')).toBe(false);
    expect(isYearClosed(2026, '2026-12-28')).toBe(false);
    expect(isYearClosed(2026, '2026-12-31')).toBe(false);
    expect(isYearClosed(2026, '2027-01-01')).toBe(true);
  });

  it('a future year is not closed', () => {
    expect(isYearClosed(2028, '2026-07-04')).toBe(false);
  });
});

describe('asOfFor', () => {
  it('reads live for the whole year the goal belongs to', () => {
    expect(asOfFor(2026, 'weekly', '2026-06-01')).toBe('2026-06-01');
    expect(asOfFor(2026, 'weekly', '2026-12-31')).toBe('2026-12-31'); // stub days still count
  });

  it('reads frozen from Jan 1 onwards, forever', () => {
    expect(asOfFor(2026, 'weekly', '2027-01-01')).toBe('2026-12-27');
    expect(asOfFor(2026, 'weekly', '2027-07-04')).toBe('2026-12-27');
    expect(asOfFor(2026, 'weekly', '2031-01-01')).toBe('2026-12-27');
    expect(asOfFor(2026, 'monthly', '2027-07-04')).toBe('2026-12-31');
  });

  it('leaves a future year live — no not-yet-started special case', () => {
    expect(asOfFor(2028, 'weekly', '2026-07-04')).toBe('2026-07-04');
  });

  it('asOfForGoal reads the type off the goal', () => {
    expect(asOfForGoal(2026, goal('weekly'), '2027-07-04')).toBe('2026-12-27');
    expect(asOfForGoal(2026, goal('monthly'), '2027-07-04')).toBe('2026-12-31');
    expect(asOfForGoal(2026, undefined, '2027-07-04')).toBe('2026-12-31');
  });
});

// The whole point of the module, asserted end-to-end against the scorers.
describe('a closed year holds its score', () => {
  const entries = ['2026-12-21', '2026-12-23', '2026-12-25']; // 3 of 3 in the final full week

  it('a weekly goal decays to 0 read live, and holds read as-of', () => {
    const g = goal('weekly', { target: 3, entries });
    expect(percentValue(g, '2027-07-04')).toBe(0);
    const frozen = percentValue(g, asOfForGoal(2026, g, '2026-12-27'));
    expect(percentValue(g, asOfForGoal(2026, g, '2027-07-04'))).toBe(frozen);
    expect(frozen).toBeGreaterThan(0);
  });

  it('an Avoid goal inflates to 100 read live, and holds read as-of', () => {
    const slips = ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24'];
    const g = goal('decreasing', { target: 0, entries: slips });
    expect(percentValue(g, '2027-07-04')).toBe(100);
    const frozen = percentValue(g, asOfForGoal(2026, g, '2026-12-27'));
    expect(percentValue(g, asOfForGoal(2026, g, '2027-07-04'))).toBe(frozen);
    expect(frozen).toBeLessThan(100);
  });

  it('a day-count goal stops accruing days logged after the year', () => {
    const g = goal('daycount', { target: 10, entries: [...entries, '2027-02-01', '2027-02-02'] });
    expect(dayCountValue(g, '2027-07-04')).toBe(50);
    expect(dayCountValue(g, asOfForGoal(2026, g, '2027-07-04'))).toBe(30);
  });

  it('a countdown stops advancing once the year is over', () => {
    const g = { id: 'g', dueDate: '2027-06-01', tracking: { type: 'countdown', startDate: '2026-01-01' } };
    expect(percentValue(g, '2027-07-04')).toBe(100);
    expect(percentValue(g, asOfForGoal(2026, g, '2027-07-04'))).toBeLessThan(100);
  });
});

// A UI-tier component mounted without a year (tests, a picker row with no
// year to hand) must read live today, not freeze. Number(null) is 0, so a
// naive numeric coercion here reads "year 0", which is closed forever and
// froze every such goal's score to 0%.
describe('an absent or implausible year never clamps', () => {
  for (const year of [null, undefined, '', 'capstone', NaN, 0, 1899, 2501, 20.5]) {
    it(`${JSON.stringify(year)} reads live today`, () => {
      expect(asOfFor(year, 'weekly', '2027-07-04')).toBe('2027-07-04');
      expect(freezeDateFor(year, 'weekly')).toBeNull();
      expect(isYearClosed(year, '2027-07-04')).toBe(false);
    });
  }

  it('accepts a year as a string, the shape store keys actually have', () => {
    expect(asOfFor('2026', 'weekly', '2027-07-04')).toBe('2026-12-27');
  });
});
