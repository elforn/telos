import { AppElement } from '../../../_lib/core/app-element.js';
import { attachMarkdownHighlight } from '../../utils/markdown-highlight.js';
import { t } from '../../../_lib/core/strings.js';
import '../../../_lib/modules/modal-dialog/modal-dialog.js';
import '../list-picker-dialog/list-picker-dialog.js';
import '../goal-picker-dialog/goal-picker-dialog.js';
import '../tag-input/tag-input.js';
import '../goal-analytics/goal-analytics.js';
import { pagesFor } from '../../utils/goal-analytics.js';
import { icons } from '../../icons.js';
import { installDialogSnapshot } from '../../utils/dialog-snapshot.js';
import { installDraftToggle } from '../../utils/draft-toggle.js';
import { setPercent, clearPercentAt, DEFAULT_TARGET, WEEKDAYS, targetLimitsFor, isEntryType, isDecreasing, percentValue, currentPeriodCount, currentAllowanceSpent, countdownDaysRemaining, hasResettableProgress } from '../../utils/tracking.js';
import { buildFixDayChipNodes, fixPctStateFor } from '../../utils/fix-day.js';
import { scheduledDayStates } from '../../utils/frequency-urgency.js';
import { buildDayStrip, dayStripStyles } from '../../utils/day-strip.js';
import { todayISO } from '../../utils/today-iso.js';
import { swatches } from '../../utils/color-palette.js';
import { optionRowStyles } from '../../utils/option-row.js';
import { AGGREGATE_WEIGHT_LIMITS, memberKey, memberWeight, goalsFromEntries, computeAggregate } from '../../utils/aggregate.js';
import { asOfForGoal, asOfFor } from '../../utils/as-of.js';

const SECTIONS  = ['capstone', 'milestones', 'wow', 'focus'];
const SNAPSHOT_KEY = 'telos:snapshot.new-goal';
const TYPES = ['percentage', 'weekly', 'monthly', 'decreasing', 'countdown', 'daycount', 'aggregate'];
// Every chart inside goal-analytics that keeps its own independent
// horizontal scroll (see that file's own _syncScrollable). Queried by id
// regardless of which analytics page is current — querySelector harmlessly
// returns null for an id that doesn't exist on whichever page is showing,
// so one flat list covers Overview/Score/Activity without needing to know
// which chart belongs to which page.
const CHART_SCROLL_IDS = ['perf-scroll', 'hist-scroll', 'cal-scroll', 'freq-scroll', 'calc-scroll'];
// "12 Apr" for the carried-over hint — localised month, no year, since the
// picker is already constrained to the goal's own year.
function formatShortDate(iso) {
  const [, m, d] = iso.split('-');
  return `${Number(d)} ${t(`goal-dialog.month-${MONTH_KEYS[Number(m) - 1]}`)}`;
}

const MONTH_KEYS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

class GoalDialog extends AppElement {
  // ── Public properties ─────────────────────────────────────────────────────

  set currentYear(val)    { this._currentYear    = val; }
  get currentYear()       { return this._currentYear ?? new Date().getFullYear(); }

  set availableLists(val) { this._availableLists = val ?? []; }
  get availableLists()    { return this._availableLists ?? []; }

  // Every goal in the store as { year, section, goal }, fed by home-page on
  // open (same lazy, set-once-per-open contract as availableLists). An
  // aggregate's own members block needs this to show each member's title and
  // current percentage, and the picker needs it to walk the graph for
  // wouldCycle — so the component resolves references against this array
  // rather than ever reading the store itself.
  set availableGoals(val) { this._availableGoals = val ?? []; }
  get availableGoals()    { return this._availableGoals ?? []; }

  set existingTags(val)   {
    this._existingTags = val ?? [];
    if (this._tagInputEl) this._tagInputEl.existingTags = this._existingTags;
  }

  // ── Public API ────────────────────────────────────────────────────────────

  // The date this dialog's readouts are taken at: today while the edited
  // goal's year runs, that year's freeze date once it has closed (see
  // app/utils/as-of.js). _fromYear is the year the goal is filed under,
  // which is the year that governs it — not necessarily the viewed one.
  _at() {
    return asOfForGoal(this._fromYear, this._goal);
  }

  open(goal = null, { year, section } = {}) {
    this._fromYear    = year    ?? String(this.currentYear);
    this._fromSection = section ?? 'capstone';
    this._resetForm(goal);
    // Scroll memory is for the span of one open dialog only (see
    // _saveTabScroll/_restoreTabScroll) — a fresh open, even of the same
    // goal reopened right after closing, starts with none, which is what
    // makes "always opens at the top" true regardless of where a previous
    // session left off. _lastTabIndex picks up from here: _resetForm just
    // set activeTab directly (its own setter deliberately skips the
    // modal-tab-change event), so this is the one place that needs to know
    // the starting tab without that event ever having fired.
    this._scrollMemory = new Map();
    this._lastTabIndex = this._modal.activeTab;
    // A saved goal opens on its Overview, not the edit form (see _resetForm):
    // nothing there wants the caret, and focusing the title input would raise
    // the on-screen keyboard over a page that exists to be read. A new goal
    // still opens straight into the title field — typing one is the whole
    // point of that state.
    const openingOnAnalytics = this._modal.activeTab > 0;
    this._modal.show(openingOnAnalytics ? null : this._input);
    // AFTER show(), not before. The body is display:none until then, so it
    // has no layout and no overflow — assigning scrollTop = 0 at that point
    // is a no-op, and the browser restores the offset the body had before it
    // was hidden as soon as it becomes visible again. Reopening a dialog
    // therefore landed wherever the previous session had scrolled to
    // (measured: 189px on a reopen after scrolling Overview).
    //
    // Routed through _restoreTabScroll rather than zeroing the body here, so
    // there is one place that knows what a tab's starting position is — the
    // memory was just cleared above, so it applies the defaults: body at the
    // top, every chart anchored to the current period.
    this._restoreTabScroll(this._modal.activeTab);
    if (openingOnAnalytics) return;
    setTimeout(() => {
      const len = this._input.value.length;
      this._input.setSelectionRange(len, len);
      requestAnimationFrame(() => this._syncDescHeight());
    }, 0);
  }

  // Populates the form for `goal` (or blanks it for a new entry) without touching
  // the modal's open/closed state. Reused by open() and by the Enter quick-add
  // path, which resets in place to add another goal rather than closing and
  // reopening the native dialog.
  _resetForm(goal = null) {
    this._goal        = goal;
    this._isNew       = !goal;
    this._input.value = goal?.title ?? '';
    if (this._deleteBtn) this._deleteBtn.hidden = !goal;
    if (this._menuBtn) this._menuBtn.hidden = false;
    if (this._changeTypeBtn) this._changeTypeBtn.hidden = !goal;
    if (this._archiveBtn) {
      this._archiveBtn.hidden = !goal;
      this._archiveBtn.textContent = goal?.archived ? t('goal-dialog.unarchive') : t('goal-dialog.archive');
      this._archiveBtn.setAttribute('aria-pressed', String(!!goal?.archived));
    }
    this._descInput.value = goal?.notes ?? '';
    this._descHighlight?.sync();

    this._dueDateInput.value = goal?.dueDate ?? '';
    this._showDueDateField(!!goal?.dueDate);

    this._tagInputEl.tags = goal?.tags ?? [];
    this._selectColor(goal?.color ?? null);

    // Type/target stay editable for the life of the goal (including
    // percentage↔frequency, which just flips the discriminant — see
    // tracking.js). A fresh draft starts at the percentage default; an
    // existing goal seeds from its real current type/target, and starts
    // collapsed behind a plain read-only label — a seldom-changed setting,
    // changed via "Change type" in the ⋮ menu rather than shown expanded on
    // every open. Fix-a-day starts collapsed too, independently.
    this._seedTrackingDrafts(goal?.tracking);
    this._typeExpanded = false;
    this._fixDayExpanded = false;
    this._fixDayOvExpanded = false;
    // Where the day-chip strip should land next time it's (re)built — see
    // _applyFixDayScroll/_captureFixDayScroll. null means "no memory yet
    // this dialog session", which lands on today; reset on every fresh
    // open so a new session doesn't inherit where a previous one left off.
    this._fixDayScrollFrac = null;
    this._renderTypeSection();

    this._lastValidTitle   = goal?.title ?? '';
    this._lastValidNotes   = goal?.notes ?? '';
    this._lastValidDueDate = goal?.dueDate ?? '';

    this._closeBtn.setAttribute('aria-label',
      this._isNew ? t('goal-dialog.save-and-close') : t('goal-dialog.close'));
    this._modal.shadowRoot?.querySelector('dialog')?.setAttribute('aria-label',
      this._isNew ? t('goal-dialog.title-new') : t('goal-dialog.title-edit'));

    // Draft recovery: target is blank for a new entry, the stored record for an existing one.
    const targetValues = goal
      ? { title: goal.title ?? '', notes: goal.notes, dueDate: goal.dueDate, tags: [...(goal.tags ?? [])], color: goal.color ?? null }
      // tracking: null means "a fresh draft's defaults" — present for a new
      // entry because its snapshot carries tracking too, so Clear has to be
      // able to undo a restored type/membership; absent for an existing
      // record, whose tracking the store already owns (see _applyFormValues).
      : { title: '', notes: undefined, dueDate: undefined, tags: [], color: null, tracking: null };
    // Existing records: a draft is only ever offered via the button, never silently
    // applied over the real value the form already shows (peek() doesn't write it).
    // New entries: nothing committed to protect, so recovering the draft on open
    // (restoreFor()) is safe and expected.
    const draftValues = this._isNew ? (this._snapshot?.restoreFor() ?? null) : (this._snapshot?.peek() ?? null);
    this._draftToggle.reset({
      draft: draftValues,
      target: targetValues,
      showDraftInitially: this._isNew,
      clearLabel: this._isNew ? t('goal-dialog.draft-clear') : t('goal-dialog.draft-revert'),
      undoLabel:  this._isNew ? t('goal-dialog.draft-undo')  : t('goal-dialog.draft-restore'),
    });

    // Analytics tabs: 0 is always Edit. A new/unsaved draft has no data for
    // any analytics page to show, so it stays a plain single-pill dialog —
    // tabCount 0 and 1 render identically in modal-dialog (see its docs),
    // this just makes the "no data yet" reasoning explicit at the call site.
    this._modal.tabCount = this._isNew ? 0 : 1 + pagesFor(goal).length;
    // Saved goals land on Overview (tab 1), not the edit form. Once a goal is
    // set up there is little left to change in the form — today's entry is
    // logged on the row itself — so opening a goal is far more often "how am
    // I doing" than "edit this". A new/unsaved draft has no analytics at all
    // and opens on the form, which is also where its title field lives.
    const openOnOverview = !this._isNew && this._modal.tabCount > 1;
    this._modal.activeTab = openOnOverview ? 1 : 0;
    // Keep the sheet pinned at its max height whenever tabs are actually shown, so
    // paging from the tall Edit form to a shorter analytics page doesn't visibly
    // resize the sheet and shift its top edge. A new/unsaved draft has only the
    // single Edit pill (tabCount 0) and keeps the default fit-content sizing.
    this._modal.fixedHeight = this._modal.tabCount > 1;
    // activeTab's setter deliberately doesn't emit modal-tab-change (it is the
    // programmatic path), so the matching view swap is done here by hand —
    // same two lines the tab-change handler runs, minus its entrance
    // animation, which would read as a slide the user never initiated.
    if (openOnOverview) {
      // The year the goal is filed under, not the current one: goals are
      // annual, and the analytics view anchors its full-history charts to that
      // year's 1 January (see goal-analytics' own `year` setter).
      this._analyticsEl.year = this._fromYear;
      this._analyticsEl.members = this._analyticsMembers(goal);
      this._analyticsEl.goals = goalsFromEntries(this.availableGoals);
      this._analyticsEl.goal = goal;
      this._analyticsEl.activePage = 0;
      this._renderFixDayOvPanel();
      this._showView('analytics');
    } else {
      this._fixDayOvChip.hidden = true;
      this._fixDayOvPanel.hidden = true;
      this._showView('main');
    }
  }

  template() {
    return `
      <style>
        /* Consistent modal padding across the app: --space-5 on both axes. */
        #modal { --space-6: var(--space-5); }

        .sr-only {
          position: absolute;
          inline-size: 1px;
          block-size: 1px;
          padding: 0;
          margin: -1px;
          overflow: hidden;
          clip: rect(0,0,0,0);
          white-space: nowrap;
          border-width: 0;
        }

        input[type="text"] {
          display: block;
          inline-size: 100%;
          background: var(--color-surface-raised);
          border: 0.5px solid var(--color-border);
          border-radius: var(--radius-sm);
          padding: var(--space-3);
          font-size: var(--font-size-body);
          font-family: var(--font-family);
          color: var(--color-text-primary);
          outline: none;
          box-sizing: border-box;
          margin-block-end: var(--space-3);
        }

        input[type="text"]:focus { border-color: var(--color-accent); }
        input[type="text"]::placeholder { color: var(--color-text-muted); }

        /* ── Deadline — full width, matches input[type=text] styling. Input
           and clear button share one bordered box so it reads as a single
           field, not two competing controls. ─────────────────────────── */
        .duedate-field {
          display: flex;
          align-items: center;
          gap: var(--space-2);
          background: var(--color-surface-raised);
          border: 0.5px solid var(--color-border);
          border-radius: var(--radius-sm);
          padding: var(--space-3);
          box-sizing: border-box;
          margin-block-end: var(--space-4);
        }

        .duedate-field:focus-within { border-color: var(--color-accent); }

        /* Brief highlight the instant a field is revealed via its footer
           toggle — not shown when the field is already open because the
           goal already has a value (see _resetForm/_applyFormValues,
           which never add this class). An outline ring rather than a
           background wash so it reads the same regardless of the field's
           own background (the due-date box has one, a bare row wouldn't).
           .textarea-wrap gets the same treatment when the field is *hidden*
           instead — collapsing it shifts the layout the same way revealing
           it did, so the notes field is flashed to show where things
           settled (see _onDueDateToggle). */
        @keyframes field-flash-ring {
          0%   { outline-color: transparent; }
          25%  { outline-color: color-mix(in srgb, var(--color-accent) 70%, transparent); }
          100% { outline-color: transparent; }
        }
        .duedate-field.flash-reveal,
        .textarea-wrap.flash-reveal {
          outline: 2px solid transparent;
          outline-offset: 2px;
          animation: field-flash-ring 700ms ease-out;
        }
        @media (prefers-reduced-motion: reduce) {
          .duedate-field.flash-reveal, .textarea-wrap.flash-reveal { animation: none; }
        }

        /* Edit <-> Analytics view swap — entrance-only, same idea as
           goal-analytics.js's own page-to-page transition: the tab that's
           tab 0 (Edit) is always "backward" relative to any analytics page,
           so direction here is fixed rather than computed. */
        @keyframes view-enter-fwd  { from { opacity: 0; transform: translateX(14px);  } to { opacity: 1; transform: translateX(0); } }
        @keyframes view-enter-back { from { opacity: 0; transform: translateX(-14px); } to { opacity: 1; transform: translateX(0); } }
        #view-main.enter-back  { animation: view-enter-back 0.22s ease-out; }
        #view-analytics.enter-fwd { animation: view-enter-fwd 0.22s ease-out; }
        @media (prefers-reduced-motion: reduce) {
          #view-main.enter-back, #view-analytics.enter-fwd { animation: none; }
        }

        #duedate-input {
          flex: 1;
          min-inline-size: 0;
          block-size: 1lh;
          background: none;
          border: none;
          padding: 0;
          font-size: var(--font-size-body);
          font-family: var(--font-family);
          color: var(--color-text-primary);
          outline: none;
        }

        /* De-emphasised on purpose — clearing a date is reversible and rare
           enough that it shouldn't compete visually with the field itself.
           The visible box matches the icon so it doesn't force the row taller
           than the title input; ::before restores the touch-target-small hit
           area invisibly, extending past the box without affecting layout. */
        #duedate-clear {
          position: relative;
          flex-shrink: 0;
          min-block-size: 0;
          min-inline-size: 0;
          inline-size: var(--icon-size-sm);
          block-size: var(--icon-size-sm);
          padding: 0;
          border: none;
          border-radius: var(--radius-full);
          background: none;
          color: var(--color-text-secondary);
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        #duedate-clear::before {
          content: '';
          position: absolute;
          inset: calc((var(--icon-size-sm) - var(--touch-target-small)) / 2);
        }

        #duedate-clear svg { inline-size: var(--icon-size-sm); block-size: var(--icon-size-sm); }

        #duedate-clear:hover { background: var(--color-surface); }

        #duedate-clear:focus-visible {
          outline: 2px solid var(--color-accent);
          outline-offset: 2px;
        }

        /* ── Colour swatches (always visible, mirrors list-dialog exactly) ── */

        .color-swatches {
          display: flex;
          gap: var(--space-3);
          flex-wrap: wrap;
          padding-inline-start: var(--space-1);
          margin-block-end: var(--space-4);
          padding-top: var(--space-2);
        }

        .swatch {
          inline-size: 28px;
          block-size: 28px;
          border-radius: var(--radius-full);
          border: none;
          cursor: pointer;
          padding: 0;
          flex-shrink: 0;
          box-shadow: inset 0 0 0 1px var(--color-border);
          transition: box-shadow 0.1s;
          min-block-size: auto;
        }

        .swatch:focus-visible {
          outline: 2px solid var(--color-accent);
          outline-offset: 2px;
        }

        .swatch[aria-pressed="true"] {
          box-shadow: 0 0 0 2.5px var(--color-surface), 0 0 0 5px var(--color-text-primary);
        }

        .swatch-none {
          background: var(--color-surface-raised);
          box-shadow: inset 0 0 0 1px var(--color-border);
        }

        .swatch-none[aria-pressed="true"] {
          box-shadow: 0 0 0 2.5px var(--color-surface), 0 0 0 5px var(--color-text-secondary);
        }

        tag-input {
          margin-block-end: var(--space-4);
        }

        /* ── Field toggle icon — a compact, icon-only footer button that
           reveals the Deadline field directly below the tags, replacing an
           earlier icon-in-the-tags-row placement (itself a replacement for
           a full-width text-label chip row, itself a replacement for the
           original overflow-menu toggle — each iteration traded
           discoverability for compactness). Lives inside .actions-end,
           immediately left of Close — deliberately far from Delete on the
           other end of the footer so a mis-tap can't delete the record.
           Starts collapsed (shown only if the goal already has a dueDate —
           see _resetForm/_applyFormValues) so the compact default stays
           compact. Filled accent when the field is open, plain outline
           when closed — same idiom as the pressed pill state elsewhere. ── */
        .field-icon-btn {
          flex-shrink: 0;
          min-block-size: var(--touch-target);
          min-inline-size: var(--touch-target);
          padding: 0;
          border-radius: var(--radius-full);
          border: 0.5px solid var(--color-border);
          background: var(--color-surface-raised);
          color: var(--color-text-secondary);
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .field-icon-btn svg { inline-size: var(--icon-size-sm); block-size: var(--icon-size-sm); }

        .field-icon-btn[aria-pressed="true"] {
          background: var(--color-accent-subtle);
          border-color: var(--color-accent);
          color: var(--color-accent);
        }

        .field-icon-btn:focus-visible {
          outline: 2px solid var(--color-accent);
          outline-offset: 2px;
        }

        /* ── Type selector + target stepper ──────────────────────────────── */

        .type-field { margin-block-end: var(--space-4); }

        /* Existing goal, type/target: no presence on the main view at all —
           a whole row for three words of read-only context was still too
           prominent for a set-once, rarely-revisited setting. The current
           value instead rides along as trailing text on the ⋮ menu's
           "Change type" item itself (a settings-row pattern: label start,
           value end) — visible only where you'd actually look for it. */
        .sheet-item-value {
          gap: var(--space-2);
        }

        .sheet-item-value-text {
          flex: 1;
          text-align: end;
          color: var(--color-text-muted);
        }

        .field-label {
          font-size: var(--font-size-caption);
          font-weight: var(--font-weight-semibold);
          color: var(--color-text-muted);
          text-transform: uppercase;
          letter-spacing: var(--letter-spacing-caps);
          margin: 0 0 var(--space-2);
        }

        /* A wrapping grid, three per row — every type visible at once.
           Two earlier shapes were tried and rejected: one equal-width row
           (at five pills it already cost "Monthly" ~2px of its own text; at
           six it ellipses real labels into nonsense), then a horizontal
           scroller (labels stayed intact, but a type parked off-screen is a
           type you never discover, and choosing one means scrolling blind
           past the others — the whole value of a picker is comparing the
           options side by side).

           Scrolling also carried a hard technical limit worth not
           forgetting: modal-dialog puts a static touch-action of pan-y
           pinch-zoom on its body whenever it has tabs, and touch-action
           intersects down the whole ancestor chain, so a descendant can
           never add pan-x back — the row would have rendered scrollable and
           then refused to pan on exactly the path that reaches it (the ⋮
           menu on an existing goal). A grid has no such problem.

           repeat(3, 1fr) rather than auto-fit so the arrangement is
           deterministic at every width — a 7th type adds a third row rather
           than silently reflowing the first two. */
        .type-pill-group {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: var(--space-1);
          background: var(--color-surface-raised);
          border-radius: var(--radius-lg);
          padding: var(--space-1);
        }

        .type-pill {
          min-inline-size: 0;
          min-block-size: var(--touch-target);
          border: none;
          background: transparent;
          border-radius: var(--radius-full);
          font-weight: var(--font-weight-semibold);
          font-family: var(--font-family);
          color: var(--color-text-secondary);
          cursor: pointer;
          /* Wraps rather than ellipsing: a grid cell gives each label a
             third of the row, and a two-word label like "Day count" reading
             over two lines is still fully legible, where "Day c…" is not. */
          overflow-wrap: break-word;
          font-size: var(--font-size-caption);
          padding-inline: var(--space-1);
        }

        /* A 7th type would otherwise land alone in the left column of a
           third row, reading as a layout accident. :last-child at a 3n+1
           position is exactly "alone on its own row" (1st, 4th, 7th, ...),
           so it stretches the full width instead and looks deliberate.
           Costs nothing at 6 types, where no pill matches. */
        .type-pill:last-child:nth-child(3n + 1) { grid-column: 1 / -1; }

        .type-pill[aria-checked="true"] {
          background: var(--color-accent);
          color: var(--color-text-inverse);
        }

        .target-block {
          margin-block-start: var(--space-3);
          padding-block-start: var(--space-3);
          border-block-start: 0.5px solid var(--color-border);
        }

        /* Countdown's own start-date field — same border-top-separator
           treatment as target-block, since it occupies the same slot
           (mutually exclusive: isEntryType('countdown') is false, so
           target-block never shows for this type — see tracking.js). */
        .countdown-block {
          margin-block-start: var(--space-3);
          padding-block-start: var(--space-3);
          border-block-start: 0.5px solid var(--color-border);
        }

        /* "Year start" quick-fill button + the date field share one row —
           both fit at once even on a phone-width screen. flex-wrap is a
           safety net only (mirrors .target-row below), not the expected
           layout. */
        .countdown-row {
          display: flex;
          align-items: center;
          gap: var(--space-2);
          flex-wrap: wrap;
        }

        .countdown-start-input {
          flex: 1;
          min-inline-size: 130px;
          background: var(--color-surface-raised);
          border: 0.5px solid var(--color-border);
          border-radius: var(--radius-sm);
          padding: var(--space-3);
          font-size: var(--font-size-body);
          font-family: var(--font-family);
          color: var(--color-text-primary);
          outline: none;
          box-sizing: border-box;
        }

        .countdown-start-input:focus { border-color: var(--color-accent); }


        /* Fix-a-day's chip strip: no border-top separator like target-block's
           — that line made sense only when the strip sat directly beneath the
           type pills/target stepper it shared a container with. Now that it's
           revealed independently via its own footer toggle, it's usually the
           first (only) visible thing in .type-field, so a floating rule above
           it with nothing to separate from just reads as stray. */
        .fixday-block {
          margin-block-start: var(--space-3);
        }

        .fixpct-row { display: flex; align-items: center; gap: var(--space-2); }
        .fixpct-row #fixpct-date,
        .fixpct-row #fixpct-ov-date { flex: 1; min-inline-size: 0; }
        .fixpct-value {
          display: flex; align-items: center; gap: 2px;
          background: var(--color-surface-raised);
          border: 0.5px solid var(--color-border);
          border-radius: var(--radius-sm);
          padding-inline: var(--space-2);
          min-block-size: var(--touch-target);
        }
        .fixpct-value:focus-within { border-color: var(--color-accent); }
        #fixpct-value,
        #fixpct-ov-value {
          inline-size: 3.5ch; background: none; border: none; outline: none; padding: 0;
          text-align: end; font-family: var(--font-family); font-size: var(--font-size-body);
          color: var(--color-text-primary); font-variant-numeric: tabular-nums;
        }
        #fixpct-value::-webkit-outer-spin-button,
        #fixpct-value::-webkit-inner-spin-button,
        #fixpct-ov-value::-webkit-outer-spin-button,
        #fixpct-ov-value::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
        .fixpct-pct { font-size: var(--font-size-caption); color: var(--color-text-secondary); }
        #fixpct-clear,
        #fixpct-ov-clear {
          display: flex; align-items: center; justify-content: center;
          min-inline-size: var(--touch-target); min-block-size: var(--touch-target);
          background: none; border: none; padding: 0;
          color: var(--color-text-secondary); cursor: pointer;
        }
        #fixpct-clear svg,
        #fixpct-ov-clear svg { inline-size: var(--icon-size-sm); block-size: var(--icon-size-sm); }
        /* socle 1.6.0 dropped the !important from base.js's [hidden] rule: it now
           ties a single-class rule and wins only on order, so an id selector
           setting display (1,0,0) beats it and the element renders while hidden.
           See CLAUDE.md -> hidden/display. */
        #fixpct-clear[hidden],
        #fixpct-ov-clear[hidden] { display: none; }
        .fixpct-hint {
          margin-block-start: var(--space-1);
          font-size: var(--font-size-micro);
          color: var(--color-text-secondary);
        }

        .target-row {
          display: flex;
          align-items: center;
          justify-content: flex-end;
          flex-wrap: wrap;
          gap: var(--space-2) var(--space-3);
        }

        /* Same "Nx" chip + stacked mini-stepper idiom as the weekly x
           chip (see .reminder-mini-stepper/.reminder-mini-btn below) —
           monthly and Avoid both reuse it instead of the old wide
           −/value/+ stepper, so there's one count-adjuster look across
           every frequency type. */
        .count-chip-cluster {
          display: flex;
          align-items: stretch;
          gap: var(--space-1);
          flex-shrink: 0;
        }

        .count-chip {
          display: flex;
          align-items: center;
          padding-inline: var(--space-3);
          border-radius: var(--radius-full);
          background: var(--color-accent);
          color: var(--color-text-inverse);
          font-size: var(--font-size-caption);
          font-weight: var(--font-weight-semibold);
          font-family: var(--font-family);
          font-variant-numeric: tabular-nums;
        }

        /* Day count's permanent count field. Carries .count-chip so it is
           pixel-identical to the read-only chip every other type shows —
           same fill, radius and tabular figures — and only adds the input
           reset plus a focus ring. Sized to the widest value it can hold
           (366) so typing never resizes the row. */
        /* Selector deliberately includes input[type="text"]: the blanket
           input[type="text"] rule near the top of this stylesheet is
           specificity 0-1-1, so a plain .count-chip-input (0-1-0) loses to it
           and the field keeps the surface-raised fill, 6px radius and 1px
           border of an ordinary text box — confirmed by reading computed
           styles in a real browser, not inferred. Matching its specificity
           and coming later in the sheet is what actually wins.
           Every property below is a genuine override of that rule or of a
           UA default, including margin (it sets a block-end margin) and
           inline-size (it sets 100%). */
        input[type="text"].count-chip-input {
          display: block;
          align-self: stretch;
          box-sizing: border-box;
          inline-size: 4ch;
          margin: 0;
          padding: 0 var(--space-1);
          border: none;
          outline: none;
          appearance: none;
          background: var(--color-accent);
          color: var(--color-text-inverse);
          border-radius: var(--radius-full);
          font-size: var(--font-size-caption);
          font-weight: var(--font-weight-semibold);
          font-variant-numeric: tabular-nums;
          text-align: center;
        }

        input[type="text"].count-chip-input:focus-visible {
          box-shadow: 0 0 0 2px var(--color-text-inverse) inset;
        }

        /* .count-chip sets display:flex unconditionally, which beats the UA's
           own [hidden] rule regardless of specificity — without this the
           field renders for every type. Same trap documented for
           .deadlines-hidden-badge in deadline-hidden-badge.js. */
        .count-chip[hidden] { display: none; }

        .target-trailing-text {
          display: flex;
          align-items: center;
          font-size: var(--font-size-body);
          color: var(--color-text-primary);
        }

        .target-colon {
          display: flex;
          align-items: center;
          color: var(--color-text-primary);
        }

        .preset-chip {
          flex-shrink: 0;
          border: 0.5px solid var(--color-border);
          background: transparent;
          border-radius: var(--radius-full);
          padding-inline: var(--space-3);
          min-block-size: var(--touch-target);
          font-size: var(--font-size-caption);
          font-weight: var(--font-weight-semibold);
          font-family: var(--font-family);
          color: var(--color-text-secondary);
        }

        .preset-chip[aria-pressed="true"] {
          background: var(--color-accent-subtle);
          border-color: var(--color-accent);
          color: var(--color-accent);
        }

        /* ── Reminder days (weekly goals only) ────────────────────────────
           A plain, unboxed row (no raised background/pill container — just
           the chips themselves) mirroring the fix-a-day chip strip's own
           unboxed look rather than .type-pill-group's. The row's own
           height is fixed regardless of state — tall enough to fit the
           x-mode mini-stepper's two stacked buttons even when they're not
           active — so toggling x never resizes the row, it only reveals/
           hides content within a constant-height shell. Day chips stretch
           to fill that full height rather than sitting centered/padded
           within it. */
        .reminder-days-block {
          margin-block-start: var(--space-3);
          padding-block-start: var(--space-3);
          border-block-start: 0.5px solid var(--color-border);
        }

        /* ── Aggregate ("Group") membership ───────────────────────────────
           Same top-border separator as .target-block/.countdown-block, even
           though this one sits outside .type-field — it reads as another
           block in the same stack. */
        .members-block {
          margin-block-start: var(--space-3);
          padding-block-start: var(--space-3);
          border-block-start: 0.5px solid var(--color-border);
        }

        .member-list {
          display: flex;
          flex-direction: column;
          gap: var(--space-1);
        }

        /* align-items:stretch so the weight cluster's own height drives the
           row, exactly as .reminder-day-group does for the day chips. The
           58px floor is that cluster (two 28px buttons + a 2px gap), which
           is taller than the two-line text — an accepted cost of reusing the
           count-adjuster every other type already uses. */
        .member-row {
          display: flex;
          align-items: stretch;
          gap: var(--space-3);
          min-block-size: calc(28px * 2 + 2px);
          border-block-end: 0.5px solid var(--color-border);
        }

        .member-row:last-child { border-block-end: none; }

        /* Two-line title + context, lifted from upcoming-dialog's own row —
           a member can live in another year, so the year/section line is
           load-bearing, not decoration. */
        .member-text {
          display: flex;
          flex-direction: column;
          justify-content: center;
          gap: 1px;
          flex: 1;
          min-inline-size: 0;
        }

        .member-title {
          font-size: var(--font-size-body);
          font-weight: var(--font-weight-medium);
          color: var(--color-text-primary);
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .member-sub {
          font-size: var(--font-size-caption);
          color: var(--color-text-muted);
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .member-pct {
          display: flex;
          align-items: center;
          flex-shrink: 0;
          font-size: var(--font-size-caption);
          font-weight: var(--font-weight-semibold);
          color: var(--color-text-secondary);
          font-variant-numeric: tabular-nums;
        }

        /* An untouched weight is outlined and muted rather than accent-
           filled, so a plain average looks like a plain average and only
           deliberately-weighted members draw the eye. */
        .member-weight.is-default {
          background: transparent;
          color: var(--color-text-muted);
          border: 0.5px solid var(--color-border);
          font-weight: var(--font-weight-medium);
        }

        .member-remove {
          align-self: center;
          flex-shrink: 0;
          inline-size: 20px;
          block-size: 20px;
          padding: 0;
          border: none;
          border-radius: var(--radius-full);
          background: var(--_chip-x-bg, rgba(0, 0, 0, 0.09));
          color: var(--color-text-secondary);
          font-size: var(--font-size-caption);
          line-height: 1;
          display: grid;
          place-items: center;
          cursor: pointer;
          font-family: var(--font-family);
        }

        .member-remove:focus-visible {
          outline: 2px solid var(--color-accent);
          outline-offset: 2px;
        }

        .members-empty {
          margin: 0;
          font-size: var(--font-size-caption);
          color: var(--color-text-secondary);
        }

        /* Dashed, matching list-picker-dialog's own "new list" affordance —
           the established look for "add another one of these". */
        .members-add {
          margin-block-start: var(--space-2);
          inline-size: 100%;
          min-block-size: var(--touch-target);
          border: 1px dashed var(--color-border);
          border-radius: var(--radius-md);
          background: transparent;
          color: var(--color-text-secondary);
          font-size: var(--font-size-caption);
          font-weight: var(--font-weight-semibold);
          font-family: var(--font-family);
          cursor: pointer;
        }

        .members-add:focus-visible {
          outline: 2px solid var(--color-accent);
          outline-offset: 2px;
        }

        .reminder-day-group {
          display: flex;
          align-items: stretch;
          gap: var(--space-1);
          /* Two stacked 28px mini-stepper buttons + their gap — the source
             of the constant height above. */
          min-block-size: calc(28px * 2 + 2px);
        }

        .reminder-day-chip {
          flex: 1;
          min-inline-size: var(--touch-target-small);
          /* Stretches via the group's align-items:stretch above, rather
             than a fixed min-block-size — fills the row's full height
             (now taller, to fit the stepper) instead of sitting padded
             within it. */
          overflow: hidden;
          white-space: nowrap;
          text-overflow: ellipsis;
          padding-inline: 2px;
          border: none;
          background: transparent;
          border-radius: var(--radius-full);
          font-size: var(--font-size-caption);
          font-weight: var(--font-weight-semibold);
          font-family: var(--font-family);
          color: var(--color-text-secondary);
          cursor: pointer;
        }

        .reminder-day-chip[aria-pressed="true"] {
          background: var(--color-accent);
          color: var(--color-text-inverse);
        }

        .reminder-day-chip:focus-visible {
          outline: 2px solid var(--color-accent);
          outline-offset: 2px;
        }

        /* The x chip's own label carries the count once active ("x" →
           "1x" → "3x", see _renderReminderDayChips) — no separate number
           element sitting next to it. */
        #reminder-any-chip {
          flex-shrink: 0;
        }

        .reminder-mini-stepper {
          display: flex;
          flex-direction: column;
          flex-shrink: 0;
          gap: 2px;
        }

        /* In the weekly x-chip's row (not the standalone target-block
           usage, which is always active) this stays laid out at all times
           — never [hidden] — so its space stays reserved; only visibility
           toggles, so the day chips beside it never resize horizontally
           when x is turned on or off. */
        .reminder-mini-stepper.is-inactive {
          visibility: hidden;
        }

        .reminder-mini-btn {
          inline-size: 28px;
          /* Each takes half the (stretched, now-taller) row — with a 28px
             floor via min-block-size so a future shorter row can't squeeze
             them past legibility. */
          flex: 1;
          min-block-size: 28px;
          padding: 0;
          border-radius: 6px;
          border: none;
          /* Raised, not the plain surface colour — a button that matches
             its background is invisible against it. */
          background: var(--color-surface-raised);
          color: var(--color-text-primary);
          font-size: 12px;
          line-height: 1;
          cursor: pointer;
        }

        .reminder-mini-btn:disabled {
          opacity: 0.4;
          cursor: default;
        }

        .reminder-mini-btn:focus-visible {
          outline: 2px solid var(--color-accent);
          outline-offset: 2px;
        }

        /* ── Fix-a-day chips (mirrors move-view's picker-heading spacing) ─ */

        .day-chips {
          display: flex;
          gap: var(--space-2);
          overflow-x: auto;
          padding-block-end: var(--space-1);
        }

        .day-chip {
          flex-shrink: 0;
          inline-size: 40px;
          block-size: 48px;
          border-radius: var(--radius-md);
          border: 0.5px solid var(--color-border);
          background: var(--color-surface-raised);
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 2px;
          font-family: var(--font-family);
          color: var(--color-text-secondary);
          font-size: var(--font-size-micro);
        }

        .day-chip .dow { text-transform: uppercase; letter-spacing: var(--letter-spacing-caps); color: var(--color-text-muted); }
        .day-chip .num { font-weight: var(--font-weight-semibold); font-variant-numeric: tabular-nums; color: var(--color-text-primary); }

        .day-chip[aria-pressed="true"] {
          background: var(--color-accent);
          border-color: var(--color-accent);
        }
        .day-chip[aria-pressed="true"] .dow,
        .day-chip[aria-pressed="true"] .num { color: var(--color-text-inverse); }

        .day-chip:focus-visible {
          outline: 2px solid var(--color-accent);
          outline-offset: 2px;
        }

        /* Month landmark — the strip spans up to 4 months (monthly goals),
           long enough that an undifferentiated run of day chips loses its
           place; a plain label, not a control. */
        .day-divider {
          flex-shrink: 0;
          display: flex;
          align-items: center;
          justify-content: center;
          padding-inline: 2px;
          block-size: 48px;
          font-size: var(--font-size-micro);
          font-weight: var(--font-weight-semibold);
          color: var(--color-text-muted);
          text-transform: uppercase;
          letter-spacing: var(--letter-spacing-caps);
          white-space: nowrap;
        }

        /* ── Tracking summary (existing goals only) ─────────────────────── */

        .tracking-summary {
          margin: 0 0 var(--space-3);
          font-size: var(--font-size-caption);
          color: var(--color-text-muted);
        }

        ${dayStripStyles()}

        /* ── Description textarea + highlight overlay ───────────────────── */

        .textarea-wrap {
          position: relative;
          margin-block-end: var(--space-4);
          background: var(--color-surface-raised);
          border: 0.5px solid var(--color-border);
          border-radius: var(--radius-sm);
          overflow-y: auto;
        }

        .textarea-wrap:focus-within { border-color: var(--color-accent); }

        .md-highlight {
          position: absolute;
          inset-block-start: 0;
          inset-inline: 0;
          padding: var(--space-3);
          font-size: var(--font-size-body);
          font-family: var(--font-family);
          color: var(--color-text-primary);
          line-height: 1.5;
          white-space: pre-wrap;
          overflow-wrap: break-word;
          word-break: break-word;
          pointer-events: none;
          box-sizing: border-box;
        }

        .md-highlight .md-h { color: var(--color-warning); }
        .md-highlight .md-b { color: var(--color-warning); }
        .md-highlight .md-i { color: var(--color-accent); }

        textarea {
          display: block;
          inline-size: 100%;
          position: relative;
          background: transparent;
          border: none;
          border-radius: var(--radius-sm);
          padding: var(--space-3);
          font-size: var(--font-size-body);
          font-family: var(--font-family);
          color: transparent;
          caret-color: var(--color-text-primary);
          outline: none;
          box-sizing: border-box;
          resize: none;
          min-block-size: 3.5rem;
          overflow: hidden;
          margin-block-end: 0;
          line-height: 1.5;
        }

        textarea::placeholder { color: var(--color-text-muted); }
        /* The textarea glyphs are transparent (the visible text is painted by
           .md-highlight beneath). A bare ::selection color leaves the browser
           default background, which renders imperceptibly over transparent
           text on Firefox — so give the band an explicit background. */
        textarea::selection   { color: var(--color-text-on-accent); background: var(--color-accent-light); }

        .copy-btn {
          position: absolute;
          inset-block-start: var(--space-1);
          inset-inline-end: var(--space-1);
          block-size: var(--touch-target-small);
          inline-size: var(--touch-target-small);
          min-block-size: 0;
          padding: 0;
          border: none;
          border-radius: var(--radius-sm);
          background: var(--color-surface);
          color: var(--color-text-secondary);
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: color 0.2s;
        }

        .copy-btn:focus-visible {
          outline: 2px solid var(--color-accent);
          outline-offset: 2px;
        }

        .copy-btn.is-copied { color: var(--color-accent); }

        /* ── Buttons ─────────────────────────────────────────────────────── */

        button {
          min-block-size: var(--touch-target);
          padding-inline: var(--space-2);
          border-radius: var(--radius-sm);
          border: none;
          cursor: pointer;
          font-size: var(--font-size-body);
          font-family: var(--font-family);
          font-weight: var(--font-weight-medium);
        }

        button:focus-visible {
          outline: 2px solid var(--color-accent);
          outline-offset: 2px;
        }

        /* ── Action sheet ────────────────────────────────────────────────── */
        /* Consistent modal padding across the app: --space-5 on both axes. */
        #action-sheet { --space-6: var(--space-5); }

        .sheet-item {
          display: flex;
          align-items: center;
          min-block-size: var(--touch-target-lg);
          padding-inline: 0;
          background: none;
          border: none;
          cursor: pointer;
          font-size: var(--font-size-body);
          font-family: var(--font-family);
          font-weight: var(--font-weight-medium);
          color: var(--color-text-primary);
          inline-size: 100%;
          text-align: start;
        }

        .sheet-item:focus-visible {
          outline: 2px solid var(--color-accent);
          outline-offset: -2px;
        }

        .sheet-divider {
          border: none;
          border-block-start: 0.5px solid var(--color-border);
          margin-block: var(--space-1);
        }

        /* ── Move view ───────────────────────────────────────────────────── */

        .picker-heading {
          font-size: var(--font-size-caption);
          font-weight: var(--font-weight-semibold);
          color: var(--color-text-muted);
          text-transform: uppercase;
          letter-spacing: var(--letter-spacing-caps);
          margin: 0 0 var(--space-3);
        }

        #move-year-select {
          display: block;
          inline-size: 100%;
          background: var(--color-surface-raised);
          border: 0.5px solid var(--color-border);
          border-radius: var(--radius-sm);
          padding: var(--space-3);
          font-size: var(--font-size-body);
          font-family: var(--font-family);
          color: var(--color-text-primary);
          outline: none;
          box-sizing: border-box;
          margin-block-end: var(--space-4);
          cursor: pointer;
        }

        #move-year-select:focus { border-color: var(--color-accent); }

        #move-section-group {
          display: flex;
          flex-wrap: wrap;
          gap: var(--space-2);
          margin-block-end: var(--space-4);
        }

        .section-option {
          display: inline-flex;
          align-items: center;
          gap: var(--space-1);
          cursor: pointer;
          padding: var(--space-2) var(--space-3);
          border-radius: var(--radius-full);
          border: 1px solid var(--color-border);
          font-size: var(--font-size-caption);
          font-weight: var(--font-weight-medium);
          font-family: var(--font-family);
          color: var(--color-text-secondary);
          transition: border-color 0.15s, background 0.15s, color 0.15s;
        }

        .section-option:has(input:checked) {
          background: var(--color-accent-subtle);
          border-color: var(--color-accent);
          color: var(--color-accent);
        }

        .section-option input {
          position: absolute;
          opacity: 0;
          pointer-events: none;
        }

        /* Purely informational — the pill's own checked styling already
           carries the selection state, this just clarifies *why* Move is
           disabled for this particular section (it's where the goal already
           lives). Only ever shown for the year the goal is actually filed
           under — see _updateCurrentSectionTag. */
        .current-tag {
          color: var(--color-text-muted);
          font-size: var(--font-size-micro);
          font-weight: var(--font-weight-medium);
        }

        .section-option:has(input:focus-visible) {
          outline: 2px solid var(--color-accent);
          outline-offset: 2px;
        }

        ${optionRowStyles()}

        /* ── Footer layouts ──────────────────────────────────────────────── */

        .actions {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: var(--space-2);
          flex: 1;
        }

        /* Analytics' footer is the one footer that can grow: expanding
           Fix-a-day adds a row above the button row rather than overlaying
           the scrollable page or needing its own scroll-into-view. This
           works because modal-dialog's own .body is flex: 1 1 auto and
           .footer is flex-shrink: 0 inside a fixed-height dialog (see
           modal-dialog.js's own layout) — growing this footer just shrinks
           .body's available height by the same amount, so the fix-a-day
           panel stays visible and the rest of the page keeps scrolling
           underneath it. No margin-block-start on .fixday-ov-panel itself —
           this flex gap is the only spacing it needs, same reasoning as
           goal-analytics.js's own .page gap (see that file's history on
           why a second margin on top of a parent gap double-spaces things). */
        /* flex: 1 + min-inline-size: 0 — the same pair .actions itself
           carries, now needed here too since .actions moved to an inner
           row (the button row) and this outer wrapper is the one actually
           slotted into modal-dialog's own flex-row .footer. Without it,
           this div has no width ceiling of its own (a lone flex item sizes
           to its *content's* intrinsic width by default) — the day-chip
           strip's ~300 chips then became the content width every ancestor
           grew to fit, so .day-chips' own overflow-x:auto reported zero
           overflow: scrollWidth and clientWidth were both however wide the
           full strip happened to be, confirmed via a real measurement
           (16243px, strip and container exactly equal) rather than assumed
           from the CSS alone. */
        .footer-analytics { display: flex; flex-direction: column; gap: var(--space-2); flex: 1; min-inline-size: 0; }

        .actions-end {
          display: flex;
          align-items: center;
          gap: var(--space-2);
          margin-inline-start: auto;
        }

        #menu-btn { background: none; color: var(--color-text-secondary); padding-inline: var(--space-2); display: flex; align-items: center; }
        /* socle 1.6.0 dropped the !important from base.js's [hidden] rule: it now
           ties a single-class rule and wins only on order, so an id selector
           setting display (1,0,0) beats it and the element renders while hidden.
           See CLAUDE.md -> hidden/display. */
        #menu-btn[hidden] { display: none; }
        #delete { background: none; color: var(--color-danger); }
        #archive { background: none; color: var(--color-text-secondary); }
        #close, #move-back, #analytics-close { background: none; color: var(--color-text-secondary); }
        #analytics-edit-btn {
          background: none; color: var(--color-text-secondary);
          display: flex; align-items: center; gap: var(--space-1);
        }
        #analytics-edit-btn svg { inline-size: var(--icon-size-sm, 14px); block-size: var(--icon-size-sm, 14px); }
        #draft-toggle-btn { background: none; color: var(--color-text-secondary); }
        /* A draft the user hasn't looked at yet — louder than the plain-text
           footer buttons around it so it isn't missed (see draft-toggle.js). */
        #draft-toggle-btn.has-pending-draft {
          /* Solid fill, not the subtle tint used elsewhere: --color-accent text on
             --color-accent-subtle measures ~2.2:1, well under the 4.5:1 minimum for
             body text. --color-text-on-accent on solid --color-accent is ~6.9:1. */
          background: var(--color-accent);
          color: var(--color-text-on-accent);
          font-weight: var(--font-weight-semibold);
          border-radius: var(--radius-full);
          padding-inline: var(--space-3);
        }

        #copy-btn {
          background: var(--color-accent);
          color: var(--color-text-inverse);
        }

        #copy-btn:disabled {
          opacity: 0.4;
          cursor: default;
        }

        #move-btn {
          background: var(--color-surface-raised);
          border: 1px solid var(--color-border);
          color: var(--color-text-primary);
        }

        #move-btn:disabled {
          opacity: 0.4;
          cursor: default;
        }
      </style>

      <modal-dialog id="modal">
        <!-- ── View: main edit ───────────────────────────────────────────── -->
        <div id="view-main">
          <div class="color-swatches">
            ${swatches().map(({ color, label }) => `
              <button type="button"
                class="swatch${!color ? ' swatch-none' : ''}"
                data-color="${color ?? ''}"
                aria-label="${label}"
                aria-pressed="false"
                ${color ? `style="background:${color}"` : ''}
              ></button>
            `).join('')}
          </div>
          <input id="input"
                 type="text"
                 aria-label="${t('goal-dialog.placeholder')}"
                 placeholder="${t('goal-dialog.placeholder')}"
                 autocomplete="off"
                 enterkeyhint="go"
                 maxlength="80" />
          <p class="tracking-summary" id="tracking-summary" hidden></p>
          <div class="textarea-wrap">
            <div class="md-highlight" aria-hidden="true"></div>
            <textarea id="desc-input"
                      aria-label="${t('goal-dialog.notes-placeholder')}"
                      placeholder="${t('goal-dialog.notes-placeholder')}"></textarea>
            <button type="button" class="copy-btn" id="desc-copy-btn" aria-label="${t('goal-dialog.copy-notes')}" title="${t('goal-dialog.copy-notes')}">${icons.copy}</button>
          </div>
          <tag-input id="tag-input"></tag-input>
          <div class="type-field">
            <div class="type-pill-group" id="type-pills" role="radiogroup" aria-label="${t('goal-dialog.type-label')}">
              ${TYPES.map(ty => `
                <button type="button" class="type-pill" data-type="${ty}" role="radio" aria-checked="false">${t('goal-dialog.type-' + ty)}</button>
              `).join('')}
            </div>
            <div class="reminder-days-block" id="reminder-days-block" hidden>
              <div class="reminder-day-group" id="reminder-day-group" role="group" aria-label="${t('goal-dialog.reminder-days-label')}">
                ${WEEKDAYS.map(d => `
                  <button type="button" class="reminder-day-chip" data-day="${d}" aria-pressed="false" aria-label="${t('goal-dialog.dow-' + d)}">${t('goal-dialog.reminder-day-' + d)}</button>
                `).join('')}
                <button type="button" class="reminder-day-chip" id="reminder-any-chip" aria-pressed="false">
                  <span id="reminder-x-label">${t('goal-dialog.reminder-any')}</span>
                </button>
                <!-- Space is preallocated always (no [hidden]) — only
                     visibility toggles in JS — so activating/deactivating x
                     never reflows the day chips beside it horizontally. -->
                <div class="reminder-mini-stepper" id="reminder-mini-stepper">
                  <button type="button" class="reminder-mini-btn" id="reminder-mini-up" aria-label="${t('goal-dialog.target-increase')}">+</button>
                  <button type="button" class="reminder-mini-btn" id="reminder-mini-down" aria-label="${t('goal-dialog.target-decrease')}">−</button>
                </div>
              </div>
            </div>
            <div class="target-block" id="target-block" hidden>
              <p class="field-label sr-only" id="target-label"></p>
              <!-- Right-aligned, and the count chip + stepper always sit
                   last — so the buttons land in the same place for both
                   monthly (nothing precedes them) and Avoid (label + period
                   chip + colon precede them). -->
              <div class="target-row">
                <span class="target-trailing-text" id="target-trailing-text" hidden></span>
                <span class="target-colon" id="target-colon" hidden>:</span>
                <div class="count-chip-cluster">
                  <span class="count-chip" id="target-value"></span>
                  <!-- Day count only: the same chip, but tappable to type a
                       number straight in. Stepping 1→366 one tap at a time
                       isn't realistic, and a second control just for that
                       type would break the one-count-adjuster-look rule
                       above — so the chip itself becomes the text field,
                       swapping in place, and the stepper stays identical. -->
                  <input type="text" inputmode="numeric" class="count-chip count-chip-input" id="target-input" hidden />
                  <div class="reminder-mini-stepper" id="target-mini-stepper">
                    <button type="button" class="reminder-mini-btn" id="target-up" aria-label="${t('goal-dialog.target-increase')}">+</button>
                    <button type="button" class="reminder-mini-btn" id="target-down" aria-label="${t('goal-dialog.target-decrease')}">−</button>
                  </div>
                </div>
              </div>
            </div>
            <div class="countdown-block" id="countdown-block" hidden>
              <div class="countdown-row">
                <button type="button" class="preset-chip" id="countdown-yearstart-btn">${t('goal-dialog.start-mode-yearstart')}</button>
                <input type="date" id="countdown-start-input" class="countdown-start-input" aria-label="${t('goal-dialog.start-date-label')}" />
              </div>
            </div>
          </div>
          <!-- Deliberately OUTSIDE .type-field, unlike the target/reminder/
               countdown blocks. _renderTypeSection's collapsed early-return
               hides all three of those, and for an existing goal the type
               editor stays collapsed until "Change type" is tapped — but a
               group's membership is the goal's own content (the way entries
               are for a frequency goal), not a seldom-touched setting, so it
               has to stay visible without expanding anything. -->
          <div class="members-block" id="members-block" hidden>
            <p class="field-label" id="members-label">${t('goal-dialog.members-label')}</p>
            <div class="member-list" id="member-list"></div>
            <p class="members-empty" id="members-empty" hidden>${t('goal-dialog.members-empty')}</p>
            <button type="button" class="members-add" id="members-add-btn">${t('goal-dialog.members-add')}</button>
          </div>
          <!-- Below the type section (not above it) for every type, not just
               countdown — countdown's own start-date row sits right above
               this, so the two dates read top-to-bottom as start → end
               without needing a text label on either. Moved here from
               directly after tags; nothing else in this file depends on its
               position (footer toggle/flash/scroll/height-sync all operate
               on the element itself, not on where it sits in the tree). -->
          <div class="duedate-field" hidden>
            <input id="duedate-input"
                   type="date"
                   aria-label="${t('goal-dialog.duedate-toggle')}" />
            <button type="button" id="duedate-clear" aria-label="${t('goal-dialog.duedate-clear')}">${icons.xMark}</button>
          </div>
          <!-- Fix-a-day last, after the due date — it's a backfill tool for
               the type/target picker above it, and reads as a trailing
               "correct history" action rather than something that belongs
               ahead of the goal's own deadline. -->
          <div class="fixday-block" id="fixday-inline" hidden>
            <div class="day-chips" id="fixday-chips"></div>
            <!-- Percentage's counterpart to the chip strip. A frequency day is
                 a toggle (logged or not), but a percentage day carries a
                 value, so this is a date + number pair rather than chips. -->
            <div class="fixpct-row" id="fixpct-row" hidden>
              <input type="date" id="fixpct-date" class="countdown-start-input" aria-label="${t('goal-dialog.fixpct-date-label')}" />
              <div class="fixpct-value">
                <input type="number" id="fixpct-value" min="0" max="100" inputmode="numeric" aria-label="${t('goal-dialog.fixpct-value-label')}" />
                <span class="fixpct-pct">%</span>
              </div>
              <button type="button" id="fixpct-clear" hidden aria-label="${t('goal-dialog.fixpct-clear')}" title="${t('goal-dialog.fixpct-clear')}">${icons.xMark}</button>
            </div>
            <p class="fixpct-hint" id="fixpct-hint"></p>
          </div>
        </div>

        <!-- ── View: move to year+section ───────────────────────────────── -->
        <div id="view-move" hidden>
          <p class="picker-heading">${t('goal-dialog.move-to-year')}</p>
          <label class="picker-heading" for="move-year-select">${t('goal-dialog.move-year-label')}</label>
          <select id="move-year-select"></select>
          <div id="move-section-group" role="group" aria-label="${t('goal-dialog.move-section-label')}">
            ${SECTIONS.map((s, i) => `
              <label class="section-option" data-section="${s}">
                <input type="radio" name="goal-move-section" value="${s}" ${i === 0 ? 'checked' : ''}>
                ${t('goal-dialog.move-section-' + s)}
                <span class="current-tag" hidden>${t('goal-dialog.move-section-current')}</span>
              </label>
            `).join('')}
          </div>
          <!-- Serves both footer CTAs, not just Copy: a goal carried into a
               different year takes its log with it either way. Hidden for the
               two types that record no progress of their own — see
               hasResettableProgress. -->
          <div id="move-reset-block" hidden>
            <label class="option-row" id="move-reset-row">
              <span>${t('goal-dialog.move-reset-label')}</span>
              <input type="checkbox" id="move-reset-check">
            </label>
            <p class="option-hint" id="move-reset-hint" hidden></p>
          </div>
        </div>

        <!-- ── View: analytics ──────────────────────────────────────────── -->
        <div id="view-analytics" hidden>
          <goal-analytics id="analytics"></goal-analytics>
        </div>

        <!-- ── Footer: main ─────────────────────────────────────────────── -->
        <div slot="footer" class="actions footer-main">
          <button type="button" id="menu-btn" hidden aria-label="${t('goal-dialog.more-actions')}">${icons.dotsVertical}</button>
          <button type="button" id="delete" hidden>${t('goal-dialog.delete')}</button>
          <button type="button" id="archive" hidden aria-pressed="false">${t('goal-dialog.archive')}</button>
          <button type="button" id="draft-toggle-btn" hidden></button>
          <div class="actions-end">
            <button type="button" class="field-icon-btn" id="duedate-chip" aria-pressed="false" aria-label="${t('goal-dialog.duedate-toggle')}" title="${t('goal-dialog.duedate-toggle')}">${icons.calendar}</button>
            <button type="button" class="field-icon-btn" id="fixday-chip" hidden aria-pressed="false" aria-label="${t('goal-dialog.fixday-toggle')}" title="${t('goal-dialog.fixday-toggle')}">${icons.calendarCheck}</button>
            <button type="button" id="close" aria-label="${t('goal-dialog.close')}">${t('goal-dialog.close')}</button>
          </div>
        </div>

        <!-- ── Footer: move ─────────────────────────────────────────────── -->
        <div slot="footer" class="actions footer-move" hidden>
          <button type="button" id="move-back">${t('goal-dialog.picker-back')}</button>
          <div class="actions-end">
            <button type="button" id="move-btn" disabled>${t('goal-dialog.move-cta')}</button>
            <button type="button" id="copy-btn" disabled>${t('goal-dialog.copy-cta')}</button>
          </div>
        </div>

        <!-- ── Footer: analytics ────────────────────────────────────────── -->
        <div slot="footer" class="footer-analytics" hidden>
          <div class="fixday-ov-panel" id="fixday-ov-panel" hidden>
            <div class="day-chips" id="fixday-ov-chips"></div>
            <div class="fixpct-row" id="fixpct-ov-row" hidden>
              <input type="date" id="fixpct-ov-date" class="countdown-start-input" aria-label="${t('goal-dialog.fixpct-date-label')}" />
              <div class="fixpct-value">
                <input type="number" id="fixpct-ov-value" min="0" max="100" inputmode="numeric" aria-label="${t('goal-dialog.fixpct-value-label')}" />
                <span class="fixpct-pct">%</span>
              </div>
              <button type="button" id="fixpct-ov-clear" hidden aria-label="${t('goal-dialog.fixpct-clear')}" title="${t('goal-dialog.fixpct-clear')}">${icons.xMark}</button>
            </div>
            <p class="fixpct-hint" id="fixpct-ov-hint"></p>
          </div>
          <div class="actions">
            <button type="button" id="analytics-edit-btn">
              ${icons.chevronLeft}${t('goal-dialog.back-to-edit')}
            </button>
            <div class="actions-end">
              <button type="button" class="field-icon-btn" id="fixday-ov-chip" hidden aria-pressed="false" aria-label="${t('goal-dialog.fixday-toggle')}" title="${t('goal-dialog.fixday-toggle')}">${icons.calendarCheck}</button>
              <button type="button" id="analytics-close" aria-label="${t('goal-dialog.close')}">${t('goal-dialog.close')}</button>
            </div>
          </div>
        </div>

        <div id="save-status" role="status" aria-live="polite" aria-atomic="true" class="sr-only"></div>
      </modal-dialog>

      <!-- ── Action sheet ─────────────────────────────────────────────────── -->
      <modal-dialog id="action-sheet" aria-label="${t('goal-dialog.more-actions')}">
        <button type="button" id="action-change-type-btn" class="sheet-item sheet-item-value" hidden>
          <span>${t('goal-dialog.change-type-menu')}</span>
          <span class="sheet-item-value-text" id="change-type-value"></span>
        </button>
        <hr class="sheet-divider">
        <button type="button" id="action-move-btn" class="sheet-item">${t('goal-dialog.move-to-year')}</button>
        <button type="button" id="action-create-btn" class="sheet-item">${t('goal-dialog.create-list-item')}</button>
        <button type="button" id="action-export-btn" class="sheet-item">${t('goal-dialog.extract-markdown')}</button>
        <button type="button" id="action-share-btn" class="sheet-item">${t('goal-dialog.share-goal')}</button>
      </modal-dialog>

      <!-- ── List picker (opens as sub-modal for Create list item) ──────── -->
      <list-picker-dialog id="list-picker"></list-picker-dialog>
      <goal-picker-dialog id="goal-picker"></goal-picker-dialog>
    `;
  }

  subscribe() {
    this._modal         = this.shadowRoot.querySelector('#modal');
    // Tapping a button while a text field is focused would otherwise blur it
    // first (closing the on-screen keyboard) before the button's own click
    // handler runs. preventDefault on pointerdown stops that focus steal —
    // the click still fires normally on pointerup — so buttons act without
    // dismissing the keyboard mid-edit. Close/Delete end the editing session,
    // so the keyboard closing for those is correct and expected.
    this._onButtonPointerDown = e => {
      const btn = e.target.closest('button');
      if (btn && btn.id !== 'close' && btn.id !== 'delete') e.preventDefault();
    };
    this.shadowRoot.addEventListener('pointerdown', this._onButtonPointerDown);
    this._input         = this.shadowRoot.querySelector('#input');
    this._trackingSummary = this.shadowRoot.querySelector('#tracking-summary');
    this._descInput     = this.shadowRoot.querySelector('#desc-input');
    this._textareaWrap  = this.shadowRoot.querySelector('.textarea-wrap');
    this._descHighlight = attachMarkdownHighlight(
      this._descInput,
      this.shadowRoot.querySelector('.md-highlight'),
    );
    this._descCopyBtn   = this.shadowRoot.querySelector('#desc-copy-btn');
    this._dueDateInput  = this.shadowRoot.querySelector('#duedate-input');
    this._dueDateClear  = this.shadowRoot.querySelector('#duedate-clear');
    this._dueDateToggle = this.shadowRoot.querySelector('#duedate-chip');
    this._dueDateRow    = this.shadowRoot.querySelector('.duedate-field');
    this._tagInputEl     = this.shadowRoot.querySelector('#tag-input');
    this._tagInputEl.existingTags = this._existingTags ?? [];
    this._colorSwatches = this.shadowRoot.querySelector('.color-swatches');
    this._selectedColor = null;
    this._deleteBtn     = this.shadowRoot.querySelector('#delete');
    this._archiveBtn    = this.shadowRoot.querySelector('#archive');
    this._menuBtn       = this.shadowRoot.querySelector('#menu-btn');
    this._closeBtn      = this.shadowRoot.querySelector('#close');
    this._draftToggleBtn = this.shadowRoot.querySelector('#draft-toggle-btn');
    this._saveStatus    = this.shadowRoot.querySelector('#save-status');
    this._viewMain      = this.shadowRoot.querySelector('#view-main');
    this._viewMove      = this.shadowRoot.querySelector('#view-move');
    this._viewAnalytics = this.shadowRoot.querySelector('#view-analytics');
    this._footerMain    = this.shadowRoot.querySelector('.footer-main');
    this._footerMove    = this.shadowRoot.querySelector('.footer-move');
    this._footerAnalytics = this.shadowRoot.querySelector('.footer-analytics');
    this._analyticsEl   = this.shadowRoot.querySelector('#analytics');
    this._fixDayOvChip  = this.shadowRoot.querySelector('#fixday-ov-chip');
    this._fixDayOvPanel = this.shadowRoot.querySelector('#fixday-ov-panel');
    this._fixDayOvChips = this.shadowRoot.querySelector('#fixday-ov-chips');
    this._fixPctOvRow   = this.shadowRoot.querySelector('#fixpct-ov-row');
    this._fixPctOvDate  = this.shadowRoot.querySelector('#fixpct-ov-date');
    this._fixPctOvValue = this.shadowRoot.querySelector('#fixpct-ov-value');
    this._fixPctOvClear = this.shadowRoot.querySelector('#fixpct-ov-clear');
    this._fixPctOvHint  = this.shadowRoot.querySelector('#fixpct-ov-hint');
    this._moveYearSel   = this.shadowRoot.querySelector('#move-year-select');
    this._moveSectionGrp = this.shadowRoot.querySelector('#move-section-group');
    this._moveMoveBtn   = this.shadowRoot.querySelector('#move-btn');
    this._moveCopyBtn   = this.shadowRoot.querySelector('#copy-btn');
    this._moveResetBlock = this.shadowRoot.querySelector('#move-reset-block');
    this._moveResetCheck = this.shadowRoot.querySelector('#move-reset-check');
    this._moveResetHint  = this.shadowRoot.querySelector('#move-reset-hint');
    this._actionSheet       = this.shadowRoot.querySelector('#action-sheet');
    this._listPickerDialog  = this.shadowRoot.querySelector('#list-picker');

    this._typePills        = [...this.shadowRoot.querySelectorAll('.type-pill')];
    this._typePillGroup    = this.shadowRoot.querySelector('#type-pills');
    this._changeTypeBtn   = this.shadowRoot.querySelector('#action-change-type-btn');
    this._changeTypeValue = this.shadowRoot.querySelector('#change-type-value');
    this._targetBlock    = this.shadowRoot.querySelector('#target-block');
    this._targetLabel    = this.shadowRoot.querySelector('#target-label');
    this._targetValueEl  = this.shadowRoot.querySelector('#target-value');
    this._targetDownBtn  = this.shadowRoot.querySelector('#target-down');
    this._targetUpBtn    = this.shadowRoot.querySelector('#target-up');
    this._targetTrailingText = this.shadowRoot.querySelector('#target-trailing-text');
    this._targetColon    = this.shadowRoot.querySelector('#target-colon');
    this._countdownBlock     = this.shadowRoot.querySelector('#countdown-block');
    this._yearStartBtn       = this.shadowRoot.querySelector('#countdown-yearstart-btn');
    this._countdownStartInput = this.shadowRoot.querySelector('#countdown-start-input');
    this._targetInput        = this.shadowRoot.querySelector('#target-input');
    this._reminderDaysBlock = this.shadowRoot.querySelector('#reminder-days-block');
    this._membersBlock      = this.shadowRoot.querySelector('#members-block');
    this._memberList        = this.shadowRoot.querySelector('#member-list');
    this._membersEmpty      = this.shadowRoot.querySelector('#members-empty');
    this._membersAddBtn     = this.shadowRoot.querySelector('#members-add-btn');
    this._goalPickerDialog  = this.shadowRoot.querySelector('#goal-picker');
    this._reminderDayGroup  = this.shadowRoot.querySelector('#reminder-day-group');
    this._reminderAnyChip   = this.shadowRoot.querySelector('#reminder-any-chip');
    this._reminderXLabel    = this.shadowRoot.querySelector('#reminder-x-label');
    this._reminderMiniStepper = this.shadowRoot.querySelector('#reminder-mini-stepper');
    this._reminderMiniUp    = this.shadowRoot.querySelector('#reminder-mini-up');
    this._reminderMiniDown  = this.shadowRoot.querySelector('#reminder-mini-down');

    this._fixDayToggle   = this.shadowRoot.querySelector('#fixday-chip');
    this._fixDayInline   = this.shadowRoot.querySelector('#fixday-inline');
    this._fixDayChips    = this.shadowRoot.querySelector('#fixday-chips');
    this._fixPctRow      = this.shadowRoot.querySelector('#fixpct-row');
    this._fixPctDate     = this.shadowRoot.querySelector('#fixpct-date');
    this._fixPctValue    = this.shadowRoot.querySelector('#fixpct-value');
    this._fixPctClear    = this.shadowRoot.querySelector('#fixpct-clear');
    this._fixPctHint     = this.shadowRoot.querySelector('#fixpct-hint');
    // Element bundles for _renderFixPctInto/_commitFixPctInto/_clearFixPctAt
    // — one per place the percentage row appears (edit view, analytics
    // footer), so those three methods read/write the right set without
    // needing to know which view called them.
    this._fixPctEls   = { dateEl: this._fixPctDate,   valueEl: this._fixPctValue,   clearEl: this._fixPctClear,   hintEl: this._fixPctHint };
    this._fixPctOvEls = { dateEl: this._fixPctOvDate, valueEl: this._fixPctOvValue, clearEl: this._fixPctOvClear, hintEl: this._fixPctOvHint };

    this._isNew           = false;
    this._lastValidTitle   = '';
    this._lastValidNotes   = '';
    this._lastValidDueDate = '';

    // ── Main view ─────────────────────────────────────────────────────────────

    this._onTitleBlur = () => {
      const v = this._input.value.trim();
      if (this._isNew) {
        // Commit on blur (like item-dialog) so a new goal is saved the moment the
        // title loses focus — via Enter, tapping another field, or the mobile Go
        // key — instead of relying on the close click, which mobile can swallow
        // while dismissing the keyboard. Once committed we're in edit mode, so
        // modal-close dispatches goal-closed rather than a second goal-created.
        if (!this._commitNewGoal()) return;
        this._renderTypeSection();
        return;
      }
      if (!v) { this._input.value = this._lastValidTitle; return; }
      if (v === this._lastValidTitle) return;
      this._lastValidTitle = v;
      this._patchGoal({ title: v });
      this.dispatchEvent(new CustomEvent('goal-title-changed', {
        bubbles: true, composed: true, detail: { title: v },
      }));
      this._announceSaved();
    };

    this._onDescInput = () => {
      this._syncDescHeight();
    };

    this._onNotesBlur = () => {
      if (this._isNew) return;
      const v = this._descInput.value.trim();
      if (v === this._lastValidNotes) return;
      this._lastValidNotes = v;
      this._patchGoal({ notes: v || undefined });
      this.dispatchEvent(new CustomEvent('goal-notes-changed', {
        bubbles: true, composed: true, detail: { notes: v || undefined },
      }));
      this._announceSaved();
    };

    this._onDescCopy = async () => {
      const text = this._descInput.value.trim();
      if (!text) return;
      try {
        await navigator.clipboard.writeText(text);
        this._descCopyBtn.innerHTML = icons.check;
        this._descCopyBtn.classList.add('is-copied');
        this._copyResetTimer = setTimeout(() => {
          this._descCopyBtn.innerHTML = icons.copy;
          this._descCopyBtn.classList.remove('is-copied');
        }, 1500);
      } catch {} // clipboard unavailable — fail silently
    };

    this._onDueDateInput = () => {
      if (this._isNew) return;
      const v = this._dueDateInput.value;
      if (v === this._lastValidDueDate) return;
      this._lastValidDueDate = v;
      this._patchGoal({ dueDate: v || undefined });
      this.dispatchEvent(new CustomEvent('goal-duedate-changed', {
        bubbles: true, composed: true, detail: { dueDate: v || undefined },
      }));
      this._announceSaved();
    };

    // Deliberately does *not* focus the revealed date input: a native date
    // control isn't a text field, so focusing it would swap away whatever
    // on-screen keyboard was up for the field the user was actually editing
    // (e.g. notes) instead of just leaving it be — the scroll+flash below is
    // enough to show the field appeared, without forcing that swap.
    // _flashField (which scrolls the field into view) must run *after*
    // _syncDescHeight, not before: _syncDescHeight resizes the notes
    // textarea's wrap to make room for the newly-revealed field, and that
    // resize lands a frame later than this handler. Scrolling first and
    // resizing second scrolls to a position the layout shift then moves out
    // from under it — the field ends up back off-screen, most noticeable on
    // shorter screens where the deadline field itself can start below the
    // fold. Both run inside the same rAF now so the scroll always targets
    // the settled layout. Closing (hiding) the field instead flashes the
    // notes field — collapsing it shifts the layout the same way opening it
    // did, so the same "here's what moved" cue applies in reverse.
    this._onDueDateToggle = () => {
      const opening = this._dueDateRow.hidden;
      this._showDueDateField(opening);
      requestAnimationFrame(() => {
        this._syncDescHeight();
        if (opening) this._flashField(this._dueDateRow);
        else this._flashField(this._textareaWrap);
      });
    };

    this._onDueDateClear = () => {
      this._dueDateInput.value = '';
      this._onDueDateInput();
    };

    this._onClose = () => { this._modal.close(); };

    this._onDelete = () => {
      this.dispatchEvent(new CustomEvent('goal-delete', { bubbles: true, composed: true }));
      this._modal.close();
    };

    this._onModalClose = e => {
      e.stopPropagation();
      if (this._isNew) {
        // _commitNewGoal marks the dialog committed, so a blur fired *after*
        // this close (the browser fires the dialog's close before the focused
        // input's blur) doesn't re-create via _onTitleBlur's own path.
        if (!this._commitNewGoal()) {
          this._snapshot?.capture(); // can't commit without a title — preserve the draft
        }
      } else {
        this._snapshot?.clear(); // edited record closed — store owns it now
        this.dispatchEvent(new CustomEvent('goal-closed', { bubbles: true, composed: true }));
      }
      this._actionSheet?.close();
      clearTimeout(this._copyResetTimer);
    };

    this._onKeyDown = e => {
      if (e.key !== 'Enter') return;
      if (this._isNew) {
        if (!this._input.value.trim()) return; // require title for new goals
        this._input.blur(); // commits via _onTitleBlur → _isNew = false
        // Quick-add: reset the form in place and keep the dialog open for the
        // next goal, rather than closing — avoids a native close()/reopen()
        // cycle (and the focus-restoration/keyboard-activation quirk that
        // otherwise causes an inconsistent, browser-dependent auto-reopen).
        this._resetForm(null);
        this._input.focus();
        requestAnimationFrame(() => this._syncDescHeight());
      } else {
        this._input.blur(); // triggers _onTitleBlur before close
        this._modal.close();
      }
    };

    this._onResize  = () => this._syncDescHeight();

    // ── Tag input ─────────────────────────────────────────────────────────────
    // Chip/suggestion mechanics live in <tag-input>; the dialog only decides
    // whether a change is worth propagating upward (suppressed while _isNew,
    // same as every other field — a new goal isn't "changed", it's drafted).

    this._onTagsChanged = e => {
      if (this._isNew) return;
      this.dispatchEvent(new CustomEvent('goal-tags-changed', {
        bubbles: true, composed: true, detail: { tags: e.detail.tags },
      }));
    };
    this._tagInputEl.addEventListener('tags-changed', this._onTagsChanged);

    // ── Colour swatches ──────────────────────────────────────────────────────
    // Mirrors list-dialog exactly: a new goal just tracks _selectedColor for
    // goal-created to pick up; an existing goal commits immediately.
    this._onSwatchClick = e => {
      const swatch = e.target.closest('.swatch');
      if (!swatch) return;
      this._selectColor(swatch.dataset.color || null);
      if (!this._isNew) {
        this.dispatchEvent(new CustomEvent('goal-color-changed', {
          bubbles: true, composed: true,
          detail: { color: this._selectedColor },
        }));
      }
    };
    this._onSwatchPointerDown = e => e.preventDefault();
    this._colorSwatches.addEventListener('pointerdown', this._onSwatchPointerDown);
    this._colorSwatches.addEventListener('click', this._onSwatchClick);

    this._input.addEventListener('keydown', this._onKeyDown);
    this._input.addEventListener('blur',    this._onTitleBlur);
    this._descInput.addEventListener('input', this._onDescInput);
    this._descInput.addEventListener('blur',  this._onNotesBlur);
    this._descCopyBtn.addEventListener('pointerdown', e => e.preventDefault());
    this._descCopyBtn.addEventListener('click', this._onDescCopy);
    this._dueDateInput.addEventListener('change', this._onDueDateInput);
    this._dueDateClear.addEventListener('pointerdown', e => e.preventDefault());
    this._dueDateClear.addEventListener('click', this._onDueDateClear);
    this._dueDateToggle.addEventListener('click', this._onDueDateToggle);
    this._deleteBtn.addEventListener('click', this._onDelete);
    this._closeBtn.addEventListener('click', this._onClose);

    // ── Analytics tabs ───────────────────────────────────────────────────────
    // Tab 0 is always the edit form; tabs 1..N (when tabCount > 1, i.e. an
    // existing, non-draft goal) are goal-analytics' own pages in order — see
    // _resetForm for where tabCount itself gets set.
    this._onModalTabChange = e => {
      const index = e.detail.index;
      const prevIndex = this._lastTabIndex;
      // Capture wherever the tab we're LEAVING was scrolled to (both the
      // shared modal body and each chart's own internal scroll) before
      // switching anything — see _saveTabScroll/_restoreTabScroll's own
      // comments for why this is session-only, not persisted.
      this._saveTabScroll(prevIndex);
      // Capture the fix-a-day scroll memory on every tab switch, not just
      // on an explicit toggle-collapse — the user can just as easily hit
      // "Back to edit" or swipe to a different page while the strip is
      // still expanded, and the memory shared between the edit view and
      // the analytics footer (see _captureFixDayScroll) should reflect
      // wherever it was actually left, not go stale because it was never
      // explicitly closed first.
      if (prevIndex === 0 && this._fixDayExpanded) this._captureFixDayScroll(this._fixDayChips);
      if (prevIndex > 0 && this._fixDayOvExpanded) this._captureFixDayScroll(this._fixDayOvChips);
      this._lastTabIndex = index;
      if (index === 0) {
        this._showView('main');
        this._animateViewEnter(this._viewMain, 'enter-back');
        // The notes field sizes itself from scrollHeight, which reads 0 while
        // the view is hidden — so a dialog that opened on Overview has never
        // had a chance to measure it until now.
        requestAnimationFrame(() => this._syncDescHeight());
        this._restoreTabScroll(index);
        return;
      }
      this._analyticsEl.year = this._fromYear;
      this._analyticsEl.members = this._analyticsMembers(this._goal);
      this._analyticsEl.goals = goalsFromEntries(this.availableGoals);
      this._analyticsEl.goal = this._goal;
      this._analyticsEl.activePage = index - 1;
      // The fix-a-day footer panel is shared chrome across every analytics
      // page, not per-page content (unlike the rest of this handler) — it
      // only needs rebuilding when *entering* analytics from Edit (where
      // the goal's type could have changed), not on every Score/Activity/
      // Streaks switch, which would otherwise reset the chip strip's own
      // scroll position for no reason.
      if (prevIndex === 0) this._renderFixDayOvPanel();
      this._showView('analytics');
      this._animateViewEnter(this._viewAnalytics, 'enter-fwd');
      this._restoreTabScroll(index);
    };
    this._modal.addEventListener('modal-tab-change', this._onModalTabChange);

    // ── Analytics footer: Fix-a-day ──────────────────────────────────────
    // The same control the edit view offers (#fixday-chip above), but
    // living in the analytics footer itself (#fixday-ov-panel, inside
    // .footer-analytics) rather than in the scrolling page content — see
    // that CSS rule's own comment for why expanding it only grows the
    // fixed footer and shrinks .body's scroll area, never the dialog
    // itself, and needs no scroll-into-view at all since nothing about it
    // ever goes off-screen. One shared expand state across every analytics
    // page (not per-page) — see _renderFixDayOvPanel.
    this._onFixDayOvChipClick = () => {
      if (this._fixDayOvExpanded) this._captureFixDayScroll(this._fixDayOvChips);
      this._fixDayOvExpanded = !this._fixDayOvExpanded;
      // _renderFixDayOvPanel rebuilds the chip strip when expanding (for an
      // entry-type goal) and lands it on the remembered scroll position —
      // see _renderDayChipsInto's own note.
      this._renderFixDayOvPanel();
    };
    this._fixDayOvChip.addEventListener('click', this._onFixDayOvChipClick);

    // Shared with the edit view's own chip strip — see _onFixDayChipClick
    // above for the handler both of these wire up to.
    this._onFixDayOvChipTap = e => this._onDayChipClick(this._fixDayOvChips, e);
    this._fixDayOvChips.addEventListener('click', this._onFixDayOvChipTap);

    this._onFixPctOvDate = () => this._renderFixPctInto(this._fixPctOvEls);
    this._onFixPctOvCommit = () => this._commitFixPctInto(this._fixPctOvEls);
    this._onFixPctOvClear = () => this._clearFixPctAt(this._fixPctOvEls);
    this._fixPctOvDate.addEventListener('change', this._onFixPctOvDate);
    this._fixPctOvValue.addEventListener('change', this._onFixPctOvCommit);
    this._fixPctOvClear.addEventListener('click', this._onFixPctOvClear);
    this._onAnalyticsEditBtn = () => {
      this._modal.activeTab = 0;
      this._showView('main');
      this._animateViewEnter(this._viewMain, 'enter-back');
      requestAnimationFrame(() => this._syncDescHeight()); // see the tab-change handler above
    };
    this.shadowRoot.querySelector('#analytics-edit-btn').addEventListener('click', this._onAnalyticsEditBtn);
    this.shadowRoot.querySelector('#analytics-close').addEventListener('click', this._onClose);
    this._draftToggle = installDraftToggle(this, {
      button: this._draftToggleBtn,
      applyValues: data => {
        this._applyFormValues(data);
        requestAnimationFrame(() => this._syncDescHeight());
      },
    });
    this._modal.addEventListener('modal-close', this._onModalClose);
    (window.visualViewport ?? window).addEventListener('resize', this._onResize);

    // ── Action sheet ──────────────────────────────────────────────────────────

    this._onMenuBtn = () => this._actionSheet.show();
    this._menuBtn.addEventListener('click', this._onMenuBtn);

    this._onArchivePD = e => e.preventDefault();
    this._archiveBtn.addEventListener('pointerdown', this._onArchivePD);
    this._onActionArchive = () => {
      const archived = !this._goal?.archived;
      this._patchGoal({ archived });
      this._archiveBtn.textContent = archived ? t('goal-dialog.unarchive') : t('goal-dialog.archive');
      this._archiveBtn.setAttribute('aria-pressed', String(archived));
      this.dispatchEvent(new CustomEvent('goal-archived-changed', {
        bubbles: true, composed: true, detail: { archived },
      }));
    };
    this._archiveBtn.addEventListener('click', this._onActionArchive);

    this._onActionMove = () => { this._actionSheet.close(); this._showView('move'); };
    this.shadowRoot.querySelector('#action-move-btn').addEventListener('click', this._onActionMove);

    this._onActionCreate = () => {
      this._actionSheet.close();
      this._listPickerDialog.lists = this.availableLists;
      this._listPickerDialog.show();
    };
    this.shadowRoot.querySelector('#action-create-btn').addEventListener('click', this._onActionCreate);

    this._onActionExport = () => {
      this._actionSheet.close();
      this._modal.close();
      this.dispatchEvent(new CustomEvent('goal-export-request', {
        bubbles: true, composed: true, detail: { goal: this._goal },
      }));
    };
    this.shadowRoot.querySelector('#action-export-btn').addEventListener('click', this._onActionExport);

    this._onActionShare = () => {
      this._actionSheet.close();
      this._modal.close();
      this.dispatchEvent(new CustomEvent('goal-share-request', {
        bubbles: true, composed: true, detail: { goal: this._goal },
      }));
    };
    this.shadowRoot.querySelector('#action-share-btn').addEventListener('click', this._onActionShare);

    // ── Move view ─────────────────────────────────────────────────────────────

    this._onMoveBack = () => this._showView('main');
    this.shadowRoot.querySelector('#move-back').addEventListener('click', this._onMoveBack);

    this._onMoveChange = () => this._updateMoveCtaState();
    this._moveYearSel.addEventListener('change', this._onMoveChange);
    this._moveSectionGrp.addEventListener('change', this._onMoveChange);

    this._onMoveCta = () => this._commitMove(false);
    this._moveMoveBtn.addEventListener('click', this._onMoveCta);

    this._onCopyCta = () => this._commitMove(true);
    this._moveCopyBtn.addEventListener('click', this._onCopyCta);

    // ── Fix-a-day (frequency goals only) — an icon-only footer toggle,
    // sitting immediately to the right of the Deadline chip (a real
    // show/hide toggle, unlike type/target's menu-triggered, one-way
    // reveal below).

    this._onFixDayToggleClick = () => {
      if (this._fixDayExpanded) this._captureFixDayScroll(this._fixDayChips);
      this._fixDayExpanded = !this._fixDayExpanded;
      // _renderFixDayToggle rebuilds the chip strip when expanding (for an
      // entry-type goal) and lands it on the remembered scroll position —
      // see _renderDayChipsInto's own note on why that happens there and
      // not here.
      this._renderFixDayToggle();
      if (!this._fixDayExpanded) return;
      // The revealed strip can end up below the fold, especially with an
      // on-screen keyboard open (shrinking the dialog's visible height) —
      // unlike the due-date/notes fields, this toggle never scrolled the
      // modal body to show what it just revealed. Reuses
      // _scrollWithinModalBody rather than _flashField: the ring highlight
      // reads oddly on a chip strip whose own chips already show state, but
      // the scroll genuinely matters here, same as every other field reveal.
      this._scrollWithinModalBody(this._fixDayInline);
    };
    this._fixDayToggle.addEventListener('click', this._onFixDayToggleClick);

    // Ground truth (does an entry exist) lives in data-logged, not
    // aria-pressed — for Avoid the two are inverted (see _renderDayChipsInto),
    // so aria-pressed alone can't tell us which way to toggle. Shared by the
    // edit view's own strip and the analytics footer's (see _onFixDayOvChipTap
    // below) — the only thing that differs between them is what runs
    // afterward, decided here by which chips container fired the event.
    this._onFixDayChipClick = e => this._onDayChipClick(this._fixDayChips, e);
    this._fixDayChips.addEventListener('click', this._onFixDayChipClick);

    this._onFixPctDate = () => this._renderFixPctInto(this._fixPctEls);
    this._onFixPctCommit = () => this._commitFixPctInto(this._fixPctEls);
    this._onFixPctClear = () => this._clearFixPctAt(this._fixPctEls);
    this._fixPctDate.addEventListener('change', this._onFixPctDate);
    this._fixPctValue.addEventListener('change', this._onFixPctCommit);
    this._fixPctClear.addEventListener('click', this._onFixPctClear);

    // ── Type selector + target stepper (editable for new AND existing goals) ────

    // Reached via "Change type" in the ⋮ menu for an existing goal (not a
    // tap on the readout itself, which is plain text) — reveal-once, no
    // re-collapse control, same idiom as the due-date field toggle just
    // above: once shown, it just stays shown for the rest of this dialog
    // visit. Independent of Fix-a-day now — no coordination needed.
    this._onActionChangeType = () => {
      this._actionSheet.close();
      this._typeExpanded = true;
      this._renderTypeSection();
    };
    this._changeTypeBtn.addEventListener('click', this._onActionChangeType);

    this._onTypePillClick = e => {
      const pill = e.target.closest('.type-pill');
      if (!pill || pill.dataset.type === this._draftType) return;
      this._draftType = pill.dataset.type;
      // Switching to weekly/monthly always resets the *target* to that
      // type's own default — weekly's and monthly's scales differ enough
      // (1–7 vs 1–31) that carrying over a stale number from the other type
      // wouldn't be meaningful. This only resets `target`; `value` and
      // `entries` (the fields that actually hold history) are untouched —
      // see _commitTrackingChange. Countdown has no target concept at all
      // (isEntryType('countdown') is false), so it's excluded here too —
      // resetting it would inject DEFAULT_TARGET['countdown'] (undefined)
      // into the tracking object for no reason.
      // Aggregate is excluded for exactly the same reason as countdown: it
      // has no target concept, so resetting here would write
      // DEFAULT_TARGET['aggregate'] (undefined) into tracking and destroy a
      // dormant weekly/monthly/daycount target in the process.
      if (this._draftType !== 'percentage' && this._draftType !== 'countdown' && this._draftType !== 'aggregate') {
        this._draftTarget = DEFAULT_TARGET[this._draftType];
      }
      // Countdown is non-functional without an end date — surface the
      // due-date field rather than leaving it silently collapsed. Mirrors
      // _onDueDateToggle's own reveal+flash timing exactly. (_draftStartDate
      // itself needs no re-resolving here — it's always already seeded, see
      // _resetForm — "Year start" is a one-shot fill button now, not a mode
      // that needs re-applying on every pick.)
      if (this._draftType === 'countdown' && this._dueDateRow.hidden) {
        this._showDueDateField(true);
        requestAnimationFrame(() => {
          this._syncDescHeight();
          this._flashField(this._dueDateRow);
        });
      }
      this._renderTypeSection();
      this._commitOrCaptureTracking();
    };
    this._typePills.forEach(p => p.addEventListener('click', this._onTypePillClick));

    // Why the stepper looked dead while the keyboard was open: focus is
    // already retained for every button here (see _onButtonPointerDown in
    // subscribe), so the field never blurs, so _onTargetInputCommit never
    // runs — and _renderTypeSection deliberately refuses to write into a
    // focused field, to avoid clobbering someone mid-type. The step was
    // happening correctly all along; nothing was updating the one element
    // the user was looking at. Both halves below are the fix: read the value
    // actually on screen, then write the result straight back to it.
    //
    // Reading from the field also keeps a half-typed value honest: "12" then
    // + gives 13, not 51 from the last committed draft.
    const stepBase = () => {
      if (this._draftType !== 'daycount') return this._draftTarget;
      return this._clampDayCountTarget(this._targetInput.value) ?? this._draftTarget;
    };
    const afterStep = () => {
      this._renderTypeSection();
      // _renderTypeSection deliberately won't touch a focused field (it would
      // clobber mid-typing), but this IS the user changing the value, so it
      // must be written through explicitly.
      if (this._draftType === 'daycount') this._targetInput.value = String(this._draftTarget);
      this._commitOrCaptureTracking();
    };

    this._onTargetDown = () => {
      const [min] = targetLimitsFor(this._draftType);
      this._draftTarget = Math.max(min, stepBase() - 1);
      afterStep();
    };
    this._targetDownBtn.addEventListener('click', this._onTargetDown);

    this._onTargetUp = () => {
      const [, max] = targetLimitsFor(this._draftType);
      this._draftTarget = Math.min(max, stepBase() + 1);
      afterStep();
    };
    this._targetUpBtn.addEventListener('click', this._onTargetUp);

    // "Year start" is a one-shot quick-fill, not a toggle/mode — a plain
    // action button (no aria-pressed — it is not a two-state toggle) that
    // overwrites
    // the date field with Jan 1 of this goal's own year. The field stays a
    // perfectly normal, always-editable date input afterward — nothing
    // remembers that this button was ever pressed.
    this._onYearStartClick = () => {
      this._draftStartDate = `${this._fromYear}-01-01`;
      this._countdownStartInput.value = this._draftStartDate;
      this._commitOrCaptureTracking();
    };
    this._yearStartBtn.addEventListener('click', this._onYearStartClick);

    this._onStartDateInput = () => {
      // A countdown always needs a concrete start date (unlike dueDate,
      // clearing isn't a meaningful state here) — a cleared/invalid native
      // input reverts to the last valid draft value rather than committing
      // nothing, and resets the field's own display to match so it never
      // shows blank while the goal keeps its old date.
      if (!this._countdownStartInput.value) {
        this._countdownStartInput.value = this._draftStartDate ?? '';
        return;
      }
      this._draftStartDate = this._countdownStartInput.value;
      this._commitOrCaptureTracking();
    };
    this._countdownStartInput.addEventListener('change', this._onStartDateInput);

    // Day count's typed total. Commits on blur/change, never per keystroke:
    // typing "300" passes through "3", and committing that would briefly
    // rescore the goal at 1/3 — visible on the row behind the dialog — and
    // would clamp the "3" before the rest of the number arrived. Strips
    // non-digits and clamps to TARGET_LIMITS on the way out; an empty or
    // below-min field reverts to the last valid draft rather than committing
    // 0, which would make percentValue meaningless.
    this._onTargetInputCommit = () => {
      if (this._draftType !== 'daycount') return;
      this._draftTarget = this._clampDayCountTarget(this._targetInput.value)
        ?? this._draftTarget ?? DEFAULT_TARGET.daycount;
      this._targetInput.value = String(this._draftTarget);
      this._renderTypeSection();
      this._commitOrCaptureTracking();
    };
    this._targetInput.addEventListener('change', this._onTargetInputCommit);
    this._targetInput.addEventListener('blur', this._onTargetInputCommit);
    // Enter commits and drops the keyboard — the only "I'm done" this field
    // needs, since it was never a mode to escape from in the first place.
    this._onTargetInputKey = e => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      this._onTargetInputCommit();
      this._targetInput.blur();
    };
    this._targetInput.addEventListener('keydown', this._onTargetInputKey);

    // Tapping a day toggles it in/out of the multi-select array, clearing
    // 'any' if it was active; tapping Any toggles the whole thing to/from
    // 'any', clearing whatever days were selected — the two modes are
    // mutually exclusive, but each is independently a plain toggle, same
    // "real toggle, not a one-way jump" idiom.
    this._onReminderDayGroupClick = e => {
      const miniBtn = e.target.closest('.reminder-mini-btn');
      if (miniBtn) {
        const [min, max] = targetLimitsFor('weekly');
        this._draftTarget = miniBtn === this._reminderMiniUp
          ? Math.min(max, this._draftTarget + 1)
          : Math.max(min, this._draftTarget - 1);
        this._renderTypeSection();
        this._commitOrCaptureTracking();
        return;
      }
      const chip = e.target.closest('.reminder-day-chip');
      if (!chip) return;
      // Move focus onto the chip that was tapped. The shadowRoot-wide
      // pointerdown preventDefault above (_onButtonPointerDown) stops every
      // button in this dialog from taking focus, so that tapping one never
      // dismisses the on-screen keyboard mid-edit — right for the text-editing
      // helpers it was written for (markdown copy, tag add, colour swatches,
      // due-date clear), wrong here. The title input is focused the moment
      // the dialog opens, and with the keyboard up `interactive-widget=
      // resizes-content` (index.html) shrinks the layout viewport, so the
      // dialog's own .body scrolls and the title ends up well above the day
      // chips. Keeping focus on an off-screen text input means the next
      // relayout — and this handler's own _renderTypeSection() is one, it
      // retitles the x-chip and toggles the mini-stepper — makes the browser
      // scroll that input back into view, yanking the dialog up to the title
      // on every single day tapped. Focusing the chip (already on screen,
      // preventScroll so this call itself moves nothing) gives the browser a
      // visible focus target instead. It also blurs the title, which for a
      // new goal commits it through _onTitleBlur's documented commit-on-blur
      // path — tapping a day is "tapping another field" in exactly the sense
      // that comment means.
      //
      // _typeExpanded FIRST, and that order is load-bearing. The editor shows
      // while `_isNew || _typeExpanded`, so the commit that blur triggers
      // would otherwise collapse the whole block — including the chip just
      // focused — mid-interaction: hiding an element's ancestor drops its
      // focus to the body, and re-showing it a line later does not give it
      // back. Expanding first keeps the row in layout across the commit, and
      // matches "reveal-once, stays shown for the rest of this dialog visit"
      // (see _onActionChangeType): someone picking days is plainly still
      // using the picker and shouldn't have it vanish from under them.
      this._typeExpanded = true;
      chip.focus({ preventScroll: true });
      if (chip === this._reminderAnyChip) {
        const turningOn = this._draftReminderDays !== 'any';
        // Only a brand-new goal's target is a genuinely unconfirmed generic
        // default here (DEFAULT_TARGET.weekly, seeded by the type pill and
        // never exposed via any visible stepper until reminders are turned
        // on) — start that case at 1 rather than the arbitrary default. An
        // *existing* goal's target is already the real, previously-set
        // count (read from goal.tracking.target on open, see _draftTarget's
        // init above) even if reminderDays itself was never touched — e.g.
        // any goal saved before this reminder feature existed — so it must
        // carry over untouched, same "switching never destroys data" rule
        // as everywhere else in this file. Re-activating x later (after a
        // prior x-mode session, or after switching to specific days and
        // back) also keeps its last value instead of resetting.
        if (turningOn && this._isNew && this._draftReminderDays === undefined) this._draftTarget = 1;
        this._draftReminderDays = turningOn ? 'any' : [];
      } else {
        const day = chip.dataset.day;
        const current = Array.isArray(this._draftReminderDays) ? this._draftReminderDays : [];
        this._draftReminderDays = current.includes(day) ? current.filter(d => d !== day) : [...current, day];
        // Scheduled days stand in for the target count directly — keep it
        // in sync the moment the selection changes. Only while there's at
        // least one day picked; an empty selection falls back to whatever
        // target was last set, rather than forcing it to 0.
        if (this._draftReminderDays.length > 0) this._draftTarget = this._draftReminderDays.length;
      }
      this._renderTypeSection();
      this._commitOrCaptureTracking();
    };
    this._reminderDayGroup.addEventListener('click', this._onReminderDayGroupClick);

    // ── List picker (Create list item) ────────────────────────────────────────

    this._onListPick = e => {
      const { targetListIds, newListName, copy } = e.detail;
      this.dispatchEvent(new CustomEvent('goal-create-item', {
        bubbles: true, composed: true,
        detail: {
          goal: this._goal,
          targetListIds, newListName, copy,
          fromYear: this._fromYear,
          fromSection: this._fromSection,
        },
      }));
      this._modal.close();
    };
    this._listPickerDialog.addEventListener('list-pick', this._onListPick);

    // One delegated listener for every weight stepper and remove button in
    // the members list, so re-rendering the rows never re-binds anything.
    this._onMembersClick = e => this._onMembersBlockClick(e);
    this._membersBlock.addEventListener('click', this._onMembersClick);

    this._onMembersAdd = () => {
      // The picker needs the whole graph (to walk it for cycles) plus who is
      // asking, so it can exclude the goal itself and its existing members.
      this._goalPickerDialog.availableGoals = this.availableGoals;
      this._goalPickerDialog.selfId = this._goal?.id;
      this._goalPickerDialog.existingMembers = this._draftMembers ?? [];
      this._goalPickerDialog.show();
    };
    this._membersAddBtn.addEventListener('click', this._onMembersAdd);

    this._onGoalPickEvent = e => this._onGoalPick(e.detail?.refs);
    this._goalPickerDialog.addEventListener('goal-pick', this._onGoalPickEvent);

    this._snapshot = installDialogSnapshot(this, {
      key:      SNAPSHOT_KEY,
      isOpen:   () => !!this._modal.shadowRoot?.querySelector('dialog')?.open,
      recordId: () => this._snapshotRecordId(),
      snapshot: () => {
        const title = this._input.value;
        const notes = this._descInput.value;
        const dueDate = this._dueDateInput.value;
        if (this._isNew) {
          const tags = this._tagInputEl.commitPending();
          // tracking rides along for a new draft only. An existing record
          // commits every tracking edit to the store the moment it is made,
          // so its snapshot has no business carrying one — and the key's
          // mere presence is what tells _applyFormValues whether the type
          // section is its to restore (see there).
          const tracking = this._draftTracking();
          return (title.trim() || notes.trim() || dueDate || tags.length || this._selectedColor
                  || this._draftTrackingWorthKeeping())
            ? { title, notes, dueDate, tags, color: this._selectedColor, tracking } : null;
        }
        // existing: only if a text field has an unsaved edit (tags/dueDate/colour commit immediately)
        return (title !== this._lastValidTitle || notes !== this._lastValidNotes)
          ? { title, notes, dueDate, tags: this._tagInputEl.tags, color: this._selectedColor } : null;
      },
      restore: data => this._applyFormValues(data),
    });
  }

  unsubscribe() {
    this.shadowRoot.removeEventListener('pointerdown', this._onButtonPointerDown);
    this._descHighlight?.detach();
    this._input?.removeEventListener('keydown', this._onKeyDown);
    this._input?.removeEventListener('blur',    this._onTitleBlur);
    this._descInput?.removeEventListener('input', this._onDescInput);
    this._descInput?.removeEventListener('blur',  this._onNotesBlur);
    this._descCopyBtn?.removeEventListener('click', this._onDescCopy);
    this._dueDateInput?.removeEventListener('change', this._onDueDateInput);
    this._dueDateToggle?.removeEventListener('click', this._onDueDateToggle);
    this._dueDateClear?.removeEventListener('click', this._onDueDateClear);
    this._tagInputEl?.removeEventListener('tags-changed', this._onTagsChanged);
    this._colorSwatches?.removeEventListener('pointerdown', this._onSwatchPointerDown);
    this._colorSwatches?.removeEventListener('click', this._onSwatchClick);
    this._deleteBtn?.removeEventListener('click', this._onDelete);
    this._closeBtn?.removeEventListener('click', this._onClose);
    this._modal?.removeEventListener('modal-close', this._onModalClose);
    this._modal?.removeEventListener('modal-tab-change', this._onModalTabChange);
    this._fixDayOvChip?.removeEventListener('click', this._onFixDayOvChipClick);
    this._fixDayOvChips?.removeEventListener('click', this._onFixDayOvChipTap);
    this._fixPctOvDate?.removeEventListener('change', this._onFixPctOvDate);
    this._fixPctOvValue?.removeEventListener('change', this._onFixPctOvCommit);
    this._fixPctOvClear?.removeEventListener('click', this._onFixPctOvClear);
    this.shadowRoot.querySelector('#analytics-edit-btn')?.removeEventListener('click', this._onAnalyticsEditBtn);
    this.shadowRoot.querySelector('#analytics-close')?.removeEventListener('click', this._onClose);
    (window.visualViewport ?? window).removeEventListener('resize', this._onResize);
    this._menuBtn?.removeEventListener('click', this._onMenuBtn);
    this._archiveBtn?.removeEventListener('pointerdown', this._onArchivePD);
    this._archiveBtn?.removeEventListener('click', this._onActionArchive);
    this.shadowRoot.querySelector('#action-move-btn')?.removeEventListener('click', this._onActionMove);
    this.shadowRoot.querySelector('#action-create-btn')?.removeEventListener('click', this._onActionCreate);
    this.shadowRoot.querySelector('#action-export-btn')?.removeEventListener('click', this._onActionExport);
    this.shadowRoot.querySelector('#action-share-btn')?.removeEventListener('click', this._onActionShare);
    this.shadowRoot.querySelector('#move-back')?.removeEventListener('click', this._onMoveBack);
    this._moveYearSel?.removeEventListener('change', this._onMoveChange);
    this._moveSectionGrp?.removeEventListener('change', this._onMoveChange);
    this._moveMoveBtn?.removeEventListener('click', this._onMoveCta);
    this._moveCopyBtn?.removeEventListener('click', this._onCopyCta);
    this._listPickerDialog?.removeEventListener('list-pick', this._onListPick);
    this._membersBlock?.removeEventListener('click', this._onMembersClick);
    this._membersAddBtn?.removeEventListener('click', this._onMembersAdd);
    this._goalPickerDialog?.removeEventListener('goal-pick', this._onGoalPickEvent);
    this._fixDayToggle?.removeEventListener('click', this._onFixDayToggleClick);
    this._fixDayChips?.removeEventListener('click', this._onFixDayChipClick);
    this._fixPctDate?.removeEventListener('change', this._onFixPctDate);
    this._fixPctValue?.removeEventListener('change', this._onFixPctCommit);
    this._fixPctClear?.removeEventListener('click', this._onFixPctClear);
    this._changeTypeBtn?.removeEventListener('click', this._onActionChangeType);
    this._typePills?.forEach(p => p.removeEventListener('click', this._onTypePillClick));
    this._targetDownBtn?.removeEventListener('click', this._onTargetDown);
    this._targetUpBtn?.removeEventListener('click', this._onTargetUp);
    this._yearStartBtn?.removeEventListener('click', this._onYearStartClick);
    this._countdownStartInput?.removeEventListener('change', this._onStartDateInput);
    this._targetInput?.removeEventListener('change', this._onTargetInputCommit);
    this._targetInput?.removeEventListener('blur', this._onTargetInputCommit);
    this._targetInput?.removeEventListener('keydown', this._onTargetInputKey);
    this._reminderDayGroup?.removeEventListener('click', this._onReminderDayGroupClick);
  }

  // ── Draft recovery toggle ─────────────────────────────────────────────────

  // A new goal has no id of its own — scope its draft to the year+section
  // it's being added to, so a draft started in one slot never resurfaces in,
  // or gets overwritten by, another (including a different year).
  _snapshotRecordId() {
    return this._goal?.id ?? `new:${this._fromYear}:${this._fromSection}`;
  }

  _applyFormValues(data) {
    const { title, notes, dueDate, tags, color } = data ?? {};
    this._input.value = title ?? '';
    this._descInput.value = notes ?? '';
    this._descHighlight?.sync();
    this._dueDateInput.value = dueDate ?? '';
    this._showDueDateField(!!dueDate);
    this._tagInputEl.tags = tags ?? [];
    this._selectColor(color ?? null);
    // Only a new draft ever carries tracking (see the snapshot() option), and
    // the key's *presence* is the signal — not its value: the draft-toggle's
    // own "Clear" target passes tracking: null, meaning "put the type section
    // back to a fresh draft's defaults", which is a different instruction
    // from an existing record's payload, where the key is absent and the
    // type section must be left exactly as the store has it.
    if (data && 'tracking' in data) {
      this._seedTrackingDrafts(data.tracking);
      this._renderTypeSection();
    }
  }

  // The five draft fields that mirror a tracking object, seeded from one.
  // Shared by _resetForm (seeding from the stored record, or from nothing for
  // a fresh draft) and by a snapshot restore, so neither place can drift from
  // the other on what a given type's default actually is.
  _seedTrackingDrafts(tracking) {
    this._draftType   = tracking?.type ?? 'percentage';
    // `?? DEFAULT_TARGET[this._draftType]` picks up the right seed per type
    // (0 for decreasing, which is falsy but meaningful — never `||` here);
    // the trailing `?? DEFAULT_TARGET.weekly` only matters for 'percentage',
    // which has no entry of its own and never reads _draftTarget anyway.
    this._draftTarget = tracking?.target ?? DEFAULT_TARGET[this._draftType] ?? DEFAULT_TARGET.weekly;
    // Countdown-only; kept even when the current type isn't countdown, same
    // "never drops the inactive side" spirit as value/entries above. A
    // goal that's never touched countdown defaults to Jan 1 of the year
    // it's being opened in (_fromYear, set by open() just before this
    // runs) — "Year start" is a one-shot quick-fill button, not a stored
    // mode, so there's nothing else to seed here; see tracking.js's
    // countdown doc comment for why startDate is a frozen concrete date
    // rather than recomputed live.
    this._draftStartDate = tracking?.startDate ?? `${this._fromYear}-01-01`;
    // Weekly-only (see tracking.js) — stays undefined until the chip row is
    // actually touched, matching "opt-in per goal, default not configured".
    this._draftReminderDays = tracking?.reminderDays;
    // Aggregate-only, and kept even when the current type isn't aggregate —
    // same "never drops the inactive side" rule as value/entries/startDate
    // above, so switching away and back recovers the same membership.
    this._draftMembers = tracking?.members ?? [];
  }

  _selectColor(color) {
    this._selectedColor = color;
    this._colorSwatches.querySelectorAll('.swatch').forEach(s => {
      s.setAttribute('aria-pressed', String((s.dataset.color || null) === color));
    });
  }

  // ── Private ───────────────────────────────────────────────────────────────

  // Full widened shape from the start (see tracking.js) — value/target/
  // entries all present regardless of which type is picked, so a brand-new
  // goal already conforms to the same shape a switched-type goal would.
  _draftTracking() {
    const tracking = {
      type: this._draftType, value: 0, target: this._draftTarget, entries: [],
      startDate: this._draftStartDate, members: this._draftMembers ?? [],
    };
    if (this._draftType === 'aggregate') tracking.aggValue = this._aggValueFor(tracking);
    // Same "omit unless actually touched" contract as _commitTrackingChange —
    // a new goal can already have reminder days set if the chips were tapped
    // before the title blur that creates it.
    if (this._draftReminderDays !== undefined) tracking.reminderDays = this._draftReminderDays;
    return tracking;
  }

  // Is this draft's tracking, on its own, worth writing a snapshot for — with
  // every text field still empty?
  //
  // Only group membership is. A type, a target, a reminder day: each is one
  // tap to re-pick, and resurrecting one into an otherwise-blank dialog would
  // silently change what the *next* new goal starts as, for no real saving.
  // Members are the opposite — several taps through a second modal, resolved
  // against other records — so they justify a snapshot by themselves. (Once
  // any other field has made a snapshot worth writing, tracking rides along
  // in it regardless; this only decides the all-blank case.)
  _draftTrackingWorthKeeping() {
    return (this._draftMembers?.length ?? 0) > 0;
  }

  // Creates the goal from whatever the form currently holds and flips the
  // dialog into edit mode. Three different moments can be the first one worth
  // committing at — the title blurring, the dialog closing, and a group
  // member being picked — so the sequence lives here once rather than being
  // written out at each. Returns false, having done nothing, when there is no
  // title yet: a goal without one cannot be committed at all, which is
  // exactly what the draft snapshot exists to cover.
  //
  // Deliberately does NOT set this._goal: the id is home-page's to mint (it
  // resolves the new record from its own _editingGoal, not from this event),
  // so the dialog stays in the "committed but id unknown" state every caller
  // here already handles — see _aggValueFor's own note on it.
  _commitNewGoal() {
    const title = this._input.value.trim();
    if (!title) return false;
    const notes   = this._descInput.value.trim() || undefined;
    const dueDate = this._dueDateInput.value || undefined;
    const tags    = this._tagInputEl.commitPending();
    const color   = this._selectedColor ?? undefined;
    const tracking = this._draftTracking();
    this._isNew = false;
    this._lastValidTitle = title;
    this._snapshot?.clear(); // committed — drop any hide-time snapshot
    this.dispatchEvent(new CustomEvent('goal-created', {
      bubbles: true, composed: true, detail: { title, notes, dueDate, tags, color, tracking },
    }));
    return true;
  }

  // Existing goal: no presence on the main view at all until "Change type"
  // is tapped in the ⋮ menu (_onActionChangeType) — even a plain read-only
  // line was still a whole row for three words. The current value instead
  // rides along as trailing text on that menu item itself, kept in sync on
  // every render regardless of expand state. Reveal-once once opened from
  // the menu, no re-collapse control — same idiom as the due-date field
  // toggle. A brand-new goal never collapses at all — picking a type is the
  // point of creating one, so the full picker always shows immediately.
  // Independent of Fix-a-day (see _renderFixDayToggle) — the two used to
  // share one expansion slot; they no longer do, since type is menu-gated
  // now and doesn't need to coordinate with anything.
  // Small muted summary near the title — the goal's current tracking state
  // at a glance, without needing to open "Change type"/Fix-a-day. Existing
  // goals only (matching Fix-a-day's own "nothing yet to show for a still-
  // blank draft" convention) — reads this._goal directly rather than the
  // draft fields, since it's describing the goal's real, already-committed
  // state, not whatever's mid-edit in the type/target picker.
  _renderTrackingSummary() {
    const goal = this._goal;
    const tr = goal?.tracking;
    if (this._isNew || !tr?.type) {
      this._trackingSummary.hidden = true;
      return;
    }
    const asOf = this._at();
    const percent = percentValue(goal, asOf);
    this._trackingSummary.hidden = false;
    this._trackingSummary.replaceChildren();

    if (tr.type === 'aggregate') {
      // Reads the goal's committed state like every other arm here, so the
      // percentage shown is the reconciler's stored value rather than a
      // second, parallel computation over the draft's own member list.
      this._trackingSummary.textContent = t('goal-dialog.tracking-summary-prefix-aggregate')
        + t('goal-dialog.tracking-summary-aggregate', { count: tr.members?.length ?? 0, percent });
      return;
    } else if (tr.type === 'percentage') {
      this._trackingSummary.textContent = t('goal-dialog.tracking-summary-prefix-percentage')
        + t('goal-dialog.tracking-summary-percentage', { percent });
      return;
    }
    if (tr.type === 'monthly') {
      this._trackingSummary.textContent = t('goal-dialog.tracking-summary-prefix-weekly')
        + t('goal-dialog.tracking-summary-monthly', {
          count: currentPeriodCount(tr, asOf), target: tr.target, percent,
        });
      return;
    }
    if (tr.type === 'decreasing') {
      this._trackingSummary.textContent = t('goal-dialog.tracking-summary-prefix-decreasing')
        + t('goal-dialog.tracking-summary-decreasing', {
          count: currentAllowanceSpent(goal, asOf), target: tr.target, percent,
        });
      return;
    }
    if (tr.type === 'countdown') {
      const days = countdownDaysRemaining(goal, asOf) ?? 0;
      this._trackingSummary.textContent = t('goal-dialog.tracking-summary-prefix-countdown')
        + t('goal-dialog.tracking-summary-countdown', { days, percent });
      return;
    }
    if (tr.type === 'daycount') {
      this._trackingSummary.textContent = t('goal-dialog.tracking-summary-prefix-daycount')
        + t('goal-dialog.tracking-summary-daycount', {
          // Counted up to the as-of date, so the count and the percentage
          // beside it agree in a closed year (dayCountValue applies the same
          // ceiling — see tracking.js).
          count: (tr.entries ?? []).filter(e => e <= asOf).length, target: tr.target, percent,
        });
      return;
    }
    // weekly: a specific-days schedule gets the visual day strip (the same
    // one the Upcoming dialog uses, see day-strip.js) instead of a plain
    // count — Any/unconfigured weekly has no per-day granularity to show,
    // so it stays a plain "N of target/week" count like monthly's.
    if (Array.isArray(tr.reminderDays) && tr.reminderDays.length > 0) {
      const prefix = document.createElement('span');
      prefix.textContent = t('goal-dialog.tracking-summary-prefix-days');
      this._trackingSummary.appendChild(prefix);
      this._trackingSummary.appendChild(buildDayStrip(scheduledDayStates(goal, asOf, tr.reminderDays)));
      const suffix = document.createElement('span');
      suffix.textContent = ` ${t('goal-dialog.tracking-summary-days-suffix', { percent })}`;
      this._trackingSummary.appendChild(suffix);
      return;
    }
    this._trackingSummary.textContent = t('goal-dialog.tracking-summary-prefix-weekly')
      + t('goal-dialog.tracking-summary-weekly', {
        count: currentPeriodCount(tr, asOf), target: tr.target, percent,
      });
  }

  // The dialog owns a copy of the record it is editing, and the analytics
  // tabs render straight off it — so anything emitted upward has to land here
  // too, or switching to a tab shows the value as it was when the dialog
  // opened. (The store round-trip does not come back while the dialog is
  // open.) Tracking edits and the archive toggle already did this inline;
  // due date, title and notes did not, which is why a freshly edited
  // deadline still read as the old one on the Overview page.
  _patchGoal(patch) {
    if (this._goal) this._goal = { ...this._goal, ...patch };
  }

  _renderTypeSection() {
    this._renderTrackingSummary();
    const showTypeEditor = this._isNew || this._typeExpanded;
    this._typePillGroup.hidden = !showTypeEditor;
    this._renderFixDayToggle();
    // Ahead of the early return below, deliberately — see the markup comment
    // on #members-block for why this one block survives a collapsed editor.
    this._renderMembersBlock();

    // 'percentage' is the one type with no target concept at all — every
    // other type (including any future one) uses its own type-summary-*
    // string rather than silently falling back to "Percentage" here.

    // Aggregate's own summary counts members rather than describing a
    // target it doesn't have — the same substitution goal-analytics'
    // _typeCard has to make, since the two build this key identically.
    this._changeTypeValue.textContent = this._draftType === 'percentage'
      ? t('goal-dialog.type-percentage')
      : t(`goal-dialog.type-summary-${this._draftType}`, {
          target: this._draftTarget,
          count: (this._draftMembers ?? []).length,
        });

    if (!showTypeEditor) {
      this._targetBlock.hidden = true;
      this._reminderDaysBlock.hidden = true;
      this._countdownBlock.hidden = true;
      return;
    }

    this._typePills.forEach(p => p.setAttribute('aria-checked', String(p.dataset.type === this._draftType)));

    // Weekly only — monthly's own reminder behaviour is implicit/automatic
    // (no picker at all, see tracking.js), and decreasing isn't a frequency
    // goal this feature covers. Rendered ahead of the target stepper below,
    // since whether specific days are picked now decides whether the
    // stepper even shows.
    const showReminderDays = this._draftType === 'weekly';
    this._reminderDaysBlock.hidden = !showReminderDays;
    if (showReminderDays) this._renderReminderDayChips();

    // Countdown's own block — occupies the same conceptual slot as the
    // target stepper below, but rendered ahead of it (and unconditionally,
    // not behind showTarget/showStepper) since isEntryType('countdown') is
    // false, meaning execution below returns early before ever reaching a
    // countdown-specific branch there.
    const isCountdownType = this._draftType === 'countdown';
    this._countdownBlock.hidden = !isCountdownType;
    if (isCountdownType) this._countdownStartInput.value = this._draftStartDate ?? '';

    const isDayCountType = this._draftType === 'daycount';

    const showTarget = isEntryType(this._draftType);
    // Weekly's count now lives entirely inside the day-chip row — the "x"
    // chip's own label in flexible mode, or the picked-day count otherwise
    // (see _renderReminderDayChips) — so the standalone stepper below is
    // monthly/decreasing/daycount's from here on.
    const showStepper = showTarget && this._draftType !== 'weekly';
    this._targetBlock.hidden = !showStepper;
    if (!showStepper) return;

    const [min, max] = targetLimitsFor(this._draftType);
    const isDecreasingType = this._draftType === 'decreasing';
    // "Nx" means "N times per period", which day count has no concept of —
    // its number is a plain total, so it drops the multiplier and says what
    // the number counts in the trailing text instead.
    this._targetValueEl.textContent = isDayCountType ? String(this._draftTarget) : `${this._draftTarget}x`;
    // Always screen-reader-only now — Avoid's own copy ("Slip-ups allowed")
    // reads as trailing text next to the chip instead of a heading above
    // it (see _targetTrailingText below); weekly/monthly need no visible
    // copy at all, the "Nx" chip reads fine on its own.
    this._targetLabel.textContent = t(`goal-dialog.target-label-${this._draftType}`);
    // The sr-only #target-label is a <p>, not a <label for> — and a cross-
    // shadow-boundary association wouldn't resolve anyway — so the one
    // genuinely interactive control here names itself, from that same string
    // so the two can never drift. Every other type's value is a plain <span>
    // with nothing to name.
    this._targetInput.setAttribute('aria-label', this._targetLabel.textContent);
    const showTrailing = isDecreasingType || isDayCountType;
    this._targetTrailingText.hidden = !showTrailing;
    this._targetColon.hidden = !showTrailing;
    if (showTrailing) {
      this._targetTrailingText.textContent = t(`goal-dialog.target-label-${this._draftType}`);
    }
    // Day count's chip IS the text field — permanently, keyed off the type,
    // never a mode you tap into and have to find your way back out of. An
    // earlier version swapped the two on tap: the stepper stayed visible but
    // went inert (it re-rendered the hidden chip, not the field in front of
    // you), and there was no visible way back out, since dismissing relied
    // on a blur that a tap inside the dialog doesn't reliably produce. Both
    // problems were the mode itself, not its wiring — so there is no mode
    // now. Tapping focuses a field that was always there, the OS keyboard is
    // the only thing that appears, and the stepper keeps working throughout.
    this._targetValueEl.hidden = isDayCountType;
    this._targetInput.hidden = !isDayCountType;
    // Never overwritten mid-typing: a re-render from anything else would
    // otherwise snap a half-typed "3" of "300" back to the committed value.
    if (isDayCountType && this.shadowRoot.activeElement !== this._targetInput) {
      this._targetInput.value = String(this._draftTarget);
    }
    this._targetDownBtn.disabled = this._draftTarget <= min;
    this._targetUpBtn.disabled = this._draftTarget >= max;
  }

  // Digits-only read of the count field, clamped to TARGET_LIMITS.daycount.
  // Returns null — not a fallback number — for anything that isn't a usable
  // total (empty, or below the minimum), so each caller decides what to fall
  // back to rather than silently inheriting a 0 that would make percentValue
  // meaningless.
  _clampDayCountTarget(raw) {
    const [min, max] = targetLimitsFor('daycount');
    const digits = String(raw ?? '').replace(/\D/g, '');
    if (!digits) return null;
    const parsed = Number(digits);
    return Number.isFinite(parsed) && parsed >= min ? Math.min(max, parsed) : null;
  }

  _renderReminderDayChips() {
    const days = Array.isArray(this._draftReminderDays) ? this._draftReminderDays : [];
    const isAny = this._draftReminderDays === 'any';
    // "Every day" is the one point where flexible/any and specific-days
    // mean the same thing — 7x/week can only mean every day, and picking
    // every day can only mean 7x/week — so light up both pickers together
    // there, purely as a rendering echo. this._draftReminderDays itself
    // stays exactly 'any' or the real day array either way; nothing here
    // mutates which mode is actually stored, and re-deriving `everyDay`
    // fresh on every render (rather than latching it) is what makes moving
    // off of it — the target stepper dropping below 7, or deselecting any
    // one day — instantly clear the echoed highlight on the other picker.
    const everyDay = isAny ? this._draftTarget === WEEKDAYS.length : days.length === WEEKDAYS.length;
    this._reminderDayGroup.querySelectorAll('.reminder-day-chip[data-day]').forEach(chip => {
      chip.setAttribute('aria-pressed', String(everyDay || days.includes(chip.dataset.day)));
    });
    this._reminderAnyChip.setAttribute('aria-pressed', String(isAny || everyDay));
    // The count lives in the chip's own label — "x" unselected, "Nx" once
    // active — rather than a separate readout, so picking it doesn't change
    // the row's shape. A specific-days selection shows its own count as the
    // number of highlighted chips instead, except at the every-day overlap
    // above, where it echoes "7x" same as Any mode would.
    this._reminderXLabel.textContent = isAny ? `${this._draftTarget}x` : (everyDay ? `${days.length}x` : 'x');
    // Visibility only, never [hidden] — see the .is-inactive rule — so the
    // stepper's own space stays reserved and the day chips never resize.
    this._reminderMiniStepper.classList.toggle('is-inactive', !isAny);
    if (isAny) {
      const [min, max] = targetLimitsFor('weekly');
      this._reminderMiniDown.disabled = this._draftTarget <= min;
      this._reminderMiniUp.disabled = this._draftTarget >= max;
    }
  }

  // Fix-a-day: an icon-only footer toggle (see _onFixDayToggleClick),
  // visible whenever the goal is currently frequency regardless of expand
  // state — unlike type/target's reveal-once menu trigger, this button
  // never hides itself once shown for the goal's current type, just flips
  // its pressed state, mirroring the Deadline chip beside it. Derived from
  // _draftType, not this._goal — callers set _draftType and call
  // _renderTypeSection (which calls this) before _commitTrackingChange()
  // has updated this._goal, so this._goal.tracking.type would still read
  // the stale, pre-switch value here.
  _renderFixDayToggle() {
    const isPct = this._draftType === 'percentage';
    const canFixDay = !this._isNew && (isEntryType(this._draftType) || isPct);
    if (!canFixDay && this._fixDayExpanded) this._fixDayExpanded = false;
    this._fixDayToggle.hidden = !canFixDay;
    this._fixDayToggle.setAttribute('aria-pressed', String(this._fixDayExpanded));
    this._fixDayInline.hidden = !this._fixDayExpanded;
    this._fixDayChips.hidden = isPct;
    this._fixPctRow.hidden = !isPct;
    this._fixPctHint.hidden = !isPct;
    if (!this._fixDayExpanded) return;
    if (isPct) this._renderFixPctInto(this._fixPctEls);
    else this._renderDayChipsInto(this._fixDayChips);
  }

  // Persists a type or target edit for an existing goal immediately (unlike
  // the new-goal draft, which only commits on title blur/close). value and
  // entries both carry through untouched regardless of which type is now
  // active — that's the whole point: switching never destroys the inactive
  // side, so switching back recovers exactly what was there before. Doesn't
  // require this._goal to be known: right after an in-session blur-commit
  // it's still null (home-page resolves the target goal from its own
  // _editingGoal, not from this event's detail), and a goal that new
  // genuinely has no prior value/entries yet, so the `?? 0`/`?? []`
  // fallbacks are exactly correct, not just safe defaults.
  // Today's weighted value for a draft/edited aggregate.
  //
  // The reconciler remains the authority for what is persisted — but it only
  // runs after the store write lands, and _patchGoal never sees that write
  // come back while the dialog is open (see its own comment). So carrying the
  // previous aggValue through an edit left percentValue — and with it the
  // tracking summary line and the analytics hero number — reporting the value
  // from *before* the membership changed, while the chart and the breakdown
  // card (which read tracking.members directly) updated immediately. The
  // percentage appeared frozen until the dialog was reopened.
  //
  // This is not a second implementation of the arithmetic: it calls the same
  // computeAggregate the reconciler calls, over the same store-shaped graph,
  // which arrives here as the availableGoals property rather than from any
  // store read. Deliberately NOT aggregateValueAt: that one resolves a
  // percentage member through its snapshot log and reads undefined before the
  // member's first snapshot, so at today's date it can disagree with what the
  // reconciler will persist. Same function in, same number out.
  _aggValueFor(tracking) {
    const graph = goalsFromEntries(this.availableGoals);
    return computeAggregate({ ...this._goal, tracking }, graph, todayISO());
  }

  // The member breakdown goal-analytics renders, resolved here because this
  // component is the one holding availableGoals — keeping that component at
  // the UI tier with no store knowledge, as it has always been.
  _analyticsMembers(goal) {
    if (goal?.tracking?.type !== 'aggregate') return [];
    const [minWeight] = AGGREGATE_WEIGHT_LIMITS;
    return (goal.tracking.members ?? []).flatMap(ref => {
      const entry = this._resolveMember(ref);
      if (!entry) return [];
      // Each member read at its own year's as-of date, not this goal's:
      // members are cross-year by design (see aggregate.js's own per-member
      // clamp in compute()).
      const pct = percentValue(entry.goal, asOfForGoal(entry.year, entry.goal));
      return [{ title: entry.goal.title ?? '', pct, weight: ref.weight ?? minWeight }];
    });
  }

  // Resolves a stored member reference against availableGoals. Returns the
  // { year, section, goal } entry, or undefined for a reference whose goal
  // no longer exists — those are rendered as nothing rather than as a broken
  // row; home-page prunes them for real when the dialog opens.
  _resolveMember(ref) {
    return this.availableGoals.find(e =>
      String(e.year) === String(ref.year) && e.section === ref.section && e.goal?.id === ref.goalId);
  }

  // The members list for an aggregate. Hidden outright for every other type,
  // but rendered from the top of _renderTypeSection rather than after its
  // collapsed early-return — see the markup comment on #members-block.
  _renderMembersBlock() {
    if (!this._membersBlock) return;
    const show = this._draftType === 'aggregate';
    this._membersBlock.hidden = !show;
    if (!show) return;

    const members = this._draftMembers ?? [];
    this._membersEmpty.hidden = members.length > 0;
    this._memberList.replaceChildren();

    for (const ref of members) {
      const entry = this._resolveMember(ref);
      if (!entry) continue;

      // A presentational container holding sibling controls — never a button
      // inside a button. Same rule bulk-tag-editor's chips follow.
      const row = document.createElement('div');
      row.className = 'member-row';
      row.dataset.memberKey = memberKey(ref);

      const text = document.createElement('div');
      text.className = 'member-text';
      const title = document.createElement('span');
      title.className = 'member-title';
      title.textContent = entry.goal.title ?? '';
      const sub = document.createElement('span');
      sub.className = 'member-sub';
      // Reuses upcoming-dialog's own sublabel string rather than a second
      // copy of "Goal / year / section" — already translated in fr and ca.
      sub.textContent = t('upcoming.sub-goal', {
        year: entry.year,
        section: t(`goal-dialog.move-section-${entry.section}`),
      });
      text.append(title, sub);

      const pct = document.createElement('span');
      pct.className = 'member-pct';
      pct.textContent = `${percentValue(entry.goal, asOfForGoal(entry.year, entry.goal))}%`;

      // The same .count-chip + stacked mini-stepper cluster the times-per-
      // week/month and Avoid-allowance rows use, so there is one
      // count-adjuster look across the whole dialog.
      const cluster = document.createElement('div');
      cluster.className = 'count-chip-cluster';
      const chip = document.createElement('span');
      chip.className = 'count-chip member-weight';
      const stepper = document.createElement('div');
      stepper.className = 'reminder-mini-stepper';
      const up = document.createElement('button');
      up.type = 'button';
      up.className = 'reminder-mini-btn';
      up.dataset.weightStep = 'up';
      up.textContent = '+';
      up.setAttribute('aria-label', t('goal-dialog.weight-increase'));
      const down = document.createElement('button');
      down.type = 'button';
      down.className = 'reminder-mini-btn';
      down.dataset.weightStep = 'down';
      down.textContent = '\u2212';
      down.setAttribute('aria-label', t('goal-dialog.weight-decrease'));
      stepper.append(up, down);
      cluster.append(chip, stepper);

      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'member-remove';
      remove.textContent = '\u00d7';
      remove.setAttribute('aria-label', t('tag.remove', { tag: entry.goal.title ?? '' }));

      row.append(text, pct, cluster, remove);
      this._syncMemberRow(row, ref);
      this._memberList.appendChild(row);
    }
  }

  // The weight chip and its two stepper buttons, for one row. Shared by the
  // build above and by a weight step, which updates the row IN PLACE rather
  // than re-rendering the list: rebuilding destroys the very button the user
  // just pressed, and a keyboard user is then dropped to <body> with nothing
  // focused. Same trap documented on goal-analytics' _wireInteractive, and
  // the reason _renderReminderDayChips updates attributes on existing chips
  // instead of replacing them.
  _syncMemberRow(row, ref) {
    const [minWeight, maxWeight] = AGGREGATE_WEIGHT_LIMITS;
    const weight = memberWeight(ref);
    const chip = row.querySelector('.member-weight');
    chip.textContent = `\u00d7${weight}`;
    // Outlined and muted while untouched, so a plain average looks like one.
    chip.classList.toggle('is-default', weight === minWeight);
    row.querySelector('[data-weight-step="up"]').disabled = weight >= maxWeight;
    row.querySelector('[data-weight-step="down"]').disabled = weight <= minWeight;
  }

  // Both the weight steppers and the remove buttons, through one delegated
  // listener reading closest() — the idiom the weekly chip row already uses.
  _onMembersBlockClick(e) {
    const row = e.target.closest('.member-row');
    if (!row) return;
    const key = row.dataset.memberKey;
    const step = e.target.closest('[data-weight-step]');
    const remove = e.target.closest('.member-remove');
    if (!step && !remove) return;

    if (remove) return this._removeMember(key, row);
    return this._stepMemberWeight(key, row, step);
  }

  // Dropping a row necessarily destroys the button that was pressed, so
  // focus is placed deliberately — the next row's own remove button, or the
  // add affordance once the last member is gone. Letting it fall to <body>
  // would strand a keyboard user mid-list.
  _removeMember(key, row) {
    const index = [...this._memberList.querySelectorAll('.member-row')].indexOf(row);
    this._draftMembers = (this._draftMembers ?? []).filter(ref => memberKey(ref) !== key);
    this._renderTypeSection();
    this._commitOrCaptureTracking();
    const remaining = [...this._memberList.querySelectorAll('.member-remove')];
    (remaining[Math.min(index, remaining.length - 1)] ?? this._membersAddBtn)?.focus();
  }

  // Deliberately does NOT call _renderTypeSection: that rebuilds every row,
  // which would destroy the stepper button mid-press and drop focus (see
  // _syncMemberRow). Only this row's own controls and the tracking summary
  // can change — the member count on the ⋮ menu item cannot.
  _stepMemberWeight(key, row, step) {
    const [minWeight, maxWeight] = AGGREGATE_WEIGHT_LIMITS;
    const dir = step.dataset.weightStep === 'up' ? 1 : -1;
    this._draftMembers = (this._draftMembers ?? []).map(ref => {
      if (memberKey(ref) !== key) return ref;
      const next = Math.min(maxWeight, Math.max(minWeight, memberWeight(ref) + dir));
      // Omit the key entirely at the default rather than storing weight: 1 —
      // the same convention Goal.color follows for "no colour".
      const { weight, ...rest } = ref;
      return next === minWeight ? rest : { ...rest, weight: next };
    });
    this._syncMemberRow(row, (this._draftMembers ?? []).find(ref => memberKey(ref) === key));
    // Hitting either end disables the button being pressed, and a disabled
    // element cannot hold focus — hand it to the opposite button, which is
    // necessarily enabled now.
    if (step.disabled) {
      const other = step.dataset.weightStep === 'up' ? 'down' : 'up';
      row.querySelector(`[data-weight-step="${other}"]`)?.focus();
    }
    if (this._isNew) this._renderTrackingSummary();
    this._commitOrCaptureTracking();
  }

  // Adds the picked references, skipping any that are already members. The
  // picker already excludes them, so this is belt-and-braces against a
  // stale open.
  //
  // Picking members is the most expensive thing anyone does in this dialog —
  // several taps through a second modal — so it is also the point at which a
  // draft most needs to stop being a draft. If a title is already typed, the
  // goal is created right here rather than waiting for that field to blur:
  // the blur does happen today (showModal on the picker steals focus), but
  // depending on a focus side-effect for a store write is not something to
  // leave load-bearing. With no title yet there is nothing to create, so the
  // snapshot carries the membership instead — see _commitOrCaptureTracking.
  _onGoalPick(refs) {
    const existing = new Set((this._draftMembers ?? []).map(memberKey));
    const added = (refs ?? []).filter(ref => !existing.has(memberKey(ref)));
    if (!added.length) return;
    this._draftMembers = [...(this._draftMembers ?? []), ...added];
    this._renderTypeSection();
    if (this._isNew && this._commitNewGoal()) {
      // _isNew has just flipped, which changes what the type section shows —
      // and goal-created already carried this membership, so the normal
      // commit path below would be a second, identical write.
      this._renderTypeSection();
      return;
    }
    this._commitOrCaptureTracking();
  }

  // Every tracking edit has to land somewhere the moment it is made. An
  // existing goal writes straight to the store; a draft with no record yet
  // writes a form snapshot instead — synchronous localStorage, so it
  // survives a reload or a crash the way an IndexedDB write would not (see
  // dialog-snapshot.js). Without the second half a draft's type, target and
  // — most expensively — its group membership lived only in this component's
  // own fields until the title committed, and a refresh took the lot.
  _commitOrCaptureTracking() {
    if (this._isNew) this._snapshot?.capture();
    else this._commitTrackingChange();
  }

  _commitTrackingChange() {
    const tracking = {
      type: this._draftType,
      value: this._goal?.tracking?.value ?? 0,
      target: this._draftTarget,
      entries: this._goal?.tracking?.entries ?? [],
      startDate: this._draftStartDate,
      members: this._draftMembers ?? [],
    };
    if (this._draftType === 'aggregate') tracking.aggValue = this._aggValueFor(tracking);
    else if (this._goal?.tracking?.aggValue !== undefined) tracking.aggValue = this._goal.tracking.aggValue;
    // Omitted entirely while never touched (undefined) — matches the
    // "default not configured" contract in tracking.js; a value of 'any' or
    // an array (however empty) is a real, deliberately-set state and is
    // always included once it exists, the same "never drops the inactive
    // side" spirit as value/entries above.
    if (this._draftReminderDays !== undefined) tracking.reminderDays = this._draftReminderDays;
    this._patchGoal({ tracking });
    // _renderTypeSection() (every caller) already ran _renderTrackingSummary()
    // once before this, but that pass read the pre-switch this._goal.tracking —
    // this._goal only becomes fresh on the line above. Re-render now so the
    // summary line (e.g. "W: 2 of 5/month at 40%") reflects the value the
    // user just picked, not the one from before this interaction — the same
    // "reflect immediately" fix _onFixDayChipClick already applies for entries.
    this._renderTrackingSummary();
    this.dispatchEvent(new CustomEvent('goal-tracking-changed', {
      bubbles: true, composed: true, detail: { tracking },
    }));
    this._announceSaved();
  }

  // 1 January of the goal's year through today, oldest first, each day a
  // toggle reflecting whether an entry exists for that date — tapping a
  // filled chip removes it, an empty one back-fills it, same control either
  // direction (see CLAUDE.md Sharing-style "one control, two jobs"
  // precedent). A month-label divider is inserted wherever the strip crosses
  // into a new calendar month — plain landmarks, not chips. See
  // _renderDayChipsInto itself for why the span is year-bounded rather than
  // the per-type trailing window it used to be.
  // Percentage fix-a-day. The date box defaults to today; the value box shows
  // whatever applies on that date — the snapshot recorded that day if there is
  // one, otherwise the carried-forward value from the most recent earlier
  // snapshot (historyValueAt's own rule, reused so the chart and this field can
  // never disagree). The hint says which of the two you are looking at, since
  // the field itself looks identical either way and otherwise people would
  // think they had already logged days they hadn't. Clear is offered only for a
  // day that genuinely has its own record. Shared by the edit view's own row
  // and the analytics footer's copy — `els` is whichever of
  // this._fixPctEls/this._fixPctOvEls the caller owns (see those getters).
  _renderFixPctInto(els) {
    if (!this._goal) return;
    // Bounded to the GOAL'S year, not to whatever year today happens to be
    // in — the same span the day-chip strip has always used (see
    // buildFixDayChipNodes). Reading these off todayISO() meant a goal filed
    // under a past year offered only the *current* year: the field opened on
    // today's date with min/max of this January and today, so there was no
    // reachable date anywhere inside the year the goal actually belonged to,
    // and the one snapshot a user could record landed outside it. The
    // ceiling is the as-of date (see app/utils/as-of.js) — today for a
    // running year, 31 December for a closed one — so a past year offers all
    // of itself and no year ever offers the future.
    const year = this._fromYear ?? String(this.currentYear);
    const max = asOfFor(year, 'percentage');
    // A year that hasn't started yet has no in-year date on or before today;
    // clamp so the range can't come out inverted/unsatisfiable.
    const min = `${year}-01-01` > max ? max : `${year}-01-01`;
    const iso = els.dateEl.value || max;
    if (!els.dateEl.value) els.dateEl.value = iso;
    els.dateEl.min = min;
    els.dateEl.max = max;

    const { value, isOwn, priorDate } = fixPctStateFor(this._goal, iso);
    els.valueEl.value = String(value);
    els.clearEl.hidden = !isOwn;

    els.hintEl.textContent = isOwn
      ? t('goal-dialog.fixpct-recorded')
      : priorDate
        ? t('goal-dialog.fixpct-carried', { date: formatShortDate(priorDate) })
        : t('goal-dialog.fixpct-none');
  }

  // The strip spans the goal's own year: 1 January through today, growing
  // across the year until it covers all of it on 31 December. A past year
  // shows its full twelve months. See buildFixDayChipNodes (app/utils/
  // fix-day.js) for why this replaced a per-type trailing window, and the
  // accepted trade-off that follows from it. Shared by the edit view's own
  // strip (#fixday-chips) and the analytics footer's (#fixday-ov-chips) —
  // both show the identical span off the identical goal, so one render
  // path keeps them from ever drifting apart. Every rebuild re-lands on
  // the remembered scroll position (see _applyFixDayScroll) — not just the
  // toggle-open path — so a type change while the strip is already open
  // doesn't silently snap it back to the left edge.
  _renderDayChipsInto(chips) {
    if (!this._goal) return;
    chips.replaceChildren(...buildFixDayChipNodes(this._goal, this._fromYear));
    this._applyFixDayScroll(chips);
  }

  _showDueDateField(show) {
    this._dueDateRow.hidden = !show;
    this._dueDateToggle.setAttribute('aria-pressed', String(show));
  }

  // A brief outline pulse marking a field that just appeared via its footer
  // toggle — never called when a field opens because it already had a value
  // (see _resetForm/_applyFormValues, which call _showDueDateField directly).
  // scrollIntoView matters here: the field can end up below the fold of the
  // scrollable dialog (e.g. a long notes textarea pushes it down) — flashing
  // an off-screen field is invisible. setTimeout rather than animationend,
  // matching goal-item's _logTick — under prefers-reduced-motion the
  // animation is `none`, so animationend would never fire and the class
  // would stick until the next toggle removed it.
  _flashField(el) {
    clearTimeout(el._flashTimer);
    el.classList.remove('flash-reveal');
    void el.offsetWidth; // force reflow so a rapid re-toggle restarts the animation
    el.classList.add('flash-reveal');
    this._scrollWithinModalBody(el);
    el._flashTimer = setTimeout(() => el.classList.remove('flash-reveal'), 700);
  }

  // el.scrollIntoView() walks *every* scrollable ancestor, including
  // modal-dialog's own <dialog> element — which has overflow:hidden (no
  // scrollbar, never user-scrollable) but is still a valid scroll container
  // per spec, so scrollIntoView silently nudges its scrollTop too. That
  // offset has no way to reset itself (nothing lets the user scroll it
  // back), so it accumulates across every reveal/hide, progressively
  // shifting the whole card upward — the drag handle can end up pushed
  // above the visible card entirely (confirmed via dialog.scrollTop
  // climbing on repeated reveals in on-device + desktop testing, see
  // item-dialog.js's identical fix). Scrolling `.body` (the modal's actual
  // intended scroll region) directly, instead of asking the browser to walk
  // the whole ancestor chain, avoids ever touching dialog's own scrollTop.
  _scrollWithinModalBody(el) {
    const body = this._modal?.shadowRoot?.querySelector('.body');
    if (!body) return;
    const bodyRect = body.getBoundingClientRect();
    const elRect = el.getBoundingClientRect();
    const elCenterInBody = (elRect.top - bodyRect.top) + body.scrollTop + elRect.height / 2;
    const targetScrollTop = Math.max(0, elCenterInBody - body.clientHeight / 2);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    body.scrollTo({ top: targetScrollTop, behavior: reduced ? 'auto' : 'smooth' });
  }

  // Where the day-chip strip is scrolled to, shared between the edit
  // view's own strip (#fixday-chips) and the analytics footer's
  // (#fixday-ov-chips) — both show the identical span (1 Jan through
  // today, same chip size), so a fraction of max-scroll transfers exactly
  // between them regardless of which one built it. First reveal this
  // dialog session (null) lands on today; every later reveal — a toggle
  // reopen, or switching to the *other* view's strip — keeps wherever the
  // user last left it, in either view.
  _captureFixDayScroll(chips) {
    if (!chips) return;
    const max = chips.scrollWidth - chips.clientWidth;
    this._fixDayScrollFrac = max > 0 ? chips.scrollLeft / max : 0;
  }

  // Synchronous, matching the original toggle-open behaviour this replaced
  // (`chips.scrollLeft = chips.scrollWidth` right after replaceChildren) —
  // unlike goal-analytics.js's innerHTML-string rendering (where
  // _schedulePostRenderSync's own comment documents a real pre-layout
  // scrollWidth hazard), replaceChildren with already-constructed chip
  // nodes measures correctly immediately, with no frame to wait out.
  _applyFixDayScroll(chips) {
    if (!chips) return;
    const max = chips.scrollWidth - chips.clientWidth;
    chips.scrollLeft = this._fixDayScrollFrac == null ? max : this._fixDayScrollFrac * max;
  }

  // Analytics' own Fix-a-day panel — mirrors _renderFixDayToggle above
  // almost exactly, but simpler: analytics only ever shows a saved goal
  // with a committed type, so there's no _draftType/_isNew to account
  // for, and the same panel applies on every analytics page (Overview/
  // Score/Activity/Streaks share one footer, one expand state), not just
  // whichever page happens to be current. Called whenever a goal's type
  // could have changed since the panel was last synced: on open() and on
  // every transition into analytics (modal-dialog's activeTab setter
  // deliberately never emits modal-tab-change for the programmatic path —
  // see open()'s own comment — and the type can change while the user was
  // last in Edit, so this re-checks on every re-entry into analytics
  // rather than only once).
  _renderFixDayOvPanel() {
    const type = this._goal?.tracking?.type;
    const isPct = type === 'percentage';
    const canFixDay = isEntryType(type) || isPct;
    if (!canFixDay && this._fixDayOvExpanded) this._fixDayOvExpanded = false;
    this._fixDayOvChip.hidden = !canFixDay;
    this._fixDayOvChip.setAttribute('aria-pressed', String(this._fixDayOvExpanded));
    this._fixDayOvPanel.hidden = !this._fixDayOvExpanded;
    this._fixDayOvChips.hidden = isPct;
    this._fixPctOvRow.hidden = !isPct;
    this._fixPctOvHint.hidden = !isPct;
    if (!this._fixDayOvExpanded) return;
    if (isPct) this._renderFixPctInto(this._fixPctOvEls);
    else this._renderDayChipsInto(this._fixDayOvChips);
  }

  // Pushes a fix-a-day edit's effect to wherever analytics is currently
  // looking — the hero number, Progress chart, Consistency bars etc. all
  // derive from this._goal, which was already reassigned by the caller.
  // goal-analytics' own `goal` setter is reference-guarded and re-renders
  // on a genuinely new reference, exactly like a tab switch already
  // triggers — this is that same, already-proven path, just also firing
  // while staying on the same tab.
  _refreshAnalyticsAfterFixDay() {
    this._analyticsEl.goal = this._goal;
  }

  // Tapping a day-chip, shared by the edit view's own strip and the
  // analytics footer's — `chips` is whichever container dispatched the
  // click, and is also how the two afterward paths tell themselves apart:
  // the edit view updates its own tracking-summary line (the goal isn't
  // shown anywhere else while editing), the analytics footer instead
  // refreshes the live analytics page (see _refreshAnalyticsAfterFixDay —
  // there is no summary line to update there).
  _onDayChipClick(chips, e) {
    const chip = e.target.closest('.day-chip');
    if (!chip || !this._goal) return;
    const iso = chip.dataset.iso;
    // Ground truth (does an entry exist) lives in data-logged, not
    // aria-pressed — for Avoid the two are inverted (see _renderDayChipsInto),
    // so aria-pressed alone can't tell us which way to toggle.
    const wasLogged = chip.dataset.logged === 'true';
    const nowLogged = !wasLogged;
    this.dispatchEvent(new CustomEvent('goal-entry-toggle', {
      bubbles: true, composed: true, detail: { goal: this._goal, iso },
    }));
    // Reflect immediately — the store round-trip updates `goal` on the next
    // property set, but the toggle should feel instant under a tap.
    const entries = this._goal.tracking.entries ?? [];
    this._goal = {
      ...this._goal,
      tracking: {
        ...this._goal.tracking,
        entries: wasLogged ? entries.filter(d => d !== iso) : [...entries, iso].sort(),
      },
    };
    chip.dataset.logged = String(nowLogged);
    chip.setAttribute('aria-pressed', String(isDecreasing(this._goal) ? !nowLogged : nowLogged));
    if (chips === this._fixDayChips) this._renderTrackingSummary();
    else this._refreshAnalyticsAfterFixDay();
  }

  // Committing/clearing a percentage snapshot, shared the same way
  // _onDayChipClick is — `els` (this._fixPctEls or this._fixPctOvEls)
  // doubles as the signal for which afterward path applies.
  _commitFixPctInto(els) {
    if (!this._goal) return;
    const iso = els.dateEl.value;
    const raw = els.valueEl.value.trim();
    if (!iso || raw === '') return;
    const pct = Math.max(0, Math.min(100, Math.round(Number(raw))));
    if (!Number.isFinite(pct)) return;
    this.dispatchEvent(new CustomEvent('goal-percent-set', {
      bubbles: true, composed: true, detail: { goal: this._goal, iso, percent: pct },
    }));
    this._goal = setPercent(this._goal, pct, iso);
    this._renderFixPctInto(els);
    if (els === this._fixPctEls) this._renderTrackingSummary();
    else this._refreshAnalyticsAfterFixDay();
  }

  _clearFixPctAt(els) {
    if (!this._goal) return;
    const iso = els.dateEl.value;
    if (!iso) return;
    this.dispatchEvent(new CustomEvent('goal-percent-clear', {
      bubbles: true, composed: true, detail: { goal: this._goal, iso },
    }));
    this._goal = clearPercentAt(this._goal, iso);
    this._renderFixPctInto(els);
    if (els === this._fixPctEls) this._renderTrackingSummary();
    else this._refreshAnalyticsAfterFixDay();
  }

  // Per-tab scroll memory, for the span of one open dialog only — see
  // _onModalTabChange for where this gets read/written, and open() for where
  // it gets thrown away. A plain Map keyed by tab index (0 = Edit, 1..N =
  // goal-analytics' own pages); each entry is { bodyTop, charts } where
  // charts is itself a { [scrollId]: scrollLeft } map of whichever
  // CHART_SCROLL_IDS actually exist on that tab. Never persisted anywhere —
  // a fresh open (even of the same goal) starts empty, which is what makes
  // reopening land back at the top rather than wherever a previous session
  // left off.
  _saveTabScroll(index) {
    const body = this._modal?.shadowRoot?.querySelector('.body');
    if (!body) return;
    const charts = {};
    for (const id of CHART_SCROLL_IDS) {
      const el = this._analyticsEl.shadowRoot.querySelector('#' + id);
      if (el) charts[id] = el.scrollLeft;
    }
    this._scrollMemory.set(index, { bodyTop: body.scrollTop, charts });
  }

  // Puts a tab back where it was, or at its starting position if this is the
  // first visit of this dialog session: body at the top, each chart anchored
  // to the current period.
  //
  // The defaults are applied explicitly, and that is the fix for a real bug.
  // This used to return early when nothing was saved, on the stated
  // assumption that an unvisited tab was already at the top — but _showView
  // only toggles `hidden` on the sibling views and never touches the shared
  // modal body, so the body kept whatever scrollTop the tab being LEFT had.
  // Scrolling down Overview and then opening Activity for the first time
  // landed mid-page, often past the end of a shorter one.
  //
  // Deferred a frame: goal-analytics' own rAF-based _syncScrollable (queued
  // when activePage is set, just before this runs) would otherwise overwrite
  // a chart's scrollLeft on the very frame this tries to restore it — same
  // ordering hazard as that method's own doc comment on reading scrollWidth
  // too early.
  _restoreTabScroll(index) {
    const saved = this._scrollMemory.get(index);
    requestAnimationFrame(() => {
      const body = this._modal?.shadowRoot?.querySelector('.body');
      if (body) body.scrollTop = saved?.bodyTop ?? 0;
      for (const id of CHART_SCROLL_IDS) {
        const el = this._analyticsEl.shadowRoot.querySelector('#' + id);
        if (!el) continue;
        // scrollWidth, not 0: with no remembered position a chart shows the
        // current period, the same anchoring a fresh render applies.
        el.scrollLeft = saved?.charts?.[id] ?? el.scrollWidth;
      }
    });
  }

  _showView(name) {
    this._viewMain.hidden      = name !== 'main';
    this._viewMove.hidden      = name !== 'move';
    this._viewAnalytics.hidden = name !== 'analytics';
    this._footerMain.hidden      = name !== 'main';
    this._footerMove.hidden      = name !== 'move';
    this._footerAnalytics.hidden = name !== 'analytics';
    if (name === 'move') this._renderMoveView();
  }

  // Re-triggerable on every call (unlike a class that's simply left in place,
  // which wouldn't replay the animation on a second switch back to the same
  // view) — remove, force a reflow, then re-add. Only called for the
  // Edit<->Analytics swap, never for 'move', which has no matching CSS.
  _animateViewEnter(el, cls) {
    el.classList.remove('enter-fwd', 'enter-back');
    void el.offsetWidth;
    el.classList.add(cls);
  }

  _renderMoveView() {
    const y = Number(this.currentYear);
    this._moveYearSel.replaceChildren();
    for (let i = 0; i < 5; i++) {
      const yr  = y - 2 + i;
      const opt = document.createElement('option');
      opt.value       = String(yr);
      opt.textContent = String(yr);
      this._moveYearSel.appendChild(opt);
    }
    this._moveYearSel.value = this._fromYear ?? String(y);

    const radios = this._moveSectionGrp.querySelectorAll('input[type="radio"]');
    radios.forEach(r => { r.checked = r.value === (this._fromSection ?? 'capstone'); });

    // Off on every entry into the view, never remembered between visits:
    // this is the switch that throws data away, and the one time it gets
    // left on by accident is the time it matters.
    this._moveResetCheck.checked  = false;
    this._moveResetBlock.hidden   = !hasResettableProgress(this._goal);

    this._updateMoveCtaState();
  }

  _updateMoveCtaState() {
    const toYear    = this._moveYearSel?.value;
    const toSection = this._moveSectionGrp?.querySelector('input:checked')?.value;
    const same = toYear === this._fromYear && toSection === this._fromSection;
    if (this._moveMoveBtn) this._moveMoveBtn.disabled = same;
    if (this._moveCopyBtn) this._moveCopyBtn.disabled = false;
    this._updateCurrentSectionTag(toYear);
    this._updateMoveResetHint(toYear);
  }

  // The "Current" tag only ever makes sense on the goal's actual home
  // section, and only while the year picker is still on that same year —
  // it says nothing meaningful about a different year, so it's hidden there.
  _updateCurrentSectionTag(toYear) {
    this._moveSectionGrp?.querySelectorAll('.section-option').forEach(opt => {
      const tag = opt.querySelector('.current-tag');
      if (tag) tag.hidden = !(opt.dataset.section === this._fromSection && toYear === this._fromYear);
    });
  }

  // Names what the switch is about to let through, and only for a cross-year
  // destination — within the same year the log still describes the same
  // stretch of time, so there is nothing to warn about. Deliberately only
  // the *hint* reacts to the year picker: flipping the switch itself would
  // be a control changing state because a different control was touched,
  // and it is the same switch the Move CTA reads, where a reset is the only
  // copy of that log.
  _updateMoveResetHint(toYear) {
    if (!this._moveResetHint) return;
    const crossYear = toYear !== this._fromYear;
    this._moveResetHint.hidden = !crossYear;
    if (crossYear) {
      this._moveResetHint.textContent = t('goal-dialog.move-reset-hint', { year: this._fromYear });
    }
  }

  _commitMove(copy) {
    const toYear    = this._moveYearSel.value;
    const toSection = this._moveSectionGrp.querySelector('input:checked')?.value;
    if (!toSection) return;
    this.dispatchEvent(new CustomEvent('goal-move', {
      bubbles: true, composed: true,
      detail: {
        goal: this._goal,
        fromYear: this._fromYear, fromSection: this._fromSection,
        toYear, toSection, copy,
        // Only ever true for a type that stores progress — the row is hidden
        // for the others, so the box they carry can never be checked.
        resetProgress: !!this._moveResetCheck?.checked,
      },
    }));
    this._modal.close();
  }

  _syncDescHeight() {
    const ta = this._descInput;
    if (!ta) return;
    ta.style.blockSize = 'auto';
    const vh = window.visualViewport?.height ?? window.innerHeight;
    const dueDateRowH = this._dueDateRow?.hidden ? 0 : (this._dueDateRow?.offsetHeight ?? 0);
    const MIN_H        = 56;
    const CHROME_H     = 320; // approx header + footer + input + tags chrome
    const MIN_WRAP_H   = 100;
    const maxH = Math.max(vh - CHROME_H - dueDateRowH, MIN_WRAP_H);
    ta.style.blockSize = `${Math.max(ta.scrollHeight, MIN_H)}px`;
    const wrap = ta.closest('.textarea-wrap');
    if (wrap) wrap.style.maxBlockSize = `${maxH}px`;
  }

  _announceSaved() {
    if (!this._saveStatus) return;
    this._saveStatus.textContent = t('dialog.saved-sr');
    clearTimeout(this._announceTimer);
    this._announceTimer = setTimeout(() => { this._saveStatus.textContent = ''; }, 1500);
  }
}

customElements.define('goal-dialog', GoalDialog);
