import { describe, it, expect } from 'vitest';
import {
  exportGoalsMarkdown,
  exportGoalMarkdown,
  exportListMarkdown,
  exportItemsMarkdown,
} from '../../app/utils/export-markdown.js';

// ── Fixtures ──────────────────────────────────────────────────────────────────

const YEAR = '2026';

const GOALS = {
  capstone:  [{ id: '1', title: 'Ship it', tracking: { type: 'percentage', value: 60 }, tags: ['work'], dueDate: '2026-07-03' }],
  milestones: [
    { id: '2', title: 'MVP done',  tracking: { type: 'percentage', value: 100 }, tags: [] },
    { id: '3', title: 'Beta live', tracking: { type: 'percentage', value: 0 },   tags: ['work', 'q2'], notes: 'Need testers' },
  ],
  wow:   [],
  focus: [],
};

const GOALS_WITH_NOTES = {
  capstone: [{ id: '1', title: 'Ship it', tracking: { type: 'percentage', value: 100 }, tags: ['work'], notes: 'Make it happen', dueDate: '2026-07-03' }],
  milestones: [{ id: '2', title: 'MVP done', tracking: { type: 'percentage', value: 50 }, tags: [], notes: undefined }],
  wow: [], focus: [],
};

const LIST = {
  name: 'Gift Ideas',
  items: [
    { id: 'a', title: 'Headphones', status: 'done',   tags: ['tech'],   note: undefined,    url: undefined,             dueDate: undefined },
    { id: 'b', title: 'Running shoes', status: 'open', tags: [],        note: 'Nike ones',  url: 'https://example.com', dueDate: '2026-07-03' },
    { id: 'c', title: 'Coffee machine', status: 'paused', tags: ['home'], note: undefined, url: undefined,             dueDate: undefined },
  ],
};

// ── Goals, no notes, no metadata ─────────────────────────────────────────────

describe('goals, no notes, no metadata', () => {
  it('outputs year heading', () => {
    const out = exportGoalsMarkdown(GOALS, YEAR, {});
    expect(out).toContain('# 2026');
  });

  it('outputs section headings for non-empty sections only', () => {
    const out = exportGoalsMarkdown(GOALS, YEAR, {});
    expect(out).toContain('## Capstone');
    expect(out).toContain('## 3 Month Milestones');
    expect(out).not.toContain('## 8 Week Wow Moments');
    expect(out).not.toContain('## Focus');
  });

  it('marks 100% goals with ✅', () => {
    const out = exportGoalsMarkdown(GOALS, YEAR, {});
    expect(out).toContain('- ✅ MVP done');
  });

  it('outputs in-progress goals with no marker', () => {
    const out = exportGoalsMarkdown(GOALS, YEAR, {});
    expect(out).toContain('- Ship it');
    expect(out).not.toContain('[60%]');
  });

  it('does not include tags', () => {
    const out = exportGoalsMarkdown(GOALS, YEAR, {});
    expect(out).not.toContain('(work)');
  });

  it('uses bullet list format (no --- separators)', () => {
    const out = exportGoalsMarkdown(GOALS, YEAR, {});
    expect(out).not.toContain('---');
  });
});

// ── Goals, no notes, metadata ─────────────────────────────────────────────────

describe('goals, no notes, metadata', () => {
  it('shows percentage for in-progress goals', () => {
    const out = exportGoalsMarkdown(GOALS, YEAR, { metadata: true });
    expect(out).toContain('- [60%] Ship it');
  });

  it('shows ✅ for 100% goals', () => {
    const out = exportGoalsMarkdown(GOALS, YEAR, { metadata: true });
    expect(out).toContain('- ✅ MVP done');
  });

  it('includes tags when present', () => {
    const out = exportGoalsMarkdown(GOALS, YEAR, { metadata: true });
    expect(out).toContain('(work)');
  });

  it('skips tags when absent', () => {
    const out = exportGoalsMarkdown(GOALS, YEAR, { metadata: true });
    expect(out).toContain('- ✅ MVP done');
    expect(out).not.toMatch(/MVP done \(/);
  });

  it('includes due date when present, with . date separators', () => {
    const out = exportGoalsMarkdown(GOALS, YEAR, { metadata: true });
    expect(out).toContain('Due: 2026.07.03');
    expect(out).not.toContain('2026-07-03');
  });

  it('omits due date when absent', () => {
    const out = exportGoalsMarkdown(GOALS, YEAR, { metadata: true });
    const mvpLine = out.split('\n').find(l => l.includes('MVP done'));
    expect(mvpLine).not.toContain('Due:');
  });

  it('uses bullet list format', () => {
    const out = exportGoalsMarkdown(GOALS, YEAR, { metadata: true });
    expect(out).not.toContain('---');
  });
});

// ── Goals, notes, no metadata ─────────────────────────────────────────────────

describe('goals, notes, no metadata', () => {
  it('uses content format with --- separators', () => {
    const out = exportGoalsMarkdown(GOALS_WITH_NOTES, YEAR, { notes: true });
    expect(out).toContain('---');
  });

  it('uses ### for goal headings', () => {
    const out = exportGoalsMarkdown(GOALS_WITH_NOTES, YEAR, { notes: true });
    expect(out).toContain('### ✅ Ship it');
  });

  it('includes note text verbatim', () => {
    const out = exportGoalsMarkdown(GOALS_WITH_NOTES, YEAR, { notes: true });
    expect(out).toContain('Make it happen');
  });

  it('renders goals without notes with only the title separator, no trailing ---', () => {
    const out = exportGoalsMarkdown(GOALS_WITH_NOTES, YEAR, { notes: true });
    expect(out).toContain('### MVP done');
    const idx   = out.indexOf('### MVP done\n---');
    expect(idx).toBeGreaterThan(-1);
    // No blank line + --- immediately after the heading separator
    const after = out.slice(idx + '### MVP done\n---'.length);
    expect(after.startsWith('\n\n---')).toBe(false);
  });

  it('does not include percentage in content', () => {
    const out = exportGoalsMarkdown(GOALS_WITH_NOTES, YEAR, { notes: true });
    expect(out).not.toContain('[100%]');
  });
});

// ── Goals, notes, metadata ────────────────────────────────────────────────────

describe('goals, notes, metadata', () => {
  it('shows [100%] in metadata line for done goals, not a second ✅', () => {
    const out = exportGoalsMarkdown(GOALS_WITH_NOTES, YEAR, { notes: true, metadata: true });
    expect(out).toContain('### ✅ Ship it');
    expect(out).toContain('[100%]');
    // Only one ✅ — in the heading, not in the metadata line
    const lines = out.split('\n');
    const metaLine = lines.find(l => l.startsWith('[100%]'));
    expect(metaLine).toBeDefined();
    expect(metaLine).not.toContain('✅');
  });

  it('includes tags on the metadata line', () => {
    const out = exportGoalsMarkdown(GOALS_WITH_NOTES, YEAR, { notes: true, metadata: true });
    expect(out).toContain('[100%] - (work)');
  });

  it('includes due date on the metadata line', () => {
    const out = exportGoalsMarkdown(GOALS_WITH_NOTES, YEAR, { notes: true, metadata: true });
    expect(out).toContain('[100%] - (work) - Due: 2026.07.03');
  });

  it('omits tag part when tags are empty', () => {
    const out = exportGoalsMarkdown(GOALS_WITH_NOTES, YEAR, { notes: true, metadata: true });
    expect(out).toContain('[50%]');
    expect(out).not.toMatch(/\[50%\] - \(/);
  });
});

// ── Single goal ───────────────────────────────────────────────────────────────

describe('exportGoalMarkdown', () => {
  const GOAL = { id: '1', title: 'Ship it', tracking: { type: 'percentage', value: 60 }, tags: ['work'], dueDate: '2026-07-03' };
  const GOAL_DONE = { id: '2', title: 'Done goal', tracking: { type: 'percentage', value: 100 }, tags: [] };
  const GOAL_WITH_NOTES = { id: '3', title: 'Ship it', tracking: { type: 'percentage', value: 100 }, tags: ['work'], notes: 'Make it happen', dueDate: '2026-07-03' };

  it('uses the goal title as the top-level heading', () => {
    const out = exportGoalMarkdown(GOAL, {});
    expect(out.split('\n')[0]).toBe('# Ship it');
  });

  it('no notes, no metadata: heading plus a plain bullet line', () => {
    const out = exportGoalMarkdown(GOAL, {});
    expect(out).toBe('# Ship it\n\n- Ship it');
  });

  it('marks a completed goal with a checkmark on the heading and bullet', () => {
    const out = exportGoalMarkdown(GOAL_DONE, {});
    expect(out).toContain('# ✅ Done goal');
    expect(out).toContain('- ✅ Done goal');
  });

  it('metadata adds percentage, tags, and due date to the bullet line', () => {
    const out = exportGoalMarkdown(GOAL, { metadata: true });
    expect(out).toContain('- [60%] Ship it (work) Due: 2026.07.03');
  });

  it('notes mode includes the notes body between --- separators', () => {
    const out = exportGoalMarkdown(GOAL_WITH_NOTES, { notes: true });
    expect(out).toBe('# ✅ Ship it\n---\n\nMake it happen\n\n---');
  });

  it('notes + metadata includes both the metadata line and the notes body', () => {
    const out = exportGoalMarkdown(GOAL_WITH_NOTES, { notes: true, metadata: true });
    expect(out).toContain('[100%] - (work) - Due: 2026.07.03');
    expect(out).toContain('Make it happen');
    // Only one checkmark — in the heading, not duplicated in the metadata line
    const metaLine = out.split('\n').find(l => l.startsWith('[100%]'));
    expect(metaLine).not.toContain('✅');
  });

  it('notes mode with no notes and no metadata has no closing --- (no body)', () => {
    const out = exportGoalMarkdown({ ...GOAL, notes: undefined }, { notes: true });
    expect(out).toBe('# Ship it\n---');
  });

  // percentValue(goal) must drive export the same way for frequency goals as
  // for percentage goals — these weren't covered by the mechanical fixture
  // conversion to `tracking`, which only ever touched percentage-type goals.
  function isoDaysFromNow(days) {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  it('shows a computed percentage (not [object Object]) for a weekly goal', () => {
    // target 1, a single entry logged today, nothing in the other 5 windowed
    // weeks — weighted average = (1×6)/21 ≈ 28.57%, rounds to 29%.
    const goal = { id: '4', title: 'Move daily', tracking: { type: 'weekly', target: 1, entries: [isoDaysFromNow(0)] }, tags: [] };
    const out = exportGoalMarkdown(goal, { metadata: true });
    expect(out).toContain('- [29%] Move daily');
  });

  it('marks a fully-met weekly goal (whole window) as done, same as a 100% percentage goal', () => {
    const entries = [0, 1, 2, 3, 4, 5].map(w => isoDaysFromNow(-w * 7));
    const goal = { id: '5', title: 'Consistent', tracking: { type: 'weekly', target: 1, entries }, tags: [] };
    const out = exportGoalMarkdown(goal, {});
    expect(out).toContain('# ✅ Consistent');
    expect(out).toContain('- ✅ Consistent');
  });
});

// ── Year export, reflection ──────────────────────────────────────────────────

describe('exportGoalsMarkdown — reflection', () => {
  it('adds no Reflection section when reflection is absent', () => {
    const out = exportGoalsMarkdown(GOALS, YEAR, {});
    expect(out).not.toContain('## Reflection');
  });

  it('adds no Reflection section for an empty reflection (no scores, no comment)', () => {
    const out = exportGoalsMarkdown(GOALS, YEAR, { reflection: { scores: {}, comment: '' } });
    expect(out).not.toContain('## Reflection');
  });

  it('lists every rated aspect with its score out of 5', () => {
    const reflection = { scores: { people: 4, health: 3, wealth: 5, contribution: 2, wonder: 1 }, comment: '' };
    const out = exportGoalsMarkdown(GOALS, YEAR, { reflection });
    expect(out).toContain('## Reflection');
    expect(out).toContain('- People: 4/5');
    expect(out).toContain('- Health: 3/5');
    expect(out).toContain('- Wealth: 5/5');
    expect(out).toContain('- Contribution: 2/5');
    expect(out).toContain('- Wonder: 1/5');
  });

  it('omits unrated aspects from a partial reflection', () => {
    const out = exportGoalsMarkdown(GOALS, YEAR, { reflection: { scores: { people: 4 } } });
    expect(out).toContain('- People: 4/5');
    expect(out).not.toContain('Health:');
  });

  it('includes the comment text after the scores', () => {
    const out = exportGoalsMarkdown(GOALS, YEAR, { reflection: { scores: { people: 4 }, comment: 'Great year overall.' } });
    expect(out).toContain('Great year overall.');
    expect(out.indexOf('People: 4/5')).toBeLessThan(out.indexOf('Great year overall.'));
  });

  it('includes just the comment when nothing is scored', () => {
    const out = exportGoalsMarkdown(GOALS, YEAR, { reflection: { scores: {}, comment: 'Just a note.' } });
    expect(out).toContain('## Reflection');
    expect(out).toContain('Just a note.');
  });
});

// ── Lists, no notes, no metadata ─────────────────────────────────────────────

describe('lists, no notes, no metadata', () => {
  it('outputs list name as heading', () => {
    const out = exportListMarkdown(LIST, {});
    expect(out).toContain('# Gift Ideas');
  });

  it('marks done items with ✅', () => {
    const out = exportListMarkdown(LIST, {});
    expect(out).toContain('- ✅ Headphones');
  });

  it('outputs open and paused items with no marker', () => {
    const out = exportListMarkdown(LIST, {});
    expect(out).toContain('- Running shoes');
    expect(out).toContain('- Coffee machine');
    expect(out).not.toContain('[ ]');
    expect(out).not.toContain('[-]');
  });

  it('does not include note, url, or due date', () => {
    const out = exportListMarkdown(LIST, {});
    expect(out).not.toContain('Nike ones');
    expect(out).not.toContain('example.com');
    expect(out).not.toContain('Due:');
  });
});

// ── Lists, no notes, metadata ─────────────────────────────────────────────────

describe('lists, no notes, metadata', () => {
  it('shows ✅ for done items', () => {
    const out = exportListMarkdown(LIST, { metadata: true });
    expect(out).toContain('- ✅ Headphones (tech)');
  });

  it('shows [ ] for open items', () => {
    const out = exportListMarkdown(LIST, { metadata: true });
    expect(out).toContain('- [ ] Running shoes');
  });

  it('shows [-] for paused items', () => {
    const out = exportListMarkdown(LIST, { metadata: true });
    expect(out).toContain('- [-] Coffee machine (home)');
  });

  it('includes due date', () => {
    const out = exportListMarkdown(LIST, { metadata: true });
    expect(out).toContain('Due: 2026.07.03');
  });

  it('converts date separators from - to .', () => {
    const out = exportListMarkdown(LIST, { metadata: true });
    expect(out).not.toContain('2026-07-03');
    expect(out).toContain('2026.07.03');
  });

  it('does not include notes or url', () => {
    const out = exportListMarkdown(LIST, { metadata: true });
    expect(out).not.toContain('Nike ones');
    expect(out).not.toContain('example.com');
  });
});

// ── Lists, notes, no metadata ─────────────────────────────────────────────────

describe('lists, notes, no metadata', () => {
  it('uses content format with --- separators', () => {
    const out = exportListMarkdown(LIST, { notes: true });
    expect(out).toContain('---');
  });

  it('uses ## for item headings', () => {
    const out = exportListMarkdown(LIST, { notes: true });
    expect(out).toContain('## ✅ Headphones');
    expect(out).toContain('## Running shoes');
  });

  it('includes note content', () => {
    const out = exportListMarkdown(LIST, { notes: true });
    expect(out).toContain('Nike ones');
  });

  it('includes url with URL: prefix', () => {
    const out = exportListMarkdown(LIST, { notes: true });
    expect(out).toContain('URL: https://example.com');
  });

  it('renders items with no note or url with only the title separator, no trailing ---', () => {
    const out = exportListMarkdown(LIST, { notes: true });
    expect(out).toContain('## ✅ Headphones');
    const idx   = out.indexOf('## ✅ Headphones\n---');
    expect(idx).toBeGreaterThan(-1);
    const after = out.slice(idx + '## ✅ Headphones\n---'.length);
    expect(after.startsWith('\n\n---')).toBe(false);
  });

  it('does not include status markers (no metadata)', () => {
    const out = exportListMarkdown(LIST, { notes: true });
    expect(out).not.toContain('[ ]');
    expect(out).not.toContain('[-]');
  });
});

// ── Lists, notes, metadata ────────────────────────────────────────────────────

describe('lists, notes, metadata', () => {
  it('includes status markers in headings', () => {
    const out = exportListMarkdown(LIST, { notes: true, metadata: true });
    expect(out).toContain('## ✅ Headphones');
    expect(out).toContain('## [ ] Running shoes');
    expect(out).toContain('## [-] Coffee machine');
  });

  it('includes due date on metadata line', () => {
    const out = exportListMarkdown(LIST, { notes: true, metadata: true });
    expect(out).toContain('Due: 2026.07.03');
  });

  it('includes Paused label for paused items', () => {
    const out = exportListMarkdown(LIST, { notes: true, metadata: true });
    expect(out).toContain('Paused');
  });

  it('includes note content', () => {
    const out = exportListMarkdown(LIST, { notes: true, metadata: true });
    expect(out).toContain('Nike ones');
  });

  it('includes url with URL: prefix', () => {
    const out = exportListMarkdown(LIST, { notes: true, metadata: true });
    expect(out).toContain('URL: https://example.com');
  });
});

// ── exportItemsMarkdown (multi-select subset) ─────────────────────────────────

describe('exportItemsMarkdown (multi-select)', () => {
  it('uses the provided title as the heading', () => {
    const items = LIST.items.slice(0, 2);
    const out = exportItemsMarkdown(items, 'My Selection', {});
    expect(out).toContain('# My Selection');
    expect(out).not.toContain('# Gift Ideas');
  });

  it('only includes the provided items', () => {
    const items = [LIST.items[0]];
    const out = exportItemsMarkdown(items, 'Gift Ideas', {});
    expect(out).toContain('Headphones');
    expect(out).not.toContain('Running shoes');
  });
});

// Exporting a past year has to print the scores that year ended on — read
// live, its weekly goals would all be 0% and its Avoid goals all 100%,
// since percentValue's window has long since slid off the end of it.
// See app/utils/as-of.js.
describe('exportGoalsMarkdown — a closed year exports frozen scores', () => {
  // 2025's last full ISO week is Mon 22nd – Sun 28th December, so that year
  // freezes at 2025-12-28 with its target met in the heaviest-weighted
  // period of its own window.
  const weekly = {
    id: 'w1', title: 'Run', tags: [],
    tracking: { type: 'weekly', target: 3, entries: ['2025-12-22', '2025-12-24', '2025-12-26'] },
  };
  const goals = { capstone: [weekly], milestones: [], wow: [], focus: [] };

  it('prints a non-zero percentage for a closed year', () => {
    const out = exportGoalsMarkdown(goals, 2025, { metadata: true });
    expect(out).not.toContain('[0%]');
  });

  it('prints the same percentage in the notes layout', () => {
    const list = exportGoalsMarkdown(goals, 2025, { metadata: true });
    const block = exportGoalsMarkdown(goals, 2025, { metadata: true, notes: true });
    const pct = list.match(/\[(\d+)%\]/)[1];
    expect(block).toContain(`[${pct}%]`);
  });

  it('a single-goal export freezes only when told which year the goal is from', () => {
    const withYear = exportGoalMarkdown(weekly, { metadata: true, year: 2025 });
    const without  = exportGoalMarkdown(weekly, { metadata: true });
    expect(withYear).not.toContain('[0%]');
    expect(without).toContain('[0%]');
  });
});
