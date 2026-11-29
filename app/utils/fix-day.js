import { t } from '../../_lib/core/strings.js';
import { todayISO } from './today-iso.js';
import { isDecreasing, percentHistory, historyValueAt } from './tracking.js';

const MONTH_KEYS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

// Builds the Fix-a-day chip strip: 1 January of `year` through today (or 31
// December for a past year), oldest first, with a plain month-label divider
// wherever the strip crosses into a new calendar month. Shared by
// goal-dialog.js's own two copies of the strip (the edit view's inline one
// and the analytics footer's, see that file's _renderDayChipsInto) so they
// always build the identical strip from the identical goal — see
// goal-dialog.js's own history of why the span is year-bounded rather than a
// per-type trailing window.
export function buildFixDayChipNodes(goal, year) {
  const decreasing = isDecreasing(goal);
  const entries = new Set(goal?.tracking?.entries ?? []);
  const today = todayISO();
  const [ty, tm, td] = today.split('-').map(Number);
  const dows = [t('goal-dialog.dow-sun'), t('goal-dialog.dow-mon'), t('goal-dialog.dow-tue'), t('goal-dialog.dow-wed'), t('goal-dialog.dow-thu'), t('goal-dialog.dow-fri'), t('goal-dialog.dow-sat')];
  const yearNum = Number(year);
  const yearStart = new Date(yearNum, 0, 1);
  const yearEnd = new Date(yearNum, 11, 31);
  const todayDate = new Date(ty, tm - 1, td);
  const end = todayDate > yearEnd ? yearEnd : todayDate < yearStart ? yearStart : todayDate;
  const span = Math.round((end - yearStart) / 86400000) + 1;
  const [ey, em, ed] = [end.getFullYear(), end.getMonth(), end.getDate()];
  const nodes = [];
  let lastMonth = null;
  for (let i = span - 1; i >= 0; i--) {
    const d = new Date(ey, em, ed - i);
    if (d.getMonth() !== lastMonth) {
      lastMonth = d.getMonth();
      const divider = document.createElement('span');
      divider.className = 'day-divider';
      divider.setAttribute('aria-hidden', 'true');
      divider.textContent = t(`goal-dialog.month-${MONTH_KEYS[lastMonth]}`);
      nodes.push(divider);
    }
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const logged = entries.has(iso);
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'day-chip';
    chip.dataset.iso = iso;
    chip.dataset.logged = String(logged);
    // Avoid inverts the pressed/highlighted convention every other type
    // uses — see goal-dialog.js's _renderDayChipsInto for the full rationale.
    chip.setAttribute('aria-pressed', String(decreasing ? !logged : logged));
    const loggedWord = t(decreasing ? 'goal-dialog.fixday-slipped' : 'goal-dialog.fixday-logged');
    chip.setAttribute('aria-label', `${dows[d.getDay()]} ${d.getDate()}${logged ? `, ${loggedWord}` : ''}`);
    chip.innerHTML = `<span class="dow" aria-hidden="true">${dows[d.getDay()]}</span><span class="num" aria-hidden="true">${d.getDate()}</span>`;
    nodes.push(chip);
  }
  return nodes;
}

// Pure read of what the percentage Fix-a-day field should show for `iso` —
// the day's own recorded value if it has one, else whatever value was
// already in effect that day (carried forward from the most recent earlier
// snapshot). Shared by goal-dialog.js's own two copies of the percentage row
// (via its _renderFixPctInto) so the field and the Progress chart never
// disagree about "what applied on that date".
export function fixPctStateFor(goal, iso) {
  const history = percentHistory(goal);
  const own = history.find(h => h.date === iso);
  const value = own ? own.value : (historyValueAt(history, iso) ?? 0);
  const priorDate = own ? null : [...history].reverse().find(h => h.date < iso)?.date ?? null;
  return { value, isOwn: !!own, priorDate };
}
