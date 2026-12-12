// Aggregates goals (every year) and list items (every list, including
// archived ones) into the Overdue/Today/Tomorrow buckets the Upcoming dialog
// and bottom-nav badge both read. Pure and store-agnostic — callers pass in
// whatever slice of state they have (see bottom-nav.js). A goal's placement
// merges two independent urgency sources — its plain dueDate countdown and
// its own frequency pace (see frequency-urgency.js) — to whichever is
// worse, exactly mirroring goal-item's own row icon so a goal's Upcoming
// placement always matches what its row is showing.
import { urgencyOf, daysUntil } from './urgency.js';
import { isActiveForUrgency } from './tracking.js';
import { goalUrgencyOf, frequencyMissedDetail } from './frequency-urgency.js';
import { yearDeadlinesLevel, listDeadlinesVisible } from './deadline-visibility.js';
import { asOfForGoal, isFrozen } from './as-of.js';

const GOAL_SECTIONS = ['capstone', 'milestones', 'wow', 'focus'];

// entry.detail is optional descriptive commentary for the dialog row —
// never affects bucket placement, purely "why": a plain dueDate overdue
// gets how many days past due; a frequency-driven overdue/tomorrow-with-
// shortfall gets frequencyMissedDetail's own count-or-days shape (see that
// function for the two forms). Deadline wins when both would apply — a
// goal with an overdue dueDate is showing that as the more legible reason,
// even if it's also behind on pace; only reaches for the frequency detail
// once the dueDate itself isn't the overdue one.
function goalDetail(goal, active, pacingActive) {
  if (urgencyOf(goal.dueDate, active) === 'overdue') {
    return { kind: 'overdue', days: -daysUntil(goal.dueDate) };
  }
  return frequencyMissedDetail(goal, pacingActive);
}

// List items have no frequency tracking at all (only goals track
// progress) — a plain dueDate overdue is the only detail that can ever apply.
function itemDetail(item, active) {
  return urgencyOf(item.dueDate, active) === 'overdue'
    ? { kind: 'overdue', days: -daysUntil(item.dueDate) }
    : null;
}

// Archived goals are excluded, matching the existing rule that urgency
// badges only ever show for `!archived` goals. Archived lists are NOT
// excluded — a due date stays meaningful regardless of whether the list
// itself has been tucked away (see CLAUDE.md's Upcoming-view scope note).
//
// 'tomorrow' is now a first-class bucket value in its own right (see
// urgency.js/frequency-urgency.js), not a separate flag layered on top of
// 'week' — so placement is a single bucket check for goals and items alike,
// the same shape as the overdue/today branches right next to it, rather than
// the old OR-of-two-different-tomorrow-signals it used to take to detect the
// same thing. The two-source merge itself now lives in goalUrgencyOf (see
// frequency-urgency.js) rather than being spelled out here, so this file and
// goal-item.js can no longer drift apart on what a goal's bucket is.
//
// goalsDeadlinesVisible/listsDeadlinesVisible gate a whole year's goals or a
// whole list's items out of this aggregation entirely when 'off' — the same
// "hides icon AND notifications together" rule goal-item.js/list-item.js
// apply to their own row markers, so a year/list you've silenced in-app
// doesn't keep nagging you in the notification digest either (see
// deadline-visibility.js). A year at 'warn' participates fully here, same
// as 'full' — this function only ever reads the icon-facing computation
// (frequencyUrgencyOf, not the row's frequencyRowUrgencyOf), so it has no
// concept of Failed to suppress in the first place; 'warn' only affects
// whether a goal's *row* can go full-row-red, never its Upcoming placement.
export function collectUpcoming({ goals, lists, goalsDeadlinesVisible, listsDeadlinesVisible } = {}) {
  const overdue = [];
  const today = [];
  const tomorrow = [];

  for (const [year, yg] of Object.entries(goals ?? {})) {
    if (yearDeadlinesLevel(goalsDeadlinesVisible, year) === 'off') continue;
    for (const section of GOAL_SECTIONS) {
      for (const goal of yg?.[section] ?? []) {
        if (goal.archived) continue;
        // Two different dates, deliberately:
        //
        // `active` is score-derived, so it reads at the goal's own year's
        // as-of date — a weekly goal frozen at 100% for a closed year is
        // finished and has no urgency left, where real today would show it
        // decayed back below 100 and "active" again.
        //
        // Urgency itself still reads at real today. A dueDate is an
        // absolute calendar fact that doesn't care which year the goal is
        // filed under (a 2025 goal can carry a 2026 deadline, and it passes
        // when it passes), and pace urgency doesn't need a frozen date
        // because for a closed year it is switched off outright — see
        // goalUrgencyOf's `pacingActive` and app/utils/as-of.js. That gate
        // is what keeps a closed year out of the digest, the bell badge and
        // this dialog on pace grounds, independent of whatever deadline
        // level the year happens to have stored.
        const asOf = asOfForGoal(year, goal);
        const active = isActiveForUrgency(goal, asOf);
        const pacing = active && !isFrozen(asOf);
        const entry = { kind: 'goal', id: goal.id, title: goal.title, year, section };
        const detail = goalDetail(goal, active, pacing);
        if (detail) entry.detail = detail;
        const bucket = goalUrgencyOf(goal, active, undefined, pacing);
        if (bucket === 'overdue') overdue.push(entry);
        else if (bucket === 'today') today.push(entry);
        else if (bucket === 'tomorrow') tomorrow.push(entry);
      }
    }
  }

  for (const list of lists ?? []) {
    if (!listDeadlinesVisible(listsDeadlinesVisible, list.id)) continue;
    for (const item of list.items ?? []) {
      const active = item.status !== 'done' && item.status !== 'closed';
      const entry = { kind: 'item', id: item.id, title: item.title, listId: list.id, listName: list.name };
      const detail = itemDetail(item, active);
      if (detail) entry.detail = detail;
      const bucket = urgencyOf(item.dueDate, active);
      if (bucket === 'overdue') overdue.push(entry);
      else if (bucket === 'today') today.push(entry);
      else if (bucket === 'tomorrow') tomorrow.push(entry);
    }
  }

  return { overdue, today, tomorrow };
}

// The bottom-nav badge count: overdue + today only — tomorrow is
// deliberately excluded from the number even though tomorrow's items still
// appear in the dialog itself. Overdue and Today never share an item (each
// item/goal resolves to exactly one bucket via urgencyOf), so this is a
// plain sum, no dedup needed.
export function upcomingBadgeCount({ overdue, today }) {
  return (overdue?.length ?? 0) + (today?.length ?? 0);
}

// The exact inverse of collectUpcoming's own gating — years/lists whose
// deadlines are currently *hidden* ('off' — 'warn' is not hidden, it already
// gets full normal placement in collectUpcoming above), PLUS any archived
// goal, regardless of its year's own level: archiving is its own separate
// reason to be second-class, independent of the year-level setting — an
// archived goal in an otherwise-'full' year still belongs here, not in the
// main Upcoming dialog (collectUpcoming excludes archived goals outright,
// unchanged). Only overdue/today items surface (no 'tomorrow' tier, no
// entry.detail commentary): this is deliberately second-class, a quiet
// "here's what you're not seeing" list, not a parallel Upcoming view.
// Entries carry `archived: true` when that's the reason they're here, so
// the Hidden-items dialog can label them distinctly from a merely
// deadline-off year/list. Reachable only from a link inside
// <upcoming-dialog> — see hidden-items-dialog.js — never a notification
// trigger on its own (see buildDigest's own doc in notification-digest.js).
export function collectHiddenUrgent({ goals, lists, goalsDeadlinesVisible, listsDeadlinesVisible } = {}) {
  const hidden = [];

  for (const [year, yg] of Object.entries(goals ?? {})) {
    const yearHidden = yearDeadlinesLevel(goalsDeadlinesVisible, year) === 'off';
    for (const section of GOAL_SECTIONS) {
      for (const goal of yg?.[section] ?? []) {
        if (!yearHidden && !goal.archived) continue;
        const asOf = asOfForGoal(year, goal);
        const active = isActiveForUrgency(goal, asOf);
        const bucket = goalUrgencyOf(goal, active, undefined, active && !isFrozen(asOf));
        if (bucket === 'overdue' || bucket === 'today') {
          const entry = { kind: 'goal', id: goal.id, title: goal.title, year, section };
          if (goal.archived) entry.archived = true;
          hidden.push(entry);
        }
      }
    }
  }

  for (const list of lists ?? []) {
    if (listDeadlinesVisible(listsDeadlinesVisible, list.id)) continue;
    for (const item of list.items ?? []) {
      const active = item.status !== 'done' && item.status !== 'closed';
      const bucket = urgencyOf(item.dueDate, active);
      if (bucket === 'overdue' || bucket === 'today') {
        hidden.push({ kind: 'item', id: item.id, title: item.title, listId: list.id, listName: list.name });
      }
    }
  }

  return hidden;
}
