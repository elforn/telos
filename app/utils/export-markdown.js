import { percentValue } from './tracking.js';
import { asOfForGoal } from './as-of.js';
import { REFLECTION_ASPECTS } from './reflection.js';

const SECTION_LABELS = {
  capstone:   'Capstone',
  milestones: '3 Month Milestones',
  wow:        '8 Week Wow Moments',
  focus:      'Focus',
};

const SECTIONS = ['capstone', 'milestones', 'wow', 'focus'];

// Hardcoded English, like SECTION_LABELS above — this module ignores i18n
// entirely regardless of the active locale. Only the label text is
// duplicated here; the aspect list/order itself still comes from
// REFLECTION_ASPECTS so there's one place that ever changes it.
const REFLECTION_LABELS = {
  people:       'People',
  health:       'Health',
  wealth:       'Wealth',
  contribution: 'Contribution',
  wonder:       'Wonder',
};

function _reflectionBlock(reflection) {
  const scoreLines = REFLECTION_ASPECTS
    .map(({ key }) => [key, reflection?.scores?.[key]])
    .filter(([, score]) => score != null)
    .map(([key, score]) => `- ${REFLECTION_LABELS[key]}: ${score}/5`);

  if (!scoreLines.length && !reflection?.comment) return null;

  const lines = ['## Reflection', ''];
  lines.push(...scoreLines);
  if (reflection.comment) lines.push('', reflection.comment);
  return lines.join('\n');
}

function _formatDate(iso) {
  return iso ? iso.replace(/-/g, '.') : null;
}

function _tags(tags) {
  return tags?.length ? `(${tags.join(', ')})` : null;
}

// ── Goals ─────────────────────────────────────────────────────────────────────

// `asOf` is the date the goal's score is read at — today for a running
// year, that year's freeze date once it has closed (see app/utils/as-of.js).
// Without it, exporting a past year prints every weekly goal at 0% and every
// Avoid goal at 100%, since percentValue's window has long since slid off
// the end of that year.
function _goalListLine(goal, metadata, asOf) {
  const done = percentValue(goal, asOf) === 100;
  if (metadata) {
    const pct  = done ? '✅' : `[${percentValue(goal, asOf)}%]`;
    const tags = _tags(goal.tags);
    const due  = goal.dueDate ? `Due: ${_formatDate(goal.dueDate)}` : null;
    const parts = [tags, due].filter(Boolean);
    const suffix = parts.length ? ` ${parts.join(' ')}` : '';
    return `- ${pct} ${goal.title}${suffix}`;
  }
  return done ? `- ✅ ${goal.title}` : `- ${goal.title}`;
}

function _goalContentBlock(goal, metadata, asOf) {
  const done   = percentValue(goal, asOf) === 100;
  const prefix = done ? '✅ ' : '';
  const lines  = [`### ${prefix}${goal.title}`, '---'];
  let hasBody  = false;

  if (metadata) {
    const pct  = `[${percentValue(goal, asOf)}%]`;
    const tags = _tags(goal.tags);
    const due  = goal.dueDate ? `Due: ${_formatDate(goal.dueDate)}` : null;
    const parts = [tags, due].filter(Boolean);
    lines.push('', `${pct}${parts.length ? ` - ${parts.join(' - ')}` : ''}`);
    hasBody = true;
  }

  if (goal.notes) { lines.push('', goal.notes); hasBody = true; }
  if (hasBody) lines.push('', '---');
  return lines.join('\n');
}

export function exportGoalsMarkdown(yearGoals, year, { metadata = false, notes = false, reflection = null } = {}) {
  const lines = [`# ${year}`];

  for (const section of SECTIONS) {
    const goals = yearGoals?.[section] ?? [];
    if (!goals.length) continue;

    const label = SECTION_LABELS[section];

    if (notes) {
      lines.push('', `## ${label}`, '---');
      for (const goal of goals) {
        lines.push('', _goalContentBlock(goal, metadata, asOfForGoal(year, goal)));
      }
    } else {
      lines.push('', `## ${label}`, '');
      for (const goal of goals) {
        lines.push(_goalListLine(goal, metadata, asOfForGoal(year, goal)));
      }
    }
  }

  const reflectionBlock = _reflectionBlock(reflection);
  if (reflectionBlock) lines.push('', reflectionBlock);

  return lines.join('\n');
}

// Single-goal export (mirrors exportItemsMarkdown's single-item shape: the goal's
// own title becomes the top-level heading, since there's no container title like
// a list name to use instead).
// `year` is the year key the goal was found under — optional, since not
// every caller has one, but without it a goal from a closed year exports
// its decayed live score rather than the one it finished on.
export function exportGoalMarkdown(goal, { metadata = false, notes = false, year = null } = {}) {
  const asOf    = year == null ? undefined : asOfForGoal(year, goal);
  const done    = percentValue(goal, asOf) === 100;
  const prefix  = done ? '✅ ' : '';
  const heading = `# ${prefix}${goal.title}`;

  if (!notes) {
    return [heading, '', _goalListLine(goal, metadata, asOf)].join('\n');
  }

  const lines = [heading, '---'];
  let hasBody = false;

  if (metadata) {
    const pct  = `[${percentValue(goal, asOf)}%]`;
    const tags = _tags(goal.tags);
    const due  = goal.dueDate ? `Due: ${_formatDate(goal.dueDate)}` : null;
    const parts = [tags, due].filter(Boolean);
    lines.push('', `${pct}${parts.length ? ` - ${parts.join(' - ')}` : ''}`);
    hasBody = true;
  }

  if (goal.notes) { lines.push('', goal.notes); hasBody = true; }
  if (hasBody) lines.push('', '---');
  return lines.join('\n');
}

// ── Lists ─────────────────────────────────────────────────────────────────────

function _itemListLine(item, metadata) {
  const done = item.status === 'done';
  if (metadata) {
    const marker = done ? '✅' : item.status === 'paused' ? '[-]' : '[ ]';
    const tags   = _tags(item.tags);
    const due    = item.dueDate ? `Due: ${_formatDate(item.dueDate)}` : null;
    const parts  = [tags, due].filter(Boolean);
    const suffix = parts.length ? ` ${parts.join(' ')}` : '';
    return `- ${marker} ${item.title}${suffix}`;
  }
  return done ? `- ✅ ${item.title}` : `- ${item.title}`;
}

function _itemContentBlock(item, metadata) {
  const done = item.status === 'done';
  const marker = done ? '✅ ' : item.status === 'paused' ? '[-] ' : '[ ] ';
  const prefix = metadata ? marker : (done ? '✅ ' : '');
  const lines  = [`## ${prefix}${item.title}`, '---'];

  let hasBody = false;

  if (metadata) {
    const due    = item.dueDate ? `Due: ${_formatDate(item.dueDate)}` : null;
    const tags   = _tags(item.tags);
    const paused = item.status === 'paused' ? 'Paused' : null;
    const parts  = [due, tags, paused].filter(Boolean);
    if (parts.length) { lines.push('', parts.join(' - ')); hasBody = true; }
  }

  if (item.note)  { lines.push('', item.note);          hasBody = true; }
  if (item.url)   { lines.push('', `URL: ${item.url}`); hasBody = true; }
  if (hasBody) lines.push('', '---');
  return lines.join('\n');
}

function _exportItems(items, title, { metadata = false, notes = false } = {}) {
  if (notes) {
    const lines = [`# ${title}`, '---'];
    for (const item of items) {
      lines.push('', _itemContentBlock(item, metadata));
    }
    return lines.join('\n');
  }

  const lines = [`# ${title}`, ''];
  for (const item of items) {
    lines.push(_itemListLine(item, metadata));
  }
  return lines.join('\n');
}

export function exportListMarkdown(list, options) {
  return _exportItems(list.items ?? [], list.name, options);
}

export function exportItemsMarkdown(items, listTitle, options) {
  return _exportItems(items, listTitle, options);
}
