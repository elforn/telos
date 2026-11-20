import { t } from '../../_lib/core/strings.js';

// Toasts name the thing they acted on ("“Read 24 books…year” goal saved") so a
// confirmation is never ambiguous about which goal/item/list it refers to. The
// toast is width-capped and clamped to two lines (see index.html's
// .socle-toast-msg overrides), and the trailing words carry the actual meaning
// ("saved", "moved to Milestones") — so the title has to be bounded *before* it
// reaches the message, not left to CSS ellipsis, which would clip the verb off
// the end instead.
//
// Head-and-tail rather than a plain head truncation: the distinguishing part of
// a user's title is as often at the end as the start ("Read 24 books this year"
// vs "Read 24 books this quarter"), so keeping both ends tells two similar
// goals apart where a head-only cut would render them identical.
const HEAD = 16;
const TAIL = 4;
const ELLIPSIS = '…';

// Longest result we ever return. Truncating a title of exactly this length
// would save nothing, so the guard below is a strict `>`.
export const SHORT_TITLE_MAX = HEAD + ELLIPSIS.length + TAIL;

// Collapses internal whitespace too — a title pasted with a newline in it would
// otherwise force the toast's own line break at an arbitrary point.
export function shortTitle(raw) {
  const title = String(raw ?? '').replace(/\s+/g, ' ').trim();
  if (!title) return t('toast.untitled');
  if (title.length <= SHORT_TITLE_MAX) return title;
  return title.slice(0, HEAD).trimEnd() + ELLIPSIS + title.slice(-TAIL).trimStart();
}
