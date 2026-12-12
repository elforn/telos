// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import '../../app/strings.js';
import { septagonWedgeState, septagonTodayBoundary } from '../../app/components/goal-item/goal-item.js';
import { _resetDeleteGuard } from '../../app/utils/delete-ghost-guard.js';

// These specs fake prefers-reduced-motion by replacing window.matchMedia. Two
// things make that leak: the assignment is direct (so vitest's own stub
// bookkeeping can't undo it), and the fake answers `matches` the same way for
// every query — so a `matches: true` left behind reports reduced-motion ON to
// whatever runs next in the same worker.
//
// It escaped this file. Vitest shares one global per worker, and the last
// assignment here is `matches: true`, so _lib/modules/toast/toast.test.js could
// load into that worker and take toast.js's reducedMotion() early-return —
// removing the element without the swipe-out transform, failing on
// translateX(150px) vs translateX(120%). That is the intermittent CI failure
// that blocked the 3.5.0 deploy: it only fails when the scheduler happens to
// put the two files in the same worker in that order.
let _realMatchMedia;
beforeEach(() => { _realMatchMedia = window.matchMedia; });
afterEach(() => { window.matchMedia = _realMatchMedia; });


// The gestures mixin's hold fires at a real 500ms (LONG_PRESS_DELAY), on a
// real timer. A 600ms budget left only 100ms of headroom, which this suite
// exceeds under parallel load — these tests passed alone and failed
// intermittently in a full run. The wait is a ceiling, not an assertion: the
// expectations still require exactly one event and no scrub, so a generous
// ceiling removes the load sensitivity without weakening anything.
const HOLD_WAIT = 2000;

HTMLElement.prototype.setPointerCapture    = () => {};
HTMLElement.prototype.releasePointerCapture = () => {};

function mount(goal = { id: 'g1', title: 'Test goal', tracking: { type: 'percentage', value: 0 } }) {
  const el = document.createElement('goal-item');
  document.body.appendChild(el);
  el.goal = goal;
  return el;
}

function isoDaysFromNow(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Two dates guaranteed to fall in the same ISO week (Mon–Sun) as each other
// and as "today", regardless of which day of the week the suite happens to
// run on — unlike isoDaysFromNow(0) + isoDaysFromNow(-1), which cross a week
// boundary (and silently under-count the current period) whenever today is
// a Monday.
function isoDaysFromWeekStart(days) {
  const d = new Date();
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + days); // Mon=0..Sun=6
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// A date `months` calendar-months before "now", pinned to day 15 so the
// month arithmetic can't roll over into a different month than intended
// (e.g. Jan 31 minus 1 month landing on Mar 3) — monthKey only ever reads
// year+month, so the exact day is irrelevant beyond avoiding that rollover.
function isoMonthsAgo(months) {
  const d = new Date();
  d.setDate(15);
  d.setMonth(d.getMonth() - months);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

afterEach(() => { document.body.innerHTML = ''; _resetDeleteGuard(); });

describe('goal-item — structure', () => {
  it('renders a bar with the goal title', () => {
    const el = mount();
    expect(el.shadowRoot.querySelector('.title').textContent).toBe('Test goal');
  });

  it('renders fill width matching percentage', () => {
    const el = mount({ id: 'g1', title: 'Run', tracking: { type: 'percentage', value: 40 } });
    expect(el.shadowRoot.querySelector('.fill').style.width).toBe('40%');
  });

  it('shows 0% fill when no goal set', () => {
    const el = document.createElement('goal-item');
    document.body.appendChild(el);
    expect(el.shadowRoot.querySelector('.fill').style.width).toBe('0%');
  });

  it('updates when goal prop changes', () => {
    const el = mount({ id: 'g1', title: 'First', tracking: { type: 'percentage', value: 10 } });
    el.goal = { id: 'g1', title: 'Updated', tracking: { type: 'percentage', value: 50 } };
    expect(el.shadowRoot.querySelector('.title').textContent).toBe('Updated');
    expect(el.shadowRoot.querySelector('.fill').style.width).toBe('50%');
  });

  it('renders a delete button', () => {
    const el = mount();
    expect(el.shadowRoot.querySelector('#delete-btn')).not.toBeNull();
  });

  it('delete button contains an svg icon', () => {
    const el = mount();
    expect(el.shadowRoot.querySelector('#delete-btn svg')).not.toBeNull();
  });
});

describe('goal-item — deadline urgency', () => {
  const failed = el => el.hasAttribute('data-failed');

  it('is none when there is no dueDate', () => {
    expect(mount().dataset.urgency).toBe('none');
  });

  it('classifies the buckets by how soon the deadline is', () => {
    // No frequency component on a percentage goal, so data-urgency (icon,
    // dialog-facing) and data-failed (row) always agree here — a lapsed
    // dueDate is both 'overdue' and Failed at once, nothing to diverge.
    const overdue = mount({ id: 'g1', title: 'Goal', tracking: { type: 'percentage', value: 40 }, dueDate: isoDaysFromNow(-1) });
    expect(overdue.dataset.urgency).toBe('overdue');
    expect(failed(overdue)).toBe(true);
    expect(mount({ id: 'g1', title: 'Goal', tracking: { type: 'percentage', value: 40 }, dueDate: isoDaysFromNow(0) }).dataset.urgency).toBe('today');
    expect(mount({ id: 'g1', title: 'Goal', tracking: { type: 'percentage', value: 40 }, dueDate: isoDaysFromNow(5) }).dataset.urgency).toBe('week');
    expect(mount({ id: 'g1', title: 'Goal', tracking: { type: 'percentage', value: 40 }, dueDate: isoDaysFromNow(20) }).dataset.urgency).toBe('month');
    expect(mount({ id: 'g1', title: 'Goal', tracking: { type: 'percentage', value: 40 }, dueDate: isoDaysFromNow(60) }).dataset.urgency).toBe('far');
  });

  it('is none when complete, even with a past deadline', () => {
    expect(mount({ id: 'g1', title: 'Goal', tracking: { type: 'percentage', value: 100 }, dueDate: isoDaysFromNow(-1) }).dataset.urgency).toBe('none');
  });

  it('computes urgency normally when archived — matches an archived list\'s own items keeping full deadline visibility', () => {
    // Archiving hides the row from the default view (see home-page.js's own
    // filter) but doesn't erase what's actually true about the goal — an
    // archived-but-overdue goal still shows overdue/Failed wherever its row
    // is actually rendered (the Archived filter, or the Hidden-items dialog).
    const el = mount({ id: 'g1', title: 'Goal', tracking: { type: 'percentage', value: 40 }, dueDate: isoDaysFromNow(-1), archived: true });
    expect(el.dataset.urgency).toBe('overdue');
    expect(el.hasAttribute('data-failed')).toBe(true);
  });

  it('describes the urgency in the bar aria-label', () => {
    const el = mount({ id: 'g1', title: 'Goal', tracking: { type: 'percentage', value: 40 }, dueDate: isoDaysFromNow(-1) });
    expect(el.shadowRoot.querySelector('.bar').getAttribute('aria-label')).toBe('Goal, overdue');
  });

  it('uses the plain title as aria-label when there is no deadline', () => {
    const el = mount({ id: 'g1', title: 'Goal', tracking: { type: 'percentage', value: 0 } });
    expect(el.shadowRoot.querySelector('.bar').getAttribute('aria-label')).toBe('Goal');
  });

  it('updates urgency when the goal property changes', () => {
    const el = mount({ id: 'g1', title: 'Goal', tracking: { type: 'percentage', value: 0 } });
    el.goal = { id: 'g1', title: 'Goal', tracking: { type: 'percentage', value: 0 }, dueDate: isoDaysFromNow(-1) };
    expect(el.dataset.urgency).toBe('overdue');
    expect(failed(el)).toBe(true);
  });
});

describe('goal-item — deadlinesLevel gates the icon and Failed independently across off/warn/full', () => {
  const failed = el => el.hasAttribute('data-failed');

  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('defaults to \'full\' (unaffected) when the property is never set', () => {
    const el = mount({ id: 'g1', title: 'Goal', tracking: { type: 'percentage', value: 40 }, dueDate: isoDaysFromNow(-1) });
    expect(el.dataset.urgency).toBe('overdue');
    expect(failed(el)).toBe(true);
  });

  it('\'off\' suppresses a dueDate-driven overdue bucket entirely, on both the icon and the row', () => {
    const el = mount({ id: 'g1', title: 'Goal', tracking: { type: 'percentage', value: 40 }, dueDate: isoDaysFromNow(-1) });
    el.deadlinesLevel = 'off';
    expect(el.dataset.urgency).toBe('none');
    expect(failed(el)).toBe(false);
  });

  it('\'off\' also suppresses a frequency-pace-driven Failed row, not just the icon/dueDate', () => {
    vi.setSystemTime(new Date(2026, 7, 15)); // Saturday — 2 days left, target 3: unrecoverable even before logging
    const el = mount({ id: 'g1', title: 'Goal', tracking: { type: 'weekly', target: 3, value: 0, entries: [], reminderDays: 'any' } });
    expect(el.dataset.urgency).toBe('overdue'); // sanity check: real pace-driven state with no dueDate at all
    expect(failed(el)).toBe(true);
    el.deadlinesLevel = 'off';
    expect(el.dataset.urgency).toBe('none');
    expect(failed(el)).toBe(false);
  });

  it('re-suppresses on every goal update while the level stays \'off\'', () => {
    const el = mount({ id: 'g1', title: 'Goal', tracking: { type: 'percentage', value: 40 }, dueDate: isoDaysFromNow(-1) });
    el.deadlinesLevel = 'off';
    expect(el.dataset.urgency).toBe('none');
    el.goal = { id: 'g1', title: 'Goal', tracking: { type: 'percentage', value: 40 }, dueDate: isoDaysFromNow(0) };
    expect(el.dataset.urgency).toBe('none');
  });

  it('setting it back to \'full\' restores the real urgency on both mechanisms', () => {
    const el = mount({ id: 'g1', title: 'Goal', tracking: { type: 'percentage', value: 40 }, dueDate: isoDaysFromNow(-1) });
    el.deadlinesLevel = 'off';
    expect(el.dataset.urgency).toBe('none');
    el.deadlinesLevel = 'full';
    expect(el.dataset.urgency).toBe('overdue');
    expect(failed(el)).toBe(true);
  });

  it('\'warn\' keeps the icon exactly as \'full\' would show it, but forces Failed off even for an otherwise-Failed goal', () => {
    // Same lapsed-dueDate goal as the 'full'-default test above, where
    // Failed is true at 'full' — 'warn' must still show the same icon
    // (still 'overdue', still notification-aligned) while never going red.
    const el = mount({ id: 'g1', title: 'Goal', tracking: { type: 'percentage', value: 40 }, dueDate: isoDaysFromNow(-1) });
    el.deadlinesLevel = 'warn';
    expect(el.dataset.urgency).toBe('overdue');
    expect(failed(el)).toBe(false);
  });

  it('\'warn\' also forces off a frequency-pace-driven Failed row that would otherwise fire, while keeping the icon', () => {
    vi.setSystemTime(new Date(2026, 7, 15)); // Saturday — genuinely unrecoverable, Failed at 'full' (see test above)
    const el = mount({ id: 'g1', title: 'Goal', tracking: { type: 'weekly', target: 3, value: 0, entries: [], reminderDays: 'any' } });
    el.deadlinesLevel = 'warn';
    expect(el.dataset.urgency).toBe('overdue');
    expect(failed(el)).toBe(false);
  });

  it('\'warn\' does not affect a goal that was never going to be Failed in the first place', () => {
    const el = mount({ id: 'g1', title: 'Goal', tracking: { type: 'percentage', value: 40 }, dueDate: isoDaysFromNow(5) });
    el.deadlinesLevel = 'warn';
    expect(el.dataset.urgency).toBe('week');
    expect(failed(el)).toBe(false);
  });
});

describe('goal-item — icon (data-urgency, notification-aligned) vs Failed (data-failed, row-only): two independent mechanisms', () => {
  // 2026-08-10 is a Monday.
  const MON = new Date(2026, 7, 10);
  const failed = el => el.hasAttribute('data-failed');

  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('agrees on both at slack == 0 while still recoverable: today, not overdue/Failed', () => {
    // Friday, target 3, 3 days left, nothing logged: still fully catchable
    // (log Fri/Sat/Sun). Both the icon (dialog-facing, notification-aligned)
    // and the row now share the same recoverability check — neither has
    // reason to escalate while the target is still reachable.
    vi.setSystemTime(new Date(2026, 7, 14));
    const el = mount({ id: 'g1', title: 'Goal', tracking: { type: 'weekly', target: 3, value: 0, entries: [], reminderDays: 'any' } });
    expect(el.dataset.urgency).toBe('today');
    expect(failed(el)).toBe(false);
  });

  it('agrees on both once genuinely unrecoverable, with no dueDate at all', () => {
    vi.setSystemTime(new Date(2026, 7, 15)); // Saturday — only 2 days left, target 3: unrecoverable
    const el = mount({ id: 'g1', title: 'Goal', tracking: { type: 'weekly', target: 3, value: 0, entries: [], reminderDays: 'any' } });
    expect(el.dataset.urgency).toBe('overdue');
    expect(failed(el)).toBe(true);
  });

  it('shows the red tomorrow icon at slack == 1, not Failed', () => {
    vi.setSystemTime(new Date(2026, 7, 13)); // Thursday — slack 1
    const el = mount({ id: 'g1', title: 'Goal', tracking: { type: 'weekly', target: 3, value: 0, entries: [], reminderDays: 'any' } });
    expect(el.dataset.urgency).toBe('tomorrow');
    expect(failed(el)).toBe(false);
  });

  it('diverges once logged today but the miss is unrecoverable: the icon clears to tomorrow, the row stays Failed', () => {
    // 6x/week, nothing logged all week, checked Wednesday (slack -1). Even
    // after logging today, only 4 opportunity days remain (Thu-Sun) for the
    // still-needed 5 -> unrecoverable. The dialog-facing icon gives grace
    // once today is logged (nothing more to act on) — 'tomorrow'. The row's
    // own bookkeeping latches to Failed instead and stays there for the
    // rest of the period, regardless of this same logging.
    vi.setSystemTime(new Date(2026, 7, 12)); // Wednesday
    const el = mount({ id: 'g1', title: 'Goal', tracking: { type: 'weekly', target: 6, value: 0, entries: ['2026-08-12'], reminderDays: 'any' } });
    expect(el.dataset.urgency).toBe('tomorrow');
    expect(failed(el)).toBe(true);
  });

  it('diverges for a scheduled-days goal the day after a missed day: the icon says today (aggregate still on pace), the row is Failed (its specific debt is unpaid)', () => {
    // Monday was scheduled and missed; nothing has been logged since, but 6
    // days remain for the 3 still needed in aggregate -> the dialog-facing
    // icon (which only checks the overall count vs. days left) reads this
    // as still fully recoverable -> 'today'. The row's own debt ledger asks
    // a stricter question — was Monday's specific slot ever paid? — and
    // answers no: Failed, regardless of the aggregate still being on pace.
    vi.setSystemTime(new Date(2026, 7, 11)); // Tuesday
    const el = mount({ id: 'g1', title: 'Goal', tracking: { type: 'weekly', target: 3, value: 0, entries: [], reminderDays: ['mon', 'wed', 'fri'] } });
    expect(el.dataset.urgency).toBe('today');
    expect(failed(el)).toBe(true);
    // The aria-label must surface Failed too, not just what the icon says —
    // a screen-reader user should hear about the same full-row-red state a
    // sighted user sees, even though the icon alone reads as merely "today".
    expect(el.shadowRoot.querySelector('.bar').getAttribute('aria-label')).toContain('failed');
  });

  it('does not repeat "failed" in the aria-label when the icon already says overdue', () => {
    // A lapsed dueDate is Failed and 'overdue' at once (no row-vs-icon split
    // for plain dueDate urgency) — the aria-label already says "overdue",
    // so a redundant ", failed" suffix would just repeat the same fact twice.
    vi.setSystemTime(MON);
    const el = mount({ id: 'g1', title: 'Goal', tracking: { type: 'percentage', value: 40 }, dueDate: '2026-08-01' });
    expect(el.dataset.urgency).toBe('overdue');
    expect(failed(el)).toBe(true);
    const label = el.shadowRoot.querySelector('.bar').getAttribute('aria-label');
    expect(label).toContain('overdue');
    expect(label).not.toContain('failed');
  });

  it('agrees on both for a monthly goal at slack == 0 while still exactly recoverable, with no reminderDays ever set', () => {
    vi.setSystemTime(new Date(2026, 7, 22)); // Aug 22 — 10 days left, target 10, slack 0, still exactly recoverable
    const el = mount({ id: 'g1', title: 'Goal', tracking: { type: 'monthly', target: 10, value: 0, entries: [] } });
    expect(el.dataset.urgency).toBe('today');
    expect(failed(el)).toBe(false);
  });

  it('takes the worse of dueDate and frequency pace, even before the deadline — a tight deadline wins over quiet pace', () => {
    vi.setSystemTime(MON); // frequency pace is quiet (plenty of slack all week)
    const el = mount({
      id: 'g1', title: 'Goal',
      tracking: { type: 'weekly', target: 1, value: 0, entries: [], reminderDays: 'any' },
      dueDate: '2026-08-14', // 4 days out -> dueDate's own 'week' bucket
    });
    expect(el.dataset.urgency).toBe('week');
    expect(failed(el)).toBe(false);
  });

  it('a lapsed deadline always wins the merge on both mechanisms, even when frequency pace itself is quiet', () => {
    vi.setSystemTime(MON);
    const el = mount({
      id: 'g1', title: 'Goal',
      tracking: { type: 'weekly', target: 1, value: 0, entries: [], reminderDays: 'any' },
      dueDate: '2026-08-01',
    });
    expect(el.dataset.urgency).toBe('overdue');
    expect(failed(el)).toBe(true);
  });

  it('percentage and decreasing goals are unaffected — dueDate urgency alone, as before', () => {
    vi.setSystemTime(MON);
    const pct = mount({ id: 'g1', title: 'Goal', tracking: { type: 'percentage', value: 40 }, dueDate: '2026-08-14' });
    expect(pct.dataset.urgency).toBe('week');
  });
});

describe('goal-item — tap', () => {
  it('dispatches goal-tap on tap', () => {
    const el = mount();
    const events = [];
    el.addEventListener('goal-tap', e => events.push(e));
    el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 50, clientY: 50, pointerId: 1, button: 0 }));
    el.dispatchEvent(new PointerEvent('pointerup',   { bubbles: true, clientX: 50, clientY: 50, pointerId: 1, button: 0 }));
    expect(events).toHaveLength(1);
    expect(events[0].detail.goal.title).toBe('Test goal');
  });

  it('dispatches goal-tap on Enter key', () => {
    const el = mount();
    const events = [];
    el.addEventListener('goal-tap', e => events.push(e));
    el.shadowRoot.querySelector('.bar').dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })
    );
    expect(events).toHaveLength(1);
  });
});

describe('goal-item — buttons', () => {
  it('dispatches goal-delete on first click of delete button', () => {
    const el = mount();
    const events = [];
    el.addEventListener('goal-delete', e => events.push(e));
    el.shadowRoot.querySelector('#delete-btn').click();
    expect(events).toHaveLength(1);
    expect(events[0].detail.goal.id).toBe('g1');
  });
});

describe('goal-item — keyboard', () => {
  it('ArrowRight increases percentage and emits goal-progress', () => {
    const el = mount({ id: 'g1', title: 'Run', tracking: { type: 'percentage', value: 30 } });
    const events = [];
    el.addEventListener('goal-progress', e => events.push(e));
    el.shadowRoot.querySelector('.bar').dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })
    );
    expect(events[0].detail.percentage).toBe(35);
  });

  it('ArrowLeft decreases percentage and emits goal-progress', () => {
    const el = mount({ id: 'g1', title: 'Run', tracking: { type: 'percentage', value: 30 } });
    const events = [];
    el.addEventListener('goal-progress', e => events.push(e));
    el.shadowRoot.querySelector('.bar').dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true })
    );
    expect(events[0].detail.percentage).toBe(25);
  });

  it('does not go below 0', () => {
    const el = mount({ id: 'g1', title: 'Run', tracking: { type: 'percentage', value: 0 } });
    el.shadowRoot.querySelector('.bar').dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true })
    );
    expect(el.shadowRoot.querySelector('.fill').style.width).toBe('0%');
  });

  it('does not exceed 100', () => {
    const el = mount({ id: 'g1', title: 'Run', tracking: { type: 'percentage', value: 100 } });
    el.shadowRoot.querySelector('.bar').dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })
    );
    expect(el.shadowRoot.querySelector('.fill').style.width).toBe('100%');
  });
});

describe('goal-item — hold drag', () => {
  it('emits goal-progress on hold-drag end', async () => {
    const el = mount({ id: 'g1', title: 'Run', tracking: { type: 'percentage', value: 0 } });

    el.shadowRoot.querySelector('.bar').getBoundingClientRect = () => ({ left: 0, width: 200, top: 0, height: 40 });

    const events = [];
    el.addEventListener('goal-progress', e => events.push(e));

    el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 10, clientY: 20, pointerId: 1, button: 0 }));
    await vi.waitFor(() => expect(el.classList.contains('hold-active')).toBe(true), { timeout: HOLD_WAIT });
    el.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: 100, clientY: 20, pointerId: 1 }));
    el.dispatchEvent(new PointerEvent('pointerup',   { bubbles: true, clientX: 100, clientY: 20, pointerId: 1, button: 0 }));

    expect(events).toHaveLength(1);
    // Midpoint of a 200px bar reads slightly past 50 — DRAG_100_INSET (7px)
    // is shaved off the drag denominator so 100% is reachable without
    // dragging into the bar's very last few px (see the test below).
    expect(events[0].detail.percentage).toBe(52);
  });

  it('reaches 100% a few px before the bar\'s right edge (DRAG_100_INSET)', async () => {
    const el = mount({ id: 'g1', title: 'Run', tracking: { type: 'percentage', value: 0 } });
    el.shadowRoot.querySelector('.bar').getBoundingClientRect = () => ({ left: 0, width: 200, top: 0, height: 40 });

    const events = [];
    el.addEventListener('goal-progress', e => events.push(e));

    el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 10, clientY: 20, pointerId: 1, button: 0 }));
    await vi.waitFor(() => expect(el.classList.contains('hold-active')).toBe(true), { timeout: HOLD_WAIT });
    // 7px short of the bar's right edge (200px wide) — should already read 100%.
    el.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: 193, clientY: 20, pointerId: 1 }));
    el.dispatchEvent(new PointerEvent('pointerup',   { bubbles: true, clientX: 193, clientY: 20, pointerId: 1, button: 0 }));

    expect(events[0].detail.percentage).toBe(100);
  });

  it('a fast flick reaches 100% farther from the edge than a slow drag would', () => {
    vi.useFakeTimers();
    try {
      const el = mount({ id: 'g1', title: 'Run', tracking: { type: 'percentage', value: 0 } });
      el.shadowRoot.querySelector('.bar').getBoundingClientRect = () => ({ left: 0, width: 200, top: 0, height: 40 });

      const events = [];
      el.addEventListener('goal-progress', e => events.push(e));

      el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 10, clientY: 20, pointerId: 1, button: 0 }));
      vi.advanceTimersByTime(500); // clears the hold-drag long-press delay
      expect(el.classList.contains('hold-active')).toBe(true);

      // Two big jumps 5ms apart (16px/ms, well past DRAG_VELOCITY_FOR_MAX_INSET)
      // landing 20px short of the bar's true right edge — farther than the 7px
      // static DRAG_100_INSET alone would forgive.
      el.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: 100, clientY: 20, pointerId: 1 }));
      vi.advanceTimersByTime(5);
      el.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: 180, clientY: 20, pointerId: 1 }));
      el.dispatchEvent(new PointerEvent('pointerup',   { bubbles: true, clientX: 180, clientY: 20, pointerId: 1, button: 0 }));

      expect(events[events.length - 1].detail.percentage).toBe(100);
    } finally {
      vi.useRealTimers();
    }
  });

  it('a slow drag to the same point does not reach 100% — only the static DRAG_100_INSET applies', () => {
    vi.useFakeTimers();
    try {
      const el = mount({ id: 'g1', title: 'Run', tracking: { type: 'percentage', value: 0 } });
      el.shadowRoot.querySelector('.bar').getBoundingClientRect = () => ({ left: 0, width: 200, top: 0, height: 40 });

      const events = [];
      el.addEventListener('goal-progress', e => events.push(e));

      el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 10, clientY: 20, pointerId: 1, button: 0 }));
      vi.advanceTimersByTime(500);

      // Same 20px-short-of-the-edge endpoint as the fast-flick test above, but
      // 200ms apart (0.4px/ms, smoothed against the 0 starting velocity down
      // to 0.2px/ms) — nowhere near fast enough to earn much extra inset.
      el.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: 100, clientY: 20, pointerId: 1 }));
      vi.advanceTimersByTime(200);
      el.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: 180, clientY: 20, pointerId: 1 }));
      el.dispatchEvent(new PointerEvent('pointerup',   { bubbles: true, clientX: 180, clientY: 20, pointerId: 1, button: 0 }));

      expect(events[events.length - 1].detail.percentage).toBe(95);
    } finally {
      vi.useRealTimers();
    }
  });

  it('a decreasing goal ignores drag entirely — hold toggles instead of scrubbing', async () => {
    const el = mount({ id: 'g1', title: 'No ice cream', tracking: { type: 'decreasing', target: 0, entries: [] } });
    el.shadowRoot.querySelector('.bar').getBoundingClientRect = () => ({ left: 0, width: 200, top: 0, height: 40 });

    const progressEvents = [];
    const toggleEvents = [];
    el.addEventListener('goal-progress', e => progressEvents.push(e));
    el.addEventListener('goal-log-toggle', e => toggleEvents.push(e));

    el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 10, clientY: 20, pointerId: 1, button: 0 }));
    await vi.waitFor(() => expect(toggleEvents).toHaveLength(1), { timeout: HOLD_WAIT });
    el.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: 100, clientY: 20, pointerId: 1 }));
    el.dispatchEvent(new PointerEvent('pointerup',   { bubbles: true, clientX: 100, clientY: 20, pointerId: 1, button: 0 }));

    expect(progressEvents).toHaveLength(0);
    expect(el.classList.contains('hold-active')).toBe(false);
  });
});

describe('goal-item — swipe', () => {
  it('bar does not move for dx within dead zone (5px)', () => {
    const el = mount();
    el.onSwipeMove({ dx: 5 });
    expect(el.shadowRoot.querySelector('.bar').style.transform).toBe('translateX(0px)');
  });

  it('right swipe past dead zone moves the bar right (dx=20 → offset 5)', () => {
    const el = mount();
    el.onSwipeMove({ dx: 20 });
    expect(el.shadowRoot.querySelector('.bar').style.transform).toBe('translateX(5px)');
  });

  it('bar moves negatively by dx plus dead zone when swiping left past dead zone (dx=-20)', () => {
    const el = mount();
    el.onSwipeMove({ dx: -20 });
    expect(el.shadowRoot.querySelector('.bar').style.transform).toBe('translateX(-5px)');
  });

  it('short left swipe does not commit (distance 119, below 2× reveal width)', () => {
    const el = mount();
    el.onSwipe({ direction: 'left', distance: 119, velocity: 0 });
    expect(el._revealedDir).toBeNull();
  });

  it('left swipe at exactly 2× reveal width (120px) commits', () => {
    const el = mount();
    el.onSwipe({ direction: 'left', distance: 120, velocity: 0 });
    expect(el._revealedDir).toBe('left');
  });

  it('right swipe past commit threshold never persists a reveal (colour cycle is momentary)', () => {
    const el = mount();
    el.onSwipe({ direction: 'right', distance: 160, velocity: 0 });
    expect(el._revealedDir).toBeNull();
  });

  it('fast flick commits despite short distance', () => {
    const el = mount();
    el.onSwipe({ direction: 'left', distance: 10, velocity: 0.5 });
    expect(el._revealedDir).toBe('left');
  });

  it('_closeReveal applies spring snap-back transition when reduced motion is off', () => {
    const el = mount();
    window.matchMedia = () => ({ matches: false });
    el._closeReveal();
    expect(el.shadowRoot.querySelector('.bar').style.transition)
      .toBe('transform 0.28s var(--ease-spring)');
  });

  it('_closeReveal uses transition:none when prefers-reduced-motion is set', () => {
    const el = mount();
    window.matchMedia = () => ({ matches: true });
    el._closeReveal();
    expect(el.shadowRoot.querySelector('.bar').style.transition).toBe('none');
  });

  // An interrupted pointer sequence (the OS takes over mid-drag) delivers no
  // pointerup, so onSwipe never fires — onSwipeCancel is the Gestures mixin's
  // own hook for exactly that case (socle 1.8.0).
  it('onSwipeCancel snaps a mid-drag bar back to rest', () => {
    const el = mount();
    el.onSwipeMove({ dx: -20 });
    expect(el.shadowRoot.querySelector('.bar').style.transform).not.toBe('');
    el.onSwipeCancel();
    expect(el.shadowRoot.querySelector('.bar').style.transform).toBe('');
  });

  it('onSwipeCancel clears a committed reveal, same as tapping the row to close it', () => {
    const el = mount();
    el.onSwipe({ direction: 'left', distance: 120, velocity: 0 });
    expect(el._revealedDir).toBe('left');
    el.onSwipeCancel();
    expect(el._revealedDir).toBeNull();
    expect(el.shadowRoot.querySelector('.bar').style.transform).toBe('');
  });
});

describe('goal-item — colour', () => {
  it('right swipe at 2× colour-panel width (96px) dispatches goal-color-cycle', () => {
    const el = mount();
    const events = [];
    el.addEventListener('goal-color-cycle', e => events.push(e));
    el.onSwipe({ direction: 'right', distance: 96, velocity: 0 });
    expect(events).toHaveLength(1);
    expect(events[0].detail.goal.id).toBe('g1');
  });

  it('right swipe below commit threshold does not dispatch goal-color-cycle', () => {
    const el = mount();
    const events = [];
    el.addEventListener('goal-color-cycle', e => events.push(e));
    el.onSwipe({ direction: 'right', distance: 95, velocity: 0 });
    expect(events).toHaveLength(0);
  });

  it('fast right flick commits colour cycle regardless of distance', () => {
    const el = mount();
    const events = [];
    el.addEventListener('goal-color-cycle', e => events.push(e));
    el.onSwipe({ direction: 'right', distance: 10, velocity: 0.5 });
    expect(events).toHaveLength(1);
  });

  it('left swipe does not dispatch goal-color-cycle', () => {
    const el = mount();
    const events = [];
    el.addEventListener('goal-color-cycle', e => events.push(e));
    el.onSwipe({ direction: 'left', distance: 160, velocity: 0 });
    expect(events).toHaveLength(0);
  });

  it('applies colour to bar via CSS custom property', () => {
    const el = mount({ id: 'g1', title: 'Move my body', color: '#ff0000', tracking: { type: 'percentage', value: 0 } });
    const val = el.shadowRoot.querySelector('.bar').style.getPropertyValue('--row-accent-color');
    expect(val).toBe('#ff0000');
  });

  it('applies transparent when no colour set', () => {
    const el = mount();
    const val = el.shadowRoot.querySelector('.bar').style.getPropertyValue('--row-accent-color');
    expect(val).toBe('transparent');
  });

  it('sets color-panel background when goal has a colour', () => {
    const el = mount({ id: 'g1', title: 'Move my body', color: '#3DAD6A', tracking: { type: 'percentage', value: 0 } });
    const val = el.shadowRoot.querySelector('#color-panel').style.getPropertyValue('--color-panel-bg');
    expect(val).toBe('#3DAD6A');
  });

  it('removes color-panel background when goal has no colour', () => {
    const el = mount();
    const val = el.shadowRoot.querySelector('#color-panel').style.getPropertyValue('--color-panel-bg');
    expect(val).toBe('');
  });
});

function weeklyGoal(entries = [], target = 3, extra = {}) {
  return { id: 'g1', title: 'Move my body', tracking: { type: 'weekly', target, entries }, ...extra };
}
function monthlyGoal(entries = [], target = 4, extra = {}) {
  return { id: 'g1', title: 'Call parents', tracking: { type: 'monthly', target, entries }, ...extra };
}

describe('goal-item — frequency: role, aria, rendering', () => {
  it('uses role=button with aria-pressed instead of role=slider', () => {
    const el = mount(weeklyGoal());
    const bar = el.shadowRoot.querySelector('.bar');
    expect(bar.getAttribute('role')).toBe('button');
    expect(bar.hasAttribute('aria-valuemin')).toBe(false);
    expect(bar.hasAttribute('aria-valuemax')).toBe(false);
    expect(bar.hasAttribute('aria-valuenow')).toBe(false);
    expect(bar.getAttribute('aria-pressed')).toBe('false');
  });

  it('percentage goals keep role=slider, no aria-pressed', () => {
    const el = mount({ id: 'g1', title: 'X', tracking: { type: 'percentage', value: 40 } });
    const bar = el.shadowRoot.querySelector('.bar');
    expect(bar.getAttribute('role')).toBe('slider');
    expect(bar.hasAttribute('aria-pressed')).toBe(false);
    expect(bar.getAttribute('aria-valuenow')).toBe('40');
  });

  it('aria-pressed reflects whether today is logged', () => {
    const el = mount(weeklyGoal([isoDaysFromNow(0)]));
    expect(el.shadowRoot.querySelector('.bar').getAttribute('aria-pressed')).toBe('true');
  });

  it('un-logging today flips aria-pressed back and removes the green ring, not just the tick state', () => {
    const el = mount(weeklyGoal([isoDaysFromNow(0)]));
    expect(el.shadowRoot.querySelector('.bar').getAttribute('aria-pressed')).toBe('true');
    expect(el.shadowRoot.querySelector('.freq-today').classList.contains('logged')).toBe(true);

    el.goal = weeklyGoal([]);

    expect(el.shadowRoot.querySelector('.bar').getAttribute('aria-pressed')).toBe('false');
    expect(el.shadowRoot.querySelector('.freq-today').classList.contains('logged')).toBe(false);
  });

  it('aria-label includes the current-period count and target', () => {
    const el = mount(weeklyGoal([isoDaysFromWeekStart(0), isoDaysFromWeekStart(1)], 3));
    expect(el.shadowRoot.querySelector('.bar').getAttribute('aria-label')).toContain('2 of 3');
  });

  it('aria-label gets a logged-today suffix only when logged', () => {
    const logged = mount(weeklyGoal([isoDaysFromNow(0)]));
    expect(logged.shadowRoot.querySelector('.bar').getAttribute('aria-label')).toContain('logged today');
    const notLogged = mount(weeklyGoal([]));
    expect(notLogged.shadowRoot.querySelector('.bar').getAttribute('aria-label')).not.toContain('logged today');
  });

  it('aria-label omits the recent-history clause when there is no history to show (a fresh goal trims to just the current period)', () => {
    const el = mount(weeklyGoal([]));
    expect(el.shadowRoot.querySelector('.bar').getAttribute('aria-label')).not.toContain('recent weeks');
  });

  it('aria-label folds the dot-strip\'s own history into text, since the strip itself is aria-hidden', () => {
    // Oldest of the 3 displayed weeks (DOT_WINDOW.weekly) has an entry, so
    // nothing gets trimmed; the interior week has none, so it reads "missed".
    const el = mount(weeklyGoal([isoDaysFromWeekStart(-14), isoDaysFromWeekStart(0), isoDaysFromWeekStart(1)], 3));
    const label = el.shadowRoot.querySelector('.bar').getAttribute('aria-label');
    expect(label).toContain('recent weeks:');
    expect(label).toContain('missed');
  });

  it('aria-label reports "recent months" (not "recent weeks") for a monthly goal with history', () => {
    const el = mount(monthlyGoal([isoMonthsAgo(2), isoDaysFromNow(0)], 1));
    const label = el.shadowRoot.querySelector('.bar').getAttribute('aria-label');
    expect(label).toContain('recent months:');
  });

  it('renders 2 history dots plus one today token when the oldest displayed week has an entry (nothing trimmed)', () => {
    const el = mount(weeklyGoal([isoDaysFromWeekStart(-14)])); // the oldest of the 3 displayed weeks (DOT_WINDOW.weekly)
    expect(el.shadowRoot.querySelectorAll('.freq-dots .freq-dot')).toHaveLength(2);
    expect(el.shadowRoot.querySelector('.freq-today .freq-dot')).not.toBeNull();
  });

  it('renders only the today token when there is no history at all — recentDots trims the leading empty run', () => {
    const el = mount(weeklyGoal()); // no entries anywhere, including this week
    expect(el.shadowRoot.querySelectorAll('.freq-dots .freq-dot')).toHaveLength(0);
    expect(el.shadowRoot.querySelector('.freq-today .freq-dot')).not.toBeNull();
  });

  it('weekly renders the today token as a circle (rx = half the box)', () => {
    const el = mount(weeklyGoal());
    const rx = el.shadowRoot.querySelector('.freq-ring .progress').getAttribute('rx');
    expect(Number(rx)).toBeGreaterThan(15); // full circle, not the squircle radius
  });

  it('monthly renders the today token as a squircle (small rx)', () => {
    const el = mount(monthlyGoal());
    const rx = el.shadowRoot.querySelector('.freq-ring .progress').getAttribute('rx');
    expect(Number(rx)).toBe(7);
  });

  it('the "logged today" ring uses the plain accent colour, not a semantic success colour — it means "logged", not "good"', () => {
    const el = mount(weeklyGoal());
    const css = el.shadowRoot.querySelector('style').textContent;
    const rule = css.match(/\.freq-ring \.progress\s*{[^}]*}/)[0];
    expect(rule).toContain('var(--color-accent)');
    expect(rule).not.toContain('--color-success');
  });

  it('bar[data-freq] and data-freq-type reflect the tracking type', () => {
    const weekly = mount(weeklyGoal());
    expect(weekly.shadowRoot.querySelector('.bar').dataset.freq).toBe('true');
    expect(weekly.shadowRoot.querySelector('.bar').dataset.freqType).toBe('weekly');
    const pctEl = mount({ id: 'g1', title: 'X', tracking: { type: 'percentage', value: 0 } });
    expect(pctEl.shadowRoot.querySelector('.bar').dataset.freq).toBe('false');
  });
});

describe('goal-item — frequency: tap still edits, hold logs', () => {
  it('tap still dispatches goal-tap (unchanged) for a frequency goal', () => {
    const el = mount(weeklyGoal());
    const events = [];
    el.addEventListener('goal-tap', e => events.push(e));
    el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 50, clientY: 50, pointerId: 1, button: 0 }));
    el.dispatchEvent(new PointerEvent('pointerup',   { bubbles: true, clientX: 50, clientY: 50, pointerId: 1, button: 0 }));
    expect(events).toHaveLength(1);
  });

  it('hold-drag on a frequency goal dispatches goal-log-toggle, not goal-progress', async () => {
    const el = mount(weeklyGoal());
    const progressEvents = [];
    const toggleEvents = [];
    el.addEventListener('goal-progress', e => progressEvents.push(e));
    el.addEventListener('goal-log-toggle', e => toggleEvents.push(e));

    el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 10, clientY: 20, pointerId: 1, button: 0 }));
    await vi.waitFor(() => expect(toggleEvents).toHaveLength(1), { timeout: HOLD_WAIT });
    el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: 10, clientY: 20, pointerId: 1, button: 0 }));

    expect(progressEvents).toHaveLength(0);
    expect(toggleEvents[0].detail.goal.id).toBe('g1');
  });

  it('hold does not add hold-active (no scrub mode for frequency goals)', async () => {
    const el = mount(weeklyGoal());
    el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 10, clientY: 20, pointerId: 1, button: 0 }));
    await new Promise(r => setTimeout(r, 600));
    expect(el.classList.contains('hold-active')).toBe(false);
    el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: 10, clientY: 20, pointerId: 1, button: 0 }));
  });

  it('ArrowRight and ArrowLeft both dispatch goal-log-toggle (a toggle, not a scrub)', () => {
    const el = mount(weeklyGoal());
    const events = [];
    el.addEventListener('goal-log-toggle', e => events.push(e));
    const bar = el.shadowRoot.querySelector('.bar');
    bar.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    bar.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    expect(events).toHaveLength(2);
  });

  it('a plain tap on the today token dispatches goal-log-toggle, not goal-tap', () => {
    const el = mount(weeklyGoal());
    const tapEvents = [];
    const toggleEvents = [];
    el.addEventListener('goal-tap', e => tapEvents.push(e));
    el.addEventListener('goal-log-toggle', e => toggleEvents.push(e));

    const today = el.shadowRoot.querySelector('.freq-today');
    const rect = today.getBoundingClientRect();
    const opts = { bubbles: true, composed: true, clientX: rect.x, clientY: rect.y, pointerId: 1, button: 0 };
    today.dispatchEvent(new PointerEvent('pointerdown', opts));
    today.dispatchEvent(new PointerEvent('pointerup', opts));

    expect(toggleEvents).toHaveLength(1);
    expect(tapEvents).toHaveLength(0);
  });

  it('a plain tap elsewhere on the bar still dispatches goal-tap, not goal-log-toggle', () => {
    const el = mount(weeklyGoal());
    const tapEvents = [];
    const toggleEvents = [];
    el.addEventListener('goal-tap', e => tapEvents.push(e));
    el.addEventListener('goal-log-toggle', e => toggleEvents.push(e));

    const title = el.shadowRoot.querySelector('.title');
    const opts = { bubbles: true, composed: true, clientX: 5, clientY: 5, pointerId: 1, button: 0 };
    title.dispatchEvent(new PointerEvent('pointerdown', opts));
    title.dispatchEvent(new PointerEvent('pointerup', opts));

    expect(tapEvents).toHaveLength(1);
    expect(toggleEvents).toHaveLength(0);
  });

  it('holding on the today token still dispatches goal-log-toggle (hold path unaffected)', async () => {
    const el = mount(weeklyGoal());
    const toggleEvents = [];
    el.addEventListener('goal-log-toggle', e => toggleEvents.push(e));

    const today = el.shadowRoot.querySelector('.freq-today');
    const opts = { bubbles: true, composed: true, clientX: 10, clientY: 10, pointerId: 1, button: 0 };
    today.dispatchEvent(new PointerEvent('pointerdown', opts));
    await vi.waitFor(() => expect(toggleEvents).toHaveLength(1), { timeout: HOLD_WAIT });
    today.dispatchEvent(new PointerEvent('pointerup', opts));
  });
});

function decreasingGoal(entries = [], target = 0, extra = {}) {
  return { id: 'g1', title: 'No ice cream', tracking: { type: 'decreasing', target, entries }, ...extra };
}

describe('goal-item — decreasing: rendering', () => {
  it('sets data-type="decreasing" and data-freq="false"', () => {
    const el = mount(decreasingGoal());
    const bar = el.shadowRoot.querySelector('.bar');
    expect(bar.dataset.type).toBe('decreasing');
    expect(bar.dataset.freq).toBe('false');
  });

  it('other types still set data-type correctly (percentage, weekly, monthly)', () => {
    expect(mount({ id: 'g1', title: 'X', tracking: { type: 'percentage', value: 0 } })
      .shadowRoot.querySelector('.bar').dataset.type).toBe('percentage');
    expect(mount(weeklyGoal()).shadowRoot.querySelector('.bar').dataset.type).toBe('weekly');
    expect(mount(monthlyGoal()).shadowRoot.querySelector('.bar').dataset.type).toBe('monthly');
  });

  it('renders 3 septagons, the last one carrying the "current" class', () => {
    const el = mount(decreasingGoal());
    const weeks = el.shadowRoot.querySelectorAll('.septagon-strip .septagon-week');
    expect(weeks).toHaveLength(3);
    expect([...weeks].filter(w => w.classList.contains('current'))).toHaveLength(1);
    expect(weeks[weeks.length - 1].classList.contains('current')).toBe(true);
  });

  it('septagonWedgeState resolves the day\'s tracked state, with `future` always overriding it (a not-yet-elapsed day never shows as clean/within/over)', () => {
    expect(septagonWedgeState({ state: 'clean', future: false })).toBe('clean');
    expect(septagonWedgeState({ state: 'within', future: false })).toBe('within');
    expect(septagonWedgeState({ state: 'over', future: false })).toBe('over');
    expect(septagonWedgeState({ state: 'clean', future: true })).toBe('future');
  });

  it('septagonTodayBoundary starts at the septagon\'s center, the same point regardless of which wedge', () => {
    const starts = Array.from({ length: 7 }, (_, i) => septagonTodayBoundary(i).slice(0, 2));
    starts.forEach(([x, y]) => {
      expect(x).toBeCloseTo(starts[0][0], 5);
      expect(y).toBeCloseTo(starts[0][1], 5);
    });
  });

  it('current week: exactly one clock-line marks the boundary after today, never in a history week', () => {
    const el = mount(decreasingGoal());
    const current = el.shadowRoot.querySelector('.septagon-week.current .septagon-fill');
    expect(current.querySelectorAll('.septagon-clock-line')).toHaveLength(1);

    const weeks = [...el.shadowRoot.querySelectorAll('.septagon-strip .septagon-week')];
    weeks.slice(0, -1).forEach(week => {
      expect(week.querySelectorAll('.septagon-clock-line')).toHaveLength(0);
    });
  });

  it('the clock-line is a plain <line> element, distinct from the wedge <path>s', () => {
    const el = mount(decreasingGoal());
    const current = el.shadowRoot.querySelector('.septagon-week.current .septagon-fill');
    const clockLine = current.querySelector('.septagon-clock-line');
    expect(clockLine.tagName.toLowerCase()).toBe('line');
  });

  it('a slip past the allowance ("over") gets no class, attribute, or child element of its own — a bare, fully transparent wedge', () => {
    const el = mount(decreasingGoal([isoDaysFromNow(0)], 0)); // allowance 0 -> today's slip is "over"
    const current = el.shadowRoot.querySelector('.septagon-week.current .septagon-fill');
    const overWedge = current.querySelector('path[data-state="over"]');
    expect(overWedge).not.toBeNull();
    expect(overWedge.getAttribute('fill')).toBeNull(); // transparency comes from the CSS rule, never inline
    expect(overWedge.getAttribute('stroke')).toBeNull();
    expect(overWedge.classList.length).toBe(0);
  });

  it('future (upcoming) wedges get no class, attribute, or child element of their own — a bare wedge, told apart from "over" by fill alone', () => {
    // Fixed to a Wednesday so Thu-Sun are guaranteed future, regardless of
    // which real weekday the suite happens to run on.
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 7, 12));
    const el = mount(decreasingGoal());
    const current = el.shadowRoot.querySelector('.septagon-week.current .septagon-fill');
    const futureWedge = current.querySelector('path[data-state="future"]');
    expect(futureWedge).not.toBeNull();
    expect(futureWedge.getAttribute('fill')).toBeNull(); // --color-border comes from the CSS rule, never inline
    expect(futureWedge.classList.length).toBe(0);
    vi.useRealTimers();
  });

  it('a clean goal\'s current week is 7 wedges, each data-state "clean" or "future" — no within-dot, no second hue anywhere', () => {
    const el = mount(decreasingGoal());
    const current = el.shadowRoot.querySelector('.septagon-week.current .septagon-fill');
    const wedges = [...current.querySelectorAll('path')];
    expect(wedges).toHaveLength(7);
    wedges.forEach(w => expect(['clean', 'future']).toContain(w.getAttribute('data-state')));
    wedges.forEach(w => expect(w.getAttribute('fill')).toBeNull()); // fill/stroke always come from CSS, never inline
    expect(current.querySelector('.septagon-within-dot')).toBeNull();
    expect(current.outerHTML).not.toContain('--color-success');
    expect(current.outerHTML).not.toContain('--color-warning');
    expect(current.outerHTML).not.toContain('--color-danger');
  });

  it('a slip within the allowance renders that wedge data-state="within", solid-filled via CSS (no inline fill override) plus a knockout dot marking it', () => {
    const el = mount(decreasingGoal([isoDaysFromNow(0)], 1)); // allowance 1, 1 slip today -> within
    const current = el.shadowRoot.querySelector('.septagon-week.current .septagon-fill');
    const wedge = current.querySelector('path[data-state="within"]');
    expect(wedge).not.toBeNull();
    expect(wedge.getAttribute('fill')).toBeNull(); // fill comes from the CSS rule, same as "clean"
    expect(current.querySelectorAll('.septagon-within-dot')).toHaveLength(1);
  });

  it('a slip past the allowance renders that wedge data-state="over", solid-filled via CSS same as clean/within (no inline fill override, never a second hue)', () => {
    const el = mount(decreasingGoal([isoDaysFromNow(0)], 0)); // allowance 0 -> any slip is immediately over
    const current = el.shadowRoot.querySelector('.septagon-week.current .septagon-fill');
    const wedge = current.querySelector('path[data-state="over"]');
    expect(wedge).not.toBeNull();
    expect(wedge.getAttribute('fill')).toBeNull(); // fill/stroke both come from the CSS [data-state="over"] rule
    expect(current.querySelector('.septagon-within-dot')).toBeNull(); // "over" never also gets the within-dot
    expect(current.outerHTML).not.toContain('--color-success');
    expect(current.outerHTML).not.toContain('--color-warning');
    expect(current.outerHTML).not.toContain('--color-danger');
  });

  it('no <pattern>/<defs> anywhere in the strip — the hollow-wedge "over" state needs no per-instance SVG defs, unlike the hatch fill it replaced', () => {
    const el = mount(decreasingGoal([isoDaysFromWeekStart(0)], 0)); // a slip early this week -> "over" in the current septagon
    const fills = [...el.shadowRoot.querySelectorAll('.septagon-strip .septagon-fill')];
    expect(fills).toHaveLength(3);
    fills.forEach(f => {
      expect(f.querySelector('pattern')).toBeNull();
      expect(f.querySelector('defs')).toBeNull();
    });
  });

  it('an "over" wedge in a past week lives outside .septagon-week.current — the DOM precondition the border-removal CSS relies on', () => {
    // A slip one full week ago, allowance 0 -> "over" in a *history* septagon.
    const el = mount(decreasingGoal([isoDaysFromWeekStart(-7)], 0));
    const weeks = [...el.shadowRoot.querySelectorAll('.septagon-strip .septagon-week')];
    const pastWeekWithOver = weeks.find(w => !w.classList.contains('current') && w.querySelector('path[data-state="over"]'));
    expect(pastWeekWithOver).not.toBeUndefined();
  });

  it('history weeks are a plain filled heptagon with no separate border/ring element — only the current week ever gets a ring', () => {
    const el = mount(decreasingGoal());
    const weeks = [...el.shadowRoot.querySelectorAll('.septagon-strip .septagon-week')];
    const history = weeks.slice(0, -1);
    history.forEach(week => {
      expect(week.children).toHaveLength(1); // just .septagon-fill, nothing else
      expect(week.querySelector('.septagon-ring')).toBeNull();
    });
  });

  it('the current septagon has a separate SVG ring element (not a rim/background trick), invisible until today has a recorded slip', () => {
    const clean = mount(decreasingGoal([]));
    const cleanCurrent = clean.shadowRoot.querySelector('.septagon-week.current');
    expect(cleanCurrent.querySelector('.septagon-ring')).not.toBeNull();
    expect(cleanCurrent.classList.contains('logged')).toBe(false);

    const logged = mount(decreasingGoal([isoDaysFromNow(0)]));
    expect(logged.shadowRoot.querySelector('.septagon-week.current').classList.contains('logged')).toBe(true);
  });

  it('keeps the percentage label hidden, same as frequency types — the septagon strip carries the score instead', () => {
    const el = mount(decreasingGoal());
    expect(el.shadowRoot.querySelector('.pct-label').hidden).toBe(true);
  });

  it('the "logged today" ring uses the plain accent colour, not a semantic danger/warning colour — it means "logged", not "bad"', () => {
    const el = mount(decreasingGoal());
    const css = el.shadowRoot.querySelector('style').textContent;
    const rule = css.match(/\.septagon-ring \.progress\s*{[^}]*}/)[0];
    expect(rule).toContain('var(--color-accent)');
    expect(rule).not.toContain('--color-danger');
    expect(rule).not.toContain('--color-warning');
  });

  it('the ring is dashed, not solid — same colour as freq-ring, but the ring means the opposite thing here (a slip, not a completion)', () => {
    const el = mount(decreasingGoal());
    const css = el.shadowRoot.querySelector('style').textContent;
    const septagonRule = css.match(/\.septagon-ring \.progress\s*{[^}]*}/)[0];
    const freqRule = css.match(/\.freq-ring \.progress\s*{[^}]*}/)[0];
    expect(septagonRule).toMatch(/stroke-dasharray:\s*[^;]+;/);
    expect(freqRule).not.toContain('stroke-dasharray');
  });
});

function countdownGoal(startDate, dueDate, extra = {}) {
  return { id: 'g1', title: 'Wedding', dueDate, tracking: { type: 'countdown', startDate }, ...extra };
}

describe('goal-item — countdown: rendering', () => {
  it('sets data-type="countdown" and data-freq="false" — no freq-cluster/septagon-strip', () => {
    const el = mount(countdownGoal('2026-01-01', '2026-12-31'));
    const bar = el.shadowRoot.querySelector('.bar');
    expect(bar.dataset.type).toBe('countdown');
    expect(bar.dataset.freq).toBe('false');
  });

  it('fill width reflects elapsed/total days (percentValue), pinned to a fixed today', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 6, 2)); // 2026-07-02 — exactly halfway through a Jan1-Dec31 span
    const el = mount(countdownGoal('2026-01-01', '2026-12-31'));
    expect(el.shadowRoot.querySelector('.fill').style.width).toBe('50%');
    vi.useRealTimers();
  });

  it('the days-remaining label is always visible (not drag-gated, unlike percentage\'s own label) and reads "{count}d"', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 5, 1)); // 2026-06-01
    const el = mount(countdownGoal('2026-01-01', '2026-06-30'));
    const label = el.shadowRoot.querySelector('.pct-label');
    expect(label.hidden).toBe(false);
    expect(label.textContent).toBe('29d');
    vi.useRealTimers();
  });

  it('shows the unset fallback when there is no due date yet (mid-switch-to-countdown)', () => {
    const el = mount({ id: 'g1', title: 'Wedding', tracking: { type: 'countdown', startDate: '2026-01-01' } });
    const label = el.shadowRoot.querySelector('.pct-label');
    expect(label.hidden).toBe(false);
    expect(label.textContent).toBe('–');
  });

  it('aria-label reports percent complete and days remaining, distinct from the frequency/decreasing phrasing', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 5, 1)); // 2026-06-01 — within a month of the 06-30 due date, so the base
    // due-date prefix ("due this month") is expected to precede the countdown-specific suffix, same as any
    // other type with an active dueDate — see _buildAriaLabel's urgency-prefix layering.
    const el = mount(countdownGoal('2026-01-01', '2026-06-30'));
    expect(el.shadowRoot.querySelector('.bar').getAttribute('aria-label')).toContain('84% complete, 29 days remaining');
    vi.useRealTimers();
  });
});

function dayCountGoal(target, entries = [], extra = {}) {
  return { id: 'g1', title: 'Cold plunge', tracking: { type: 'daycount', target, entries }, ...extra };
}

describe('goal-item — daycount: the diamond token', () => {
  it('sets data-type="daycount" and data-freq="false" — its own token, not the dot-cluster', () => {
    const el = mount(dayCountGoal(50, []));
    const bar = el.shadowRoot.querySelector('.bar');
    expect(bar.dataset.type).toBe('daycount');
    expect(bar.dataset.freq).toBe('false');
  });

  it('the numeral is days logged so far, not the target', () => {
    const el = mount(dayCountGoal(50, ['2026-08-01', '2026-08-02', '2026-08-03']));
    expect(el.shadowRoot.querySelector('.daycount-num').textContent).toBe('3');
  });

  it('fill width is the flat count over the target', () => {
    const el = mount(dayCountGoal(4, ['2026-08-01']));
    expect(el.shadowRoot.querySelector('.fill').style.width).toBe('25%');
  });

  it('the contour only appears once today itself is logged', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 7, 10)); // 2026-08-10
    const unlogged = mount(dayCountGoal(50, ['2026-08-01']));
    expect(unlogged.shadowRoot.querySelector('.daycount-token').classList.contains('logged')).toBe(false);
    const logged = mount(dayCountGoal(50, ['2026-08-01', '2026-08-10']));
    expect(logged.shadowRoot.querySelector('.daycount-token').classList.contains('logged')).toBe(true);
    vi.useRealTimers();
  });

  it('keeps the percentage label hidden — the bar fill carries it, same as every type but countdown', () => {
    const el = mount(dayCountGoal(50, ['2026-08-01']));
    expect(el.shadowRoot.querySelector('.pct-label').hidden).toBe(true);
  });

  it('takes the entry-based toggle role, not the slider role', () => {
    const el = mount(dayCountGoal(50, []));
    const bar = el.shadowRoot.querySelector('.bar');
    expect(bar.getAttribute('role')).toBe('button');
    expect(bar.hasAttribute('aria-valuenow')).toBe(false);
  });

  it('aria-label reports days done against the target', () => {
    const el = mount(dayCountGoal(50, ['2026-08-01', '2026-08-02']));
    expect(el.shadowRoot.querySelector('.bar').getAttribute('aria-label'))
      .toContain('2 of 50 days done');
  });

  it('ArrowRight toggles today\'s log rather than nudging a percent — entry-based, not scrubbable', async () => {
    const el = mount(dayCountGoal(50, []));
    const spy = vi.fn();
    el.addEventListener('goal-log-toggle', spy);
    el.shadowRoot.querySelector('.bar').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    await vi.waitFor(() => expect(spy).toHaveBeenCalled());
  });
});

describe('goal-item — countdown: locked (self-advancing, no manual override)', () => {
  it('role stays "slider" (a continuous value, like percentage) — not the button/toggle role entry-based types use', () => {
    const el = mount(countdownGoal('2026-01-01', '2026-12-31'));
    const bar = el.shadowRoot.querySelector('.bar');
    expect(bar.getAttribute('role')).toBe('slider');
    expect(bar.getAttribute('aria-valuemin')).toBe('0');
    expect(bar.getAttribute('aria-valuemax')).toBe('100');
  });

  it('sets aria-readonly="true" — a slider role that is displayed but not user-adjustable, unlike percentage', () => {
    const countdownEl = mount(countdownGoal('2026-01-01', '2026-12-31'));
    expect(countdownEl.shadowRoot.querySelector('.bar').getAttribute('aria-readonly')).toBe('true');
    const percentageEl = mount({ id: 'g1', title: 'Run', tracking: { type: 'percentage', value: 40 } });
    expect(percentageEl.shadowRoot.querySelector('.bar').hasAttribute('aria-readonly')).toBe(false);
  });

  it('ArrowRight/ArrowLeft do nothing — no manual percent nudging', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 6, 2));
    const el = mount(countdownGoal('2026-01-01', '2026-12-31'));
    const widthBefore = el.shadowRoot.querySelector('.fill').style.width;
    el.shadowRoot.querySelector('.bar').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(el.shadowRoot.querySelector('.fill').style.width).toBe(widthBefore);
    vi.useRealTimers();
  });

  it('a hold-drag never enters hold-active and emits no goal-progress/goal-log-toggle', async () => {
    const el = mount(countdownGoal('2026-01-01', '2026-12-31'));
    el.shadowRoot.querySelector('.bar').getBoundingClientRect = () => ({ left: 0, width: 200, top: 0, height: 40 });

    const progressEvents = [];
    const toggleEvents = [];
    el.addEventListener('goal-progress', e => progressEvents.push(e));
    el.addEventListener('goal-log-toggle', e => toggleEvents.push(e));

    el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 10, clientY: 20, pointerId: 1, button: 0 }));
    await new Promise(resolve => setTimeout(resolve, 600)); // past the hold-drag dwell, long enough for either path to have fired
    el.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: 100, clientY: 20, pointerId: 1 }));
    el.dispatchEvent(new PointerEvent('pointerup',   { bubbles: true, clientX: 100, clientY: 20, pointerId: 1, button: 0 }));

    expect(progressEvents).toHaveLength(0);
    expect(toggleEvents).toHaveLength(0);
    expect(el.classList.contains('hold-active')).toBe(false);
  });
});

describe('goal-item — decreasing: role, aria', () => {
  it('uses role=button with aria-pressed, same as frequency types', () => {
    const el = mount(decreasingGoal());
    const bar = el.shadowRoot.querySelector('.bar');
    expect(bar.getAttribute('role')).toBe('button');
    expect(bar.hasAttribute('aria-valuemin')).toBe(false);
    expect(bar.hasAttribute('aria-valuenow')).toBe(false);
    expect(bar.getAttribute('aria-pressed')).toBe('false');
  });

  it('aria-pressed reflects whether today is logged', () => {
    const el = mount(decreasingGoal([isoDaysFromNow(0)]));
    expect(el.shadowRoot.querySelector('.bar').getAttribute('aria-pressed')).toBe('true');
  });

  it('aria-label includes the percent-clean, slip count, and allowance', () => {
    const el = mount(decreasingGoal([isoDaysFromWeekStart(0)], 1));
    const label = el.shadowRoot.querySelector('.bar').getAttribute('aria-label');
    expect(label).toContain('% clean');
    expect(label).toContain('1 slips this week');
    expect(label).toContain('1 allowed');
  });

  it('aria-label gets a slipped-today suffix only when logged', () => {
    const logged = mount(decreasingGoal([isoDaysFromNow(0)]));
    expect(logged.shadowRoot.querySelector('.bar').getAttribute('aria-label')).toContain('slipped today');
    const clean = mount(decreasingGoal([]));
    expect(clean.shadowRoot.querySelector('.bar').getAttribute('aria-label')).not.toContain('slipped today');
  });

  it('aria-label always includes a recent-weeks history clause, even for a fresh goal — recentWeekStates is never trimmed (unlike recentDots)', () => {
    const el = mount(decreasingGoal([], 0));
    const label = el.shadowRoot.querySelector('.bar').getAttribute('aria-label');
    expect(label).toContain('recent weeks:');
    expect(label).toContain('clean');
  });

  it('aria-label\'s history clause reports a slip count for a week that had one', () => {
    // 2 weeks back — the oldest of the 3 displayed weeks (DOT_WINDOW.decreasing) — had a slip.
    const el = mount(decreasingGoal([isoDaysFromWeekStart(-14)], 0));
    const label = el.shadowRoot.querySelector('.bar').getAttribute('aria-label');
    expect(label).toContain('1 slips');
  });
});

describe('goal-item — decreasing: tap/hold', () => {
  it('a plain tap on the current septagon dispatches goal-log-toggle, not goal-tap', () => {
    const el = mount(decreasingGoal());
    const tapEvents = [];
    const toggleEvents = [];
    el.addEventListener('goal-tap', e => tapEvents.push(e));
    el.addEventListener('goal-log-toggle', e => toggleEvents.push(e));

    const current = el.shadowRoot.querySelector('.septagon-week.current');
    const opts = { bubbles: true, composed: true, clientX: 5, clientY: 5, pointerId: 1, button: 0 };
    current.dispatchEvent(new PointerEvent('pointerdown', opts));
    current.dispatchEvent(new PointerEvent('pointerup', opts));

    expect(toggleEvents).toHaveLength(1);
    expect(tapEvents).toHaveLength(0);
  });

  it('a plain tap on a history septagon (read-only) still dispatches goal-tap, not goal-log-toggle', () => {
    const el = mount(decreasingGoal());
    const tapEvents = [];
    const toggleEvents = [];
    el.addEventListener('goal-tap', e => tapEvents.push(e));
    el.addEventListener('goal-log-toggle', e => toggleEvents.push(e));

    const weeks = el.shadowRoot.querySelectorAll('.septagon-strip .septagon-week');
    const history = weeks[0]; // oldest, not .current
    const opts = { bubbles: true, composed: true, clientX: 5, clientY: 5, pointerId: 1, button: 0 };
    history.dispatchEvent(new PointerEvent('pointerdown', opts));
    history.dispatchEvent(new PointerEvent('pointerup', opts));

    expect(tapEvents).toHaveLength(1);
    expect(toggleEvents).toHaveLength(0);
  });

  it('a plain tap elsewhere on the bar still dispatches goal-tap', () => {
    const el = mount(decreasingGoal());
    const tapEvents = [];
    el.addEventListener('goal-tap', e => tapEvents.push(e));
    const title = el.shadowRoot.querySelector('.title');
    const opts = { bubbles: true, composed: true, clientX: 5, clientY: 5, pointerId: 1, button: 0 };
    title.dispatchEvent(new PointerEvent('pointerdown', opts));
    title.dispatchEvent(new PointerEvent('pointerup', opts));
    expect(tapEvents).toHaveLength(1);
  });

  it('holding anywhere on the bar dispatches goal-log-toggle, no scrub/hold-active, and the fill width does not change', async () => {
    const el = mount(decreasingGoal());
    const toggleEvents = [];
    const progressEvents = [];
    el.addEventListener('goal-log-toggle', e => toggleEvents.push(e));
    el.addEventListener('goal-progress', e => progressEvents.push(e));

    const widthBefore = el.shadowRoot.querySelector('.fill').style.width;
    el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 10, clientY: 20, pointerId: 1, button: 0 }));
    await vi.waitFor(() => expect(toggleEvents).toHaveLength(1), { timeout: HOLD_WAIT });
    el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: 10, clientY: 20, pointerId: 1, button: 0 }));

    expect(el.classList.contains('hold-active')).toBe(false);
    expect(progressEvents).toHaveLength(0);
    expect(el.shadowRoot.querySelector('.fill').style.width).toBe(widthBefore);
  });

  it('ArrowRight and ArrowLeft both dispatch goal-log-toggle (a toggle, not a scrub)', () => {
    const el = mount(decreasingGoal());
    const events = [];
    el.addEventListener('goal-log-toggle', e => events.push(e));
    const bar = el.shadowRoot.querySelector('.bar');
    bar.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    bar.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    expect(events).toHaveLength(2);
  });
});

describe('goal-item — decreasing: log tick', () => {
  it('adds .log-tick when a slip is logged for today', () => {
    const el = mount(decreasingGoal([]));
    expect(el.classList.contains('log-tick')).toBe(false);
    el.goal = decreasingGoal([isoDaysFromNow(0)]);
    expect(el.classList.contains('log-tick')).toBe(true);
  });

  it('does not re-trigger .log-tick when un-logging', () => {
    const el = mount(decreasingGoal([isoDaysFromNow(0)]));
    el.classList.remove('log-tick'); // isolate from any mount-time state
    el.goal = decreasingGoal([]);
    expect(el.classList.contains('log-tick')).toBe(false);
  });
});

describe('goal-item — frequency: log tick + celebration', () => {
  it('adds .log-tick when the goal transitions into logged-today', () => {
    const el = mount(weeklyGoal([]));
    expect(el.classList.contains('log-tick')).toBe(false);
    el.goal = weeklyGoal([isoDaysFromNow(0)]);
    expect(el.classList.contains('log-tick')).toBe(true);
  });

  it('does not add .log-tick on the initial mount, even if already logged', () => {
    const el = mount(weeklyGoal([isoDaysFromNow(0)]));
    expect(el.classList.contains('log-tick')).toBe(false);
  });

  it('does not re-trigger .log-tick when un-logging', () => {
    const el = mount(weeklyGoal([isoDaysFromNow(0)]));
    el.classList.remove('log-tick'); // isolate from any mount-time state
    el.goal = weeklyGoal([]);
    expect(el.classList.contains('log-tick')).toBe(false);
  });

  it('triggers the big celebration when the whole window becomes fully met', () => {
    // 5 closed periods already met (weekly, one per week for 5 weeks back) plus
    // today — logging today completes the 6th and final window period.
    const closed = [1, 2, 3, 4, 5].map(w => isoDaysFromNow(-w * 7));
    const el = mount(weeklyGoal(closed, 1));
    expect(el.classList.contains('celebrating')).toBe(false);
    el.goal = weeklyGoal([...closed, isoDaysFromNow(0)], 1);
    expect(el.classList.contains('celebrating')).toBe(true);
  });

  it('celebration spawns particles into .particle-field, then cleans them all up', () => {
    vi.useFakeTimers();
    try {
      const closed = [1, 2, 3, 4, 5].map(w => isoDaysFromNow(-w * 7));
      const el = mount(weeklyGoal(closed, 1));
      el.goal = weeklyGoal([...closed, isoDaysFromNow(0)], 1);

      // Particles spawn staggered over a short window — advance past it.
      vi.advanceTimersByTime(1000);
      const field = el.shadowRoot.querySelector('.particle-field');
      expect(field.children.length).toBeGreaterThan(0);

      // Advance well past the longest possible flight duration — each
      // particle removes itself via its own setTimeout (see
      // _spawnParticles's comment on why that's used instead of
      // 'animationend').
      vi.advanceTimersByTime(5000);
      expect(field.children.length).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('goal-item — tag pills', () => {
  const tagged = tags => ({ id: 'g1', title: 'Goal', tracking: { type: 'percentage', value: 0 }, tags });

  it('renders one .tag-pill per tag', () => {
    const el = mount(tagged(['work', 'urgent']));
    expect(el.shadowRoot.querySelectorAll('.tag-pill').length).toBe(2);
  });

  it('gives each tag pill a background colour', () => {
    const el = mount(tagged(['work']));
    expect(el.shadowRoot.querySelector('.tag-pill').style.background).not.toBe('');
  });

  it('renders the pills inside .content, below the title', () => {
    const el = mount(tagged(['work']));
    const content = el.shadowRoot.querySelector('.content');
    expect(content.querySelector('.tag-pills')).not.toBeNull();
    expect(content.lastElementChild.classList.contains('tag-pills')).toBe(true);
  });

  it('hides the tag-pills container when the goal has no tags', () => {
    const el = mount(tagged([]));
    expect(el.shadowRoot.querySelector('.tag-pills').hidden).toBe(true);
  });

  it('hides the tag-pills container when tags is absent entirely', () => {
    const el = mount({ id: 'g1', title: 'Goal', tracking: { type: 'percentage', value: 0 } });
    expect(el.shadowRoot.querySelector('.tag-pills').hidden).toBe(true);
  });

  it('shows the tag-pills container when the goal has tags', () => {
    const el = mount(tagged(['work']));
    expect(el.shadowRoot.querySelector('.tag-pills').hidden).toBe(false);
  });

  it('re-renders pills when tags change on an existing goal', () => {
    const el = mount(tagged(['work']));
    el.goal = tagged(['work', 'urgent', 'home']);
    expect(el.shadowRoot.querySelectorAll('.tag-pill').length).toBe(3);
  });

  it('matches list-item: same colour for the same tag name', async () => {
    const { tagColor } = await import('../../app/utils/tag-color.js');
    const el = mount(tagged(['health']));
    const pill = el.shadowRoot.querySelector('.tag-pill');
    expect(pill.style.background).toBe(tagColor('health'));
  });
});

describe('goal-item — tags in the accessible name', () => {
  const tagged = tags => ({ id: 'g1', title: 'Goal', tracking: { type: 'percentage', value: 0 }, tags });
  const aria = el => el.shadowRoot.querySelector('.bar').getAttribute('aria-label');

  it('names the tags when they are on screen', () => {
    expect(aria(mount(tagged(['health', 'work'])))).toBe('Goal, tags: health, work');
  });

  it('says nothing about tags when the goal has none', () => {
    expect(aria(mount(tagged([])))).toBe('Goal');
  });

  // The pills hide via CSS alone, so without this the row would read out tags
  // that a sighted user has deliberately turned off for the year.
  it('omits them once the year hides tag colours', () => {
    const el = mount(tagged(['health', 'work']));
    el.tagsVisible = false;
    expect(aria(el)).toBe('Goal');
  });

  it('names them again when the year turns them back on', () => {
    const el = mount(tagged(['health']));
    el.tagsVisible = false;
    el.tagsVisible = true;
    expect(aria(el)).toBe('Goal, tags: health');
  });

  it('defaults to naming them when the page never pushes a value', () => {
    expect(aria(mount(tagged(['health'])))).toContain('tags: health');
  });

  it('appends after the urgency clause, not before it', () => {
    const el = mount({ ...tagged(['health']), dueDate: isoDaysFromNow(-1) });
    expect(aria(el)).toBe('Goal, overdue, tags: health');
  });

  it('leaves the pills themselves out of the a11y tree — the label carries them now', () => {
    const el = mount(tagged(['health']));
    expect(el.shadowRoot.querySelector('.tag-pills').getAttribute('aria-hidden')).toBe('true');
  });
});

// ── Aggregate ("Group") rows ─────────────────────────────────────────────────
// This type deliberately has NO glyph: every other token is an input
// affordance, and a group has nothing to input. What it shows instead is the
// member count, in the same .pct-label slot countdown repurposes for its
// days-remaining readout.

function aggGoal(members, aggValue = 0, extra = {}) {
  return {
    id: 'agg1', title: 'Ship the book', tags: [],
    tracking: { type: 'aggregate', members, aggValue, ...extra },
  };
}
const memberRef = (goalId, weight) =>
  weight === undefined ? { year: '2026', section: 'focus', goalId }
                       : { year: '2026', section: 'focus', goalId, weight };

describe('goal-item — aggregate rows', () => {
  it('fills the bar from the stored aggValue', () => {
    const el = mount(aggGoal([memberRef('a')], 38));
    expect(el.shadowRoot.querySelector('.fill').style.width).toBe('38%');
  });

  it('shows the member count in .pct-label, visible without any drag', () => {
    const el = mount(aggGoal([memberRef('a'), memberRef('b'), memberRef('c')], 38));
    const label = el.shadowRoot.querySelector('.pct-label');
    expect(label.hidden).toBe(false);
    expect(label.textContent).toBe('3 goals');
  });

  it('uses the singular string for exactly one member', () => {
    const el = mount(aggGoal([memberRef('a')], 90));
    expect(el.shadowRoot.querySelector('.pct-label').textContent).toBe('1 goal');
  });

  it('reads zero members as a count of zero rather than crashing', () => {
    const el = mount(aggGoal([], 0));
    expect(el.shadowRoot.querySelector('.pct-label').textContent).toBe('0 goals');
  });

  it('renders no frequency cluster, septagon strip or day-count token', () => {
    const el = mount(aggGoal([memberRef('a')], 50));
    const bar = el.shadowRoot.querySelector('.bar');
    expect(bar.dataset.type).toBe('aggregate');
    // No .bar[data-type="aggregate"] rule exists, so every other type's
    // glyph stays in its default-hidden state — nothing to assert but that
    // the row never set itself up as one of them.
    expect(bar.dataset.freq).toBe('false');
    expect(el.shadowRoot.querySelector('.freq-dots').children.length).toBe(0);
    expect(el.shadowRoot.querySelector('.septagon-strip').children.length).toBe(0);
  });

  it('is a read-only slider — not a toggle, and not arrow-adjustable', () => {
    const el = mount(aggGoal([memberRef('a')], 38));
    const bar = el.shadowRoot.querySelector('.bar');
    expect(bar.getAttribute('role')).toBe('slider');
    expect(bar.getAttribute('aria-readonly')).toBe('true');
    expect(bar.hasAttribute('aria-pressed')).toBe(false);
  });

  it('ignores an arrow-key scrub and emits no progress event', () => {
    const el = mount(aggGoal([memberRef('a')], 38));
    const seen = [];
    el.addEventListener('goal-progress', e => seen.push(e.detail));
    el.onHoldDragKey('right');
    expect(seen).toEqual([]);
    expect(el.shadowRoot.querySelector('.fill').style.width).toBe('38%');
  });

  it('ignores a hold-drag entirely, leaving the fill where it was', () => {
    const el = mount(aggGoal([memberRef('a')], 38));
    const seen = [];
    el.addEventListener('goal-progress', e => seen.push(e.detail));
    el.onHoldDragStart();
    el.onHoldDrag({ endX: 500 });
    el.onHoldDragEnd();
    expect(seen).toEqual([]);
    expect(el.classList.contains('hold-active')).toBe(false);
    expect(el.shadowRoot.querySelector('.fill').style.width).toBe('38%');
  });

  it('emits no log toggle — a group has nothing to log', () => {
    const el = mount(aggGoal([memberRef('a')], 38));
    const seen = [];
    el.addEventListener('goal-log-toggle', e => seen.push(e.detail));
    el.onHoldDragStart();
    el.onHoldDragKey('left');
    expect(seen).toEqual([]);
  });

  it('is still reorderable — the drag handle is unconditional', () => {
    const el = mount(aggGoal([memberRef('a')], 38));
    expect(el.shadowRoot.querySelector('#drag-btn')).toBeTruthy();
  });

  it('announces the percentage and the member count together', () => {
    const el = mount(aggGoal([memberRef('a'), memberRef('b')], 38));
    const label = el.shadowRoot.querySelector('.bar').getAttribute('aria-label');
    expect(label).toContain('Ship the book');
    expect(label).toContain('38%');
    expect(label).toContain('2 goals');
  });

  it('keeps the count label when the row escalates to Failed', () => {
    // .pct-label has its own :host([data-failed]) colour override already, so
    // the label must survive the escalation rather than be swapped out.
    const el = mount(aggGoal([memberRef('a')], 20, {}));
    el.goal = { ...aggGoal([memberRef('a')], 20), dueDate: isoDaysFromNow(-3) };
    expect(el.shadowRoot.querySelector('.pct-label').textContent).toBe('1 goal');
  });
});

// ── asOf: a closed year's row holds the score it ended on ──────────────────
// The row is handed its as-of date by home-page.js (see app/utils/as-of.js);
// these specs drive that property directly, which is also how the component
// stays testable with no store and no year of its own.
describe('goal-item — asOf', () => {
  // 2025's last full ISO week is Mon 22nd – Sun 28th December, so that year
  // freezes at FROZEN below with its target met in the heaviest-weighted
  // period of its own window. The date has to be a genuinely past one: the
  // row reads "is this frozen" as "does my asOf trail real today" (see
  // isFrozen in as-of.js), so a future date would score as asked while
  // still counting as live.
  const FROZEN = '2025-12-28';
  const weekly = () => ({
    id: 'g1', title: 'Run',
    tracking: { type: 'weekly', target: 3, entries: ['2025-12-22', '2025-12-24', '2025-12-26'] },
  });
  const fillWidth = el => el.shadowRoot.querySelector('.fill').style.width;

  it('decays to 0% when read live long after the year, and holds with asOf set', () => {
    const live = mount(weekly());
    expect(fillWidth(live)).toBe('0%');

    const frozen = mount(weekly());
    frozen.asOf = FROZEN;
    expect(fillWidth(frozen)).not.toBe('0%');
  });

  it('re-renders when asOf changes after mount', () => {
    const el = mount(weekly());
    const before = fillWidth(el);
    el.asOf = FROZEN;
    expect(fillWidth(el)).not.toBe(before);
  });

  it('suppresses pace urgency for a closed year but keeps a lapsed deadline', () => {
    // Behind on pace with no deadline: the row must say nothing at all,
    // rather than claim a "log something today" urgency nobody can act on.
    // reminderDays is what opts a goal into pace urgency in the first place,
    // so without it this would assert nothing (see frequency-urgency.js).
    const paceGoal = { ...weekly(), tracking: { type: 'weekly', target: 7, entries: [], reminderDays: 'any' } };
    expect(mount(paceGoal).dataset.urgency).not.toBe('none'); // live: genuinely behind

    const frozen = mount(paceGoal);
    frozen.asOf = FROZEN;
    expect(frozen.dataset.urgency).toBe('none');
    expect(frozen.hasAttribute('data-failed')).toBe(false);

    // A dueDate that really has passed is a fact that doesn't expire, and is
    // read at real today regardless of the frozen score beside it.
    const due = mount({ ...weekly(), dueDate: isoDaysFromNow(-3) });
    due.asOf = FROZEN;
    expect(due.dataset.urgency).toBe('overdue');
  });

  it('defaults to real today when never set, so the component stands alone', () => {
    expect(fillWidth(mount(weekly()))).toBe('0%');
  });
});
