import { AppElement } from '../../../_lib/core/app-element.js';
import { navigate } from '../../../_lib/core/router/router.js';
import { BASE_PATH } from '../../base-path.js';
import { t, setLocale, getLocale } from '../../../_lib/core/strings.js';
import { getTheme, setTheme, onThemeChange } from '../../../_lib/core/theme/theme.js';
import { exportData, downloadExport, readImportFile, previewImport, applyMerge, applyReplace } from '../../../_lib/modules/sync/sync.js';
import { toast } from '../../../_lib/modules/toast/toast.js';
import { getState, setState, setRuntimeState } from '../../../_lib/core/store/store.js';
import { onDayChange } from '../../utils/day-change-watcher.js';
import { scheduleAggregateReconcile } from '../../store/aggregate-reconciler.js';
import { urgencyOf, mostUrgent, urgentCount, formatCount } from '../../utils/urgency.js';
import { goalUrgencyOf } from '../../utils/frequency-urgency.js';
import { collectUpcoming, collectHiddenUrgent, upcomingBadgeCount } from '../../utils/upcoming.js';
import { yearDeadlinesLevel, listDeadlinesVisible } from '../../utils/deadline-visibility.js';
import { isActiveForUrgency, resetProgress, hasResettableProgress } from '../../utils/tracking.js';
import { repairInstallation } from '../../../_lib/core/sw-manager/sw-repair.js';
import { mergeStrategy } from '../../utils/merge-strategy.js';
import { optionRowStyles } from '../../utils/option-row.js';
import { shortTitle } from '../../utils/short-title.js';
import { moveToast } from '../../utils/move-toast.js';
import { backupBeforeRepair, LAST_EXPORT_KEY } from '../../utils/backup-before-repair.js';
import { notifyAfterHour, setNotifyAfterHour } from '../../utils/notification-prefs.js';
import { NotificationPrefs } from '../../../_lib/modules/notifications/notification-prefs.js';
import { PeriodicSync, isPeriodicSyncSupported } from '../../../_lib/modules/notifications/periodic-sync.js';

const notificationPrefs = NotificationPrefs('telos:notificationsEnabled');
const periodicSync = PeriodicSync('telos-due-date-check');
import '../../../_lib/modules/modal-dialog/modal-dialog.js';
import '../list-picker-dialog/list-picker-dialog.js';
import '../import-text-dialog/import-text-dialog.js';
import '../upcoming-dialog/upcoming-dialog.js';
import '../hidden-items-dialog/hidden-items-dialog.js';
import { icons } from '../../icons.js';

const GOAL_SECTIONS = ['capstone', 'milestones', 'wow', 'focus'];

function _countGoals(goalsObj) {
  if (!goalsObj) return 0;
  return Object.values(goalsObj)
    .flatMap(yr => ['capstone', 'milestones', 'wow', 'focus'].flatMap(s => yr[s] ?? []))
    .length;
}

function _countItems(lists) {
  if (!lists) return 0;
  return lists.reduce((n, l) => n + (l.items?.length ?? 0), 0);
}

function _buildPreviewMsg(parsed) {
  if (parsed.type !== 'simple') {
    return t('sync.import-preview-log', { count: parsed.events.length });
  }
  const { payload } = parsed;
  const goalsObj   = payload.goals ?? {};
  const years      = Object.keys(goalsObj).sort();
  const totalGoals = _countGoals(goalsObj);
  const lists      = payload.lists ?? [];
  const totalItems = _countItems(lists);

  const parts = [];
  if (totalGoals > 0) {
    parts.push(t(totalGoals === 1 ? 'sync.preview-goals-one' : 'sync.preview-goals-many',
      { n: totalGoals, years: years.join(', ') }));
  }
  if (lists.length > 0) {
    const itemsStr = t(totalItems === 1 ? 'sync.preview-items-one' : 'sync.preview-items-many', { n: totalItems });
    parts.push(t(lists.length === 1 ? 'sync.preview-lists-one' : 'sync.preview-lists-many',
      { n: lists.length, items: itemsStr }));
  }
  if (parts.length === 0) return t('sync.import-preview-empty');
  return t('sync.import-preview', { description: parts.join(t('sync.preview-and')) });
}

function _themeName(theme) {
  return { light: t('year-header.theme-light'), dark: t('year-header.theme-dark'), system: t('year-header.theme-system') }[theme] ?? theme;
}
const LOCALE_LABELS = { en: 'English', fr: 'Français', ca: 'Català' };
function _localeName(locale) { return LOCALE_LABELS[locale] ?? locale; }

// Plain 24-hour "HH:00" labels — universal digits, no AM/PM translation to maintain per locale.
const NOTIFY_HOURS = Array.from({ length: 24 }, (_, h) => h);
function _formatHour(h) { return `${String(h).padStart(2, '0')}:00`; }

const EXPORT_REMINDER_KEY = 'telos:exportReminderEnabled';
const REMINDER_DAYS       = 30;
const REMINDER_MS         = REMINDER_DAYS * 24 * 60 * 60 * 1000;

class BottomNav extends AppElement {
  template() {
    return `
      <style>
        /* Consistent modal padding across the app: --space-5 on both axes. */
        #settings-modal, #import-modal { --space-6: var(--space-5); }

        :host {
          display: block;
          position: fixed;
          inset-block-end: 0;
          inset-inline-start: 50%;
          transform: translateX(-50%);
          inline-size: 100%;
          max-inline-size: var(--page-max-width);
          z-index: 200;
          touch-action: manipulation;
          background: var(--color-surface);
          border-block-start: 0.5px solid var(--color-border);
          /* Full-bleed band: the bar is divided into cells that meet its own
             edges, so there is no bar-level inset left to set. The safe area
             moves onto each cell as padding-block-end instead, which lets a
             cell's background fill the home-indicator strip while its label
             stays centred in the --nav-height box above it. Previously the
             active cell was a 40px pill floating in a 67px bar (101px with a
             home indicator) — the inset, the track padding and the shadow all
             existed to make a pill read as a pill, and none survive the
             radius going to 0. */
          padding: 0;
          --badge-size: 8px;
          --badge-inset: 6px;
          /* The counted variant of --badge-size: a pill wide enough for a
             digit rather than a dot. Declared here so the badges and the
             calc()s that position them read the same number. */
          --badge-count-size: 16px;
          /* Cell height. Derived from --row-height (56px) rather than
             --nav-height (64px, Socle's token, unused here): a nav cell then
             sits in the same rhythm as a goal/list row instead of reading as
             a heavier slab under them. Shaved 5px below that row height on
             purpose — the bar is chrome, not content, so matching a row
             exactly gave it more presence than it earns, and the glyphs and
             labels were already centred with room to spare. Total bar is
             52px (51 + the 0.5px border), down from 57px, and from the
             original pill bar's 67px.
             Everything below reads this var — cell min-heights, the square
             icon cells, and the badge-positioning calc()s — so the whole bar
             follows one number. The published --bottom-nav-height is
             measured from offsetHeight at runtime (see _publishHeight), so
             the pages' bottom padding and the toast inset track it with no
             second value to keep in sync. */
          --nav-cell-height: calc(var(--row-height) - 5px);
          /* Icon cells are square and fixed-width; the two route cells take
             the rest, so Years/Lists keep ~2/3 of the bar between them — they
             are the app's only two destinations, the bell and gear open sheets. */
          --nav-icon-cell: var(--nav-cell-height);
          /* The bell/gear glyph. Both the svg rules and the badge-positioning
             calc()s below read this, so resizing a glyph moves its badge with
             it instead of letting the two drift apart. */
          --nav-icon-size: 22px;
        }

        .nav-row {
          display: flex;
          /* stretch, not center — every cell owns the bar's full height */
          align-items: stretch;
        }

        /* No track, no inset, no radius — the group is just the region the two
           route cells divide between them. The raised slab it used to draw was
           always present and never meant anything; it existed to give the
           moving pill something to move against. */
        .pills {
          display: flex;
          flex: 1;
        }

        .pill {
          position: relative;
          flex: 1;
          /* Cells are --nav-cell-height (see :host) plus the safe area. Both
             the size and the padding are needed: box-sizing is border-box
             everywhere in a shadow root (core/styles/base.js adopts it), so
             without the calc the padding would eat the cell's own height
             instead of extending it. The pair means the background reaches
             the screen edge while the label stays centred in the 64px above
             the home indicator. */
          min-block-size: calc(var(--nav-cell-height) + var(--safe-area-bottom, 0px));
          padding-block-end: var(--safe-area-bottom, 0px);
          border: none;
          background: none;
          cursor: pointer;
          font-family: var(--font-family);
          font-size: var(--font-size-body);
          font-weight: var(--font-weight-medium);
          color: var(--color-text-secondary);
          touch-action: manipulation;
        }

        /* Most-urgent roll-up for the view behind each pill. Colour dot for
           green/yellow/red; grows into a numbered badge (today+overdue) when red. */
        .pill-dot {
          position: absolute;
          /* Rides the label's top edge. The cell vertically centres
             --font-size-body text, so that edge sits half the leftover space
             down; the badge is then pulled up by half its own height to
             straddle it. Both variants below share this derivation, so the
             dot and the counted pill stay optically aligned with each other. */
          inset-block-start: calc(
            (var(--nav-cell-height) - var(--font-size-body)) / 2 - var(--badge-size) / 2);
          inset-inline-end: var(--space-3);
          inline-size: var(--badge-size);
          block-size: var(--badge-size);
          border-radius: var(--radius-full);
          pointer-events: none;
        }
        .pill-dot[hidden] { display: none; }
        .pill-dot[data-urgency="month"]    { background: var(--color-success); }
        .pill-dot[data-urgency="week"]     { background: var(--color-warning); }
        .pill-dot[data-urgency="tomorrow"] { background: var(--color-tomorrow); }
        .pill-dot[data-urgency="today"],
        .pill-dot[data-urgency="overdue"] { background: var(--color-danger); }
        .pill-dot[data-count] {
          box-sizing: border-box;
          inset-block-start: calc(
            (var(--nav-cell-height) - var(--font-size-body)) / 2 - var(--badge-count-size) / 2);
          inline-size: auto;
          min-inline-size: var(--badge-count-size);
          block-size: var(--badge-count-size);
          /* border-box + top-heavy padding pushes the digit down to optical
             centre (this font's numerals otherwise sit high in the circle). */
          padding-block: 2px 0;
          padding-inline: 4px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          line-height: 1;
          color: var(--color-text-inverse);
          font-size: var(--font-size-micro);
          font-weight: var(--font-weight-semibold);
        }

        /* No box-shadow. At full height the cell's bottom edge is flush with
           the bar's own and the host clips, so --shadow-card's entire 0 1px
           lobe falls outside the bar; what remained was a 3px side blur at 6%
           alpha against a near-surface fill, i.e. nothing. */
        .pill.active {
          background: var(--color-surface-raised);
          color: var(--color-text-primary);
          font-weight: var(--font-weight-semibold);
        }

        /* Inset, not outset: these cells now sit flush against the bar's
           own edges, so an outward ring on the first/last one would be drawn
           past the viewport and clipped. */
        .pill:focus-visible {
          outline: 2px solid var(--color-accent);
          outline-offset: -2px;
        }

        /* ── Upcoming bell ─────────────────────────────────────────────────
           Hidden entirely (not just its badge, unlike .gear-btn) when there's
           nothing overdue/today/tomorrow anywhere — see _subscribeUpcoming. */
        .bell-btn {
          flex-shrink: 0;
          inline-size: var(--nav-icon-cell);
          min-block-size: calc(var(--nav-cell-height) + var(--safe-area-bottom, 0px));
          padding-block-end: var(--safe-area-bottom, 0px);
          background: none;
          border: none;
          cursor: pointer;
          color: var(--color-text-secondary);
          display: flex;
          align-items: center;
          justify-content: center;
          touch-action: manipulation;
          position: relative;
        }

        .bell-btn svg {
          inline-size: var(--nav-icon-size);
          block-size: var(--nav-icon-size);
          pointer-events: none;
        }

        /* Inset, not outset: these cells now sit flush against the bar's
           own edges, so an outward ring on the first/last one would be drawn
           past the viewport and clipped. */
        .bell-btn:focus-visible {
          outline: 2px solid var(--color-accent);
          outline-offset: -2px;
        }

        /* Both icon badges straddle the centred glyph's top-end corner rather
           than the cell's: the cell is now much larger than the glyph, so a
           cell-corner badge would float away from the thing it annotates.
           --nav-badge-block/-inline are the two halves of that derivation —
           walk in to the glyph's own edge, then pull back by half the badge so
           it overlaps the corner. Shared with .gear-badge below, which differs
           only in which badge size it substitutes. */
        .bell-badge {
          position: absolute;
          --nav-badge-block: calc(
            (var(--nav-cell-height) - var(--nav-icon-size)) / 2 - var(--badge-count-size) / 2);
          --nav-badge-inline: calc(
            (var(--nav-icon-cell) - var(--nav-icon-size)) / 2 - var(--badge-count-size) / 4);
          inset-block-start: var(--nav-badge-block);
          inset-inline-end: var(--nav-badge-inline);
          box-sizing: border-box;
          min-inline-size: var(--badge-count-size);
          block-size: var(--badge-count-size);
          padding-block: 2px 0;
          padding-inline: 4px;
          border-radius: var(--radius-full);
          background: var(--color-danger);
          color: var(--color-text-inverse);
          font-size: var(--font-size-micro);
          font-weight: var(--font-weight-semibold);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          line-height: 1;
          pointer-events: none;
        }

        .bell-badge[hidden] { display: none; }

        .gear-btn {
          flex-shrink: 0;
          inline-size: var(--nav-icon-cell);
          min-block-size: calc(var(--nav-cell-height) + var(--safe-area-bottom, 0px));
          padding-block-end: var(--safe-area-bottom, 0px);
          background: none;
          border: none;
          cursor: pointer;
          color: var(--color-text-secondary);
          display: flex;
          align-items: center;
          justify-content: center;
          touch-action: manipulation;
          position: relative;
        }

        .gear-btn svg {
          inline-size: var(--nav-icon-size);
          block-size: var(--nav-icon-size);
          pointer-events: none;
        }

        .gear-badge {
          position: absolute;
          /* Same derivation as .bell-badge, substituting the plain dot's size. */
          inset-block-start: calc(
            (var(--nav-cell-height) - var(--nav-icon-size)) / 2 - var(--badge-size) / 2);
          inset-inline-end: calc(
            (var(--nav-icon-cell) - var(--nav-icon-size)) / 2 - var(--badge-size) / 4);
          inline-size: var(--badge-size);
          block-size: var(--badge-size);
          border-radius: var(--radius-full);
          background: var(--color-accent);
          pointer-events: none;
        }

        /* Inset, not outset: these cells now sit flush against the bar's
           own edges, so an outward ring on the first/last one would be drawn
           past the viewport and clipped. */
        .gear-btn:focus-visible {
          outline: 2px solid var(--color-accent);
          outline-offset: -2px;
        }

        /* ── Settings modal content ─────────────────────────────────────── */

        .modal-title {
          font-size: var(--font-size-subheading);
          font-weight: var(--font-weight-semibold);
          color: var(--color-text-primary);
          margin-block: 0 var(--space-4);
        }

        .section {
          margin-block-end: var(--space-4);
        }

        .section-label {
          font-size: var(--font-size-caption);
          font-weight: var(--font-weight-semibold);
          color: var(--color-text-muted);
          text-transform: uppercase;
          letter-spacing: var(--letter-spacing-caps);
          margin-block-start: 0;
          margin-block-end: var(--space-2);
        }

        .pill-group {
          display: flex;
          gap: var(--space-1);
          background: var(--color-surface-raised);
          border-radius: var(--radius-full);
          padding: var(--pill-inset);
        }

        .option-pill {
          flex: 1;
          min-block-size: var(--touch-target);
          border: none;
          border-radius: var(--radius-full);
          background: none;
          cursor: pointer;
          font-family: var(--font-family);
          font-size: var(--font-size-caption);
          font-weight: var(--font-weight-medium);
          color: var(--color-text-secondary);
          white-space: nowrap;
          text-align: center;
          touch-action: manipulation;
        }

        .option-pill.active {
          background: var(--color-surface);
          color: var(--color-text-primary);
          box-shadow: var(--shadow-card);
        }

        .option-pill:focus-visible {
          outline: 2px solid var(--color-accent);
          outline-offset: 2px;
        }

        .hour-picker {
          display: flex;
          align-items: center;
          gap: var(--space-2);
          margin-block-start: var(--space-3);
        }

        .hour-picker[hidden] { display: none; }

        .settings-hint {
          font-size: var(--font-size-caption);
          color: var(--color-text-muted);
          margin-block-start: var(--space-2);
        }

        .hour-picker label {
          font-size: var(--font-size-body);
          color: var(--color-text-primary);
        }

        .settings-select {
          flex: 1;
          min-block-size: var(--touch-target);
          background: var(--color-surface-raised);
          border: 0.5px solid var(--color-border);
          border-radius: var(--radius-sm);
          padding: var(--space-2) var(--space-3);
          font-size: var(--font-size-body);
          font-family: var(--font-family);
          color: var(--color-text-primary);
          text-align: center;
          text-align-last: center;
          outline: none;
          cursor: pointer;
        }

        .settings-select:focus { border-color: var(--color-accent); }

        .actions-group {
          display: flex;
          flex-direction: column;
        }

        .action-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          inline-size: 100%;
          min-block-size: var(--touch-target);
          background: none;
          border: none;
          border-block-start: 0.5px solid var(--color-border);
          cursor: pointer;
          font-family: var(--font-family);
          font-size: var(--font-size-body);
          color: var(--color-text-primary);
          padding-inline: 0;
          touch-action: manipulation;
        }

        .action-row:first-child {
          border-block-start: none;
        }

        .action-icon {
          color: var(--color-text-muted);
        }

        .export-row-end {
          display: flex;
          align-items: center;
          gap: var(--space-2);
        }

        .export-badge {
          inline-size: var(--badge-size);
          block-size: var(--badge-size);
          border-radius: var(--radius-full);
          background: var(--color-accent);
          flex-shrink: 0;
        }

        .version-row {
          display: flex;
          align-items: center;
          justify-content: center;
          padding-block: var(--space-1);
        }

        .version-text {
          font-size: var(--font-size-caption);
          color: var(--color-text-muted);
        }

        /* ── Import modal content ───────────────────────────────────────── */

        .import-message {
          font-size: var(--font-size-body);
          line-height: 1.5;
          color: var(--color-text-primary);
          margin-block-start: var(--space-2);
          margin-block-end: var(--space-2);
        }

        /* ── Goal-handoff landing (year + section pick) ──────────────────── */

        .picker-heading {
          font-size: var(--font-size-caption);
          font-weight: var(--font-weight-semibold);
          color: var(--color-text-muted);
          text-transform: uppercase;
          letter-spacing: var(--letter-spacing-caps);
          margin: var(--space-3) 0 var(--space-2);
        }

        #goal-landing-year-select {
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

        #goal-landing-year-select:focus { border-color: var(--color-accent); }

        #goal-landing-section-group {
          display: flex;
          flex-wrap: wrap;
          gap: var(--space-2);
          margin-block-end: var(--space-2);
        }

        ${optionRowStyles()}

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

        .section-option:has(input:focus-visible) {
          outline: 2px solid var(--color-accent);
          outline-offset: 2px;
        }

        /* Unlike the import modal's filled .modal-btn actions, settings has no
           save step — its toggles commit on tap — so Close is plain text and
           must not read as a confirming action. Matches goal-dialog's #close.
           Settings is the one sheet here that is an editor rather than a menu:
           its toggles deliberately leave it open (only export/import close it,
           and only to navigate onward), so unlike the year/list/lists menus it
           has no terminal row that doubles as the way out. */
        #settings-close {
          min-block-size: var(--touch-target);
          padding-inline: var(--space-2);
          background: none;
          border: none;
          cursor: pointer;
          font-family: var(--font-family);
          font-size: var(--font-size-body);
          color: var(--color-text-secondary);
        }

        #settings-close:focus-visible {
          outline: 2px solid var(--color-accent);
          outline-offset: 2px;
        }

        .modal-btn {
          min-block-size: var(--touch-target);
          padding-inline: var(--space-2);
          background: var(--color-surface-raised);
          border: none;
          border-radius: var(--radius-md);
          cursor: pointer;
          font-family: var(--font-family);
          font-size: var(--font-size-body);
          font-weight: var(--font-weight-medium);
          color: var(--color-text-primary);
        }

        .modal-btn.accent {
          background: var(--color-accent);
          color: var(--color-text-on-accent);
        }

        .modal-btn:focus-visible {
          outline: 2px solid var(--color-accent);
          outline-offset: 2px;
        }
      </style>

      <div class="nav-row" role="navigation">
        <button class="bell-btn" id="bell-btn" hidden aria-label="${t('upcoming.open')}">
          ${icons.bell}
          <span class="bell-badge" id="bell-badge" aria-hidden="true"></span>
        </button>
        <div class="pills">
          <button class="pill" id="pill-years">${t('bottom-nav.years')}<span class="pill-dot" id="years-dot" hidden aria-hidden="true"></span></button>
          <button class="pill" id="pill-lists">${t('bottom-nav.lists')}<span class="pill-dot" id="lists-dot" hidden aria-hidden="true"></span></button>
        </div>
        <button class="gear-btn" id="gear-btn" aria-label="${t('bottom-nav.settings')}">
          ${icons.gear}
          <span class="gear-badge" id="gear-badge" hidden aria-hidden="true"></span>
        </button>
      </div>

      <modal-dialog id="settings-modal" aria-label="${t('bottom-nav.settings')}">
        <h2 class="modal-title">${t('bottom-nav.settings')}</h2>

        <div class="section">
          <h3 class="section-label">${t('year-header.theme')}</h3>
          <div class="pill-group" id="theme-group" role="group" aria-label="${t('year-header.theme')}">
            ${['light', 'system', 'dark'].map(v =>
              `<button class="option-pill" data-theme="${v}">${_themeName(v)}</button>`
            ).join('')}
          </div>
        </div>

        <div class="section">
          <h3 class="section-label">${t('year-header.language')}</h3>
          <div class="pill-group" id="lang-group" role="group" aria-label="${t('year-header.language')}">
            ${['en', 'fr', 'ca'].map(l =>
              `<button class="option-pill" data-locale="${l}">${_localeName(l)}</button>`
            ).join('')}
          </div>
        </div>

        <div class="section">
          <h3 class="section-label">${t('settings.export-reminder')}</h3>
          <div class="pill-group" id="reminder-group" role="group" aria-label="${t('settings.export-reminder')}">
            <button class="option-pill" data-reminder="on">${t('settings.reminder-on')}</button>
            <button class="option-pill" data-reminder="off">${t('settings.reminder-off')}</button>
          </div>
        </div>

        <div class="section" id="notifications-section">
          <h3 class="section-label">${t('settings.notifications')}</h3>
          <div class="pill-group" id="notifications-group" role="group" aria-label="${t('settings.notifications')}">
            <button class="option-pill" data-notifications="on">${t('settings.notifications-on')}</button>
            <button class="option-pill" data-notifications="off">${t('settings.notifications-off')}</button>
          </div>
          <div class="hour-picker" id="notify-hour-row" hidden>
            <label for="notify-hour-select">${t('settings.notify-after')}</label>
            <select id="notify-hour-select" class="settings-select">
              <option value="">${t('settings.notify-anytime')}</option>
              ${NOTIFY_HOURS.map(h => `<option value="${h}">${_formatHour(h)}</option>`).join('')}
            </select>
          </div>
          <p class="settings-hint">${t('settings.notifications-hint')}</p>
        </div>

        <div class="section">
          <h3 class="section-label">${t('year-header.app-section')}</h3>
          <div class="actions-group">
            <button class="action-row" id="export-all-btn">
              <span>${t('sync.export-all')}</span>
              <span class="export-row-end">
                <span class="export-badge" id="export-badge" hidden aria-hidden="true"></span>
                <span class="action-icon">↓</span>
              </span>
            </button>
            <button class="action-row" id="import-btn">
              <span>${t('sync.import')}</span>
              <span class="action-icon">↑</span>
            </button>
            <button class="action-row" id="repair-btn">
              <span>${t('settings.repair')}</span>
              <span class="action-icon">↺</span>
            </button>
          </div>
        </div>

        <div class="section">
          <div class="version-row">
            <span class="version-text" id="version-text">${t('year-header.version')} ${__APP_VERSION__}</span>
          </div>
        </div>

        <button type="button" slot="footer" id="settings-close" aria-label="${t('settings.close')}">${t('settings.close')}</button>
      </modal-dialog>

      <modal-dialog id="import-modal" aria-label="${t('sync.import')}">
        <h2 class="modal-title">${t('sync.import')}</h2>
        <p id="import-message" class="import-message" aria-live="polite"></p>
        <div id="goal-landing" hidden>
          <label class="picker-heading" for="goal-landing-year-select">${t('sync.handoff-goal-year-label')}</label>
          <select id="goal-landing-year-select"></select>
          <div id="goal-landing-section-group" role="group" aria-label="${t('sync.handoff-goal-section-label')}">
            ${GOAL_SECTIONS.map((s, i) => `
              <label class="section-option">
                <input type="radio" name="handoff-goal-section" value="${s}" ${i === 0 ? 'checked' : ''}>
                ${t('goal-dialog.move-section-' + s)}
              </label>
            `).join('')}
          </div>
          <!-- Same switch the in-app move view offers, for the same reason:
               a goal arriving from someone else's install carries their log,
               which describes their year, not this one. Hidden for the two
               types that record no progress — see hasResettableProgress. -->
          <div id="goal-landing-reset-block" hidden>
            <label class="option-row" id="goal-landing-reset-row">
              <span>${t('sync.handoff-goal-reset-label')}</span>
              <input type="checkbox" id="goal-landing-reset-check">
            </label>
            <p class="option-hint">${t('sync.handoff-goal-reset-hint')}</p>
          </div>
        </div>
        <button slot="footer" class="modal-btn" id="import-cancel"  hidden>${t('sync.import-cancel')}</button>
        <button slot="footer" class="modal-btn" id="import-replace" hidden>${t('sync.import-replace')}</button>
        <button slot="footer" class="modal-btn accent" id="import-merge"   hidden>${t('sync.import-merge')}</button>
        <button slot="footer" class="modal-btn accent" id="import-goal-confirm" hidden>${t('sync.import-merge')}</button>
        <button slot="footer" class="modal-btn" id="import-close"   hidden>${t('sync.import-close')}</button>
      </modal-dialog>

      <list-picker-dialog id="handoff-list-picker"></list-picker-dialog>

      <import-text-dialog id="share-text-dialog"></import-text-dialog>

      <upcoming-dialog id="upcoming-dialog"></upcoming-dialog>
      <hidden-items-dialog id="hidden-items-dialog"></hidden-items-dialog>

      <input type="file" id="import-input" accept=".telos,.json,.txt,application/zip,text/plain" hidden>
    `;
  }

  subscribe() {
    this._settingsModal = this.shadowRoot.querySelector('#settings-modal');
    this._importModal   = this.shadowRoot.querySelector('#import-modal');
    this._importInput   = this.shadowRoot.querySelector('#import-input');
    this._pillYears     = this.shadowRoot.querySelector('#pill-years');
    this._pillLists     = this.shadowRoot.querySelector('#pill-lists');
    this._currentYear   = new Date().getFullYear();
    this._lastListsPath = window.location.pathname.startsWith(`${BASE_PATH}lists`)
      ? window.location.pathname
      : `${BASE_PATH}lists`;

    this._replaceConfirm  = false;
    this._scrollPositions = {};
    this._gearBadge       = this.shadowRoot.querySelector('#gear-badge');
    this._exportBadge     = this.shadowRoot.querySelector('#export-badge');
    this._gearBtn         = this.shadowRoot.querySelector('#gear-btn');
    this._updateActive();
    this._subscribeNav();
    this._subscribeSettings();
    this._subscribeSync();
    this._subscribeHeight();
    this._subscribeRepairButton();
    this._subscribeUrgency();
    this._subscribeUpcoming();
    // Left open across midnight, these badges are only ever as fresh as the
    // last store write that happened to touch them — refresh on resume if
    // the calendar day has actually moved on (see day-change-watcher.js).
    // An aggregate's members can be weekly/monthly/Avoid/countdown goals,
    // whose own percentage moves with the calendar day without any write
    // happening at all — so the stored group value has to be recomputed here
    // too, not just on writes. The resulting setState re-renders the rows for
    // free, and the same pass records the new day's snapshot for the
    // evolution chart. This component is always mounted, which is why the
    // hook lives here rather than on a page.
    onDayChange(this, () => {
      scheduleAggregateReconcile();
      this.refreshUrgency();
      this.refreshUpcoming();
    });
    this._updateGearBadge();

    this._onReminderGroup = e => {
      const btn = e.target.closest('[data-reminder]');
      if (!btn) return;
      localStorage.setItem(EXPORT_REMINDER_KEY, String(btn.dataset.reminder === 'on'));
      this._updateSettingsPills();
      this._updateGearBadge();
    };
    this.shadowRoot.querySelector('#reminder-group').addEventListener('click', this._onReminderGroup);

    // Turning notifications on requires an explicit permission prompt, and
    // that prompt only works fired synchronously from this real user
    // gesture — never called anywhere else in the app (see
    // digest-notifier.js's own note, _lib/modules/notifications/). A
    // previously-denied permission can't be re-prompted by the page at all
    // (the browser silently resolves to 'denied' again with no dialog) —
    // that case, and an explicit new denial, both just explain where to fix
    // it instead.
    this._onNotificationsGroup = async e => {
      const btn = e.target.closest('[data-notifications]');
      if (!btn) return;
      if (btn.dataset.notifications === 'off') {
        notificationPrefs.setEnabled(false);
        periodicSync.unregister();
        this._updateSettingsPills();
        return;
      }
      if (!('Notification' in window) || Notification.permission === 'denied') {
        toast(t('settings.notifications-denied'));
        return;
      }
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        toast(t('settings.notifications-denied'));
        return;
      }
      notificationPrefs.setEnabled(true);
      periodicSync.register(); // Chrome-only, best-effort — silently no-ops elsewhere
      // Check right away rather than waiting for the next natural resume —
      // immediate feedback that turning it on actually did something.
      document.querySelector('digest-notifier')?.refresh();
      this._updateSettingsPills();
    };
    this.shadowRoot.querySelector('#notifications-group').addEventListener('click', this._onNotificationsGroup);

    this._notifyHourSelect = this.shadowRoot.querySelector('#notify-hour-select');
    this._onNotifyHourChange = e => {
      const raw = e.target.value;
      setNotifyAfterHour(raw === '' ? null : Number(raw));
    };
    this._notifyHourSelect.addEventListener('change', this._onNotifyHourChange);
  }

  _subscribeNav() {
    this._onPillYears = () => {
      const onLists = window.location.pathname.startsWith(`${BASE_PATH}lists`);
      if (onLists) {
        this._saveScroll(window.location.pathname);
        const target = `${BASE_PATH}${this._currentYear}`;
        navigate(target);
        this._restoreScroll(target);
      } else {
        const todayPath = `${BASE_PATH}${new Date().getFullYear()}`;
        if (window.location.pathname === todayPath) {
          requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
        } else {
          this._saveScroll(window.location.pathname);
          navigate(todayPath);
          this._restoreScroll(todayPath);
        }
      }
    };
    // click fires on both pointer and keyboard; e.detail === 0 means keyboard-only, preventing double-fire with pointerup
    this._onPillYearsKey = e => { if (e.detail === 0) this._onPillYears(); };
    this._pillYears.addEventListener('pointerup', this._onPillYears);
    this._pillYears.addEventListener('click', this._onPillYearsKey);

    this._onPillLists = () => {
      const currentPath = window.location.pathname;
      const listsRoot   = `${BASE_PATH}lists`;
      const onLists     = currentPath.startsWith(listsRoot);
      if (onLists) {
        if (currentPath === listsRoot) {
          requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
        } else {
          navigate(listsRoot);
          this._restoreScroll(listsRoot);
        }
      } else {
        this._saveScroll(currentPath);
        navigate(this._lastListsPath);
        this._restoreScroll(this._lastListsPath);
      }
    };
    this._onPillListsKey = e => { if (e.detail === 0) this._onPillLists(); };
    this._pillLists.addEventListener('pointerup', this._onPillLists);
    this._pillLists.addEventListener('click', this._onPillListsKey);

    // Capture scroll before lists-page calls navigate() on list-tap
    this._onListTapCapture = () => {
      if (window.location.pathname === `${BASE_PATH}lists`) {
        this._saveScroll(`${BASE_PATH}lists`);
      }
    };
    window.addEventListener('list-tap', this._onListTapCapture, { capture: true });

    // Capture scroll before home-page calls navigate() on year-navigate (swipe or prev/next)
    this._onYearNavigateCapture = () => {
      this._saveScroll(window.location.pathname);
    };
    window.addEventListener('year-navigate', this._onYearNavigateCapture, { capture: true });

    this._onNavEvent = e => {
      const path = e?.detail?.path ?? window.location.pathname;
      if (path.startsWith(`${BASE_PATH}lists`)) this._lastListsPath = path;
      const rest = path.startsWith(BASE_PATH) ? path.slice(BASE_PATH.length) : path;
      const m = rest.match(/^(\d{4})$/);
      if (m) {
        this._currentYear = parseInt(m[1], 10);
        // A pendingFocus-driven jump (Upcoming row tap, move-toast "Go to")
        // sets this flag in the store before calling navigate() specifically
        // so it's already true by the time this listener runs, regardless of
        // listener registration order — _restoreScroll's rAF scroll would
        // otherwise clobber the smooth scrollIntoView the destination page's
        // own pendingFocus handler is about to do, landing back at whatever
        // scroll position was last saved for that year instead of on the goal.
        if (getState().suppressScrollRestore) {
          setRuntimeState('suppressScrollRestore', null);
        } else {
          this._restoreScroll(path);
        }
      }
      this._updateActive();
    };
    window.addEventListener('navigate', this._onNavEvent);
    window.addEventListener('popstate', this._onNavEvent);
  }

  _subscribeSettings() {
    this._onGear = () => {
      this._updateSettingsPills();
      this._settingsModal.show();
      // Deferred off the boot critical path — sw-manager already does its own
      // version.json fetch for update detection; this one is only for the
      // buildHash shown here, so it can wait until Settings is actually opened.
      if (!this._versionFetched) {
        this._versionFetched = true;
        this._subscribeVersion();
      }
    };
    this._onGearKey = e => { if (e.detail === 0) this._onGear(); };
    this.shadowRoot.querySelector('#gear-btn').addEventListener('pointerup', this._onGear);
    this.shadowRoot.querySelector('#gear-btn').addEventListener('click', this._onGearKey);

    // listen() rather than a manual add/remove pair: this button has no
    // pointerup/click split to manage (nothing opens on press here), so the
    // auto-cleanup form is enough — see AppElement.listen.
    this.listen(this.shadowRoot.querySelector('#settings-close'), 'click',
      () => this._settingsModal.close());

    this._onThemeGroup = e => {
      const btn = e.target.closest('[data-theme]');
      if (!btn || btn.dataset.theme === getTheme()) return;
      setTheme(btn.dataset.theme);
      this._updateSettingsPills();
    };
    this.shadowRoot.querySelector('#theme-group').addEventListener('click', this._onThemeGroup);

    this._unsubTheme = onThemeChange(() => this._updateSettingsPills());

    this._onLangGroup = e => {
      const btn = e.target.closest('[data-locale]');
      if (btn && btn.dataset.locale !== getLocale()) {
        setLocale(btn.dataset.locale);
        location.reload();
      }
    };
    this.shadowRoot.querySelector('#lang-group').addEventListener('click', this._onLangGroup);
  }

  _subscribeSync() {
    this._onExportAll = async () => {
      this._settingsModal.close();
      const data = await exportData();
      const ts = new Date().toISOString().replace(/\D/g, '').slice(0, 12);
      downloadExport(data, `${ts}_telos-all.telos`);
      this._markExported();
      this._updateGearBadge();
    };
    this.shadowRoot.querySelector('#export-all-btn').addEventListener('click', this._onExportAll);

    this._onImportBtn = () => {
      this._settingsModal.close();
      this._importInput.click();
    };
    this.shadowRoot.querySelector('#import-btn').addEventListener('click', this._onImportBtn);

    this._msgEl      = this.shadowRoot.querySelector('#import-message');
    this._cancelBtn  = this.shadowRoot.querySelector('#import-cancel');
    this._mergeBtn   = this.shadowRoot.querySelector('#import-merge');
    this._replaceBtn = this.shadowRoot.querySelector('#import-replace');
    this._closeBtn   = this.shadowRoot.querySelector('#import-close');

    this._goalLanding      = this.shadowRoot.querySelector('#goal-landing');
    this._goalYearSelect   = this.shadowRoot.querySelector('#goal-landing-year-select');
    this._goalConfirmBtn   = this.shadowRoot.querySelector('#import-goal-confirm');
    this._goalResetBlock   = this.shadowRoot.querySelector('#goal-landing-reset-block');
    this._goalResetCheck   = this.shadowRoot.querySelector('#goal-landing-reset-check');
    this._handoffListPicker = this.shadowRoot.querySelector('#handoff-list-picker');
    this._shareTextDialog   = this.shadowRoot.querySelector('#share-text-dialog');
    this._shareTextDialog.draftKey = 'share-target';

    this._onImportInput = async e => {
      const file = e.target.files?.[0];
      if (!file) return;
      e.target.value = '';
      await this._openImportFile(file);
    };
    this._importInput.addEventListener('change', this._onImportInput);

    this._onImportCancel = () => {
      this._resetReplace();
      this._importModal.close();
    };

    this._onImportMerge = async () => {
      if (!this._parsed) return;
      this._resetReplace();
      await this._backupBeforeImport();
      try {
        const goalsBefore = _countGoals(getState().goals);
        const itemsBefore = _countItems(getState().lists);
        await applyMerge(this._parsed, mergeStrategy);
        const goalsAdded = _countGoals(getState().goals) - goalsBefore;
        const itemsAdded = _countItems(getState().lists) - itemsBefore;
        this._showDone(t('sync.import-confirm', { goals: goalsAdded, items: itemsAdded }));
      } catch (err) {
        console.error('Import failed:', err);
        this._showDone(t('sync.import-error'));
      }
    };

    this._onImportReplace = async () => {
      if (!this._parsed) return;
      if (!this._replaceConfirm) {
        this._replaceConfirm = true;
        this._replaceBtn.textContent = t('sync.import-sure');
        this._replaceBtn.setAttribute('aria-label', t('sync.import-sure-aria'));
        return;
      }
      this._resetReplace();
      await this._backupBeforeImport();
      try {
        await applyReplace(this._parsed);
        this._showDone(t('sync.import-replace-confirm'));
      } catch (err) {
        console.error('Import failed:', err);
        this._showDone(t('sync.import-error'));
      }
    };

    this._onImportClose = () => this._importModal.close();

    this._onImportFile = async e => {
      await this._openImportFile(e.detail.file, { closeSettings: true });
    };
    window.addEventListener('telos-import-file', this._onImportFile);

    this.shadowRoot.querySelector('#import-cancel').addEventListener('click', this._onImportCancel);
    this.shadowRoot.querySelector('#import-merge').addEventListener('click', this._onImportMerge);
    this.shadowRoot.querySelector('#import-replace').addEventListener('click', this._onImportReplace);
    this.shadowRoot.querySelector('#import-close').addEventListener('click', this._onImportClose);
    this._onImportModalClose = () => this._resetReplace();
    this._importModal.addEventListener('modal-close', this._onImportModalClose);

    // ── Slice-handoff landing (received a shared list/item/goal, not a full backup) ──
    // A slice merge is purely additive (mergeStrategy only ever adds — see its own
    // comments), so unlike the full-backup paths above it skips the pre-merge backup
    // download: that safety net exists for risky operations, not for accepting one
    // shared item or goal.

    this._onGoalLandingConfirm = async () => {
      if (!this._parsed) return;
      const year = this._goalYearSelect.value;
      const section = this.shadowRoot.querySelector('input[name="handoff-goal-section"]:checked')?.value ?? 'focus';
      const incoming = this._goalResetCheck?.checked
        ? resetProgress(this._parsed.payload.goal)
        : this._parsed.payload.goal;
      const goal = { ...incoming, id: crypto.randomUUID() };
      try {
        const imported = { goals: { [year]: { [section]: [goal] } } };
        await applyMerge({ type: 'simple', payload: imported, blobs: [] }, mergeStrategy);
        this._showDone(t('sync.handoff-goal-confirm', { title: shortTitle(goal.title) }));
      } catch (err) {
        console.error('Import failed:', err);
        this._showDone(t('sync.import-error'));
      }
    };
    this._goalConfirmBtn.addEventListener('click', this._onGoalLandingConfirm);

    this._onHandoffListPick = async e => {
      const handoffItems = this._pendingHandoffItems;
      const shareItems   = this._pendingShareTextItems;
      this._pendingHandoffItems   = null;
      this._pendingShareTextItems = null;

      const items = handoffItems ?? shareItems;
      if (!items?.length) return;
      // A real handoff item already carries the full ListItem shape (status/tags/
      // inGoals/...) — only needs a fresh id. A share-text row is just the raw
      // { title, note, url } parse output, so it needs the rest of the shape built
      // (mirrors list-detail-page's own _addItems for the identical menu-driven flow).
      const buildItem = handoffItems
        ? item => ({ ...item, id: crypto.randomUUID() })
        : ({ title, note, url }) => ({
            id: crypto.randomUUID(), title, status: 'open',
            note, url, dueDate: undefined, tags: [], inGoals: [],
          });

      const { targetListIds, newListName } = e.detail;
      const freshItems = () => items.map(buildItem);
      // Ids are kept per destination so a single-list landing can offer a Go to
      // pointing at the row that actually arrived — an item shared in from
      // another install lands while you are nowhere near the list it went to,
      // which is exactly when "take me there" is worth having.
      const landed = new Map();
      const itemsFor = id => {
        const built = freshItems();
        landed.set(id, built.length === 1 ? built[0].id : null);
        return built;
      };
      const newListId = newListName ? crypto.randomUUID() : null;
      const lists = targetListIds.map(id => ({ id, items: itemsFor(id) }));
      if (newListId) lists.push({ id: newListId, name: newListName, items: itemsFor(newListId) });
      if (!lists.length) return;
      const snapshot = getState().lists;
      try {
        await applyMerge({ type: 'simple', payload: { lists }, blobs: [] }, mergeStrategy);
        const msg = items.length === 1
          ? t('sync.handoff-item-confirm', { title: shortTitle(items[0].title) })
          : t('sync.handoff-items-confirm', { count: items.length });
        const dests = newListId ? [...targetListIds, newListId] : targetListIds;
        moveToast(msg, {
          goTo: dests.length === 1 ? () => {
            const id = landed.get(dests[0]);
            if (id) setRuntimeState('pendingFocus', { kind: 'item', id });
            navigate(`${BASE_PATH}lists/${dests[0]}`);
          } : undefined,
          undo: () => setState('lists', snapshot),
        });
      } catch (err) {
        console.error('Import failed:', err);
        toast(t('sync.import-error'), 'error');
      }
    };
    this._handoffListPicker.addEventListener('list-pick', this._onHandoffListPick);

    // ── Share Target text/URL landing (shared from any other app, not a .telos
    // handoff) — see app/utils/combine-shared-text.js for how title/text/url get
    // folded into one string. Lands in the same list-independent import-text-dialog
    // used nowhere else, then the same list-picker-dialog + merge as item handoff.

    this._onShareText = e => this._shareTextDialog.open(e.detail.text);
    window.addEventListener('telos-share-text', this._onShareText);

    this._onShareTextConfirm = e => {
      this._pendingShareTextItems = e.detail.items;
      this._pendingHandoffItems = null; // the two flows share one picker — an abandoned session of the other must not win
      this._handoffListPicker.lists = getState().lists ?? [];
      this._handoffListPicker.mode = 'copy'; // nothing existing is being moved
      this._handoffListPicker.sourceListId = null;
      this._handoffListPicker.heading = t('sync.handoff-add-to-list');
      this._handoffListPicker.show();
    };
    this._shareTextDialog.addEventListener('import-text-confirm', this._onShareTextConfirm);
  }

  async _openImportFile(file, { closeSettings = false } = {}) {
    this._resetReplace();
    let parsed;
    try {
      const raw = await readImportFile(file);
      parsed = await previewImport(raw);
    } catch (err) {
      console.error('Import failed:', err);
      this._showDone(t('sync.import-error'));
      this._importModal.show();
      return;
    }
    this._parsed = parsed;
    // A slice handoff carries a __telosHandoff marker (never present in a real full
    // backup or event-log export) — mergeStrategy itself ignores it, this component
    // just uses it to route to a lighter, kind-specific landing instead of the
    // generic Merge/Replace sheet.
    const handoffKind = parsed.type === 'simple' && parsed.payload?.__telosHandoff ? parsed.payload.kind : null;

    if (handoffKind === 'item' || handoffKind === 'items') {
      if (closeSettings) this._settingsModal.close();
      const items = handoffKind === 'items' ? parsed.payload.items : [parsed.payload.item];
      this._showItemHandoffPicker(items);
      return;
    }

    if (handoffKind === 'goal') {
      this._msgEl.textContent = t('sync.handoff-goal-message', { title: parsed.payload.goal.title });
      this._showGoalLanding();
    } else {
      // handoffKind === 'list' or a plain full-backup/event-log file.
      this._msgEl.textContent = _buildPreviewMsg(parsed);
      this._showPreview({ allowReplace: !handoffKind });
    }
    if (closeSettings) this._settingsModal.close();
    this._importModal.show();
  }

  _showItemHandoffPicker(items) {
    this._pendingHandoffItems = items;
    this._pendingShareTextItems = null; // the two flows share one picker — an abandoned session of the other must not win
    this._handoffListPicker.lists = getState().lists ?? [];
    this._handoffListPicker.mode = 'copy'; // nothing existing is being moved
    this._handoffListPicker.sourceListId = null;
    this._handoffListPicker.heading = t('sync.handoff-add-to-list');
    this._handoffListPicker.show();
  }

  _showGoalLanding() {
    this._cancelBtn.hidden      = false;
    this._mergeBtn.hidden       = true;
    this._replaceBtn.hidden     = true;
    this._closeBtn.hidden       = true;
    this._goalLanding.hidden    = false;
    this._goalConfirmBtn.hidden = false;
    // Off on every arrival, never remembered between imports — this is the
    // switch that throws data away.
    this._goalResetCheck.checked = false;
    this._goalResetBlock.hidden  = !hasResettableProgress(this._parsed?.payload?.goal);
    this._populateGoalYearSelect();
  }

  _populateGoalYearSelect() {
    const years = Object.keys(getState().goals ?? {});
    const currentYear = String(new Date().getFullYear());
    const allYears = [...new Set([...years, currentYear])].sort();
    this._goalYearSelect.replaceChildren(...allYears.map(y => {
      const opt = document.createElement('option');
      opt.value = y;
      opt.textContent = y;
      return opt;
    }));
    this._goalYearSelect.value = currentYear;
  }

  _resetReplace() {
    this._replaceConfirm = false;
    this._replaceBtn.textContent = t('sync.import-replace');
    this._replaceBtn.removeAttribute('aria-label');
  }

  _showPreview({ allowReplace = true } = {}) {
    this._cancelBtn.hidden      = false;
    this._mergeBtn.hidden       = false;
    this._replaceBtn.hidden     = !allowReplace;
    this._closeBtn.hidden       = true;
    this._goalLanding.hidden    = true;
    this._goalConfirmBtn.hidden = true;
  }

  _showDone(msg) {
    this._msgEl.textContent = msg;
    this._cancelBtn.hidden      = true;
    this._mergeBtn.hidden       = true;
    this._replaceBtn.hidden     = true;
    this._goalLanding.hidden    = true;
    this._goalConfirmBtn.hidden = true;
    this._closeBtn.hidden       = false;
  }

  _subscribeRepairButton() {
    // Loop-detected auto-repair now lives in <sw-manager> (_lib/core/sw-manager/sw-repair.js),
    // wired to backupBeforeRepair via its onBackup property in main.js. This button is the
    // user-triggered path only.
    this._onRepairBtn = () => {
      this._settingsModal.close();
      repairInstallation({ basePath: BASE_PATH, onBackup: backupBeforeRepair, checkServer: true });
    };
    this.shadowRoot.querySelector('#repair-btn').addEventListener('click', this._onRepairBtn);
  }

  _markExported() {
    localStorage.setItem(LAST_EXPORT_KEY, String(Date.now()));
  }

  _shouldShowExportReminder() {
    if (localStorage.getItem(EXPORT_REMINDER_KEY) === 'false') return false;
    const last = parseInt(localStorage.getItem(LAST_EXPORT_KEY) || '0', 10);
    return Date.now() - last > REMINDER_MS;
  }

  _updateGearBadge() {
    const show = this._shouldShowExportReminder();
    if (this._gearBadge)   this._gearBadge.hidden   = !show;
    if (this._exportBadge) this._exportBadge.hidden = !show;
    if (this._gearBtn) {
      if (show) this._gearBtn.setAttribute('aria-description', t('settings.export-reminder'));
      else      this._gearBtn.removeAttribute('aria-description');
    }
  }

  async _backupBeforeImport() {
    try {
      const data = await exportData();
      const ts = new Date().toISOString().replace(/\D/g, '').slice(0, 12);
      downloadExport(data, `telos-backup-before-import-${ts}.telos`);
      toast(t('sync.backup-before-import'), 'info');
      this._markExported();
      this._updateGearBadge();
    } catch (err) {
      // Backup failure is non-fatal — import proceeds without it rather than blocking the user.
      console.error('Backup before import failed:', err);
    }
  }

  // Roll-up deadline/due-date urgency onto the nav pills and the app icon.
  // Years reflects the current year's goals; Lists reflects all list items.
  // watch() covers live edits; the initial load is driven by refreshUrgency()
  // from main.js after boot() (this element mounts, and subscribes, before the
  // store has loaded from IDB — boot doesn't re-notify existing subscribers).
  _subscribeUrgency() {
    this._yearsDot = this.shadowRoot.querySelector('#years-dot');
    this._listsDot = this.shadowRoot.querySelector('#lists-dot');
    this.watch('goals', () => this._updateUrgency());
    this.watch('lists', () => this._updateUrgency());
    // Lists-page menu toggle — mutes the Lists pill (and the app badge's list
    // contribution) alongside the list-card dots; per-item markers unaffected.
    // Read fresh from getState() in _updateUrgency() rather than caching from
    // this callback — this element mounts (and its watches fire) before boot()
    // loads persisted state, so a cached value here could go stale; see
    // refreshUrgency() below, which re-derives everything from getState().
    this.watch('listsRollupVisible', () => this._updateUrgency());
    // goalsDeadlinesVisible/listsDeadlinesVisible also gate this pill, same
    // "hides visuals and notifications together" rule collectUpcoming below
    // applies — see deadline-visibility.js.
    this.watch('goalsDeadlinesVisible', () => this._updateUrgency());
    this.watch('listsDeadlinesVisible', () => this._updateUrgency());
  }

  // Public: recompute after the store is known to be loaded.
  refreshUrgency() {
    this._updateUrgency();
  }

  // Public: recompute after the store is known to be loaded — same reason
  // refreshUrgency() exists (see its own comment and main.js).
  refreshUpcoming() {
    this._updateUpcoming?.();
  }

  // Public: opens the Upcoming dialog directly, same as tapping the bell —
  // used by main.js to land on it when the app is opened (or an existing
  // tab is focused) from a due-date notification tap. See
  // app/sw-extensions.js's notificationclick handler.
  openUpcoming() {
    if (this._upcomingDialog) this._upcomingDialog.hiddenCount = this._hidden?.length ?? 0;
    this._upcomingDialog?.open(this._upcoming);
  }

  // The Upcoming bell — distinct from _subscribeUrgency above: that one only
  // ever looks at the current calendar year's goals (see its own comment);
  // this one spans every year, since pending items can belong to any of
  // them (see app/utils/upcoming.js). Deliberately does NOT respect
  // listsRollupVisible — that toggle is about the per-list visual rollup
  // dot, not about whether items exist to notify/skim. It DOES respect
  // goalsDeadlinesVisible/listsDeadlinesVisible (a different pair of
  // toggles) — see collectUpcoming's own comment for why those gate
  // notifications too.
  _subscribeUpcoming() {
    this._bellBtn = this.shadowRoot.querySelector('#bell-btn');
    this._bellBadge = this.shadowRoot.querySelector('#bell-badge');
    this._upcomingDialog = this.shadowRoot.querySelector('#upcoming-dialog');
    this._hiddenItemsDialog = this.shadowRoot.querySelector('#hidden-items-dialog');
    this._upcoming = { overdue: [], today: [], tomorrow: [] };
    this._hidden = [];

    this._updateUpcoming = () => {
      const state = { goals: getState().goals, lists: getState().lists };
      const goalsDeadlinesVisible = getState().goalsDeadlinesVisible;
      const listsDeadlinesVisible = getState().listsDeadlinesVisible;
      this._upcoming = collectUpcoming({ ...state, goalsDeadlinesVisible, listsDeadlinesVisible });
      // Second-class — computed alongside the real digest but never counted
      // in the badge or shown as its own section (see hidden-items-dialog.js).
      this._hidden = collectHiddenUrgent({ ...state, goalsDeadlinesVisible, listsDeadlinesVisible });
      const count = upcomingBadgeCount(this._upcoming);
      // The bell is the *only* path to the Hidden-items dialog (via a link
      // inside Upcoming, see hidden-items-dialog.js) — it has to stay
      // reachable even when count is 0, or a year/list going fully hidden
      // would strand the user with no way back in at all (same reasoning
      // as buildDigest's own hidden-only notification fallback).
      this._bellBtn.hidden = !(count > 0 || this._hidden.length > 0);
      if (count > 0) {
        this._bellBadge.hidden = false;
        this._bellBadge.textContent = formatCount(count);
        this._bellBtn.setAttribute('aria-description', t('urgency.urgent-count', { n: count }));
      } else if (this._hidden.length > 0) {
        // Nothing actionable right now, so no red badge at all — it's
        // reserved for an overdue/today count, and an empty badge would
        // still render its own red circular background with nothing in it,
        // reading as a broken/stray notification rather than "nothing to
        // act on." The bell still needs an aria-description explaining why
        // it's showing at all, for screen-reader users.
        this._bellBadge.hidden = true;
        this._bellBadge.textContent = '';
        this._bellBtn.setAttribute('aria-description', t('upcoming.hidden-link', { count: this._hidden.length }));
      } else {
        this._bellBadge.hidden = true;
        this._bellBadge.textContent = '';
        this._bellBtn.removeAttribute('aria-description');
      }
    };
    this.watch('goals', this._updateUpcoming);
    this.watch('lists', this._updateUpcoming);
    // goalsDeadlinesVisible/listsDeadlinesVisible gate whole years/lists out
    // of the digest, same rule as their in-app row markers (see
    // deadline-visibility.js) — unlike listsRollupVisible above, which stays
    // visuals-only (no per-list notification concept exists there).
    this.watch('goalsDeadlinesVisible', this._updateUpcoming);
    this.watch('listsDeadlinesVisible', this._updateUpcoming);

    this._onBellBtn = () => {
      this._upcomingDialog.hiddenCount = this._hidden.length;
      this._upcomingDialog.open(this._upcoming);
    };
    this._onBellBtnKey = e => { if (e.detail === 0) this._onBellBtn(); };
    this._bellBtn.addEventListener('pointerup', this._onBellBtn);
    this._bellBtn.addEventListener('click', this._onBellBtnKey);

    // Row tap only carries an id (plus year/listId for routing) — the
    // destination page re-finds the goal/item itself by id once it has its
    // own rendered rows to search (see home-page.js/list-detail-page.js's
    // _applyPending*Focus), so this signal stays minimal. Shared verbatim
    // between <upcoming-dialog> and <hidden-items-dialog> — same event name,
    // same detail shape, same "navigate and flash" destination either way;
    // only which items got shown to reach that tap differs.
    this._onUpcomingRowTap = e => {
      const { kind, id, year, listId } = e.detail;
      if (kind === 'goal') {
        setRuntimeState('pendingFocus', { kind: 'goal', id });
        setRuntimeState('suppressScrollRestore', true);
        navigate(`${BASE_PATH}${year}`);
      } else {
        setRuntimeState('pendingFocus', { kind: 'item', id });
        navigate(`${BASE_PATH}lists/${listId}`);
      }
    };
    this._upcomingDialog.addEventListener('upcoming-row-tap', this._onUpcomingRowTap);
    this._hiddenItemsDialog.addEventListener('upcoming-row-tap', this._onUpcomingRowTap);

    // The only entry point into <hidden-items-dialog> — see its own module
    // doc for why it deliberately has no bell/badge of its own.
    this._onUpcomingHiddenTap = () => this._hiddenItemsDialog.open(this._hidden);
    this._upcomingDialog.addEventListener('upcoming-hidden-tap', this._onUpcomingHiddenTap);
  }

  _updateUrgency() {
    if (!this._yearsDot) return;
    const goals = getState().goals ?? {};
    // Always the actual calendar year — not the viewed year (_currentYear
    // tracks navigation and would make the pill follow year-swipes).
    const currentYear = new Date().getFullYear();
    const year = yearDeadlinesLevel(getState().goalsDeadlinesVisible, currentYear) !== 'off' ? (goals[currentYear] ?? {}) : {};
    // Merges dueDate urgency with the goal's own frequency/pace urgency —
    // dialog-facing (frequencyUrgencyOf), matching the Upcoming dialog/bell
    // badge's own actionable semantics, not the row's separate sticky
    // "week is lost" bookkeeping. This pill answers "is there something to
    // act on today," so it must clear once today's own entry is logged,
    // the same as the bell badge does — a goal the row is still showing
    // red for (as a static consequence, not a prompt) shouldn't keep this
    // pill lit once there's genuinely nothing left to do today. Without
    // this fix at all, a goal that's only overdue from pace (no dueDate)
    // never showed up here.
    const goalBuckets = ['capstone', 'milestones', 'wow', 'focus']
      .flatMap(s => year[s] ?? [])
      .map(g => {
        // isActiveForUrgency, not `percentValue < 100` — a countdown reads
        // 100% from its due date onward and an Avoid goal reads 100% while
        // it is behaving, so the plain score check kept both out of this
        // pill entirely (see tracking.js). `!archived` stays local to this
        // site: the roll-up excludes archived goals, goal-item.js does not.
        const active = isActiveForUrgency(g) && !g.archived;
        return goalUrgencyOf(g, active);
      });

    const rollupVisible = getState().listsRollupVisible ?? true;
    const listsDeadlinesVisible = getState().listsDeadlinesVisible;
    const itemBuckets = !rollupVisible ? [] : (getState().lists ?? [])
      .filter(l => listDeadlinesVisible(listsDeadlinesVisible, l.id))
      .flatMap(l => l.items ?? [])
      .map(i => urgencyOf(i.dueDate, i.status !== 'done' && i.status !== 'closed'));

    this._applyPillUrgency(this._pillYears, this._yearsDot, goalBuckets);
    this._applyPillUrgency(this._pillLists, this._listsDot, itemBuckets);
    this._updateAppBadge(urgentCount(goalBuckets) + urgentCount(itemBuckets));
  }

  _applyPillUrgency(pill, dot, buckets) {
    const bucket = mostUrgent(buckets);
    const urgent = urgentCount(buckets);
    const show = bucket !== 'none' && bucket !== 'far';
    dot.hidden = !show;
    if (!show) {
      pill.removeAttribute('aria-description');
      delete dot.dataset.urgency;
      delete dot.dataset.count;
      dot.textContent = '';
      return;
    }
    dot.dataset.urgency = bucket;
    if (urgent > 0) {
      dot.dataset.count = String(urgent);
      dot.textContent = formatCount(urgent);
      pill.setAttribute('aria-description', t('urgency.urgent-count', { n: urgent }));
    } else {
      delete dot.dataset.count;
      dot.textContent = '';
      pill.setAttribute('aria-description', t(`urgency.${bucket}`));
    }
  }

  // Badging API is Chrome/installed-only (Firefox ignores it) — a pure
  // enhancement, so failures don't break anything. setAppBadge()/clearAppBadge()
  // return a Promise — a bare try/catch here only ever caught a synchronous
  // throw, never an async rejection (permission denial, non-standalone display
  // context, etc.), which would otherwise surface only as an unhandled
  // rejection. Logging it keeps the failure diagnosable without becoming fatal.
  _updateAppBadge(total) {
    if (!('setAppBadge' in navigator)) return;
    try {
      const promise = total > 0 ? navigator.setAppBadge(total) : navigator.clearAppBadge();
      promise?.catch(err => console.error('App badge update failed:', err));
    } catch (err) {
      console.error('App badge update failed:', err);
    }
  }

  _subscribeVersion() {
    fetch(`${BASE_PATH}version.json`).then(r => r.json()).then(data => {
      const el = this.shadowRoot?.querySelector('#version-text');
      if (el && data?.buildHash) {
        el.textContent = `${t('year-header.version')} ${__APP_VERSION__} (${data.buildHash})`;
      }
    }).catch(() => {});
  }

  _subscribeHeight() {
    this._ro = new ResizeObserver(() => {
      document.documentElement.style.setProperty('--bottom-nav-height', `${this.offsetHeight}px`);
    });
    this._ro.observe(this);
    document.documentElement.style.setProperty('--bottom-nav-height', `${this.offsetHeight}px`);
  }

  unsubscribe() {
    this._pillYears?.removeEventListener('pointerup', this._onPillYears);
    this._pillYears?.removeEventListener('click', this._onPillYearsKey);
    this._pillLists?.removeEventListener('pointerup', this._onPillLists);
    this._pillLists?.removeEventListener('click', this._onPillListsKey);
    window.removeEventListener('navigate', this._onNavEvent);
    window.removeEventListener('popstate', this._onNavEvent);
    window.removeEventListener('list-tap', this._onListTapCapture, { capture: true });
    window.removeEventListener('year-navigate', this._onYearNavigateCapture, { capture: true });
    window.removeEventListener('telos-import-file', this._onImportFile);
    window.removeEventListener('telos-share-text', this._onShareText);
    this._shareTextDialog?.removeEventListener('import-text-confirm', this._onShareTextConfirm);
    this._bellBtn?.removeEventListener('pointerup', this._onBellBtn);
    this._bellBtn?.removeEventListener('click', this._onBellBtnKey);
    this._upcomingDialog?.removeEventListener('upcoming-row-tap', this._onUpcomingRowTap);
    this.shadowRoot?.querySelector('#gear-btn')?.removeEventListener('pointerup', this._onGear);
    this.shadowRoot?.querySelector('#gear-btn')?.removeEventListener('click', this._onGearKey);
    this.shadowRoot?.querySelector('#theme-group')?.removeEventListener('click', this._onThemeGroup);
    this._unsubTheme?.();
    this.shadowRoot?.querySelector('#lang-group')?.removeEventListener('click', this._onLangGroup);
    this.shadowRoot?.querySelector('#export-all-btn')?.removeEventListener('click', this._onExportAll);
    this.shadowRoot?.querySelector('#import-btn')?.removeEventListener('click', this._onImportBtn);
    this._importInput?.removeEventListener('change', this._onImportInput);
    this.shadowRoot?.querySelector('#import-cancel')?.removeEventListener('click', this._onImportCancel);
    this.shadowRoot?.querySelector('#import-merge')?.removeEventListener('click', this._onImportMerge);
    this.shadowRoot?.querySelector('#import-replace')?.removeEventListener('click', this._onImportReplace);
    this.shadowRoot?.querySelector('#import-close')?.removeEventListener('click', this._onImportClose);
    this._importModal?.removeEventListener('modal-close', this._onImportModalClose);
    this._goalConfirmBtn?.removeEventListener('click', this._onGoalLandingConfirm);
    this._handoffListPicker?.removeEventListener('list-pick', this._onHandoffListPick);
    this.shadowRoot?.querySelector('#repair-btn')?.removeEventListener('click', this._onRepairBtn);
    this.shadowRoot?.querySelector('#reminder-group')?.removeEventListener('click', this._onReminderGroup);
    this.shadowRoot?.querySelector('#notifications-group')?.removeEventListener('click', this._onNotificationsGroup);
    this._notifyHourSelect?.removeEventListener('change', this._onNotifyHourChange);
    this._ro?.disconnect();
    document.documentElement.style.removeProperty('--bottom-nav-height');
  }

  _saveScroll(path) {
    this._scrollPositions[path] = window.scrollY;
  }

  _restoreScroll(path) {
    requestAnimationFrame(() => window.scrollTo(0, this._scrollPositions[path] ?? 0));
  }

  _updateActive() {
    const onLists = window.location.pathname.startsWith(`${BASE_PATH}lists`);
    this._pillYears?.classList.toggle('active', !onLists);
    this._pillLists?.classList.toggle('active', onLists);
    this._pillYears?.setAttribute('aria-current', onLists ? 'false' : 'page');
    this._pillLists?.setAttribute('aria-current', onLists ? 'page' : 'false');
  }

  _updateSettingsPills() {
    const theme = getTheme();
    this.shadowRoot.querySelectorAll('[data-theme]').forEach(btn => {
      const active = btn.dataset.theme === theme;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    const locale = getLocale();
    this.shadowRoot.querySelectorAll('[data-locale]').forEach(btn => {
      const active = btn.dataset.locale === locale;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    const reminderEnabled = localStorage.getItem(EXPORT_REMINDER_KEY) !== 'false';
    this.shadowRoot.querySelectorAll('[data-reminder]').forEach(btn => {
      const active = (btn.dataset.reminder === 'on') === reminderEnabled;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    // The notification digest is gated to browsers that support the
    // Periodic Background Sync API (Chrome and other Chromium-based
    // browsers) — a deliberate product choice, not a technical requirement
    // of the foreground half alone. Hidden entirely rather than shown-but-
    // nonfunctional on unsupported browsers (Firefox, Safari). Scoped to an
    // `if` rather than an early-return so a settings block added below this
    // one still updates regardless of support.
    const notificationsSupported = isPeriodicSyncSupported();
    this.shadowRoot.querySelector('#notifications-section').hidden = !notificationsSupported;
    if (notificationsSupported) {
      // "On" only ever reflects actually-effective state — enabled *and*
      // permission granted — not just the stored preference, so a
      // browser-level permission revoke (outside the app) shows up here too
      // next time Settings opens, rather than claiming "On" with nothing
      // actually able to fire.
      const notifsOn = notificationPrefs.enabled() && 'Notification' in window && Notification.permission === 'granted';
      this.shadowRoot.querySelectorAll('[data-notifications]').forEach(btn => {
        const active = (btn.dataset.notifications === 'on') === notifsOn;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-pressed', String(active));
      });
      // Meaningless while notifications are off — hidden rather than just disabled.
      this.shadowRoot.querySelector('#notify-hour-row').hidden = !notifsOn;
      const hour = notifyAfterHour();
      this._notifyHourSelect.value = hour === null ? '' : String(hour);
    }
  }
}

customElements.define('bottom-nav', BottomNav);
