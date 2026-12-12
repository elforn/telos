// @vitest-environment happy-dom
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import '../../app/strings.js';
import '../../app/components/goal-dialog/goal-dialog.js';
import { todayISO } from '../../app/utils/today-iso.js';

HTMLElement.prototype.setPointerCapture    = () => {};
HTMLElement.prototype.releasePointerCapture = () => {};

// The field-toggle handler flashes/scrolls the revealed field inside a
// requestAnimationFrame callback (see _onDueDateToggle) so the scroll
// always targets layout already settled by _syncDescHeight — tests that
// assert on flash-reveal or a scrollIntoView spy need to wait a frame.
function nextFrame() {
  return new Promise(resolve => requestAnimationFrame(resolve));
}

function stubModal(el) {
  const modal = el.shadowRoot.querySelector('#modal');
  modal.show  = vi.fn();
  modal.close = vi.fn(() => {
    modal.dispatchEvent(new CustomEvent('modal-close', { bubbles: true, composed: true }));
  });
  return modal;
}

function stubActionSheet(el) {
  const sheet = el.shadowRoot.querySelector('#action-sheet');
  sheet.show  = vi.fn();
  sheet.close = vi.fn();
  return sheet;
}

function stubListPicker(el) {
  const picker = el.shadowRoot.querySelector('#list-picker');
  const modal  = picker.shadowRoot?.querySelector('#modal');
  if (modal) { modal.show = vi.fn(); modal.close = vi.fn(); }
  picker.show = vi.fn();
  return picker;
}

function mount() {
  const el = document.createElement('goal-dialog');
  document.body.appendChild(el);
  stubModal(el);
  stubActionSheet(el);
  stubListPicker(el);
  return el;
}

afterEach(() => { document.body.innerHTML = ''; localStorage.clear(); vi.restoreAllMocks(); });

describe('goal-dialog — open', () => {
  it('calls show() when open() is invoked', () => {
    const el = mount();
    const modal = el.shadowRoot.querySelector('#modal');
    el.open();
    expect(modal.show).toHaveBeenCalledOnce();
  });

  it('populates input with existing goal title', () => {
    const el = mount();
    el.open({ title: 'Grand Capstone' });
    expect(el.shadowRoot.querySelector('#input').value).toBe('Grand Capstone');
  });

  it('clears input when opened with no goal', () => {
    const el = mount();
    el.open({ title: 'Old title' });
    el.open(null);
    expect(el.shadowRoot.querySelector('#input').value).toBe('');
  });

  it('deadline field is hidden by default on a new goal', () => {
    const el = mount();
    el.open(null);
    expect(el.shadowRoot.querySelector('.duedate-field').hidden).toBe(true);
  });

  it('deadline field is shown automatically when goal has a dueDate', () => {
    const el = mount();
    el.open({ title: 'Grand Capstone', dueDate: '2026-12-31' });
    expect(el.shadowRoot.querySelector('.duedate-field').hidden).toBe(false);
    expect(el.shadowRoot.querySelector('#duedate-input').value).toBe('2026-12-31');
  });

  it('clicking duedate-toggle (the card chip) reveals the deadline field', () => {
    const el = mount();
    el.open(null);
    el.shadowRoot.querySelector('#duedate-chip').click();
    expect(el.shadowRoot.querySelector('.duedate-field').hidden).toBe(false);
  });

  it('flashes the deadline field when revealed via the toggle', async () => {
    const el = mount();
    el.open(null);
    el.shadowRoot.querySelector('#duedate-chip').click();
    await nextFrame();
    expect(el.shadowRoot.querySelector('.duedate-field').classList.contains('flash-reveal')).toBe(true);
  });

  it('does not flash the deadline field when it is already open on load', () => {
    const el = mount();
    el.open({ title: 'Grand Capstone', dueDate: '2026-12-31' });
    expect(el.shadowRoot.querySelector('.duedate-field').classList.contains('flash-reveal')).toBe(false);
  });

  it('does not flash the deadline field when the toggle hides it', () => {
    const el = mount();
    el.open({ title: 'Grand Capstone', dueDate: '2026-12-31' });
    el.shadowRoot.querySelector('#duedate-chip').click();
    expect(el.shadowRoot.querySelector('.duedate-field').classList.contains('flash-reveal')).toBe(false);
  });

  it('duedate-toggle sets aria-pressed to true when shown', () => {
    const el = mount();
    el.open({ title: 'Grand Capstone', dueDate: '2026-12-31' });
    const btn = el.shadowRoot.querySelector('#duedate-chip');
    expect(btn.getAttribute('aria-pressed')).toBe('true');
  });

  it('duedate-toggle sets aria-pressed to false when hidden', () => {
    const el = mount();
    el.open(null);
    expect(el.shadowRoot.querySelector('#duedate-chip').getAttribute('aria-pressed')).toBe('false');
  });

  it('pre-selects no colour when goal has no colour', () => {
    const el = mount();
    el.open({ title: 'Grand Capstone' });
    expect(el.shadowRoot.querySelector('.swatch[data-color=""]').getAttribute('aria-pressed')).toBe('true');
  });

  it('pre-selects the goal colour swatch', () => {
    const el = mount();
    el.open({ title: 'Grand Capstone', color: '#4A94D4' });
    expect(el.shadowRoot.querySelector('.swatch[data-color="#4A94D4"]').getAttribute('aria-pressed')).toBe('true');
  });
});

describe('goal-dialog — colour picker', () => {
  it('color swatches are always visible without any interaction', () => {
    const el = mount();
    el.open(null);
    expect(el.shadowRoot.querySelector('.color-swatches').hidden).toBe(false);
  });

  it('color swatches render above the title input', () => {
    const el = mount();
    el.open(null);
    const view = el.shadowRoot.querySelector('#view-main');
    const swatches = view.querySelector('.color-swatches');
    const input = view.querySelector('#input');
    expect(swatches.compareDocumentPosition(input) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('selected swatch gets aria-pressed true, others false', () => {
    const el = mount();
    el.open(null);
    el.shadowRoot.querySelector('.swatch[data-color="#4A94D4"]').click();
    el.shadowRoot.querySelector('.swatch[data-color="#E5534B"]').click();
    const pressed = [...el.shadowRoot.querySelectorAll('.swatch[aria-pressed="true"]')];
    expect(pressed).toHaveLength(1);
    expect(pressed[0].dataset.color).toBe('#E5534B');
  });

  it('dispatches goal-color-changed when a swatch is clicked on an existing goal', () => {
    const el = mount();
    el.open({ id: 'g1', title: 'Grand Capstone' });
    const events = [];
    el.addEventListener('goal-color-changed', e => events.push(e));
    el.shadowRoot.querySelector('.swatch[data-color="#4A94D4"]').click();
    expect(events).toHaveLength(1);
    expect(events[0].detail.color).toBe('#4A94D4');
  });

  it('does not dispatch goal-color-changed while the goal is new', () => {
    const el = mount();
    el.open(null);
    const events = [];
    el.addEventListener('goal-color-changed', e => events.push(e));
    el.shadowRoot.querySelector('.swatch[data-color="#4A94D4"]').click();
    expect(events).toHaveLength(0);
  });

  it('includes color in goal-created when a swatch is selected', () => {
    const el = mount();
    el.open(null);
    const events = [];
    el.addEventListener('goal-created', e => events.push(e));
    el.shadowRoot.querySelector('#input').value = 'New goal';
    el.shadowRoot.querySelector('.swatch[data-color="#4A94D4"]').click();
    el.shadowRoot.querySelector('#modal').close();
    expect(events[0].detail.color).toBe('#4A94D4');
  });

  it('color is undefined in goal-created when no swatch is selected', () => {
    const el = mount();
    el.open(null);
    const events = [];
    el.addEventListener('goal-created', e => events.push(e));
    el.shadowRoot.querySelector('#input').value = 'New goal';
    el.shadowRoot.querySelector('#modal').close();
    expect(events[0].detail.color).toBeUndefined();
  });
});

describe('goal-dialog — field toggle footer placement', () => {
  it('duedate-chip lives inside .actions-end, next to Close', () => {
    const el = mount();
    el.open(null);
    const actionsEnd = el.shadowRoot.querySelector('.actions-end');
    expect(actionsEnd.contains(el.shadowRoot.querySelector('#duedate-chip'))).toBe(true);
  });

  it('duedate-chip has a visible title tooltip, not just aria-label', () => {
    const el = mount();
    el.open(null);
    const dueDateBtn = el.shadowRoot.querySelector('#duedate-chip');
    expect(dueDateBtn.getAttribute('title')).toBeTruthy();
    expect(dueDateBtn.getAttribute('title')).toBe(dueDateBtn.getAttribute('aria-label'));
  });

  it('duedate-chip is not adjacent to Delete', () => {
    const el = mount();
    el.open({ id: 'g1', title: 'Grand Capstone' });
    const footer = el.shadowRoot.querySelector('.footer-main');
    const deleteBtn = footer.querySelector('#delete');
    const dueDateBtn = footer.querySelector('#duedate-chip');
    expect(deleteBtn.compareDocumentPosition(dueDateBtn) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('fixday-chip lives inside .actions-end, between Deadline and Close', () => {
    const el = mount();
    el.open({ id: 'g1', title: 'X', tracking: { type: 'weekly', target: 3, entries: [] } });
    const actionsEnd = el.shadowRoot.querySelector('.actions-end');
    const dueDateBtn = actionsEnd.querySelector('#duedate-chip');
    const fixDayBtn   = actionsEnd.querySelector('#fixday-chip');
    const closeBtn    = actionsEnd.querySelector('#close');
    expect(actionsEnd.contains(fixDayBtn)).toBe(true);
    expect(dueDateBtn.compareDocumentPosition(fixDayBtn) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(fixDayBtn.compareDocumentPosition(closeBtn) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('fixday-chip has a visible title tooltip, not just aria-label', () => {
    const el = mount();
    el.open({ id: 'g1', title: 'X', tracking: { type: 'weekly', target: 3, entries: [] } });
    const fixDayBtn = el.shadowRoot.querySelector('#fixday-chip');
    expect(fixDayBtn.getAttribute('title')).toBeTruthy();
    expect(fixDayBtn.getAttribute('title')).toBe(fixDayBtn.getAttribute('aria-label'));
  });

  it('scrolls the revealed deadline field into view by moving the modal body, not the field itself', async () => {
    const el = mount();
    el.open(null);
    const body = el.shadowRoot.querySelector('#modal').shadowRoot.querySelector('.body');
    const scrollSpy = vi.fn();
    body.scrollTo = scrollSpy;
    el.shadowRoot.querySelector('#duedate-chip').click();
    await nextFrame();
    expect(scrollSpy).toHaveBeenCalled();
  });

  it('never calls el.scrollIntoView() directly — it walks every scrollable ancestor including the dialog\'s own overflow:hidden box, silently accumulating scroll offset there', async () => {
    const el = mount();
    el.open(null);
    const dueDateField = el.shadowRoot.querySelector('.duedate-field');
    const scrollIntoViewSpy = vi.fn();
    dueDateField.scrollIntoView = scrollIntoViewSpy;
    el.shadowRoot.querySelector('#duedate-chip').click();
    await nextFrame();
    expect(scrollIntoViewSpy).not.toHaveBeenCalled();
  });

  it('does not focus the revealed deadline input — a native date control would swap away the on-screen keyboard', async () => {
    const el = mount();
    el.open(null);
    el.shadowRoot.querySelector('#duedate-chip').click();
    await nextFrame();
    expect(el.shadowRoot.activeElement).not.toBe(el.shadowRoot.querySelector('#duedate-input'));
  });

  it('leaves the notes field focused (keyboard open) when the deadline field is revealed', async () => {
    const el = mount();
    el.open(null);
    const descInput = el.shadowRoot.querySelector('#desc-input');
    descInput.focus();
    el.shadowRoot.querySelector('#duedate-chip').click();
    await nextFrame();
    expect(el.shadowRoot.activeElement).toBe(descInput);
  });

  it('flashes the notes field when the deadline field is hidden again', async () => {
    const el = mount();
    el.open(null);
    el.shadowRoot.querySelector('#duedate-chip').click(); // open
    await nextFrame();
    el.shadowRoot.querySelector('#duedate-chip').click(); // close
    await nextFrame();
    expect(el.shadowRoot.querySelector('.textarea-wrap').classList.contains('flash-reveal')).toBe(true);
  });

  it('does not flash the notes field while the deadline field is being revealed', async () => {
    const el = mount();
    el.open(null);
    el.shadowRoot.querySelector('#duedate-chip').click(); // open
    await nextFrame();
    expect(el.shadowRoot.querySelector('.textarea-wrap').classList.contains('flash-reveal')).toBe(false);
  });
});

describe('goal-dialog — new goal creation', () => {
  it('dispatches goal-created on modal-close when title is non-empty', () => {
    const el = mount();
    el.open(null);
    const events = [];
    el.addEventListener('goal-created', e => events.push(e));
    const input = el.shadowRoot.querySelector('#input');
    input.value = 'Grand Capstone';
    el.shadowRoot.querySelector('#modal').close();
    expect(events).toHaveLength(1);
    expect(events[0].detail.title).toBe('Grand Capstone');
  });

  it('trims whitespace from title in goal-created', () => {
    const el = mount();
    el.open(null);
    const events = [];
    el.addEventListener('goal-created', e => events.push(e));
    el.shadowRoot.querySelector('#input').value = '  My goal  ';
    el.shadowRoot.querySelector('#modal').close();
    expect(events[0].detail.title).toBe('My goal');
  });

  it('does not dispatch goal-created when title is empty', () => {
    const el = mount();
    el.open(null);
    const events = [];
    el.addEventListener('goal-created', e => events.push(e));
    el.shadowRoot.querySelector('#input').value = '';
    el.shadowRoot.querySelector('#modal').close();
    expect(events).toHaveLength(0);
  });

  it('does not dispatch goal-created when title is whitespace only', () => {
    const el = mount();
    el.open(null);
    const events = [];
    el.addEventListener('goal-created', e => events.push(e));
    el.shadowRoot.querySelector('#input').value = '   ';
    el.shadowRoot.querySelector('#modal').close();
    expect(events).toHaveLength(0);
  });

  it('dispatches goal-created on Enter key when title is non-empty', () => {
    const el = mount();
    el.open(null);
    const events = [];
    el.addEventListener('goal-created', e => events.push(e));
    const input = el.shadowRoot.querySelector('#input');
    input.focus(); // a real Enter keydown only targets a focused input, so blur() actually fires
    input.value = 'Keyboard save';
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(events[0].detail.title).toBe('Keyboard save');
  });

  it('quick-add: Enter on a new goal resets the form and keeps the dialog open', () => {
    const el = mount();
    const modal = el.shadowRoot.querySelector('#modal');
    el.open(null);
    const input = el.shadowRoot.querySelector('#input');
    input.focus();
    input.value = 'First goal';
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(modal.close).not.toHaveBeenCalled();
    expect(input.value).toBe('');
    expect(el._isNew).toBe(true);
  });

  it('quick-add: resets notes, due date and tags — not just the title', () => {
    const el = mount();
    el.open(null);
    const sr = el.shadowRoot;
    sr.querySelector('#input').value = 'First goal';
    sr.querySelector('#desc-input').value = 'Some notes';
    sr.querySelector('#duedate-input').value = '2026-12-31';
    const tagInput = sr.querySelector('#tag-input').shadowRoot.querySelector('.tag-text-input');
    tagInput.value = 'health';
    tagInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));

    const input = sr.querySelector('#input');
    input.focus();
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));

    expect(sr.querySelector('#desc-input').value).toBe('');
    expect(sr.querySelector('#duedate-input').value).toBe('');
    expect(sr.querySelector('#tag-input').tags).toEqual([]);
    expect(sr.querySelector('#delete').hidden).toBe(true);
  });

  it('quick-add: a second Enter creates a second goal without closing', () => {
    const el = mount();
    el.open(null);
    const created = [];
    el.addEventListener('goal-created', e => created.push(e));
    const input = el.shadowRoot.querySelector('#input');
    input.focus();
    input.value = 'First goal';
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    input.focus();
    input.value = 'Second goal';
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(created).toHaveLength(2);
    expect(created[0].detail.title).toBe('First goal');
    expect(created[1].detail.title).toBe('Second goal');
  });

  it('commits (goal-created) when the title blurs on a new goal', () => {
    const el = mount();
    el.open(null);
    const created = [];
    el.addEventListener('goal-created', e => created.push(e));
    const input = el.shadowRoot.querySelector('#input');
    input.value = 'Blur save';
    input.dispatchEvent(new Event('blur'));
    expect(created).toHaveLength(1);
    expect(created[0].detail.title).toBe('Blur save');
  });

  it('does not create a second time on close after a blur-commit (fires goal-closed)', () => {
    const el = mount();
    el.open(null);
    const created = [], closed = [];
    el.addEventListener('goal-created', () => created.push(1));
    el.addEventListener('goal-closed', () => closed.push(1));
    const input = el.shadowRoot.querySelector('#input');
    input.value = 'Once';
    input.dispatchEvent(new Event('blur'));   // commit
    el.shadowRoot.querySelector('#modal').dispatchEvent(new CustomEvent('modal-close'));
    expect(created).toHaveLength(1);
    expect(closed).toHaveLength(1);
  });

  it('does not double-create when close fires before the input blur', () => {
    const el = mount();
    el.open(null);
    const created = [];
    el.addEventListener('goal-created', () => created.push(1));
    const input = el.shadowRoot.querySelector('#input');
    input.value = 'Once';
    // Real browser order for a focused input: dialog close first, then blur.
    el.shadowRoot.querySelector('#modal').dispatchEvent(new CustomEvent('modal-close'));
    input.dispatchEvent(new Event('blur'));
    expect(created).toHaveLength(1);
  });

  it('Enter key does nothing when title is empty', () => {
    const el = mount();
    const modal = el.shadowRoot.querySelector('#modal');
    el.open(null);
    el.shadowRoot.querySelector('#input').dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })
    );
    expect(modal.close).not.toHaveBeenCalled();
  });

  it('includes dueDate in goal-created when deadline is filled', () => {
    const el = mount();
    el.open(null);
    const events = [];
    el.addEventListener('goal-created', e => events.push(e));
    el.shadowRoot.querySelector('#input').value = 'Grand Capstone';
    el.shadowRoot.querySelector('#duedate-input').value = '2026-12-31';
    el.shadowRoot.querySelector('#modal').close();
    expect(events[0].detail.dueDate).toBe('2026-12-31');
  });

  it('dueDate is undefined in goal-created when deadline is empty', () => {
    const el = mount();
    el.open(null);
    const events = [];
    el.addEventListener('goal-created', e => events.push(e));
    el.shadowRoot.querySelector('#input').value = 'Grand Capstone';
    el.shadowRoot.querySelector('#modal').close();
    expect(events[0].detail.dueDate).toBeUndefined();
  });
});

describe('goal-dialog — edit existing (blur-save)', () => {
  it('dispatches goal-title-changed when title field blurs with a new value', () => {
    const el = mount();
    el.open({ id: '1', title: 'Original' });
    const events = [];
    el.addEventListener('goal-title-changed', e => events.push(e));
    const input = el.shadowRoot.querySelector('#input');
    input.value = 'Updated';
    input.dispatchEvent(new Event('blur'));
    expect(events).toHaveLength(1);
    expect(events[0].detail.title).toBe('Updated');
  });

  it('does not dispatch goal-title-changed when title is unchanged on blur', () => {
    const el = mount();
    el.open({ id: '1', title: 'Same' });
    const events = [];
    el.addEventListener('goal-title-changed', e => events.push(e));
    el.shadowRoot.querySelector('#input').dispatchEvent(new Event('blur'));
    expect(events).toHaveLength(0);
  });

  it('reverts title field to last valid value when cleared on blur', () => {
    const el = mount();
    el.open({ id: '1', title: 'Keep me' });
    const input = el.shadowRoot.querySelector('#input');
    input.value = '';
    input.dispatchEvent(new Event('blur'));
    expect(input.value).toBe('Keep me');
  });

  it('dispatches goal-notes-changed when notes field blurs with a new value', () => {
    const el = mount();
    el.open({ id: '1', title: 'Goal', notes: 'Old notes' });
    const events = [];
    el.addEventListener('goal-notes-changed', e => events.push(e));
    const desc = el.shadowRoot.querySelector('#desc-input');
    desc.value = 'New notes';
    desc.dispatchEvent(new Event('blur'));
    expect(events).toHaveLength(1);
    expect(events[0].detail.notes).toBe('New notes');
  });

  it('dispatches goal-duedate-changed when deadline changes', () => {
    const el = mount();
    el.open({ id: '1', title: 'Goal' });
    const events = [];
    el.addEventListener('goal-duedate-changed', e => events.push(e));
    const inp = el.shadowRoot.querySelector('#duedate-input');
    inp.value = '2026-10-01';
    inp.dispatchEvent(new Event('change'));
    expect(events).toHaveLength(1);
    expect(events[0].detail.dueDate).toBe('2026-10-01');
  });

  it('clicking duedate-clear empties the field and dispatches goal-duedate-changed with undefined', () => {
    const el = mount();
    el.open({ id: '1', title: 'Goal', dueDate: '2026-10-01' });
    const events = [];
    el.addEventListener('goal-duedate-changed', e => events.push(e));
    el.shadowRoot.querySelector('#duedate-clear').click();
    expect(el.shadowRoot.querySelector('#duedate-input').value).toBe('');
    expect(events).toHaveLength(1);
    expect(events[0].detail.dueDate).toBeUndefined();
  });

  it('dispatches goal-notes-changed with undefined when notes are cleared', () => {
    const el = mount();
    el.open({ id: '1', title: 'Goal', notes: 'Old notes' });
    const events = [];
    el.addEventListener('goal-notes-changed', e => events.push(e));
    const desc = el.shadowRoot.querySelector('#desc-input');
    desc.value = '';
    desc.dispatchEvent(new Event('blur'));
    expect(events[0].detail.notes).toBeUndefined();
  });

  it('dispatches goal-closed on modal close for existing goal', () => {
    const el = mount();
    el.open({ id: '1', title: 'My goal' });
    const events = [];
    el.addEventListener('goal-closed', e => events.push(e));
    el.shadowRoot.querySelector('#modal').close();
    expect(events).toHaveLength(1);
  });

  it('Close button closes the modal', () => {
    const el = mount();
    const modal = el.shadowRoot.querySelector('#modal');
    el.open({ id: '1', title: 'My goal' });
    el.shadowRoot.querySelector('#close').click();
    expect(modal.close).toHaveBeenCalledOnce();
  });

  it('Enter key blurs and closes for existing goal', () => {
    const el = mount();
    const modal = el.shadowRoot.querySelector('#modal');
    el.open({ id: '1', title: 'My goal' });
    el.shadowRoot.querySelector('#input').dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })
    );
    expect(modal.close).toHaveBeenCalledOnce();
  });

  it('Enter key blurs the input for a new goal (quick-add, does not close)', () => {
    const el = mount();
    const modal = el.shadowRoot.querySelector('#modal');
    const input = el.shadowRoot.querySelector('#input');
    el.open(null);
    input.focus();
    input.value = 'Fresh goal';
    const blurSpy = vi.spyOn(input, 'blur');
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(blurSpy).toHaveBeenCalled();
    expect(modal.close).not.toHaveBeenCalled();
  });
});

describe('goal-dialog — delete', () => {
  it('delete button is hidden when opened with no goal', () => {
    const el = mount();
    el.open(null);
    expect(el.shadowRoot.querySelector('#delete').hidden).toBe(true);
  });

  it('delete button is visible when opened with an existing goal', () => {
    const el = mount();
    el.open({ id: '1', title: 'My goal' });
    expect(el.shadowRoot.querySelector('#delete').hidden).toBe(false);
  });

  it('dispatches goal-delete on first click', () => {
    const el = mount();
    el.open({ id: '1', title: 'My goal' });
    const events = [];
    el.addEventListener('goal-delete', e => events.push(e));
    el.shadowRoot.querySelector('#delete').click();
    expect(events).toHaveLength(1);
  });

  it('closes the dialog on first click', () => {
    const el = mount();
    const modal = el.shadowRoot.querySelector('#modal');
    el.open({ id: '1', title: 'My goal' });
    el.shadowRoot.querySelector('#delete').click();
    expect(modal.close).toHaveBeenCalledOnce();
  });
});

// ── hide-time snapshot ──────────────────────────────────────────────────────────

const SNAPSHOT_KEY = 'telos:snapshot.new-goal';
function snapshotKey(id) { return `${SNAPSHOT_KEY}:${id}`; }

function markOpen(el) {
  const d = el.shadowRoot.querySelector('#modal').shadowRoot.querySelector('dialog');
  if (d) d.open = true;
}
function hidePage() {
  window.dispatchEvent(new Event('pagehide'));
}

const EXISTING_GOAL = { id: 'g1', title: 'Real goal', tracking: { type: 'percentage', value: 0 } };

describe('goal-dialog — hide-time snapshot', () => {
  // ── new goal ──
  it('snapshots a titleless new goal that has notes on hide, keyed by year+section', () => {
    const el = mount();
    el.currentYear = 2026;
    el.open(null);
    markOpen(el);
    el.shadowRoot.querySelector('#desc-input').value = 'Some idea';
    hidePage();
    const snap = JSON.parse(localStorage.getItem(snapshotKey('new:2026:capstone')));
    expect(snap.notes).toBe('Some idea');
  });

  it('restores title and notes on the next new open in the same year+section', () => {
    localStorage.setItem(snapshotKey('new:2026:capstone'), JSON.stringify({ title: 'T', notes: 'N', tags: ['health'] }));
    const el = mount();
    el.currentYear = 2026;
    el.open(null);
    expect(el.shadowRoot.querySelector('#input').value).toBe('T');
    expect(el.shadowRoot.querySelector('#desc-input').value).toBe('N');
  });

  it('does not restore a new-goal draft when opening a different year', () => {
    localStorage.setItem(snapshotKey('new:2026:capstone'), JSON.stringify({ title: 'For 2026' }));
    const el = mount();
    el.currentYear = 2027;
    el.open(null);
    expect(el.shadowRoot.querySelector('#input').value).toBe('');
  });

  it('does not restore a new-goal draft when opening a different section', () => {
    localStorage.setItem(snapshotKey('new:2026:capstone'), JSON.stringify({ title: 'For capstone' }));
    const el = mount();
    el.currentYear = 2026;
    el.open(null, { year: '2026', section: 'wow' });
    expect(el.shadowRoot.querySelector('#input').value).toBe('');
  });

  it('does not restore a new-goal draft when opening an existing goal', () => {
    localStorage.setItem(snapshotKey('new:2026:capstone'), JSON.stringify({ title: 'Snap' }));
    const el = mount();
    el.currentYear = 2026;
    el.open(EXISTING_GOAL);
    expect(el.shadowRoot.querySelector('#input').value).toBe('Real goal');
  });

  it('does not write a snapshot for an empty new goal on hide', () => {
    const el = mount();
    el.currentYear = 2026;
    el.open(null);
    markOpen(el);
    hidePage();
    expect(localStorage.getItem(snapshotKey('new:2026:capstone'))).toBeNull();
  });

  it('clears the snapshot when the new goal is committed', () => {
    const el = mount();
    el.currentYear = 2026;
    el.open(null);
    markOpen(el);
    el.shadowRoot.querySelector('#input').value = 'Run a marathon';
    hidePage();
    expect(localStorage.getItem(snapshotKey('new:2026:capstone'))).not.toBeNull();
    el.shadowRoot.querySelector('#modal').close(); // title present → commits → clears
    expect(localStorage.getItem(snapshotKey('new:2026:capstone'))).toBeNull();
  });

  it('preserves a titleless new goal on close instead of discarding it', () => {
    const el = mount();
    el.currentYear = 2026;
    el.open(null);
    markOpen(el);
    el.shadowRoot.querySelector('#desc-input').value = 'Idea without a title';
    el.shadowRoot.querySelector('#modal').close(); // no title → capture
    const snap = JSON.parse(localStorage.getItem(snapshotKey('new:2026:capstone')));
    expect(snap.notes).toBe('Idea without a title');
  });

  // ── existing goal ──
  it('snapshots an existing goal with an unsaved title edit on hide, keyed by id', () => {
    const el = mount();
    el.open(EXISTING_GOAL);
    markOpen(el);
    el.shadowRoot.querySelector('#input').value = 'Real goal (edited)';
    hidePage();
    const snap = JSON.parse(localStorage.getItem(snapshotKey('g1')));
    expect(snap.title).toBe('Real goal (edited)');
  });

  it('does not snapshot an existing goal with no unsaved edit on hide', () => {
    const el = mount();
    el.open(EXISTING_GOAL);
    markOpen(el);
    hidePage();
    expect(localStorage.getItem(snapshotKey('g1'))).toBeNull();
  });

  it('shows the stored record, not a pending draft, when reopening an existing goal', () => {
    // A draft must never silently overwrite an already-committed value — it's
    // only reachable via the draft-toggle button (see the toggle tests below).
    localStorage.setItem(snapshotKey('g1'), JSON.stringify({ title: 'Pending', notes: '', tags: [] }));
    const el = mount();
    el.open(EXISTING_GOAL);
    expect(el.shadowRoot.querySelector('#input').value).toBe(EXISTING_GOAL.title);
  });

  it('does not restore an existing-goal snapshot when opening a different goal', () => {
    localStorage.setItem(snapshotKey('g1'), JSON.stringify({ title: 'Pending', notes: '', tags: [] }));
    const el = mount();
    el.open({ id: 'g2', title: 'Another goal', tracking: { type: 'percentage', value: 0 } });
    expect(el.shadowRoot.querySelector('#input').value).toBe('Another goal');
  });

  it('clears the snapshot when an edited existing goal is closed', () => {
    const el = mount();
    el.open(EXISTING_GOAL);
    markOpen(el);
    el.shadowRoot.querySelector('#input').value = 'Edited';
    hidePage();
    expect(localStorage.getItem(snapshotKey('g1'))).not.toBeNull();
    el.shadowRoot.querySelector('#modal').close(); // existing close → clear
    expect(localStorage.getItem(snapshotKey('g1'))).toBeNull();
  });

  it('a draft for one year is not overwritten by a draft captured for a different year', () => {
    const el1 = mount();
    el1.currentYear = 2026;
    el1.open(null);
    markOpen(el1);
    el1.shadowRoot.querySelector('#desc-input').value = 'for 2026';
    hidePage();

    const el2 = mount();
    el2.currentYear = 2027;
    el2.open(null);
    markOpen(el2);
    el2.shadowRoot.querySelector('#desc-input').value = 'for 2027';
    hidePage();

    expect(JSON.parse(localStorage.getItem(snapshotKey('new:2026:capstone'))).notes).toBe('for 2026');
    expect(JSON.parse(localStorage.getItem(snapshotKey('new:2027:capstone'))).notes).toBe('for 2027');
  });
});

// ── draft recovery toggle ───────────────────────────────────────────────────

describe('goal-dialog — draft recovery toggle', () => {
  it('hides the toggle button when no draft was restored', () => {
    const el = mount();
    el.open(null);
    expect(el.shadowRoot.querySelector('#draft-toggle-btn').hidden).toBe(true);
  });

  it('hides the toggle button when the stored draft belongs to a different year', () => {
    localStorage.setItem(snapshotKey('new:2026:capstone'), JSON.stringify({ title: 'Draft goal' }));
    const el = mount();
    el.currentYear = 2027;
    el.open(null);
    expect(el.shadowRoot.querySelector('#draft-toggle-btn').hidden).toBe(true);
  });

  it('shows a Clear toggle when a draft is restored into a new goal', () => {
    localStorage.setItem(snapshotKey('new:2026:capstone'), JSON.stringify({ title: 'Draft goal', notes: 'Draft notes', tags: [] }));
    const el = mount();
    el.currentYear = 2026;
    el.open(null);
    const btn = el.shadowRoot.querySelector('#draft-toggle-btn');
    expect(btn.hidden).toBe(false);
    expect(btn.textContent).toBe('Clear');
  });

  it('clicking Clear blanks the form and flips the button to Undo', () => {
    localStorage.setItem(snapshotKey('new:2026:capstone'), JSON.stringify({ title: 'Draft goal', notes: 'Draft notes', tags: [] }));
    const el = mount();
    el.currentYear = 2026;
    el.open(null);
    el.shadowRoot.querySelector('#draft-toggle-btn').click();
    expect(el.shadowRoot.querySelector('#input').value).toBe('');
    expect(el.shadowRoot.querySelector('#desc-input').value).toBe('');
    expect(el.shadowRoot.querySelector('#draft-toggle-btn').textContent).toBe('Undo');
  });

  it('clicking Undo after Clear restores the draft again', () => {
    localStorage.setItem(snapshotKey('new:2026:capstone'), JSON.stringify({ title: 'Draft goal', notes: 'Draft notes', tags: [] }));
    const el = mount();
    el.currentYear = 2026;
    el.open(null);
    const btn = el.shadowRoot.querySelector('#draft-toggle-btn');
    btn.click(); // Clear
    btn.click(); // Undo
    expect(el.shadowRoot.querySelector('#input').value).toBe('Draft goal');
    expect(el.shadowRoot.querySelector('#desc-input').value).toBe('Draft notes');
    expect(btn.textContent).toBe('Clear');
  });

  it('shows a "Restore draft" toggle, pending-styled, when a draft exists for an existing goal', () => {
    localStorage.setItem(snapshotKey('g1'), JSON.stringify({ title: 'Edited', notes: 'Edited notes', tags: [] }));
    const el = mount();
    el.open(EXISTING_GOAL);
    const btn = el.shadowRoot.querySelector('#draft-toggle-btn');
    expect(btn.hidden).toBe(false);
    expect(btn.textContent).toBe('Restore draft');
    expect(btn.classList.contains('has-pending-draft')).toBe(true);
    // Form still shows the real stored record, not the draft, until the button is tapped.
    expect(el.shadowRoot.querySelector('#input').value).toBe(EXISTING_GOAL.title);
  });

  it('clicking "Restore draft" previews the draft, and clicking Revert goes back — same button, both directions', () => {
    localStorage.setItem(snapshotKey('g1'), JSON.stringify({ title: 'Edited', notes: 'Edited notes', tags: [] }));
    const el = mount();
    el.open(EXISTING_GOAL);
    const btn = el.shadowRoot.querySelector('#draft-toggle-btn');
    btn.click(); // Restore draft → preview
    expect(el.shadowRoot.querySelector('#input').value).toBe('Edited');
    expect(btn.textContent).toBe('Revert');
    btn.click(); // Revert → back to stored
    expect(el.shadowRoot.querySelector('#input').value).toBe(EXISTING_GOAL.title);
    expect(btn.textContent).toBe('Restore draft');
  });

  it('does not store a _savedAt field any more (TTL removed)', () => {
    const el = mount();
    el.currentYear = 2026;
    el.open(null);
    markOpen(el);
    el.shadowRoot.querySelector('#desc-input').value = 'notes only';
    hidePage();
    const snap = JSON.parse(localStorage.getItem(snapshotKey('new:2026:capstone')));
    expect(snap._savedAt).toBeUndefined();
  });
});

describe('goal-dialog — notes', () => {
  it('notes textarea is always visible', () => {
    const el = mount();
    el.open(null);
    expect(el.shadowRoot.querySelector('#desc-input').hidden).toBe(false);
  });

  it('populates notes when opening an existing goal', () => {
    const el = mount();
    el.open({ id: '1', title: 'Goal', notes: 'My notes' });
    expect(el.shadowRoot.querySelector('#desc-input').value).toBe('My notes');
  });

  it('clears notes when opening a goal without one', () => {
    const el = mount();
    el.open({ id: '1', title: 'Goal', notes: 'Has notes' });
    el.open({ id: '2', title: 'Other' });
    expect(el.shadowRoot.querySelector('#desc-input').value).toBe('');
  });

  it('includes notes in goal-created event', () => {
    const el = mount();
    el.open(null);
    const events = [];
    el.addEventListener('goal-created', e => events.push(e));
    el.shadowRoot.querySelector('#input').value = 'My goal';
    el.shadowRoot.querySelector('#desc-input').value = 'Some details';
    el.shadowRoot.querySelector('#modal').close();
    expect(events[0].detail.notes).toBe('Some details');
  });

  it('emits undefined notes in goal-created when textarea is empty', () => {
    const el = mount();
    el.open(null);
    const events = [];
    el.addEventListener('goal-created', e => events.push(e));
    el.shadowRoot.querySelector('#input').value = 'My goal';
    el.shadowRoot.querySelector('#modal').close();
    expect(events[0].detail.notes).toBeUndefined();
  });

});

describe('goal-dialog — more actions (⋯ menu)', () => {
  it('menu button is visible even when opened with no goal (new goal) — the deadline toggle must be reachable while creating', () => {
    const el = mount();
    el.open(null);
    expect(el.shadowRoot.querySelector('#menu-btn').hidden).toBe(false);
  });

  it('menu button is visible when opened with an existing goal', () => {
    const el = mount();
    el.open({ id: '1', title: 'My goal' });
    expect(el.shadowRoot.querySelector('#menu-btn').hidden).toBe(false);
  });

  it('clicking menu button calls show() on the action sheet', () => {
    const el = mount();
    const sheet = el.shadowRoot.querySelector('#action-sheet');
    el.open({ id: '1', title: 'My goal' });
    el.shadowRoot.querySelector('#menu-btn').click();
    expect(sheet.show).toHaveBeenCalledOnce();
  });
});

describe('goal-dialog — move view', () => {
  const goal = { id: '1', title: 'Run a 5k', notes: 'My desc' };

  it('clicking action-move-btn switches to move view', () => {
    const el = mount();
    el.currentYear = 2026;
    el.open(goal, { year: '2026', section: 'milestones' });
    el.shadowRoot.querySelector('#action-move-btn').click();
    expect(el.shadowRoot.querySelector('#view-move').hidden).toBe(false);
    expect(el.shadowRoot.querySelector('#view-main').hidden).toBe(true);
  });

  it('move view pre-selects the current year', () => {
    const el = mount();
    el.currentYear = 2026;
    el.open(goal, { year: '2026', section: 'milestones' });
    el.shadowRoot.querySelector('#action-move-btn').click();
    expect(el.shadowRoot.querySelector('#move-year-select').value).toBe('2026');
  });

  it('move view pre-selects the current section', () => {
    const el = mount();
    el.currentYear = 2026;
    el.open(goal, { year: '2026', section: 'wow' });
    el.shadowRoot.querySelector('#action-move-btn').click();
    const checked = el.shadowRoot.querySelector('#move-section-group input:checked');
    expect(checked?.value).toBe('wow');
  });

  it('Move button is disabled when same year+section selected', () => {
    const el = mount();
    el.currentYear = 2026;
    el.open(goal, { year: '2026', section: 'milestones' });
    el.shadowRoot.querySelector('#action-move-btn').click();
    expect(el.shadowRoot.querySelector('#move-btn').disabled).toBe(true);
  });

  it('Copy button is enabled when same year+section selected (duplicate)', () => {
    const el = mount();
    el.currentYear = 2026;
    el.open(goal, { year: '2026', section: 'milestones' });
    el.shadowRoot.querySelector('#action-move-btn').click();
    expect(el.shadowRoot.querySelector('#copy-btn').disabled).toBe(false);
  });

  it('Move and Copy buttons enable when a different year is selected', () => {
    const el = mount();
    el.currentYear = 2026;
    el.open(goal, { year: '2026', section: 'milestones' });
    el.shadowRoot.querySelector('#action-move-btn').click();
    const sel = el.shadowRoot.querySelector('#move-year-select');
    sel.value = '2027';
    sel.dispatchEvent(new Event('change'));
    expect(el.shadowRoot.querySelector('#move-btn').disabled).toBe(false);
    expect(el.shadowRoot.querySelector('#copy-btn').disabled).toBe(false);
  });

  it('Move and Copy buttons enable when a different section is selected', () => {
    const el = mount();
    el.currentYear = 2026;
    el.open(goal, { year: '2026', section: 'milestones' });
    el.shadowRoot.querySelector('#action-move-btn').click();
    // happy-dom doesn't auto-uncheck siblings — uncheck current explicitly
    el.shadowRoot.querySelector('#move-section-group input[value="milestones"]').checked = false;
    const radio = el.shadowRoot.querySelector('#move-section-group input[value="focus"]');
    radio.checked = true;
    radio.dispatchEvent(new Event('change', { bubbles: true }));
    expect(el.shadowRoot.querySelector('#move-btn').disabled).toBe(false);
  });

  it('shows a "Current" tag on the goal\'s home section while the year is unchanged', () => {
    const el = mount();
    el.currentYear = 2026;
    el.open(goal, { year: '2026', section: 'milestones' });
    el.shadowRoot.querySelector('#action-move-btn').click();
    const current = el.shadowRoot.querySelector('.section-option[data-section="milestones"] .current-tag');
    const other   = el.shadowRoot.querySelector('.section-option[data-section="wow"] .current-tag');
    expect(current.hidden).toBe(false);
    expect(other.hidden).toBe(true);
  });

  it('hides the "Current" tag once a different year is selected', () => {
    const el = mount();
    el.currentYear = 2026;
    el.open(goal, { year: '2026', section: 'milestones' });
    el.shadowRoot.querySelector('#action-move-btn').click();
    const sel = el.shadowRoot.querySelector('#move-year-select');
    sel.value = '2027';
    sel.dispatchEvent(new Event('change'));
    const current = el.shadowRoot.querySelector('.section-option[data-section="milestones"] .current-tag');
    expect(current.hidden).toBe(true);
  });

  it('dispatches goal-move with copy:false when Move is clicked', () => {
    const el = mount();
    el.currentYear = 2026;
    el.open(goal, { year: '2026', section: 'milestones' });
    el.shadowRoot.querySelector('#action-move-btn').click();
    const sel = el.shadowRoot.querySelector('#move-year-select');
    sel.value = '2027';
    sel.dispatchEvent(new Event('change'));
    const events = [];
    el.addEventListener('goal-move', e => events.push(e));
    el.shadowRoot.querySelector('#move-btn').click();
    expect(events).toHaveLength(1);
    expect(events[0].detail).toMatchObject({
      fromYear: '2026', fromSection: 'milestones',
      toYear:   '2027', toSection:   'milestones',
      copy: false,
    });
    expect(events[0].detail.goal).toBe(goal);
  });

  it('dispatches goal-move with copy:true when Copy is clicked', () => {
    const el = mount();
    el.currentYear = 2026;
    el.open(goal, { year: '2026', section: 'milestones' });
    el.shadowRoot.querySelector('#action-move-btn').click();
    const sel = el.shadowRoot.querySelector('#move-year-select');
    sel.value = '2025';
    sel.dispatchEvent(new Event('change'));
    const events = [];
    el.addEventListener('goal-move', e => events.push(e));
    el.shadowRoot.querySelector('#copy-btn').click();
    expect(events[0].detail.copy).toBe(true);
  });

  it('move-back button returns to main view', () => {
    const el = mount();
    el.currentYear = 2026;
    el.open(goal, { year: '2026', section: 'milestones' });
    el.shadowRoot.querySelector('#action-move-btn').click();
    el.shadowRoot.querySelector('#move-back').click();
    expect(el.shadowRoot.querySelector('#view-main').hidden).toBe(false);
    expect(el.shadowRoot.querySelector('#view-move').hidden).toBe(true);
  });
});

describe('goal-dialog — create list item', () => {
  const goal = { id: '1', title: 'Run a 5k', notes: 'Start with 1k' };

  it('clicking action-create-btn calls show() on list-picker-dialog', () => {
    const el = mount();
    el.open(goal, { year: '2026', section: 'milestones' });
    const picker = el.shadowRoot.querySelector('#list-picker');
    el.shadowRoot.querySelector('#action-create-btn').click();
    expect(picker.show).toHaveBeenCalledOnce();
  });

  it('passes availableLists to list-picker-dialog before showing', () => {
    const el = mount();
    const lists = [{ id: 'l1', name: 'Ideas', items: [] }];
    el.availableLists = lists;
    el.open(goal, { year: '2026', section: 'milestones' });
    el.shadowRoot.querySelector('#action-create-btn').click();
    expect(el.shadowRoot.querySelector('#list-picker').lists).toBe(lists);
  });

  it('dispatches goal-create-item when list-pick fires from picker', () => {
    const el = mount();
    el.open(goal, { year: '2026', section: 'milestones' });
    const events = [];
    el.addEventListener('goal-create-item', e => events.push(e));
    const picker = el.shadowRoot.querySelector('#list-picker');
    picker.dispatchEvent(new CustomEvent('list-pick', {
      bubbles: true, composed: true,
      detail: { targetListIds: ['l1'], newListName: null, copy: true },
    }));
    expect(events).toHaveLength(1);
    expect(events[0].detail).toMatchObject({
      targetListIds: ['l1'],
      newListName: null,
      copy: true,
      fromYear: '2026',
      fromSection: 'milestones',
    });
    expect(events[0].detail.goal).toBe(goal);
  });

  it('goal-create-item with copy:false carries fromYear+fromSection for deletion', () => {
    const el = mount();
    el.open(goal, { year: '2025', section: 'focus' });
    const events = [];
    el.addEventListener('goal-create-item', e => events.push(e));
    const picker = el.shadowRoot.querySelector('#list-picker');
    picker.dispatchEvent(new CustomEvent('list-pick', {
      bubbles: true, composed: true,
      detail: { targetListIds: [], newListName: 'New list', copy: false },
    }));
    expect(events[0].detail.fromYear).toBe('2025');
    expect(events[0].detail.fromSection).toBe('focus');
    expect(events[0].detail.copy).toBe(false);
  });
});

describe('goal-dialog — copy notes', () => {
  beforeEach(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
      configurable: true,
    });
  });

  it('copy button is present in the shadow DOM', () => {
    const el = mount();
    el.open(null);
    expect(el.shadowRoot.querySelector('#desc-copy-btn')).not.toBeNull();
  });

  it('does not call clipboard.writeText when notes is empty', async () => {
    const el = mount();
    el.open(null);
    el.shadowRoot.querySelector('#desc-copy-btn').click();
    await Promise.resolve();
    expect(navigator.clipboard.writeText).not.toHaveBeenCalled();
  });

  it('calls clipboard.writeText with the notes text', async () => {
    const el = mount();
    el.open(null);
    const desc = el.shadowRoot.querySelector('#desc-input');
    desc.value = 'My goal notes';
    desc.dispatchEvent(new Event('input'));
    el.shadowRoot.querySelector('#desc-copy-btn').click();
    await vi.waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalledWith('My goal notes'));
  });

  it('adds is-copied class after a successful copy', async () => {
    const el = mount();
    el.open(null);
    const desc = el.shadowRoot.querySelector('#desc-input');
    desc.value = 'Some notes';
    desc.dispatchEvent(new Event('input'));
    el.shadowRoot.querySelector('#desc-copy-btn').click();
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#desc-copy-btn').classList.contains('is-copied')).toBe(true)
    );
  });

  it('also copies when the dialog is opened with an existing goal', async () => {
    const el = mount();
    el.open({ id: '1', title: 'Run a 5k', notes: 'Start with 1k daily' });
    el.shadowRoot.querySelector('#desc-copy-btn').click();
    await vi.waitFor(() =>
      expect(navigator.clipboard.writeText).toHaveBeenCalledWith('Start with 1k daily')
    );
  });
});

describe('goal-dialog — blur-save announce', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('sets save-status text when title blurs with a changed value', () => {
    const el = mount();
    el.open({ id: '1', title: 'Original' });
    const input = el.shadowRoot.querySelector('#input');
    input.value = 'Updated';
    input.dispatchEvent(new Event('blur'));
    expect(el.shadowRoot.querySelector('#save-status').textContent).toBe('Saved');
  });

  it('clears save-status text after 1500ms', () => {
    const el = mount();
    el.open({ id: '1', title: 'Original' });
    const input = el.shadowRoot.querySelector('#input');
    input.value = 'Updated';
    input.dispatchEvent(new Event('blur'));
    vi.advanceTimersByTime(1500);
    expect(el.shadowRoot.querySelector('#save-status').textContent).toBe('');
  });

  it('rapid blurs cancel the previous timer so only the last one clears', () => {
    const el = mount();
    el.open({ id: '1', title: 'Original' });
    const input = el.shadowRoot.querySelector('#input');

    input.value = 'Change 1';
    input.dispatchEvent(new Event('blur'));
    expect(el.shadowRoot.querySelector('#save-status').textContent).toBe('Saved');

    vi.advanceTimersByTime(800); // 800ms into the first timer — hasn't fired yet

    input.value = 'Change 2';
    input.dispatchEvent(new Event('blur')); // clears first timer, starts new 1500ms
    expect(el.shadowRoot.querySelector('#save-status').textContent).toBe('Saved');

    vi.advanceTimersByTime(700); // 1500ms since first blur — first timer was cancelled
    expect(el.shadowRoot.querySelector('#save-status').textContent).toBe('Saved'); // still visible

    vi.advanceTimersByTime(800); // 1500ms since second blur — second timer fires
    expect(el.shadowRoot.querySelector('#save-status').textContent).toBe('');
  });

  it('does not set save-status when title is unchanged on blur', () => {
    const el = mount();
    el.open({ id: '1', title: 'Same' });
    el.shadowRoot.querySelector('#input').dispatchEvent(new Event('blur'));
    expect(el.shadowRoot.querySelector('#save-status').textContent).toBe('');
  });

  it('sets save-status when notes field blurs with a changed value', () => {
    const el = mount();
    el.open({ id: '1', title: 'Goal', notes: 'Old' });
    const desc = el.shadowRoot.querySelector('#desc-input');
    desc.value = 'New notes';
    desc.dispatchEvent(new Event('blur'));
    expect(el.shadowRoot.querySelector('#save-status').textContent).toBe('Saved');
  });
});

describe('goal-dialog — archive button', () => {
  const goal = { id: '1', title: 'Run a 5k' };

  it('archive button is hidden for new goals', () => {
    const el = mount();
    el.open(null);
    expect(el.shadowRoot.querySelector('#archive').hidden).toBe(true);
  });

  it('archive button is visible for existing goals', () => {
    const el = mount();
    el.open(goal, { year: '2026', section: 'milestones' });
    expect(el.shadowRoot.querySelector('#archive').hidden).toBe(false);
  });

  it('shows "Archive" text and aria-pressed=false for non-archived goal', () => {
    const el = mount();
    el.open(goal, { year: '2026', section: 'milestones' });
    const btn = el.shadowRoot.querySelector('#archive');
    expect(btn.textContent).toBe('Archive');
    expect(btn.getAttribute('aria-pressed')).toBe('false');
  });

  it('shows "Unarchive" text and aria-pressed=true for archived goal', () => {
    const el = mount();
    el.open({ ...goal, archived: true }, { year: '2026', section: 'milestones' });
    const btn = el.shadowRoot.querySelector('#archive');
    expect(btn.textContent).toBe('Unarchive');
    expect(btn.getAttribute('aria-pressed')).toBe('true');
  });

  it('clicking Archive flips text to Unarchive without closing the dialog', () => {
    const el = mount();
    const modal = el.shadowRoot.querySelector('#modal');
    el.open(goal, { year: '2026', section: 'milestones' });
    el.shadowRoot.querySelector('#archive').click();
    expect(el.shadowRoot.querySelector('#archive').textContent).toBe('Unarchive');
    expect(modal.close).not.toHaveBeenCalled();
  });

  it('clicking Archive sets aria-pressed to true', () => {
    const el = mount();
    el.open(goal, { year: '2026', section: 'milestones' });
    el.shadowRoot.querySelector('#archive').click();
    expect(el.shadowRoot.querySelector('#archive').getAttribute('aria-pressed')).toBe('true');
  });

  it('clicking Archive again flips text back to Archive', () => {
    const el = mount();
    el.open(goal, { year: '2026', section: 'milestones' });
    el.shadowRoot.querySelector('#archive').click();
    el.shadowRoot.querySelector('#archive').click();
    expect(el.shadowRoot.querySelector('#archive').textContent).toBe('Archive');
    expect(el.shadowRoot.querySelector('#archive').getAttribute('aria-pressed')).toBe('false');
  });

  it('clicking Archive dispatches goal-archived-changed with archived:true', () => {
    const el = mount();
    el.open(goal, { year: '2026', section: 'milestones' });
    const events = [];
    el.addEventListener('goal-archived-changed', e => events.push(e));
    el.shadowRoot.querySelector('#archive').click();
    expect(events).toHaveLength(1);
    expect(events[0].detail.archived).toBe(true);
  });

  it('clicking Unarchive dispatches goal-archived-changed with archived:false', () => {
    const el = mount();
    el.open({ ...goal, archived: true }, { year: '2026', section: 'milestones' });
    const events = [];
    el.addEventListener('goal-archived-changed', e => events.push(e));
    el.shadowRoot.querySelector('#archive').click();
    expect(events).toHaveLength(1);
    expect(events[0].detail.archived).toBe(false);
  });
});

describe('goal-dialog — tag chip aria-labels', () => {
  // Chip rendering/a11y itself is covered exhaustively by tag-input.test.js —
  // this just checks goal-dialog wires goal.tags into <tag-input> correctly.
  it('tag chip has aria-label containing the tag name', () => {
    const el = mount();
    el.open({ id: '1', title: 'Run a 5k', tags: ['health', 'fitness'] });
    const chips = el.shadowRoot.querySelector('#tag-input').shadowRoot.querySelectorAll('.tag-chip');
    expect(chips).toHaveLength(2);
    expect(chips[0].getAttribute('aria-label')).toContain('health');
    expect(chips[1].getAttribute('aria-label')).toContain('fitness');
  });
});

describe('goal-dialog — share markdown', () => {
  const goal = { id: '1', title: 'Run a 5k', notes: 'My desc', tags: [], tracking: { type: 'percentage', value: 40 } };

  it('dispatches goal-export-request with the current goal on Share Markdown', () => {
    const el = mount();
    el.open(goal);
    const events = [];
    el.addEventListener('goal-export-request', e => events.push(e));
    el.shadowRoot.querySelector('#action-export-btn').click();
    expect(events).toHaveLength(1);
    expect(events[0].detail.goal).toEqual(goal);
    expect(events[0].bubbles).toBe(true);
    expect(events[0].composed).toBe(true);
  });

  it('closes the action sheet and the modal on Share Markdown', () => {
    const el = mount();
    el.open(goal);
    el.shadowRoot.querySelector('#action-export-btn').click();
    expect(el.shadowRoot.querySelector('#action-sheet').close).toHaveBeenCalled();
    expect(el.shadowRoot.querySelector('#modal').close).toHaveBeenCalled();
  });
});

describe('goal-dialog — share goal', () => {
  const goal = { id: '1', title: 'Run a 5k', notes: 'My desc', tags: [], tracking: { type: 'percentage', value: 40 } };

  it('dispatches goal-share-request with the current goal on Share', () => {
    const el = mount();
    el.open(goal);
    const events = [];
    el.addEventListener('goal-share-request', e => events.push(e));
    el.shadowRoot.querySelector('#action-share-btn').click();
    expect(events).toHaveLength(1);
    expect(events[0].detail.goal).toEqual(goal);
    expect(events[0].bubbles).toBe(true);
    expect(events[0].composed).toBe(true);
  });

  it('closes the action sheet and the modal on Share', () => {
    const el = mount();
    el.open(goal);
    el.shadowRoot.querySelector('#action-share-btn').click();
    expect(el.shadowRoot.querySelector('#action-sheet').close).toHaveBeenCalled();
    expect(el.shadowRoot.querySelector('#modal').close).toHaveBeenCalled();
  });
});

describe('goal-dialog — type selector (new goal)', () => {
  function pill(el, type) {
    return el.shadowRoot.querySelector(`.type-pill[data-type="${type}"]`);
  }
  function create(el, detail = {}) {
    el.open(null);
    const events = [];
    el.addEventListener('goal-created', e => events.push(e));
    el.shadowRoot.querySelector('#input').value = detail.title ?? 'New goal';
    el.shadowRoot.querySelector('#modal').close();
    return events;
  }

  it('defaults to percentage — no target block, pill-group visible for a new goal', () => {
    const el = mount();
    el.open(null);
    expect(el.shadowRoot.querySelector('#type-pills').hidden).toBe(false);
    expect(el.shadowRoot.querySelector('#target-block').hidden).toBe(true);
    expect(pill(el, 'percentage').getAttribute('aria-checked')).toBe('true');
  });

  it('selecting weekly keeps the target block hidden — its count lives in the reminder-days row instead', () => {
    const el = mount();
    el.open(null);
    pill(el, 'weekly').click();
    expect(el.shadowRoot.querySelector('#target-block').hidden).toBe(true);
    expect(el.shadowRoot.querySelector('#reminder-x-label').textContent).toBe('x');
  });

  it('selecting monthly reveals the target block', () => {
    const el = mount();
    el.open(null);
    pill(el, 'monthly').click();
    expect(el.shadowRoot.querySelector('#target-block').hidden).toBe(false);
    expect(el.shadowRoot.querySelector('#target-value').textContent).toBe('4x');
  });

  it('the x mini-stepper increments/decrements and clamps to TARGET_LIMITS.weekly (1–7)', () => {
    const el = mount();
    el.open(null);
    pill(el, 'weekly').click();
    el.shadowRoot.querySelector('#reminder-any-chip').click(); // first activation -> 1x
    const down = el.shadowRoot.querySelector('#reminder-mini-down');
    const up   = el.shadowRoot.querySelector('#reminder-mini-up');
    expect(el.shadowRoot.querySelector('#reminder-x-label').textContent).toBe('1x');
    expect(down.disabled).toBe(true);
    for (let i = 0; i < 10; i++) up.click(); // clamps at 7
    expect(el.shadowRoot.querySelector('#reminder-x-label').textContent).toBe('7x');
    expect(up.disabled).toBe(true);
  });

  it('switching back to percentage hides the target block again', () => {
    const el = mount();
    el.open(null);
    pill(el, 'weekly').click();
    pill(el, 'percentage').click();
    expect(el.shadowRoot.querySelector('#target-block').hidden).toBe(true);
    expect(pill(el, 'percentage').getAttribute('aria-checked')).toBe('true');
    expect(pill(el, 'weekly').getAttribute('aria-checked')).toBe('false');
  });

  it('goal-created carries a full percentage tracking object by default (value/target/entries all present)', () => {
    const el = mount();
    const events = create(el);
    expect(events[0].detail.tracking).toEqual({ type: 'percentage', value: 0, target: 3, entries: [], startDate: '2026-01-01', members: [] });
  });

  it('goal-created carries the selected weekly type/target, with a dormant value alongside empty entries', () => {
    const el = mount();
    el.open(null);
    pill(el, 'weekly').click();
    el.shadowRoot.querySelector('#target-up').click(); // 3 -> 4
    const events = [];
    el.addEventListener('goal-created', e => events.push(e));
    el.shadowRoot.querySelector('#input').value = 'Move my body';
    el.shadowRoot.querySelector('#modal').close();
    expect(events[0].detail.tracking).toEqual({ type: 'weekly', value: 0, target: 4, entries: [], startDate: '2026-01-01', members: [] });
  });

  it('stepper increments/decrements and clamps to TARGET_LIMITS.monthly (1–31)', () => {
    const el = mount();
    el.open(null);
    pill(el, 'monthly').click();
    const down = el.shadowRoot.querySelector('#target-down');
    const up   = el.shadowRoot.querySelector('#target-up');
    for (let i = 0; i < 5; i++) down.click(); // 4 -> 1, then clamps
    expect(el.shadowRoot.querySelector('#target-value').textContent).toBe('1x');
    expect(down.disabled).toBe(true);
    for (let i = 0; i < 40; i++) up.click(); // clamps at 31, not 7 — the weekly ceiling must not leak into monthly
    expect(el.shadowRoot.querySelector('#target-value').textContent).toBe('31x');
    expect(up.disabled).toBe(true);
  });

  it('goal-created carries the selected monthly type/target with empty entries', () => {
    const el = mount();
    el.open(null);
    pill(el, 'monthly').click();
    el.shadowRoot.querySelector('#target-up').click(); // 4 -> 5
    const events = [];
    el.addEventListener('goal-created', e => events.push(e));
    el.shadowRoot.querySelector('#input').value = 'Call parents';
    el.shadowRoot.querySelector('#modal').close();
    expect(events[0].detail.tracking).toEqual({ type: 'monthly', value: 0, target: 5, entries: [], startDate: '2026-01-01', members: [] });
  });

  it('resets to percentage default after a quick-add commit (Enter) starts the next entry', () => {
    const el = mount();
    el.open(null);
    pill(el, 'monthly').click();
    const input = el.shadowRoot.querySelector('#input');
    input.value = 'First goal';
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(el.shadowRoot.querySelector('#type-pills').hidden).toBe(false);
    expect(pill(el, 'percentage').getAttribute('aria-checked')).toBe('true');
    expect(el.shadowRoot.querySelector('#target-block').hidden).toBe(true);
  });

  it('selecting Avoid reveals the target block defaulting to 0', () => {
    const el = mount();
    el.open(null);
    pill(el, 'decreasing').click();
    expect(el.shadowRoot.querySelector('#target-block').hidden).toBe(false);
    expect(el.shadowRoot.querySelector('#target-value').textContent).toBe('0x');
  });

  it('Avoid\'s stepper floors at 0 (not 1, unlike weekly/monthly) and clamps to TARGET_LIMITS.decreasing (0–6)', () => {
    const el = mount();
    el.open(null);
    pill(el, 'decreasing').click();
    const down = el.shadowRoot.querySelector('#target-down');
    const up   = el.shadowRoot.querySelector('#target-up');
    down.click(); // already 0 — stays 0
    expect(el.shadowRoot.querySelector('#target-value').textContent).toBe('0x');
    expect(down.disabled).toBe(true);
    for (let i = 0; i < 10; i++) up.click(); // clamps at 6, not 7
    expect(el.shadowRoot.querySelector('#target-value').textContent).toBe('6x');
    expect(up.disabled).toBe(true);
  });

  it('selecting Day count reveals the same shared stepper, defaulting to 50 with no "x" multiplier', () => {
    const el = mount();
    el.open(null);
    pill(el, 'daycount').click();
    expect(el.shadowRoot.querySelector('#target-block').hidden).toBe(false);
    // Plain total, not "50x" — this type counts days, not times-per-period.
    expect(el.shadowRoot.querySelector('#target-input').value).toBe('50');
    expect(el.shadowRoot.querySelector('#target-trailing-text').hidden).toBe(false);
  });

  it('the count field is permanent for Day count — never a mode you tap into and must escape', () => {
    const el = mount();
    el.open(null);
    const chip = el.shadowRoot.querySelector('#target-value');
    const input = el.shadowRoot.querySelector('#target-input');
    pill(el, 'daycount').click();
    expect(input.hidden).toBe(false); // already editable, no tap required
    expect(chip.hidden).toBe(true);
    // Switching away restores the read-only chip; there is nothing to strand.
    pill(el, 'monthly').click();
    expect(input.hidden).toBe(true);
    expect(chip.hidden).toBe(false);
  });

  it('the stepper keeps working while the field is showing, and updates it live', () => {
    const el = mount();
    el.open(null);
    pill(el, 'daycount').click();
    const input = el.shadowRoot.querySelector('#target-input');
    const up = el.shadowRoot.querySelector('#target-up');
    const down = el.shadowRoot.querySelector('#target-down');
    up.click();
    expect(input.value).toBe('51');
    down.click();
    down.click();
    expect(input.value).toBe('49');
  });

  it('the stepper steps from what is currently typed, not the last committed value', () => {
    // With focus retained (see the pointerdown preventDefault), a half-typed
    // value never gets its blur-commit — so "12" then + must give 13, not 51.
    const el = mount();
    el.open(null);
    pill(el, 'daycount').click();
    const input = el.shadowRoot.querySelector('#target-input');
    input.value = '12'; // typed but never committed
    el.shadowRoot.querySelector('#target-up').click();
    expect(input.value).toBe('13');
  });

  it('the stepper updates the field even while it holds focus — the keyboard-open case', () => {
    // The dialog already keeps focus on every button press (so the on-screen
    // keyboard stays up), which means the field never blurs and never
    // commits, and _renderTypeSection won't write into a focused field. The
    // stepper therefore has to write through explicitly, or it reads as dead.
    const el = mount();
    el.open(null);
    pill(el, 'daycount').click();
    const input = el.shadowRoot.querySelector('#target-input');
    input.focus();
    expect(el.shadowRoot.activeElement).toBe(input);
    el.shadowRoot.querySelector('#target-up').click();
    expect(input.value).toBe('51');
    expect(el.shadowRoot.activeElement).toBe(input); // keyboard stays up
  });

  it('the count field names itself — the sr-only label is a <p>, so there is nothing to associate', () => {
    const el = mount();
    el.open(null);
    pill(el, 'daycount').click();
    const input = el.shadowRoot.querySelector('#target-input');
    expect(input.getAttribute('aria-label')).toBe('Days to complete');
  });

  it('typed input strips non-digits and clamps to the max rather than accepting it', () => {
    const el = mount();
    el.open(null);
    pill(el, 'daycount').click();
    const input = el.shadowRoot.querySelector('#target-input');
    input.value = '9x99';   // digits only -> 999, over the 366 ceiling
    input.dispatchEvent(new Event('change'));
    expect(input.value).toBe('366');
  });

  it('an emptied field reverts to the previous total — never commits 0, which would break percentValue', () => {
    const el = mount();
    el.open(null);
    pill(el, 'daycount').click();
    const input = el.shadowRoot.querySelector('#target-input');
    input.value = '';
    input.dispatchEvent(new Event('change'));
    expect(input.value).toBe('50');
  });

  it('every other type keeps the plain read-only chip with its "x" multiplier', () => {
    const el = mount();
    el.open(null);
    const chip = el.shadowRoot.querySelector('#target-value');
    const input = el.shadowRoot.querySelector('#target-input');
    pill(el, 'monthly').click();
    expect(input.hidden).toBe(true);
    expect(chip.hidden).toBe(false);
    expect(chip.textContent).toBe('4x');
  });

  it('the target label stays screen-reader-only for every type — Avoid\'s own copy shows as trailing text instead', () => {
    const el = mount();
    el.open(null);
    pill(el, 'weekly').click();
    expect(el.shadowRoot.querySelector('#target-label').classList.contains('sr-only')).toBe(true);
    pill(el, 'decreasing').click();
    expect(el.shadowRoot.querySelector('#target-label').classList.contains('sr-only')).toBe(true);
    expect(el.shadowRoot.querySelector('#target-trailing-text').hidden).toBe(false);
    expect(el.shadowRoot.querySelector('#target-trailing-text').textContent).toBe('Slip-ups allowed per week');
    pill(el, 'monthly').click();
    expect(el.shadowRoot.querySelector('#target-trailing-text').hidden).toBe(true);
  });

  it('goal-created carries the selected Avoid type/allowance, with a dormant value alongside empty entries', () => {
    const el = mount();
    el.open(null);
    pill(el, 'decreasing').click();
    el.shadowRoot.querySelector('#target-up').click(); // 0 -> 1
    const events = [];
    el.addEventListener('goal-created', e => events.push(e));
    el.shadowRoot.querySelector('#input').value = 'No ice cream';
    el.shadowRoot.querySelector('#modal').close();
    expect(events[0].detail.tracking).toEqual({ type: 'decreasing', value: 0, target: 1, entries: [], startDate: '2026-01-01', members: [] });
  });

});

describe('goal-dialog — type selector (new goal): countdown', () => {
  function pill(el, type) {
    return el.shadowRoot.querySelector(`.type-pill[data-type="${type}"]`);
  }
  function yearStartBtn(el) {
    return el.shadowRoot.querySelector('#countdown-yearstart-btn');
  }
  function startInput(el) {
    return el.shadowRoot.querySelector('#countdown-start-input');
  }

  it('selecting countdown reveals the countdown block (not the target block), pre-filled to this year\'s Jan 1', () => {
    const el = mount();
    el.currentYear = 2026;
    el.open(null);
    pill(el, 'countdown').click();
    expect(el.shadowRoot.querySelector('#target-block').hidden).toBe(true);
    expect(el.shadowRoot.querySelector('#countdown-block').hidden).toBe(false);
    expect(startInput(el).value).toBe('2026-01-01');
  });

  it('selecting countdown force-opens the due-date field — the type is non-functional without an end date', async () => {
    const el = mount();
    el.open(null);
    expect(el.shadowRoot.querySelector('.duedate-field').hidden).toBe(true);
    pill(el, 'countdown').click();
    await nextFrame();
    expect(el.shadowRoot.querySelector('.duedate-field').hidden).toBe(false);
    expect(el.shadowRoot.querySelector('#duedate-chip').getAttribute('aria-pressed')).toBe('true');
  });

  it('does not re-flash/reopen the due-date field if it is already open when countdown is picked', () => {
    const el = mount();
    el.open(null);
    el.shadowRoot.querySelector('#duedate-chip').click(); // already open
    pill(el, 'countdown').click();
    expect(el.shadowRoot.querySelector('.duedate-field').hidden).toBe(false);
  });

  it('the start-date field is a plain, always-editable date input — typing a date just works, no mode to switch first', () => {
    const el = mount();
    el.open(null);
    pill(el, 'countdown').click();
    const input = startInput(el);
    input.value = '2026-03-15';
    input.dispatchEvent(new Event('change', { bubbles: true }));
    expect(input.value).toBe('2026-03-15');
  });

  it('"Year start" is a one-shot quick-fill button, not a toggle — it overwrites whatever date is already there', () => {
    const el = mount();
    el.currentYear = 2026;
    el.open(null);
    pill(el, 'countdown').click();
    const input = startInput(el);
    input.value = '2026-03-15';
    input.dispatchEvent(new Event('change', { bubbles: true }));
    expect(yearStartBtn(el).hasAttribute('aria-pressed')).toBe(false); // plain action button, no toggle state
    yearStartBtn(el).click();
    expect(input.value).toBe('2026-01-01');
  });

  it('goal-created carries a countdown tracking object with startDate resolved to this year\'s Jan 1 by default', () => {
    const el = mount();
    el.currentYear = 2026;
    el.open(null);
    pill(el, 'countdown').click();
    const events = [];
    el.addEventListener('goal-created', e => events.push(e));
    el.shadowRoot.querySelector('#input').value = 'Wedding countdown';
    el.shadowRoot.querySelector('#duedate-input').value = '2026-12-31';
    el.shadowRoot.querySelector('#modal').close();
    expect(events[0].detail.tracking.type).toBe('countdown');
    expect(events[0].detail.tracking.startDate).toBe('2026-01-01');
    expect(events[0].detail.dueDate).toBe('2026-12-31');
    expect(events[0].detail.tracking.startMode).toBeUndefined(); // no such field any more
  });

  it('goal-created carries a manually-typed startDate', () => {
    const el = mount();
    el.open(null);
    pill(el, 'countdown').click();
    const dateInput = startInput(el);
    dateInput.value = '2026-03-15';
    dateInput.dispatchEvent(new Event('change', { bubbles: true }));
    const events = [];
    el.addEventListener('goal-created', e => events.push(e));
    el.shadowRoot.querySelector('#input').value = 'Custom start';
    el.shadowRoot.querySelector('#modal').close();
    expect(events[0].detail.tracking.startDate).toBe('2026-03-15');
  });

  it('clearing the start-date input reverts its own displayed value rather than committing an empty date', () => {
    const el = mount();
    el.open(null);
    pill(el, 'countdown').click();
    const dateInput = startInput(el);
    dateInput.value = '2026-03-15';
    dateInput.dispatchEvent(new Event('change', { bubbles: true }));

    dateInput.value = '';
    dateInput.dispatchEvent(new Event('change', { bubbles: true }));
    expect(dateInput.value).toBe('2026-03-15'); // reverted, not left blank

    const events = [];
    el.addEventListener('goal-created', e => events.push(e));
    el.shadowRoot.querySelector('#input').value = 'Still has a start date';
    el.shadowRoot.querySelector('#modal').close();
    expect(events[0].detail.tracking.startDate).toBe('2026-03-15');
  });

  it('switching from countdown back to percentage hides the countdown block', () => {
    const el = mount();
    el.open(null);
    pill(el, 'countdown').click();
    pill(el, 'percentage').click();
    expect(el.shadowRoot.querySelector('#countdown-block').hidden).toBe(true);
  });
});

describe('goal-dialog — type/target: no main-view presence for an existing goal, changed via the ⋮ menu', () => {
  function pill(el, type) {
    return el.shadowRoot.querySelector(`.type-pill[data-type="${type}"]`);
  }
  function startInput(el) {
    return el.shadowRoot.querySelector('#countdown-start-input');
  }
  // "Change type" lives in the action sheet — nothing on the main view to tap.
  function expand(el) {
    el.shadowRoot.querySelector('#action-change-type-btn').click();
  }

  it('shows no pill group on the main view for an existing percentage goal', () => {
    const el = mount();
    el.open({ id: 'g1', title: 'X', tracking: { type: 'percentage', value: 40, target: 3, entries: [] } });
    expect(el.shadowRoot.querySelector('#type-pills').hidden).toBe(true);
  });

  it('the current value rides along as trailing text on the "Change type" menu item, not anywhere on the main view', () => {
    const el = mount();
    el.open({ id: 'g1', title: 'X', tracking: { type: 'weekly', value: 0, target: 5, entries: [] } });
    expect(el.shadowRoot.querySelector('#change-type-value').textContent).toContain('5');
  });

  it('percentage shows a plain type name as the menu item value', () => {
    const el = mount();
    el.open({ id: 'g1', title: 'X', tracking: { type: 'percentage', value: 40, target: 3, entries: [] } });
    expect(el.shadowRoot.querySelector('#change-type-value').textContent).toBe('Percent');
  });

  it('"Change type" in the ⋮ menu reveals the interactive pill group, closes the sheet, no locked state anywhere', () => {
    const el = mount();
    el.open({ id: 'g1', title: 'X', tracking: { type: 'weekly', value: 0, target: 5, entries: [] } });
    expand(el);
    expect(el.shadowRoot.querySelector('#type-pills').hidden).toBe(false);
    expect(el.shadowRoot.querySelector('#type-locked')).toBeNull(); // the old locked UI no longer exists at all
    expect(el.shadowRoot.querySelector('#type-readout')).toBeNull(); // nor does the plain-readout UI that replaced it
    expect(pill(el, 'percentage').hidden).toBe(false); // never withheld
    expect(pill(el, 'weekly').getAttribute('aria-checked')).toBe('true');
    expect(el.shadowRoot.querySelector('#target-block').hidden).toBe(true); // weekly's count lives in the reminder-days row
    expect(el.shadowRoot.querySelector('#reminder-days-block').hidden).toBe(false);
    expect(el.shadowRoot.querySelector('#action-sheet').close).toHaveBeenCalled();
  });

  it('"Change type" is hidden for a new goal — the full picker already shows immediately, nothing to reveal', () => {
    const el = mount();
    el.open(null);
    expect(el.shadowRoot.querySelector('#action-change-type-btn').hidden).toBe(true);
    expect(el.shadowRoot.querySelector('#type-pills').hidden).toBe(false);
  });

  it('switching an existing percentage goal to weekly preserves its value dormant, target defaults, entries start empty', () => {
    const el = mount();
    el.open({ id: 'g1', title: 'X', tracking: { type: 'percentage', value: 62, target: 3, entries: [] } });
    expand(el);
    const events = [];
    el.addEventListener('goal-tracking-changed', e => events.push(e));
    pill(el, 'weekly').click();
    expect(events).toHaveLength(1);
    expect(events[0].detail.tracking).toEqual({ type: 'weekly', value: 62, target: 3, entries: [], startDate: '2026-01-01', members: [] });
  });

  it('switching a frequency goal to percentage preserves entries dormant and surfaces the last value', () => {
    const el = mount();
    el.open({ id: 'g1', title: 'X', tracking: { type: 'weekly', value: 62, target: 5, entries: ['2026-08-01'] } });
    expand(el);
    const events = [];
    el.addEventListener('goal-tracking-changed', e => events.push(e));
    pill(el, 'percentage').click();
    expect(events).toHaveLength(1);
    expect(events[0].detail.tracking).toEqual({ type: 'percentage', value: 62, target: 5, entries: ['2026-08-01'], startDate: '2026-01-01', members: [] });
  });

  it('switching back and forth (weekly → percentage → weekly) recovers the original entries — nothing is destroyed', () => {
    const el = mount();
    el.open({ id: 'g1', title: 'X', tracking: { type: 'weekly', value: 0, target: 3, entries: ['2026-08-01', '2026-08-08'] } });
    expand(el);
    pill(el, 'percentage').click(); // entries go dormant, not deleted
    const events = [];
    el.addEventListener('goal-tracking-changed', e => events.push(e));
    pill(el, 'weekly').click(); // switch back
    expect(events[0].detail.tracking.entries).toEqual(['2026-08-01', '2026-08-08']);
  });

  it('stays expanded across further edits within the same visit — no re-collapse control', () => {
    const el = mount();
    el.open({ id: 'g1', title: 'X', tracking: { type: 'weekly', value: 0, target: 3, entries: [] } });
    expand(el);
    pill(el, 'monthly').click();
    expect(el.shadowRoot.querySelector('#type-pills').hidden).toBe(false);
    expect(el.shadowRoot.querySelector('#change-type-value').textContent).toBe('4×/month'); // stays in sync
  });

  it('switching monthly→weekly on an existing goal dispatches goal-tracking-changed, resets the target, and preserves entries', () => {
    const el = mount();
    el.open({ id: 'g1', title: 'X', tracking: { type: 'monthly', value: 0, target: 10, entries: ['2026-07-01', '2026-08-01'] } });
    expand(el);
    const events = [];
    el.addEventListener('goal-tracking-changed', e => events.push(e));
    pill(el, 'weekly').click();
    expect(events).toHaveLength(1);
    expect(events[0].detail.tracking).toEqual({ type: 'weekly', value: 0, target: 3, entries: ['2026-07-01', '2026-08-01'], startDate: '2026-01-01', members: [] });
    expect(el.shadowRoot.querySelector('#target-block').hidden).toBe(true); // weekly never shows the standalone stepper
  });

  it('the x mini-stepper commits immediately on an existing goal', () => {
    const el = mount();
    el.open({ id: 'g1', title: 'X', tracking: { type: 'weekly', value: 0, target: 3, entries: ['2026-08-01'], reminderDays: 'any' } });
    expand(el);
    const events = [];
    el.addEventListener('goal-tracking-changed', e => events.push(e));
    el.shadowRoot.querySelector('#reminder-mini-up').click();
    expect(events).toHaveLength(1);
    expect(events[0].detail.tracking).toEqual({ type: 'weekly', value: 0, target: 4, entries: ['2026-08-01'], startDate: '2026-01-01', reminderDays: 'any', members: [] });
    expect(el.shadowRoot.querySelector('#reminder-x-label').textContent).toBe('4x');
  });

  it('stays fully editable right after an in-session blur-commit of a new goal, before .goal is ever assigned', () => {
    // Regression: this._goal is still null immediately after a same-visit
    // blur-commit (nothing hands the real stored record back to the dialog
    // synchronously) — _commitTrackingChange has to work off the draft that
    // was just submitted, not this._goal, or a pill tap in this exact
    // window would silently no-op. Committing also collapses the editor
    // (it's now "an existing goal"), so re-expand before interacting again.
    const el = mount();
    el.open(null);
    pill(el, 'monthly').click();
    const input = el.shadowRoot.querySelector('#input');
    input.value = 'Call parents';
    const events = [];
    el.addEventListener('goal-created', e => events.push(e));
    input.dispatchEvent(new Event('blur', { bubbles: true }));
    expect(events).toHaveLength(1);
    expect(el._goal).toBeNull(); // confirms the gap this test targets actually exists here
    expect(el.shadowRoot.querySelector('#type-pills').hidden).toBe(true);
    expect(el.shadowRoot.querySelector('#change-type-value').textContent).toBe('4×/month');

    expand(el);
    const trackingEvents = [];
    el.addEventListener('goal-tracking-changed', e => trackingEvents.push(e));
    pill(el, 'percentage').click();
    expect(trackingEvents).toHaveLength(1);
    expect(trackingEvents[0].detail.tracking.type).toBe('percentage');
  });

  it('switching an existing frequency goal to percentage swaps the chip strip for the percentage row', () => {
    // Percentage keeps the Fix-a-day toggle — a percentage day carries a value
    // rather than a logged/not-logged state, so the inline content differs
    // while the footer affordance stays the same.
    const el = mount();
    el.open({ id: 'g1', title: 'X', tracking: { type: 'weekly', value: 0, target: 3, entries: [] } });
    expand(el);
    expect(el.shadowRoot.querySelector('#fixday-chip').hidden).toBe(false);
    pill(el, 'percentage').click();
    expect(el.shadowRoot.querySelector('#fixday-chip').hidden).toBe(false);
    el.shadowRoot.querySelector('#fixday-chip').click();
    expect(el.shadowRoot.querySelector('#fixpct-row').hidden).toBe(false);
    expect(el.shadowRoot.querySelector('#fixday-chips').hidden).toBe(true);
  });

  it('switching an existing percentage goal to weekly swaps the percentage row back for chips', () => {
    const el = mount();
    el.open({ id: 'g1', title: 'X', tracking: { type: 'percentage', value: 0, target: 3, entries: [] } });
    expand(el);
    el.shadowRoot.querySelector('#fixday-chip').click();
    expect(el.shadowRoot.querySelector('#fixpct-row').hidden).toBe(false);
    pill(el, 'weekly').click();
    expect(el.shadowRoot.querySelector('#fixday-chip').hidden).toBe(false);
    expect(el.shadowRoot.querySelector('#fixday-chips').hidden).toBe(false);
    expect(el.shadowRoot.querySelector('#fixpct-row').hidden).toBe(true);
  });

  it('the change-type summary string is correct for an existing Avoid goal, not the old "Percentage" mis-render', () => {
    const el = mount();
    el.open({ id: 'g1', title: 'X', tracking: { type: 'decreasing', value: 0, target: 2, entries: [] } });
    expect(el.shadowRoot.querySelector('#change-type-value').textContent).toBe('Avoid, 2 slip/wk allowed');
  });

  it('switching an existing goal to Avoid preserves entries dormant and defaults the allowance to 0', () => {
    const el = mount();
    el.open({ id: 'g1', title: 'X', tracking: { type: 'weekly', value: 0, target: 5, entries: ['2026-08-01'] } });
    expand(el);
    const events = [];
    el.addEventListener('goal-tracking-changed', e => events.push(e));
    pill(el, 'decreasing').click();
    expect(events).toHaveLength(1);
    expect(events[0].detail.tracking).toEqual({ type: 'decreasing', value: 0, target: 0, entries: ['2026-08-01'], startDate: '2026-01-01', members: [] });
  });

  it('switching back and forth (weekly → Avoid → weekly) recovers the original entries — nothing is destroyed', () => {
    const el = mount();
    el.open({ id: 'g1', title: 'X', tracking: { type: 'weekly', value: 0, target: 3, entries: ['2026-08-01', '2026-08-08'] } });
    expand(el);
    pill(el, 'decreasing').click(); // entries reinterpreted as slips, not deleted
    const events = [];
    el.addEventListener('goal-tracking-changed', e => events.push(e));
    pill(el, 'weekly').click(); // switch back
    expect(events[0].detail.tracking.entries).toEqual(['2026-08-01', '2026-08-08']);
  });

  it('switching an existing goal to Avoid swaps the percentage row for the chip strip', () => {
    const el = mount();
    el.open({ id: 'g1', title: 'X', tracking: { type: 'percentage', value: 0, target: 3, entries: [] } });
    expand(el);
    el.shadowRoot.querySelector('#fixday-chip').click();
    expect(el.shadowRoot.querySelector('#fixpct-row').hidden).toBe(false);
    pill(el, 'decreasing').click();
    expect(el.shadowRoot.querySelector('#fixday-chip').hidden).toBe(false);
    expect(el.shadowRoot.querySelector('#fixday-chips').hidden).toBe(false);
    expect(el.shadowRoot.querySelector('#fixpct-row').hidden).toBe(true);
  });

  it('switching an existing goal to countdown commits immediately, resolving startDate to this goal\'s year, and never reveals Fix-a-day (not entry-based)', () => {
    const el = mount();
    el.currentYear = 2026;
    el.open({ id: 'g1', title: 'X', tracking: { type: 'percentage', value: 62, target: 3, entries: [] } });
    expand(el);
    const events = [];
    el.addEventListener('goal-tracking-changed', e => events.push(e));
    pill(el, 'countdown').click();
    expect(events).toHaveLength(1);
    expect(events[0].detail.tracking.type).toBe('countdown');
    expect(events[0].detail.tracking.startDate).toBe('2026-01-01');
    expect(events[0].detail.tracking.value).toBe(62); // dormant, preserved like every other switch
    expect(el.shadowRoot.querySelector('#fixday-chip').hidden).toBe(true);
  });

  it('the countdown block only shows once "Change type" is tapped — same reveal-once idiom as target/reminder blocks', () => {
    const el = mount();
    el.open({ id: 'g1', title: 'X', tracking: { type: 'countdown', value: 0, target: 3, entries: [], startDate: '2026-01-01' }, dueDate: '2026-12-31' });
    expect(el.shadowRoot.querySelector('#countdown-block').hidden).toBe(true);
    expand(el);
    expect(el.shadowRoot.querySelector('#countdown-block').hidden).toBe(false);
    expect(startInput(el).value).toBe('2026-01-01');
  });
});

describe('goal-dialog — Fix a day (frequency goals only, icon-only footer toggle)', () => {
  // 1 Jan of the current year through today, inclusive — the strip's span for
// every tracking type now that it is year-bounded rather than per-type.
function daysSoFarThisYear() {
  const now = new Date();
  const jan1 = new Date(now.getFullYear(), 0, 1);
  return Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - jan1) / 86400000) + 1;
}

function expandFixDay(el) {
    el.shadowRoot.querySelector('#fixday-chip').click();
  }

  it('the Fix-a-day toggle is offered for a percentage goal, showing the value row', () => {
    const el = mount();
    el.open({ id: 'g1', title: 'X', tracking: { type: 'percentage', value: 0 } });
    expect(el.shadowRoot.querySelector('#fixday-chip').hidden).toBe(false);
    el.shadowRoot.querySelector('#fixday-chip').click();
    expect(el.shadowRoot.querySelector('#fixpct-row').hidden).toBe(false);
    expect(el.shadowRoot.querySelector('#fixday-chips').hidden).toBe(true);
  });

  it('the Fix-a-day toggle is hidden for a brand-new (unsaved) goal', () => {
    const el = mount();
    el.open(null);
    expect(el.shadowRoot.querySelector('#fixday-chip').hidden).toBe(true);
  });

  it('the Fix-a-day toggle is visible (collapsed) for an existing frequency goal', () => {
    const el = mount();
    el.open({ id: 'g1', title: 'X', tracking: { type: 'monthly', target: 4, entries: [] } });
    expect(el.shadowRoot.querySelector('#fixday-chip').hidden).toBe(false);
    expect(el.shadowRoot.querySelector('#fixday-inline').hidden).toBe(true);
  });

  it('tapping the toggle unfolds the strip inline — no separate view, main view stays put, the trigger itself stays visible', () => {
    const el = mount();
    el.open({ id: 'g1', title: 'X', tracking: { type: 'weekly', target: 3, entries: [] } });
    // A saved goal opens on Overview now, so step onto the edit tab first —
    // exactly what a user does to reach this control.
    el._modal.dispatchEvent(new CustomEvent('modal-tab-change', { detail: { index: 0 } }));
    expandFixDay(el);
    expect(el.shadowRoot.querySelector('#view-main').hidden).toBe(false);
    expect(el.shadowRoot.querySelector('#fixday-inline').hidden).toBe(false);
    expect(el.shadowRoot.querySelector('#fixday-chip').hidden).toBe(false); // unlike type/target, never hides itself
    expect(el.shadowRoot.querySelector('#fixday-chip').getAttribute('aria-pressed')).toBe('true');
    expect(el.shadowRoot.querySelectorAll('#fixday-chips .day-chip')).toHaveLength(daysSoFarThisYear()); // 1 Jan → today, every type
  });

  it('spans the same 1 Jan → today window for every type, not a per-type trailing count', () => {
    // A goal lives inside one year, so the strip can never reach into the
    // previous one — a backfilled December day would belong to no goal that
    // could show it, and for a day count it would silently become the start
    // of the run.
    const monthlyEl = mount();
    monthlyEl.open({ id: 'g1', title: 'X', tracking: { type: 'monthly', target: 4, entries: [] } });
    expandFixDay(monthlyEl);
    expect(monthlyEl.shadowRoot.querySelectorAll('#fixday-chips .day-chip')).toHaveLength(daysSoFarThisYear());

    const dayCountEl = mount();
    dayCountEl.open({ id: 'g2', title: 'Y', tracking: { type: 'daycount', target: 160, entries: [] } });
    expandFixDay(dayCountEl);
    expect(dayCountEl.shadowRoot.querySelectorAll('#fixday-chips .day-chip')).toHaveLength(daysSoFarThisYear());
  });

  it('never reaches before 1 January — the oldest chip is always Jan 1 of the goal\'s year', () => {
    const el = mount();
    el.open({ id: 'g1', title: 'X', tracking: { type: 'weekly', target: 3, entries: [] } });
    expandFixDay(el);
    const first = el.shadowRoot.querySelector('#fixday-chips .day-chip');
    expect(first.dataset.iso).toBe(`${new Date().getFullYear()}-01-01`);
  });

  it('inserts a month-label divider at every calendar-month boundary the strip crosses', () => {
    const el = mount();
    el.open({ id: 'g1', title: 'X', tracking: { type: 'monthly', target: 4, entries: [] } });
    expandFixDay(el);
    const dividers = el.shadowRoot.querySelectorAll('#fixday-chips .day-divider');
    // ~120 days back spans at least 4 distinct calendar months, so at least
    // 4 dividers regardless of what "today" happens to be when this runs.
    expect(dividers.length).toBeGreaterThanOrEqual(4);
    dividers.forEach(d => expect(d.getAttribute('aria-hidden')).toBe('true'));
  });

  it('lands scrolled to the end of the strip (today), not the oldest day', () => {
    const el = mount();
    el.open({ id: 'g1', title: 'X', tracking: { type: 'monthly', target: 4, entries: [] } });
    const chips = el.shadowRoot.querySelector('#fixday-chips');
    // happy-dom doesn't compute real scrollWidth (always 0), so this just
    // asserts scrollLeft was actively set to track it, not left untouched.
    Object.defineProperty(chips, 'scrollWidth', { value: 999, configurable: true });
    expandFixDay(el);
    expect(chips.scrollLeft).toBe(999);
  });

  it('no heading text — just the icon button and the chip strip', () => {
    const el = mount();
    el.open({ id: 'g1', title: 'X', tracking: { type: 'weekly', target: 3, entries: [] } });
    expandFixDay(el);
    expect(el.shadowRoot.querySelector('#fixday-heading')).toBeNull();
    expect(el.shadowRoot.querySelector('#fixday-inline').querySelector('.picker-heading')).toBeNull();
  });

  it('is a real toggle — tapping again while expanded collapses it back, pressed state (aria-pressed) flips both ways', () => {
    const el = mount();
    el.open({ id: 'g1', title: 'X', tracking: { type: 'weekly', target: 3, entries: [] } });
    const toggle = el.shadowRoot.querySelector('#fixday-chip');
    expect(toggle.getAttribute('aria-pressed')).toBe('false');

    expandFixDay(el);
    expect(el.shadowRoot.querySelector('#fixday-inline').hidden).toBe(false);
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    expect(toggle.hidden).toBe(false); // still there, ready to collapse

    expandFixDay(el); // tap again — collapses
    expect(el.shadowRoot.querySelector('#fixday-inline').hidden).toBe(true);
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    expect(toggle.hidden).toBe(false); // stays visible, unlike type/target's reveal-once trigger
  });

  it('type/target and Fix-a-day are independent now — both can be expanded at the same time', () => {
    const el = mount();
    el.open({ id: 'g1', title: 'X', tracking: { type: 'weekly', target: 3, entries: [] } });
    el.shadowRoot.querySelector('#action-change-type-btn').click();
    expandFixDay(el);
    expect(el.shadowRoot.querySelector('#type-pills').hidden).toBe(false);
    expect(el.shadowRoot.querySelector('#fixday-inline').hidden).toBe(false);
  });

  it('marks the chip for an already-logged date as pressed', () => {
    const el = mount();
    const today = new Date();
    const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    el.open({ id: 'g1', title: 'X', tracking: { type: 'weekly', target: 3, entries: [iso] } });
    expandFixDay(el);
    const chips = [...el.shadowRoot.querySelectorAll('#fixday-chips .day-chip')];
    const todayChip = chips.find(c => c.dataset.iso === iso);
    expect(todayChip.getAttribute('aria-pressed')).toBe('true');
  });

  it('clicking a chip dispatches goal-entry-toggle with the goal and iso', () => {
    const el = mount();
    el.open({ id: 'g1', title: 'X', tracking: { type: 'weekly', target: 3, entries: [] } });
    expandFixDay(el);
    const events = [];
    el.addEventListener('goal-entry-toggle', e => events.push(e));
    const chip = el.shadowRoot.querySelector('#fixday-chips .day-chip');
    chip.click();
    expect(events).toHaveLength(1);
    expect(events[0].detail.goal.id).toBe('g1');
    expect(events[0].detail.iso).toBe(chip.dataset.iso);
  });

  it('clicking an already-logged chip flips aria-pressed back to false', () => {
    const el = mount();
    const today = new Date();
    const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    el.open({ id: 'g1', title: 'X', tracking: { type: 'weekly', target: 3, entries: [iso] } });
    expandFixDay(el);
    const chip = [...el.shadowRoot.querySelectorAll('#fixday-chips .day-chip')].find(c => c.dataset.iso === iso);
    chip.click();
    expect(chip.getAttribute('aria-pressed')).toBe('false');
  });

  it('is visible for an existing Avoid goal and spans 1 Jan → today, same as every other type', () => {
    const el = mount();
    el.open({ id: 'g1', title: 'X', tracking: { type: 'decreasing', target: 0, entries: [] } });
    expect(el.shadowRoot.querySelector('#fixday-chip').hidden).toBe(false);
    expandFixDay(el);
    expect(el.shadowRoot.querySelectorAll('#fixday-chips .day-chip')).toHaveLength(daysSoFarThisYear());
  });

  it('an Avoid goal\'s logged-day chip aria-label says "slipped", not "logged"', () => {
    const el = mount();
    const today = new Date();
    const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    el.open({ id: 'g1', title: 'X', tracking: { type: 'decreasing', target: 0, entries: [iso] } });
    expandFixDay(el);
    const chips = [...el.shadowRoot.querySelectorAll('#fixday-chips .day-chip')];
    const todayChip = chips.find(c => c.dataset.iso === iso);
    expect(todayChip.getAttribute('aria-label')).toContain('slipped');
    expect(todayChip.getAttribute('aria-label')).not.toContain('logged');
  });

  it('a weekly goal\'s logged-day chip aria-label still says "logged" (unaffected)', () => {
    const el = mount();
    const today = new Date();
    const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    el.open({ id: 'g1', title: 'X', tracking: { type: 'weekly', target: 3, entries: [iso] } });
    expandFixDay(el);
    const chips = [...el.shadowRoot.querySelectorAll('#fixday-chips .day-chip')];
    const todayChip = chips.find(c => c.dataset.iso === iso);
    expect(todayChip.getAttribute('aria-label')).toContain('logged');
  });

  it('an Avoid goal inverts pressed/highlighted: a clean (no entry) day is pressed by default, a slipped day is not', () => {
    const el = mount();
    const today = new Date();
    const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    el.open({ id: 'g1', title: 'X', tracking: { type: 'decreasing', target: 0, entries: [iso] } }); // today slipped
    expandFixDay(el);
    const chips = [...el.shadowRoot.querySelectorAll('#fixday-chips .day-chip')];
    const slippedChip = chips.find(c => c.dataset.iso === iso);
    const cleanChip = chips.find(c => c.dataset.iso !== iso);
    expect(slippedChip.getAttribute('aria-pressed')).toBe('false'); // the bad outcome reads as NOT pressed
    expect(cleanChip.getAttribute('aria-pressed')).toBe('true'); // the default/clean state reads as pressed
  });

  it('a weekly goal is unaffected by the Avoid inversion — an unlogged day stays unpressed', () => {
    const el = mount();
    el.open({ id: 'g1', title: 'X', tracking: { type: 'weekly', target: 3, entries: [] } });
    expandFixDay(el);
    const chip = el.shadowRoot.querySelector('#fixday-chips .day-chip');
    expect(chip.getAttribute('aria-pressed')).toBe('false');
  });

  it('on an Avoid goal, tapping a clean (pressed) chip logs a slip and clears the highlight', () => {
    const el = mount();
    el.open({ id: 'g1', title: 'X', tracking: { type: 'decreasing', target: 0, entries: [] } });
    expandFixDay(el);
    const chip = el.shadowRoot.querySelector('#fixday-chips .day-chip');
    expect(chip.getAttribute('aria-pressed')).toBe('true');
    chip.click();
    expect(chip.getAttribute('aria-pressed')).toBe('false');
    expect(el._goal.tracking.entries).toContain(chip.dataset.iso);
  });

  it('on an Avoid goal, tapping an already-slipped (unpressed) chip clears the slip and restores the highlight', () => {
    const el = mount();
    const today = new Date();
    const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    el.open({ id: 'g1', title: 'X', tracking: { type: 'decreasing', target: 0, entries: [iso] } });
    expandFixDay(el);
    const chip = [...el.shadowRoot.querySelectorAll('#fixday-chips .day-chip')].find(c => c.dataset.iso === iso);
    expect(chip.getAttribute('aria-pressed')).toBe('false');
    chip.click();
    expect(chip.getAttribute('aria-pressed')).toBe('true');
    expect(el._goal.tracking.entries).not.toContain(iso);
  });
});


describe('goal-dialog — reminder days (weekly only)', () => {
  function pill(el, type) {
    return el.shadowRoot.querySelector(`.type-pill[data-type="${type}"]`);
  }
  function dayChip(el, day) {
    return el.shadowRoot.querySelector(`.reminder-day-chip[data-day="${day}"]`);
  }
  function anyChip(el) {
    return el.shadowRoot.querySelector('#reminder-any-chip');
  }
  function block(el) {
    return el.shadowRoot.querySelector('#reminder-days-block');
  }

  it('is hidden for a new percentage-type goal, shown once weekly is selected', () => {
    const el = mount();
    el.open(null);
    expect(block(el).hidden).toBe(true);
    pill(el, 'weekly').click();
    expect(block(el).hidden).toBe(false);
  });

  it('is hidden for monthly and decreasing — weekly only', () => {
    const el = mount();
    el.open(null);
    pill(el, 'monthly').click();
    expect(block(el).hidden).toBe(true);
    pill(el, 'decreasing').click();
    expect(block(el).hidden).toBe(true);
  });

  it('renders all 7 day chips plus an Any chip, none pressed by default', () => {
    const el = mount();
    el.open(null);
    pill(el, 'weekly').click();
    const chips = [...el.shadowRoot.querySelectorAll('.reminder-day-chip')];
    expect(chips).toHaveLength(8);
    expect(chips.every(c => c.getAttribute('aria-pressed') === 'false')).toBe(true);
  });

  it('tapping a day chip toggles it on, tapping again toggles it off', () => {
    const el = mount();
    el.open(null);
    pill(el, 'weekly').click();
    dayChip(el, 'mon').click();
    expect(dayChip(el, 'mon').getAttribute('aria-pressed')).toBe('true');
    dayChip(el, 'mon').click();
    expect(dayChip(el, 'mon').getAttribute('aria-pressed')).toBe('false');
  });

  it('multiple days can be selected at once', () => {
    const el = mount();
    el.open(null);
    pill(el, 'weekly').click();
    dayChip(el, 'mon').click();
    dayChip(el, 'wed').click();
    dayChip(el, 'fri').click();
    expect(dayChip(el, 'mon').getAttribute('aria-pressed')).toBe('true');
    expect(dayChip(el, 'wed').getAttribute('aria-pressed')).toBe('true');
    expect(dayChip(el, 'fri').getAttribute('aria-pressed')).toBe('true');
    expect(dayChip(el, 'tue').getAttribute('aria-pressed')).toBe('false');
  });

  it('tapping Any clears any selected days; tapping a day clears Any — mutually exclusive', () => {
    const el = mount();
    el.open(null);
    pill(el, 'weekly').click();
    dayChip(el, 'mon').click();
    dayChip(el, 'wed').click();
    anyChip(el).click();
    expect(anyChip(el).getAttribute('aria-pressed')).toBe('true');
    expect(dayChip(el, 'mon').getAttribute('aria-pressed')).toBe('false');
    expect(dayChip(el, 'wed').getAttribute('aria-pressed')).toBe('false');

    dayChip(el, 'fri').click();
    expect(anyChip(el).getAttribute('aria-pressed')).toBe('false');
    expect(dayChip(el, 'fri').getAttribute('aria-pressed')).toBe('true');
  });

  it('tapping Any again toggles it back off', () => {
    const el = mount();
    el.open(null);
    pill(el, 'weekly').click();
    anyChip(el).click();
    expect(anyChip(el).getAttribute('aria-pressed')).toBe('true');
    anyChip(el).click();
    expect(anyChip(el).getAttribute('aria-pressed')).toBe('false');
  });

  function xLabel(el) {
    return el.shadowRoot.querySelector('#reminder-x-label');
  }
  const ALL_DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

  it('selecting all 7 specific days echoes Any as pressed, showing 7x', () => {
    const el = mount();
    el.open(null);
    pill(el, 'weekly').click();
    ALL_DAYS.forEach(d => dayChip(el, d).click());
    expect(anyChip(el).getAttribute('aria-pressed')).toBe('true');
    expect(xLabel(el).textContent).toBe('7x');
  });

  it('deselecting one of 7 selected days drops the Any echo back to bare x', () => {
    const el = mount();
    el.open(null);
    pill(el, 'weekly').click();
    ALL_DAYS.forEach(d => dayChip(el, d).click());
    dayChip(el, 'wed').click(); // back down to 6
    expect(anyChip(el).getAttribute('aria-pressed')).toBe('false');
    expect(xLabel(el).textContent).toBe('x');
    // The other 6 days stay individually selected — only the echo clears.
    expect(dayChip(el, 'mon').getAttribute('aria-pressed')).toBe('true');
    expect(dayChip(el, 'wed').getAttribute('aria-pressed')).toBe('false');
  });

  it('bumping Any up to 7x echoes every day chip as pressed', () => {
    const el = mount();
    el.open(null);
    pill(el, 'weekly').click();
    anyChip(el).click(); // 1x
    const up = el.shadowRoot.querySelector('#reminder-mini-up');
    for (let i = 0; i < 6; i++) up.click(); // 1x -> 7x
    expect(xLabel(el).textContent).toBe('7x');
    ALL_DAYS.forEach(d => expect(dayChip(el, d).getAttribute('aria-pressed')).toBe('true'));
  });

  it('stepping Any back down from 7x clears the echoed day highlights', () => {
    const el = mount();
    el.open(null);
    pill(el, 'weekly').click();
    anyChip(el).click();
    const up = el.shadowRoot.querySelector('#reminder-mini-up');
    const down = el.shadowRoot.querySelector('#reminder-mini-down');
    for (let i = 0; i < 6; i++) up.click(); // 7x
    down.click(); // 6x
    expect(xLabel(el).textContent).toBe('6x');
    ALL_DAYS.forEach(d => expect(dayChip(el, d).getAttribute('aria-pressed')).toBe('false'));
  });

  it('a new goal created with days selected includes reminderDays in goal-created', () => {
    const el = mount();
    el.open(null);
    pill(el, 'weekly').click();
    dayChip(el, 'mon').click();
    dayChip(el, 'fri').click();
    const events = [];
    el.addEventListener('goal-created', e => events.push(e));
    el.shadowRoot.querySelector('#input').value = 'Gym';
    el.shadowRoot.querySelector('#input').dispatchEvent(new Event('blur'));
    expect(events).toHaveLength(1);
    expect(events[0].detail.tracking.reminderDays).toEqual(['mon', 'fri']);
  });

  it('a new goal created without ever touching the picker omits reminderDays entirely', () => {
    const el = mount();
    el.open(null);
    pill(el, 'weekly').click();
    const events = [];
    el.addEventListener('goal-created', e => events.push(e));
    el.shadowRoot.querySelector('#input').value = 'Gym';
    el.shadowRoot.querySelector('#input').dispatchEvent(new Event('blur'));
    expect(events[0].detail.tracking).not.toHaveProperty('reminderDays');
  });

  it('an existing weekly goal with no reminderDays yet shows nothing selected (opt-in default)', () => {
    const el = mount();
    el.open({ id: 'g1', title: 'Gym', tracking: { type: 'weekly', value: 0, target: 3, entries: [] } });
    el.shadowRoot.querySelector('#action-change-type-btn').click();
    expect(block(el).hidden).toBe(false);
    expect(dayChip(el, 'mon').getAttribute('aria-pressed')).toBe('false');
    expect(anyChip(el).getAttribute('aria-pressed')).toBe('false');
  });

  it('an existing weekly goal seeds the chip row from its stored reminderDays', () => {
    const el = mount();
    el.open({ id: 'g1', title: 'Gym', tracking: { type: 'weekly', value: 0, target: 3, entries: [], reminderDays: ['tue', 'thu'] } });
    el.shadowRoot.querySelector('#action-change-type-btn').click();
    expect(dayChip(el, 'tue').getAttribute('aria-pressed')).toBe('true');
    expect(dayChip(el, 'thu').getAttribute('aria-pressed')).toBe('true');
    expect(dayChip(el, 'mon').getAttribute('aria-pressed')).toBe('false');
  });

  it('tapping a day chip on an existing goal commits immediately via goal-tracking-changed', () => {
    const el = mount();
    el.open({ id: 'g1', title: 'Gym', tracking: { type: 'weekly', value: 0, target: 3, entries: [] } });
    el.shadowRoot.querySelector('#action-change-type-btn').click();
    const events = [];
    el.addEventListener('goal-tracking-changed', e => events.push(e));
    dayChip(el, 'sat').click();
    expect(events).toHaveLength(1);
    expect(events[0].detail.tracking.reminderDays).toEqual(['sat']);
  });

  it('tapping Any on an existing goal commits reminderDays: "any"', () => {
    const el = mount();
    el.open({ id: 'g1', title: 'Gym', tracking: { type: 'weekly', value: 0, target: 3, entries: [] } });
    el.shadowRoot.querySelector('#action-change-type-btn').click();
    const events = [];
    el.addEventListener('goal-tracking-changed', e => events.push(e));
    anyChip(el).click();
    expect(events[0].detail.tracking.reminderDays).toBe('any');
  });

  it('switching type away from weekly and back preserves the previously-set reminderDays', () => {
    const el = mount();
    el.open({ id: 'g1', title: 'Gym', tracking: { type: 'weekly', value: 0, target: 3, entries: [], reminderDays: ['wed'] } });
    el.shadowRoot.querySelector('#action-change-type-btn').click();
    pill(el, 'percentage').click(); // switch away
    pill(el, 'weekly').click(); // switch back
    expect(dayChip(el, 'wed').getAttribute('aria-pressed')).toBe('true');
  });

  it('each day chip has an aria-label naming its full weekday abbreviation', () => {
    const el = mount();
    el.open(null);
    pill(el, 'weekly').click();
    expect(dayChip(el, 'mon').getAttribute('aria-label')).toBe('Mon');
    expect(dayChip(el, 'thu').getAttribute('aria-label')).toBe('Thu');
  });

  it('has no visible label row — the group is named for a11y only, via aria-label', () => {
    const el = mount();
    el.open(null);
    pill(el, 'weekly').click();
    expect(el.shadowRoot.querySelector('#reminder-days-label')).toBeNull();
    expect(el.shadowRoot.querySelector('#reminder-day-group').getAttribute('aria-label')).toBe('Scheduled days');
  });

  it('sits directly after the type pills, ahead of the target stepper, in document order', () => {
    const el = mount();
    el.open(null);
    pill(el, 'weekly').click();
    const typeField = el.shadowRoot.querySelector('.type-field');
    const order = [...typeField.children].map(c => c.id || c.className);
    expect(order.indexOf('reminder-days-block')).toBeLessThan(order.indexOf('target-block'));
  });

  it('the standalone target stepper never shows for weekly — the x chip carries the count instead', () => {
    const el = mount();
    el.open(null);
    pill(el, 'weekly').click();
    expect(el.shadowRoot.querySelector('#target-block').hidden).toBe(true);
    expect(el.shadowRoot.querySelector('#reminder-mini-stepper').classList.contains('is-inactive')).toBe(true);
  });

  it('picking a specific day keeps the mini-stepper hidden — the day count stands in for it', () => {
    const el = mount();
    el.open(null);
    pill(el, 'weekly').click();
    dayChip(el, 'mon').click();
    expect(el.shadowRoot.querySelector('#target-block').hidden).toBe(true);
    expect(el.shadowRoot.querySelector('#reminder-mini-stepper').classList.contains('is-inactive')).toBe(true);
  });

  it('the selected-day count drives the target directly, live as each day is toggled', () => {
    const el = mount();
    el.open({ id: 'g1', title: 'Gym', tracking: { type: 'weekly', value: 0, target: 3, entries: [] } });
    el.shadowRoot.querySelector('#action-change-type-btn').click();
    const events = [];
    el.addEventListener('goal-tracking-changed', e => events.push(e));
    dayChip(el, 'mon').click();
    expect(events[0].detail.tracking.target).toBe(1);
    dayChip(el, 'wed').click();
    expect(events[1].detail.tracking.target).toBe(2);
    dayChip(el, 'mon').click(); // deselect
    expect(events[2].detail.tracking.target).toBe(1);
  });

  it('deselecting every picked day leaves no stepper visible', () => {
    const el = mount();
    el.open(null);
    pill(el, 'weekly').click();
    dayChip(el, 'mon').click();
    dayChip(el, 'mon').click(); // deselect the only picked day
    expect(el.shadowRoot.querySelector('#target-block').hidden).toBe(true);
    expect(el.shadowRoot.querySelector('#reminder-mini-stepper').classList.contains('is-inactive')).toBe(true);
  });

  it('activating x after picking specific days keeps their day-derived count, not the 1x first-activation default', () => {
    const el = mount();
    el.open(null);
    pill(el, 'weekly').click();
    dayChip(el, 'mon').click();
    dayChip(el, 'wed').click();
    dayChip(el, 'fri').click(); // day-derived target now 3
    anyChip(el).click(); // reminderDays was already an array (not undefined) — not a first-ever activation
    expect(el.shadowRoot.querySelector('#reminder-x-label').textContent).toBe('3x');
  });

  it('Flexible mode reveals the inline mini-stepper, defaulting to 1x on first-ever activation', () => {
    const el = mount();
    el.open(null);
    pill(el, 'weekly').click();
    anyChip(el).click();
    expect(el.shadowRoot.querySelector('#target-block').hidden).toBe(true);
    expect(el.shadowRoot.querySelector('#reminder-mini-stepper').classList.contains('is-inactive')).toBe(false);
    expect(el.shadowRoot.querySelector('#reminder-x-label').textContent).toBe('1x');
  });

  it('deactivating x and reactivating it again (no day picked in between) keeps its last count, not the 1x default', () => {
    const el = mount();
    el.open(null);
    pill(el, 'weekly').click();
    anyChip(el).click(); // 1x, first-ever activation
    el.shadowRoot.querySelector('#reminder-mini-up').click(); // 2x
    el.shadowRoot.querySelector('#reminder-mini-up').click(); // 3x
    anyChip(el).click(); // deactivate
    expect(el.shadowRoot.querySelector('#reminder-x-label').textContent).toBe('x');
    anyChip(el).click(); // reactivate — not first-ever, keeps 3
    expect(el.shadowRoot.querySelector('#reminder-x-label').textContent).toBe('3x');
  });

  it('switching from Flexible to specific days hides the mini-stepper again', () => {
    const el = mount();
    el.open(null);
    pill(el, 'weekly').click();
    anyChip(el).click();
    expect(el.shadowRoot.querySelector('#reminder-mini-stepper').classList.contains('is-inactive')).toBe(false);
    dayChip(el, 'tue').click();
    expect(el.shadowRoot.querySelector('#reminder-mini-stepper').classList.contains('is-inactive')).toBe(true);
    expect(el.shadowRoot.querySelector('#reminder-x-label').textContent).toBe('x');
  });

  it('monthly and Avoid keep the stepper regardless — the day-derived target only applies to weekly', () => {
    const el = mount();
    el.open(null);
    pill(el, 'monthly').click();
    expect(el.shadowRoot.querySelector('#target-block').hidden).toBe(false);
    pill(el, 'decreasing').click();
    expect(el.shadowRoot.querySelector('#target-block').hidden).toBe(false);
  });
});

describe('goal-dialog — tracking summary (existing goals only)', () => {
  // 2026-08-12 is a Wednesday — matches the fixture week used throughout
  // frequency-urgency.test.js/upcoming.test.js. percentValue is a
  // recency-weighted average over multiple periods, not a naive fraction,
  // so these expected numbers come from actually running the real
  // computation (see the node verification in the session that added
  // this), not hand math.
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 7, 12));
  });
  afterEach(() => { vi.useRealTimers(); });

  function summary(el) {
    return el.shadowRoot.querySelector('#tracking-summary');
  }

  it('is hidden for a brand-new goal — nothing yet to summarise', () => {
    const el = mount();
    el.open(null);
    expect(summary(el).hidden).toBe(true);
  });

  it('percentage: "P: N% complete"', () => {
    const el = mount();
    el.open({ id: '1', title: 'Read a book', tracking: { type: 'percentage', value: 60 } });
    expect(summary(el).hidden).toBe(false);
    expect(summary(el).textContent).toBe('P: 60% complete');
  });

  it('weekly (Any/unconfigured): "W: N of target/week at P%"', () => {
    const el = mount();
    el.open({ id: '1', title: 'Gym', tracking: { type: 'weekly', target: 7, value: 0, entries: ['2026-08-10', '2026-08-11', '2026-08-12'] } });
    expect(summary(el).textContent).toBe('W: 3 of 7/week at 12%');
  });

  it('monthly: "W: N of target/month at P%"', () => {
    const el = mount();
    const entries = ['2026-08-01', '2026-08-05'];
    el.open({ id: '1', title: 'Date night', tracking: { type: 'monthly', target: 14, value: 0, entries } });
    expect(summary(el).textContent).toBe('W: 2 of 14/month at 6%');
  });

  it('decreasing, "week" allowance: "A: N of target allowed/week at P%"', () => {
    const el = mount();
    el.open({ id: '1', title: 'No soda', tracking: { type: 'decreasing', target: 2, value: 100, entries: [] } });
    expect(summary(el).textContent).toBe('A: 0 of 2 allowed/week at 100%');
  });

  it('weekly with specific reminderDays: renders "D: " plus the day strip plus "at P%", not a plain count', () => {
    const el = mount();
    el.open({
      id: '1', title: 'Gym', tracking: {
        type: 'weekly', target: 3, value: 0, entries: ['2026-08-11'], reminderDays: ['mon', 'wed', 'fri'],
      },
    });
    const el2 = summary(el);
    expect(el2.textContent).toMatch(/^D: /);
    expect(el2.querySelector('.day-strip')).not.toBeNull();
    expect(el2.querySelectorAll('.day-slot')).toHaveLength(7);
    expect(el2.textContent).toContain('%'); // the "at P%" suffix is present alongside the strip
  });

  it('the day strip exposes per-day state to non-sighted users via role="img" + aria-label, not just colour', () => {
    const el = mount();
    el.open({
      id: '1', title: 'Gym', tracking: {
        type: 'weekly', target: 3, value: 0, entries: ['2026-08-11'], reminderDays: ['mon', 'wed', 'fri'],
      },
    });
    const strip = summary(el).querySelector('.day-strip');
    expect(strip.getAttribute('role')).toBe('img');
    // 2026-08-12 is a Wednesday: Mon missed, Tue an unscheduled log, Wed/Fri
    // pending, Thu/Sat/Sun blank (see scheduledDayStates in
    // frequency-urgency.js for the exact rules).
    const label = strip.getAttribute('aria-label');
    expect(label).toContain('Mon: missed');
    expect(label).toContain('Tue: logged, not scheduled');
    expect(label).toContain('Wed: scheduled');
    expect(label).toContain('Thu: not scheduled');
  });

  it('refreshes live when Fix-a-day toggles today\'s own entry', () => {
    const el = mount();
    el.open({ id: '1', title: 'Gym', tracking: { type: 'weekly', target: 7, value: 0, entries: [] } });
    expect(summary(el).textContent).toBe('W: 0 of 7/week at 0%');

    el.shadowRoot.querySelector('#action-change-type-btn').click();
    el.shadowRoot.querySelector('#fixday-chip').click();
    const todayChip = el.shadowRoot.querySelector('.day-chip[data-iso="2026-08-12"]');
    todayChip.click(); // logs today
    expect(summary(el).textContent).toBe('W: 1 of 7/week at 4%');
  });

  it('countdown: "T: Nd left at P%"', () => {
    const el = mount();
    el.open({ id: '1', title: 'Wedding', dueDate: '2026-12-31', tracking: { type: 'countdown', startDate: '2026-01-01' } });
    expect(summary(el).textContent).toBe('T: 141d left at 61%');
  });

  it('refreshes live when the target stepper is bumped on an existing goal — a general fix, not countdown-specific (regression: this used to stay stale until the next unrelated render)', () => {
    const el = mount();
    el.open({ id: '1', title: 'Date night', tracking: { type: 'monthly', target: 14, value: 0, entries: ['2026-08-01', '2026-08-05'] } });
    expect(summary(el).textContent).toBe('W: 2 of 14/month at 6%');

    el.shadowRoot.querySelector('#action-change-type-btn').click();
    el.shadowRoot.querySelector('#target-up').click(); // 14 -> 15
    expect(summary(el).textContent).toBe('W: 2 of 15/month at 5%');
  });

});

describe('goal-dialog — edits reach the analytics tabs', () => {
  // The dialog keeps its own copy of the record and the analytics pages
  // render straight off it; the store round-trip does not come back while
  // the dialog is open. Anything emitted upward has to land on that copy too.
  const goal = () => ({ id: 'g1', title: 'Run', dueDate: '2026-11-01', tracking: { type: 'weekly', target: 3, entries: [] } });

  it('a new deadline is what the analytics tab sees, not the one it opened with', () => {
    const el = mount();
    el.open(goal());
    const input = el.shadowRoot.querySelector('#duedate-input');
    input.value = '2026-12-24';
    input.dispatchEvent(new Event('change', { bubbles: true }));
    el._modal.dispatchEvent(new CustomEvent('modal-tab-change', { detail: { index: 1 } }));
    expect(el.shadowRoot.querySelector('#analytics').goal.dueDate).toBe('2026-12-24');
  });

  it('clearing the deadline propagates too', () => {
    const el = mount();
    el.open(goal());
    el.shadowRoot.querySelector('#duedate-clear').click();
    el._modal.dispatchEvent(new CustomEvent('modal-tab-change', { detail: { index: 1 } }));
    expect(el.shadowRoot.querySelector('#analytics').goal.dueDate).toBeUndefined();
  });

  it('a renamed goal shows its new title on the analytics pages', () => {
    const el = mount();
    el.open(goal());
    const input = el.shadowRoot.querySelector('#input');
    input.value = 'Run a marathon';
    input.dispatchEvent(new Event('blur', { bubbles: true }));
    el._modal.dispatchEvent(new CustomEvent('modal-tab-change', { detail: { index: 1 } }));
    expect(el.shadowRoot.querySelector('#analytics').goal.title).toBe('Run a marathon');
  });
});

describe('goal-dialog — analytics tabs', () => {
  it('a new/unsaved draft gets tabCount 0 — no data yet for any analytics page', () => {
    const el = mount();
    el.open(null);
    expect(el._modal.tabCount).toBe(0);
  });

  it('an existing weekly goal (not every-day) gets 1 + 3 — no Streaks for this target', () => {
    // Streaks only exists for target 7 ("every day") or decreasing — a
    // non-daily cadence's logged days are never on adjacent calendar days
    // by design, so the page would have nothing to ever show. See
    // pagesFor's own comment.
    const el = mount();
    el.open({ id: '1', title: 'Run', tracking: { type: 'weekly', target: 3, value: 0, entries: [] } });
    expect(el._modal.tabCount).toBe(4); // edit, overview, score, activity
  });

  it('an existing weekly goal at target 7 ("every day") gets the full 1 + 4, Streaks included', () => {
    const el = mount();
    el.open({ id: '1', title: 'Run daily', tracking: { type: 'weekly', target: 7, value: 0, entries: [] } });
    expect(el._modal.tabCount).toBe(5); // edit, overview, score, activity, streaks
  });

  it('an existing percentage goal gets 1 + 2 — no score page, no streaks, for this type', () => {
    const el = mount();
    el.open({ id: '1', title: 'Ship it', tracking: { type: 'percentage', value: 50 } });
    expect(el._modal.tabCount).toBe(3); // edit, overview, activity
  });

  it('an existing countdown goal gets 1 + 1 — analytics has only its own overview page', () => {
    const el = mount();
    el.open({ id: '1', title: 'Wedding', dueDate: '2026-12-31', tracking: { type: 'countdown', startDate: '2026-01-01' } });
    expect(el._modal.tabCount).toBe(2);
  });

  it('a saved goal opens on Overview (tab 1), not the edit form', () => {
    // Once a goal is set up there is little left to change in the form, and
    // today's entry is logged on the row — so opening a goal is far more
    // often "how am I doing" than "edit this".
    const el = mount();
    el.open({ id: '1', title: 'Run', tracking: { type: 'weekly', target: 3, value: 0, entries: [] } });
    expect(el._modal.activeTab).toBe(1);
    expect(el.shadowRoot.querySelector('#view-main').hidden).toBe(true);
    expect(el.shadowRoot.querySelector('#view-analytics').hidden).toBe(false);
    expect(el.shadowRoot.querySelector('#analytics').activePage).toBe(0);
  });

  it('a new goal still opens on the edit form — it has no analytics at all', () => {
    const el = mount();
    el.open(null);
    expect(el._modal.activeTab).toBe(0);
    expect(el._modal.tabCount).toBe(0);
    expect(el.shadowRoot.querySelector('#view-main').hidden).toBe(false);
    expect(el.shadowRoot.querySelector('#view-analytics').hidden).toBe(true);
  });

  it('does not put the caret in the title field when opening on Overview', () => {
    // Focusing it would raise the on-screen keyboard over a page that exists
    // to be read.
    const el = mount();
    el.open({ id: '1', title: 'Run', tracking: { type: 'weekly', target: 3, value: 0, entries: [] } });
    expect(el.shadowRoot.activeElement).not.toBe(el.shadowRoot.querySelector('#input'));
  });

  it('a modal-tab-change to index 0 shows the edit form', () => {
    const el = mount();
    el.open({ id: '1', title: 'Run', tracking: { type: 'weekly', target: 3, value: 0, entries: [] } });
    el._modal.dispatchEvent(new CustomEvent('modal-tab-change', { detail: { index: 1 } }));
    el._modal.dispatchEvent(new CustomEvent('modal-tab-change', { detail: { index: 0 } }));
    expect(el.shadowRoot.querySelector('#view-main').hidden).toBe(false);
    expect(el.shadowRoot.querySelector('#view-analytics').hidden).toBe(true);
  });

  it('a modal-tab-change to index >= 1 shows analytics with the right goal and page', () => {
    const el = mount();
    const goal = { id: '1', title: 'Run', tracking: { type: 'weekly', target: 3, value: 0, entries: [] } };
    el.open(goal);
    el._modal.dispatchEvent(new CustomEvent('modal-tab-change', { detail: { index: 2 } })); // overview(1), score(2)
    expect(el.shadowRoot.querySelector('#view-main').hidden).toBe(true);
    expect(el.shadowRoot.querySelector('#view-analytics').hidden).toBe(false);
    const analytics = el.shadowRoot.querySelector('#analytics');
    expect(analytics.goal).toBe(el._goal);
    expect(analytics.activePage).toBe(1); // index 2 - 1
  });

  it('the analytics footer\'s Edit button returns to tab 0 and the edit form', () => {
    const el = mount();
    el.open({ id: '1', title: 'Run', tracking: { type: 'weekly', target: 3, value: 0, entries: [] } });
    el._modal.dispatchEvent(new CustomEvent('modal-tab-change', { detail: { index: 1 } }));
    expect(el.shadowRoot.querySelector('#view-analytics').hidden).toBe(false);

    el.shadowRoot.querySelector('#analytics-edit-btn').click();
    expect(el._modal.activeTab).toBe(0);
    expect(el.shadowRoot.querySelector('#view-main').hidden).toBe(false);
    expect(el.shadowRoot.querySelector('#view-analytics').hidden).toBe(true);
  });

  it('the analytics footer\'s Close button closes the dialog', () => {
    const el = mount();
    el.open({ id: '1', title: 'Run', tracking: { type: 'weekly', target: 3, value: 0, entries: [] } });
    const modal = el.shadowRoot.querySelector('#modal');
    el._modal.dispatchEvent(new CustomEvent('modal-tab-change', { detail: { index: 1 } }));
    el.shadowRoot.querySelector('#analytics-close').click();
    expect(modal.close).toHaveBeenCalled();
  });

  it('re-opening resets to Overview even if a prior session left it on another tab', () => {
    const el = mount();
    el.open({ id: '1', title: 'Run', tracking: { type: 'weekly', target: 3, value: 0, entries: [] } });
    el._modal.dispatchEvent(new CustomEvent('modal-tab-change', { detail: { index: 3 } }));
    el.open({ id: '2', title: 'Read', tracking: { type: 'monthly', target: 2, value: 0, entries: [] } });
    expect(el._modal.activeTab).toBe(1);
    expect(el.shadowRoot.querySelector('#analytics').activePage).toBe(0);
  });
});

describe('goal-dialog — Fix a day for percentage goals', () => {
  const open = (history = [], value = 0) => {
    const el = mount();
    el.open({ id: 'g1', title: 'X', tracking: { type: 'percentage', value, history } });
    el.shadowRoot.querySelector('#fixday-chip').click();
    return el;
  };

  it('shows the value recorded on that day, and offers to remove it', () => {
    const el = open([{ date: '2026-05-10', value: 45 }]);
    el.shadowRoot.querySelector('#fixpct-date').value = '2026-05-10';
    el.shadowRoot.querySelector('#fixpct-date').dispatchEvent(new Event('change'));
    expect(el.shadowRoot.querySelector('#fixpct-value').value).toBe('45');
    expect(el.shadowRoot.querySelector('#fixpct-clear').hidden).toBe(false);
    expect(el.shadowRoot.querySelector('#fixpct-hint').textContent).toMatch(/Recorded/i);
  });

  it('carries the last earlier value forward for a day with no record, and says so', () => {
    const el = open([{ date: '2026-04-12', value: 30 }]);
    el.shadowRoot.querySelector('#fixpct-date').value = '2026-05-10';
    el.shadowRoot.querySelector('#fixpct-date').dispatchEvent(new Event('change'));
    expect(el.shadowRoot.querySelector('#fixpct-value').value).toBe('30');
    // Clearing is offered only for a day that owns a record — otherwise there
    // is nothing to remove and the button would be a no-op.
    expect(el.shadowRoot.querySelector('#fixpct-clear').hidden).toBe(true);
    expect(el.shadowRoot.querySelector('#fixpct-hint').textContent).toMatch(/carried over/i);
  });

  it('emits a dated percentage when the value is committed', () => {
    const el = open([{ date: '2026-04-12', value: 30 }]);
    const events = [];
    el.addEventListener('goal-percent-set', e => events.push(e.detail));
    el.shadowRoot.querySelector('#fixpct-date').value = '2026-05-10';
    el.shadowRoot.querySelector('#fixpct-date').dispatchEvent(new Event('change'));
    el.shadowRoot.querySelector('#fixpct-value').value = '55';
    el.shadowRoot.querySelector('#fixpct-value').dispatchEvent(new Event('change'));
    expect(events).toHaveLength(1);
    expect(events[0].iso).toBe('2026-05-10');
    expect(events[0].percent).toBe(55);
  });

  it('emits a clear for the selected day', () => {
    const el = open([{ date: '2026-05-10', value: 45 }]);
    const events = [];
    el.addEventListener('goal-percent-clear', e => events.push(e.detail));
    el.shadowRoot.querySelector('#fixpct-date').value = '2026-05-10';
    el.shadowRoot.querySelector('#fixpct-date').dispatchEvent(new Event('change'));
    el.shadowRoot.querySelector('#fixpct-clear').click();
    expect(events).toHaveLength(1);
    expect(events[0].iso).toBe('2026-05-10');
  });

  it('clamps an out-of-range value rather than storing it', () => {
    const el = open([]);
    const events = [];
    el.addEventListener('goal-percent-set', e => events.push(e.detail));
    el.shadowRoot.querySelector('#fixpct-value').value = '999';
    el.shadowRoot.querySelector('#fixpct-value').dispatchEvent(new Event('change'));
    expect(events[0].percent).toBe(100);
  });

  it('reaches back to 1 January rather than a rolling window, since the first record anchors the ramp', () => {
    const el = open([{ date: '2026-05-10', value: 45 }]);
    expect(el.shadowRoot.querySelector('#fixpct-date').min).toMatch(/-01-01$/);
  });
});

describe('goal-dialog — Fix a day in the analytics footer', () => {
  function enterAnalytics(el) {
    el._modal.dispatchEvent(new CustomEvent('modal-tab-change', { detail: { index: 1 } }));
  }
  function expandFixDayOv(el) {
    el.shadowRoot.querySelector('#fixday-ov-chip').click();
  }

  it('the toggle is hidden on a countdown goal\'s Overview — nothing backfillable for that type', () => {
    const el = mount();
    el.open({ id: 'g1', title: 'Wedding', dueDate: '2026-12-31', tracking: { type: 'countdown', startDate: '2026-01-01' } });
    enterAnalytics(el);
    expect(el.shadowRoot.querySelector('#fixday-ov-chip').hidden).toBe(true);
  });

  it('the toggle is visible (collapsed) for an existing frequency goal\'s Overview', () => {
    const el = mount();
    el.open({ id: 'g1', title: 'Run', tracking: { type: 'weekly', target: 3, entries: [] } });
    expect(el.shadowRoot.querySelector('#fixday-ov-chip').hidden).toBe(false); // opens straight onto Overview
    expect(el.shadowRoot.querySelector('#fixday-ov-panel').hidden).toBe(true);
  });

  it('tapping the toggle reveals the day-chip strip, matching the edit view\'s own span', () => {
    const el = mount();
    el.open({ id: 'g1', title: 'Run', tracking: { type: 'weekly', target: 3, entries: [] } });
    expandFixDayOv(el);
    expect(el.shadowRoot.querySelector('#fixday-ov-panel').hidden).toBe(false);
    expect(el.shadowRoot.querySelector('#fixday-ov-chip').getAttribute('aria-pressed')).toBe('true');
    expect(el.shadowRoot.querySelector('#fixday-ov-chips').hidden).toBe(false);
    expect(el.shadowRoot.querySelector('#fixpct-ov-row').hidden).toBe(true);
    expect(el.shadowRoot.querySelectorAll('#fixday-ov-chips .day-chip').length).toBeGreaterThan(0);
  });

  it('for a percentage goal, reveals the date/value row instead of chips', () => {
    const el = mount();
    el.open({ id: 'g1', title: 'Ship it', tracking: { type: 'percentage', value: 40 } });
    expandFixDayOv(el);
    expect(el.shadowRoot.querySelector('#fixpct-ov-row').hidden).toBe(false);
    expect(el.shadowRoot.querySelector('#fixday-ov-chips').hidden).toBe(true);
  });

  it('is a real toggle — tapping again collapses it, aria-pressed flips both ways', () => {
    const el = mount();
    el.open({ id: 'g1', title: 'Run', tracking: { type: 'weekly', target: 3, entries: [] } });
    const toggle = el.shadowRoot.querySelector('#fixday-ov-chip');
    expandFixDayOv(el);
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    expandFixDayOv(el);
    expect(el.shadowRoot.querySelector('#fixday-ov-panel').hidden).toBe(true);
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
  });

  it('stays available across every analytics page, with one shared expand state', () => {
    const el = mount();
    el.open({ id: 'g1', title: 'Run daily', tracking: { type: 'weekly', target: 7, entries: [] } });
    expandFixDayOv(el);
    // Switch to Score, then Streaks — the panel and the toggle's pressed
    // state must survive, since this is shared footer chrome, not
    // per-page content.
    el._modal.dispatchEvent(new CustomEvent('modal-tab-change', { detail: { index: 2 } }));
    expect(el.shadowRoot.querySelector('#fixday-ov-chip').hidden).toBe(false);
    expect(el.shadowRoot.querySelector('#fixday-ov-panel').hidden).toBe(false);
    el._modal.dispatchEvent(new CustomEvent('modal-tab-change', { detail: { index: 4 } }));
    expect(el.shadowRoot.querySelector('#fixday-ov-panel').hidden).toBe(false);
  });

  it('clicking a chip dispatches goal-entry-toggle and updates this._goal', () => {
    const el = mount();
    el.open({ id: 'g1', title: 'Run', tracking: { type: 'weekly', target: 3, entries: [] } });
    expandFixDayOv(el);
    const events = [];
    el.addEventListener('goal-entry-toggle', e => events.push(e));
    const chip = el.shadowRoot.querySelector('#fixday-ov-chips .day-chip');
    chip.click();
    expect(events).toHaveLength(1);
    expect(events[0].detail.iso).toBe(chip.dataset.iso);
    expect(el._goal.tracking.entries).toContain(chip.dataset.iso);
    expect(chip.getAttribute('aria-pressed')).toBe('true');
  });

  it('a chip tap immediately refreshes the live analytics page — not just the chip itself', () => {
    // The whole point of moving fix-a-day into the footer rather than
    // leaving it inline: a correction should be visible in the stats
    // without switching tabs away and back.
    const el = mount();
    el.open({ id: 'g1', title: 'Run', tracking: { type: 'weekly', target: 3, entries: [] } });
    expandFixDayOv(el);
    const chip = el.shadowRoot.querySelector('#fixday-ov-chips .day-chip');
    chip.click();
    expect(el.shadowRoot.querySelector('#analytics').goal.tracking.entries).toContain(chip.dataset.iso);
  });

  it('emits a dated percentage when the value is committed, and refreshes analytics', () => {
    const el = mount();
    el.open({ id: 'g1', title: 'Ship it', tracking: { type: 'percentage', value: 0, history: [] } });
    expandFixDayOv(el);
    const events = [];
    el.addEventListener('goal-percent-set', e => events.push(e.detail));
    el.shadowRoot.querySelector('#fixpct-ov-date').value = '2026-05-10';
    el.shadowRoot.querySelector('#fixpct-ov-date').dispatchEvent(new Event('change'));
    el.shadowRoot.querySelector('#fixpct-ov-value').value = '55';
    el.shadowRoot.querySelector('#fixpct-ov-value').dispatchEvent(new Event('change'));
    expect(events).toHaveLength(1);
    expect(events[0].iso).toBe('2026-05-10');
    expect(events[0].percent).toBe(55);
    expect(el.shadowRoot.querySelector('#analytics').goal.tracking.history).toContainEqual({ date: '2026-05-10', value: 55 });
  });

  it('emits a clear for the selected day', () => {
    const el = mount();
    el.open({ id: 'g1', title: 'Ship it', tracking: { type: 'percentage', value: 0, history: [{ date: '2026-05-10', value: 45 }] } });
    expandFixDayOv(el);
    const events = [];
    el.addEventListener('goal-percent-clear', e => events.push(e.detail));
    el.shadowRoot.querySelector('#fixpct-ov-date').value = '2026-05-10';
    el.shadowRoot.querySelector('#fixpct-ov-date').dispatchEvent(new Event('change'));
    el.shadowRoot.querySelector('#fixpct-ov-clear').click();
    expect(events).toHaveLength(1);
    expect(events[0].iso).toBe('2026-05-10');
  });

  it('lands scrolled to the end of the strip (today) on this dialog\'s first-ever reveal', () => {
    const el = mount();
    el.open({ id: 'g1', title: 'Run', tracking: { type: 'weekly', target: 3, entries: [] } });
    const chips = el.shadowRoot.querySelector('#fixday-ov-chips');
    Object.defineProperty(chips, 'scrollWidth', { value: 999, configurable: true });
    expandFixDayOv(el);
    expect(chips.scrollLeft).toBe(999);
  });

  it('a scroll position set in the analytics footer survives collapsing and reopening it', () => {
    // happy-dom reports 0 for both scrollWidth and clientWidth on a real
    // layout, which collapses the fraction maths to a no-op — stubbed here
    // to concrete values so capturing/restoring a mid-strip position is
    // actually exercised, the same workaround the existing "lands scrolled
    // to the end" test above already uses for scrollWidth alone.
    const el = mount();
    el.open({ id: 'g1', title: 'Run', tracking: { type: 'weekly', target: 3, entries: [] } });
    const chips = el.shadowRoot.querySelector('#fixday-ov-chips');
    Object.defineProperty(chips, 'scrollWidth', { value: 1000, configurable: true });
    Object.defineProperty(chips, 'clientWidth', { value: 200, configurable: true });
    expandFixDayOv(el);
    chips.scrollLeft = 400; // simulate the user scrolling back to an older day
    expandFixDayOv(el); // collapse — captures the fraction (400 / (1000-200) = 0.5)
    expandFixDayOv(el); // reopen — re-applies it (0.5 * 800 = 400)
    expect(el.shadowRoot.querySelector('#fixday-ov-chips').scrollLeft).toBe(400);
  });

  it('a scroll position set in the analytics footer carries over to the edit view\'s own strip, and back', () => {
    // Both strips show the identical 1 Jan → today span at the identical
    // chip size, so the remembered fraction transfers exactly between
    // them — see _captureFixDayScroll/_applyFixDayScroll's own note.
    // Stubbed to concrete, non-zero dimensions on both containers — see
    // the test above for why happy-dom's real (always-0) layout can't
    // exercise this.
    const el = mount();
    el.open({ id: 'g1', title: 'Run', tracking: { type: 'weekly', target: 3, entries: [] } });
    const ovChips = el.shadowRoot.querySelector('#fixday-ov-chips');
    const editChips = el.shadowRoot.querySelector('#fixday-chips');
    for (const el2 of [ovChips, editChips]) {
      Object.defineProperty(el2, 'scrollWidth', { value: 1000, configurable: true });
      Object.defineProperty(el2, 'clientWidth', { value: 200, configurable: true });
    }
    expandFixDayOv(el);
    ovChips.scrollLeft = 200; // a quarter of the way along (200 / 800)
    el._modal.dispatchEvent(new CustomEvent('modal-tab-change', { detail: { index: 0 } })); // back to edit
    el.shadowRoot.querySelector('#fixday-chip').click();
    expect(el.shadowRoot.querySelector('#fixday-chips').scrollLeft).toBe(200);
  });

  it('re-syncs on every re-entry into analytics, picking up a type change made while in Edit', () => {
    const el = mount();
    el.open({ id: 'g1', title: 'Ship it', tracking: { type: 'percentage', value: 0 } });
    enterAnalytics(el);
    expect(el.shadowRoot.querySelector('#fixday-ov-chip').hidden).toBe(false);
    el._modal.dispatchEvent(new CustomEvent('modal-tab-change', { detail: { index: 0 } }));
    el.shadowRoot.querySelector('#action-change-type-btn').click();
    el.shadowRoot.querySelector('.type-pill[data-type="countdown"]').click();
    enterAnalytics(el);
    expect(el.shadowRoot.querySelector('#fixday-ov-chip').hidden).toBe(true); // countdown has no entries or snapshots to fix
  });
});

// ── Aggregate ("Group") membership ──────────────────────────────────────────

function stubGoalPicker(el) {
  const picker = el.shadowRoot.querySelector('#goal-picker');
  const modal  = picker.shadowRoot?.querySelector('#modal');
  if (modal) { modal.show = vi.fn(); modal.close = vi.fn(); }
  picker.show = vi.fn();
  return picker;
}

const AVAILABLE = [
  { year: '2026', section: 'milestones', goal: { id: 'm1', title: 'Finish the outline', tags: [], tracking: { type: 'percentage', value: 100 } } },
  { year: '2026', section: 'focus',      goal: { id: 'f1', title: 'First draft',       tags: [], tracking: { type: 'percentage', value: 42 } } },
  { year: '2027', section: 'capstone',   goal: { id: 'c1', title: 'Edit and publish',  tags: [], tracking: { type: 'percentage', value: 0 } } },
];
const mRef = (goalId, section, year, weight) =>
  weight === undefined ? { year, section, goalId } : { year, section, goalId, weight };

function openAggregate(el, members, extra = {}) {
  el.availableGoals = AVAILABLE;
  el.open({
    id: 'agg1', title: 'Ship the book', tags: [],
    tracking: { type: 'aggregate', members, aggValue: 38, ...extra },
  });
  return el;
}

describe('goal-dialog — aggregate membership', () => {
  it('offers a seventh type pill', () => {
    const el = mount();
    el.open();
    const types = [...el.shadowRoot.querySelectorAll('.type-pill')].map(p => p.dataset.type);
    expect(types).toHaveLength(7);
    expect(types).toContain('aggregate');
  });

  it('shows the members block and hides every other per-type block', () => {
    const el = mount();
    openAggregate(el, [mRef('m1', 'milestones', '2026')]);
    expect(el.shadowRoot.querySelector('#members-block').hidden).toBe(false);
    expect(el.shadowRoot.querySelector('#target-block').hidden).toBe(true);
    expect(el.shadowRoot.querySelector('#reminder-days-block').hidden).toBe(true);
    expect(el.shadowRoot.querySelector('#countdown-block').hidden).toBe(true);
  });

  it('keeps the members block visible while the type editor is COLLAPSED', () => {
    // The entire justification for placing #members-block outside
    // .type-field: for an existing goal the type editor stays collapsed
    // until "Change type" is tapped, and membership is the goal's content,
    // not a type setting.
    const el = mount();
    openAggregate(el, [mRef('m1', 'milestones', '2026')]);
    expect(el.shadowRoot.querySelector('#type-pills').hidden).toBe(true);
    expect(el.shadowRoot.querySelector('#members-block').hidden).toBe(false);
  });

  it('hides the members block for every other type', () => {
    const el = mount();
    el.availableGoals = AVAILABLE;
    el.open({ id: 'g1', title: 'X', tags: [], tracking: { type: 'percentage', value: 10 } });
    expect(el.shadowRoot.querySelector('#members-block').hidden).toBe(true);
  });

  it('renders a row per member with its title, context and current percentage', () => {
    const el = mount();
    openAggregate(el, [mRef('m1', 'milestones', '2026'), mRef('c1', 'capstone', '2027')]);
    const rows = [...el.shadowRoot.querySelectorAll('.member-row')];
    expect(rows).toHaveLength(2);
    expect(rows[0].querySelector('.member-title').textContent).toBe('Finish the outline');
    expect(rows[0].querySelector('.member-sub').textContent).toBe('Goal · 2026 · Milestones');
    expect(rows[0].querySelector('.member-pct').textContent).toBe('100%');
    expect(rows[1].querySelector('.member-sub').textContent).toBe('Goal · 2027 · Capstone');
  });

  it('skips a member whose goal no longer exists rather than rendering a broken row', () => {
    const el = mount();
    openAggregate(el, [mRef('m1', 'milestones', '2026'), mRef('ghost', 'focus', '2026')]);
    expect(el.shadowRoot.querySelectorAll('.member-row')).toHaveLength(1);
  });

  it('shows the empty state when there are no members', () => {
    const el = mount();
    openAggregate(el, []);
    expect(el.shadowRoot.querySelector('#members-empty').hidden).toBe(false);
    expect(el.shadowRoot.querySelectorAll('.member-row')).toHaveLength(0);
  });

  it('marks an untouched weight as the default and disables its minus', () => {
    const el = mount();
    openAggregate(el, [mRef('m1', 'milestones', '2026')]);
    const chip = el.shadowRoot.querySelector('.member-weight');
    expect(chip.textContent).toBe('×1');
    expect(chip.classList.contains('is-default')).toBe(true);
    expect(el.shadowRoot.querySelector('[data-weight-step="down"]').disabled).toBe(true);
    expect(el.shadowRoot.querySelector('[data-weight-step="up"]').disabled).toBe(false);
  });

  it('steps a weight up, commits it, and drops the default styling', () => {
    const el = mount();
    openAggregate(el, [mRef('m1', 'milestones', '2026')]);
    const events = [];
    el.addEventListener('goal-tracking-changed', e => events.push(e.detail));
    el.shadowRoot.querySelector('[data-weight-step="up"]').click();

    const chip = el.shadowRoot.querySelector('.member-weight');
    expect(chip.textContent).toBe('×2');
    expect(chip.classList.contains('is-default')).toBe(false);
    expect(events).toHaveLength(1);
    expect(events[0].tracking.members).toEqual([{ year: '2026', section: 'milestones', goalId: 'm1', weight: 2 }]);
  });

  it('omits the weight key entirely when stepped back down to 1', () => {
    // The same "omit rather than store the default" rule Goal.color follows.
    const el = mount();
    openAggregate(el, [mRef('m1', 'milestones', '2026', 2)]);
    const events = [];
    el.addEventListener('goal-tracking-changed', e => events.push(e.detail));
    el.shadowRoot.querySelector('[data-weight-step="down"]').click();
    expect(events[0].tracking.members).toEqual([{ year: '2026', section: 'milestones', goalId: 'm1' }]);
    expect('weight' in events[0].tracking.members[0]).toBe(false);
  });

  it('clamps the weight at the top of the range and disables the plus', () => {
    const el = mount();
    openAggregate(el, [mRef('m1', 'milestones', '2026', 9)]);
    expect(el.shadowRoot.querySelector('[data-weight-step="up"]').disabled).toBe(true);
    expect(el.shadowRoot.querySelector('[data-weight-step="down"]').disabled).toBe(false);
  });

  it('removes a member and commits', () => {
    const el = mount();
    openAggregate(el, [mRef('m1', 'milestones', '2026'), mRef('f1', 'focus', '2026')]);
    const events = [];
    el.addEventListener('goal-tracking-changed', e => events.push(e.detail));
    el.shadowRoot.querySelector('.member-row .member-remove').click();
    expect(el.shadowRoot.querySelectorAll('.member-row')).toHaveLength(1);
    expect(events[0].tracking.members).toEqual([{ year: '2026', section: 'focus', goalId: 'f1' }]);
  });

  it('opens the picker with the goal’s own id and current members', () => {
    const el = mount();
    const picker = stubGoalPicker(el);
    openAggregate(el, [mRef('m1', 'milestones', '2026')]);
    el.shadowRoot.querySelector('#members-add-btn').click();
    expect(picker.show).toHaveBeenCalled();
    expect(picker.selfId).toBe('agg1');
    expect(picker.existingMembers).toEqual([{ year: '2026', section: 'milestones', goalId: 'm1' }]);
    expect(picker.availableGoals).toHaveLength(3);
  });

  it('appends picked references, ignoring ones already present', () => {
    const el = mount();
    const picker = stubGoalPicker(el);
    openAggregate(el, [mRef('m1', 'milestones', '2026')]);
    const events = [];
    el.addEventListener('goal-tracking-changed', e => events.push(e.detail));
    picker.dispatchEvent(new CustomEvent('goal-pick', {
      bubbles: true, composed: true,
      detail: { refs: [mRef('m1', 'milestones', '2026'), mRef('f1', 'focus', '2026')] },
    }));
    expect(events[0].tracking.members).toEqual([
      { year: '2026', section: 'milestones', goalId: 'm1' },
      { year: '2026', section: 'focus', goalId: 'f1' },
    ]);
  });

  it('preserves a dormant target when switching INTO aggregate', () => {
    // DEFAULT_TARGET has no 'aggregate' entry, so an unguarded reset would
    // write target: undefined and destroy the weekly target underneath.
    const el = mount();
    el.availableGoals = AVAILABLE;
    el.open({ id: 'g1', title: 'X', tags: [], tracking: { type: 'weekly', value: 0, target: 5, entries: ['2026-08-01'] } });
    const events = [];
    el.addEventListener('goal-tracking-changed', e => events.push(e.detail));
    el.shadowRoot.querySelector('.type-pill[data-type="aggregate"]').click();
    expect(events[0].tracking.target).toBe(5);
    expect(events[0].tracking.entries).toEqual(['2026-08-01']);
  });

  it('preserves membership when switching away from aggregate and back', () => {
    const el = mount();
    openAggregate(el, [mRef('m1', 'milestones', '2026', 3)]);
    const events = [];
    el.addEventListener('goal-tracking-changed', e => events.push(e.detail));
    el.shadowRoot.querySelector('.type-pill[data-type="percentage"]').click();
    el.shadowRoot.querySelector('.type-pill[data-type="aggregate"]').click();
    expect(events.at(-1).tracking.members).toEqual([
      { year: '2026', section: 'milestones', goalId: 'm1', weight: 3 },
    ]);
  });

  it('recomputes aggValue on a membership edit instead of carrying a stale one', () => {
    // The regression: aggValue used to be carried through untouched, so
    // percentValue — and with it the summary line and the analytics hero —
    // kept reporting the value from before the edit, while the chart and the
    // breakdown card (which read tracking.members directly) updated at once.
    // The percentage looked frozen until the dialog was reopened.
    // m1 sits at 100%, so a one-member group is 100 whatever the weight.
    const el = mount();
    openAggregate(el, [mRef('m1', 'milestones', '2026')]);
    const events = [];
    el.addEventListener('goal-tracking-changed', e => events.push(e.detail));
    el.shadowRoot.querySelector('[data-weight-step="up"]').click();
    expect(events[0].tracking.aggValue).toBe(100);
    expect('history' in events[0].tracking).toBe(false);
  });

  it('reflects a recomputed value in the summary line immediately', () => {
    const el = mount();
    openAggregate(el, [mRef('m1', 'milestones', '2026')]);
    el.shadowRoot.querySelector('[data-weight-step="up"]').click();
    expect(el.shadowRoot.querySelector('#tracking-summary').textContent).toBe('G: 1 goals at 100%');
  });

  it('recomputes when a member is added', () => {
    // m1 is 100%, f1 is 42% — an unweighted pair averages to 71.
    const el = mount();
    const picker = stubGoalPicker(el);
    openAggregate(el, [mRef('m1', 'milestones', '2026')]);
    const events = [];
    el.addEventListener('goal-tracking-changed', e => events.push(e.detail));
    picker.dispatchEvent(new CustomEvent('goal-pick', {
      bubbles: true, composed: true, detail: { refs: [mRef('f1', 'focus', '2026')] },
    }));
    expect(events.at(-1).tracking.aggValue).toBe(71);
  });

  it('recomputes when a member is removed', () => {
    const el = mount();
    openAggregate(el, [mRef('m1', 'milestones', '2026'), mRef('f1', 'focus', '2026')]);
    const events = [];
    el.addEventListener('goal-tracking-changed', e => events.push(e.detail));
    // Drop m1 (100%), leaving only f1 (42%).
    el.shadowRoot.querySelector('.member-row .member-remove').click();
    expect(events.at(-1).tracking.aggValue).toBe(42);
  });

  it('keeps focus on the stepper across a weight step', () => {
    // Rebuilding the list destroyed the button mid-press and dropped focus to
    // <body> — the same trap goal-analytics' _wireInteractive documents. A
    // weight step now updates its own row in place.
    const el = mount();
    openAggregate(el, [mRef('m1', 'milestones', '2026')]);
    const up = el.shadowRoot.querySelector('[data-weight-step="up"]');
    up.focus();
    up.click();
    expect(el.shadowRoot.querySelector('[data-weight-step="up"]')).toBe(up); // same node
    expect(el.shadowRoot.activeElement).toBe(up);
    expect(el.shadowRoot.querySelector('.member-weight').textContent).toBe('×2');
  });

  it('hands focus to the opposite button when a step disables the one pressed', () => {
    // A disabled element cannot hold focus, so stepping to the limit would
    // otherwise still lose it.
    const el = mount();
    openAggregate(el, [mRef('m1', 'milestones', '2026', 8)]);
    const up = el.shadowRoot.querySelector('[data-weight-step="up"]');
    up.focus();
    up.click(); // 8 -> 9, the maximum
    expect(up.disabled).toBe(true);
    expect(el.shadowRoot.activeElement).toBe(el.shadowRoot.querySelector('[data-weight-step="down"]'));
  });

  it('moves focus to a neighbouring row when a member is removed', () => {
    const el = mount();
    openAggregate(el, [mRef('m1', 'milestones', '2026'), mRef('f1', 'focus', '2026')]);
    el.shadowRoot.querySelector('.member-row .member-remove').click();
    const remaining = el.shadowRoot.querySelectorAll('.member-remove');
    expect(remaining).toHaveLength(1);
    expect(el.shadowRoot.activeElement).toBe(remaining[0]);
  });

  it('falls back to the add button when the last member is removed', () => {
    const el = mount();
    openAggregate(el, [mRef('m1', 'milestones', '2026')]);
    el.shadowRoot.querySelector('.member-row .member-remove').click();
    expect(el.shadowRoot.querySelectorAll('.member-row')).toHaveLength(0);
    expect(el.shadowRoot.activeElement).toBe(el.shadowRoot.querySelector('#members-add-btn'));
  });

  it('applies the weight to the recomputed value', () => {
    // m1 100% x1 with f1 42% x3 -> (100 + 126) / 4 = 56.5 -> 57
    const el = mount();
    openAggregate(el, [mRef('m1', 'milestones', '2026'), mRef('f1', 'focus', '2026')]);
    const events = [];
    el.addEventListener('goal-tracking-changed', e => events.push(e.detail));
    // A held reference survives now that a weight step updates its row in
    // place rather than rebuilding the list.
    const up = [...el.shadowRoot.querySelectorAll('.member-row')][1]
      .querySelector('[data-weight-step="up"]');
    up.click(); // f1 -> x2
    up.click(); // f1 -> x3
    expect(events.at(-1).tracking.aggValue).toBe(57);
  });

  it('carries aggValue for a brand-new group so the row never renders blank', () => {
    const el = mount();
    el.availableGoals = AVAILABLE;
    el.open();
    el.shadowRoot.querySelector('.type-pill[data-type="aggregate"]').click();
    const picker = stubGoalPicker(el);
    el.shadowRoot.querySelector('#members-add-btn').click();
    picker.dispatchEvent(new CustomEvent('goal-pick', {
      bubbles: true, composed: true, detail: { refs: [mRef('m1', 'milestones', '2026')] },
    }));
    const created = [];
    el.addEventListener('goal-created', e => created.push(e.detail));
    const input = el.shadowRoot.querySelector('#input');
    input.value = 'Ship the book';
    input.dispatchEvent(new Event('blur'));
    expect(created[0].tracking.aggValue).toBe(100);
  });

  it('summarises membership and percentage in the tracking line', () => {
    const el = mount();
    openAggregate(el, [mRef('m1', 'milestones', '2026'), mRef('f1', 'focus', '2026')]);
    expect(el.shadowRoot.querySelector('#tracking-summary').textContent).toBe('G: 2 goals at 38%');
  });

  it('shows the member count, not a target, on the Change type menu item', () => {
    const el = mount();
    openAggregate(el, [mRef('m1', 'milestones', '2026'), mRef('f1', 'focus', '2026')]);
    expect(el.shadowRoot.querySelector('#change-type-value').textContent).toBe('2 goals');
  });

  // ── A draft's membership is registered the moment it is picked ───────────
  // It used to live only in the component's own _draftMembers until the title
  // committed, so a reload or a crash mid-setup took every picked member with
  // it. Which of the two mechanisms below applies depends only on whether a
  // title exists yet, since a goal cannot be committed without one.

  function pickInto(el, refs) {
    const picker = stubGoalPicker(el);
    el.shadowRoot.querySelector('#members-add-btn').click();
    picker.dispatchEvent(new CustomEvent('goal-pick', {
      bubbles: true, composed: true, detail: { refs },
    }));
  }

  it('creates the goal as soon as a member is picked, if a title is typed', () => {
    const el = mount();
    el.availableGoals = AVAILABLE;
    el.open();
    el.shadowRoot.querySelector('.type-pill[data-type="aggregate"]').click();
    el.shadowRoot.querySelector('#input').value = 'Ship the book';
    const created = [];
    const tracked = [];
    el.addEventListener('goal-created', e => created.push(e.detail));
    el.addEventListener('goal-tracking-changed', e => tracked.push(e.detail));

    pickInto(el, [mRef('m1', 'milestones', '2026')]);

    // One write, not two: goal-created already carries the membership, so the
    // normal tracking-change path must not also fire for the same pick.
    expect(created).toHaveLength(1);
    expect(tracked).toHaveLength(0);
    expect(created[0].title).toBe('Ship the book');
    expect(created[0].tracking.members).toEqual([mRef('m1', 'milestones', '2026')]);
    // Committed: a later blur of the same (unchanged) title must not re-create.
    el.shadowRoot.querySelector('#input').dispatchEvent(new Event('blur'));
    expect(created).toHaveLength(1);
  });

  it('snapshots an untitled draft’s membership, and recovers it on the next open', () => {
    const el = mount();
    el.availableGoals = AVAILABLE;
    el.open();
    el.shadowRoot.querySelector('.type-pill[data-type="aggregate"]').click();
    const created = [];
    el.addEventListener('goal-created', e => created.push(e.detail));

    pickInto(el, [mRef('f1', 'focus', '2026')]);
    // Nothing to create — a goal needs a title — so the draft is all there is.
    expect(created).toHaveLength(0);

    // Written synchronously at pick time rather than waiting on pagehide, so
    // a crash that fires no unload event still can't lose it.
    const raw = localStorage.getItem('telos:snapshot.new-goal:new:2026:capstone');
    expect(JSON.parse(raw).tracking.members).toEqual([mRef('f1', 'focus', '2026')]);

    // A fresh component, as a reload would give: same type, same member row.
    const el2 = mount();
    el2.availableGoals = AVAILABLE;
    el2.open();
    expect(el2._draftType).toBe('aggregate');
    expect(el2.shadowRoot.querySelectorAll('.member-row')).toHaveLength(1);
    expect(el2.shadowRoot.querySelector('.member-title').textContent).toBe('First draft');
    // And finishing the title commits what was recovered.
    const created2 = [];
    el2.addEventListener('goal-created', e => created2.push(e.detail));
    el2.shadowRoot.querySelector('#input').value = 'Recovered';
    el2.shadowRoot.querySelector('#input').dispatchEvent(new Event('blur'));
    expect(created2[0].tracking.members).toEqual([mRef('f1', 'focus', '2026')]);
    localStorage.clear();
  });

  it('keeps no snapshot for a bare type pick with nothing else drafted', () => {
    // The counterpart to the test above: a type is one tap to re-pick, so
    // resurrecting one into an otherwise-blank dialog would just change what
    // the next new goal starts as. Only membership earns a snapshot alone.
    const el = mount();
    el.open();
    el.shadowRoot.querySelector('.type-pill[data-type="monthly"]').click();
    expect(localStorage.getItem('telos:snapshot.new-goal:new:2026:capstone')).toBe(null);
  });

  it('reverts a recovered draft’s type and membership when Clear is tapped', () => {
    const el = mount();
    el.availableGoals = AVAILABLE;
    el.open();
    el.shadowRoot.querySelector('.type-pill[data-type="aggregate"]').click();
    pickInto(el, [mRef('f1', 'focus', '2026')]);

    const el2 = mount();
    el2.availableGoals = AVAILABLE;
    el2.open();
    expect(el2._draftType).toBe('aggregate');
    el2.shadowRoot.querySelector('#draft-toggle-btn').click();
    expect(el2._draftType).toBe('percentage');
    expect(el2._draftMembers).toEqual([]);
    expect(el2.shadowRoot.querySelector('#members-block').hidden).toBe(true);
    localStorage.clear();
  });
});

describe('goal-dialog — move view: clear-progress switch', () => {
  const weekly = { id: '1', title: 'Gym', tracking: { type: 'weekly', target: 3, entries: ['2026-06-01'] } };

  function openMove(goal, year = '2026', section = 'milestones') {
    const el = mount();
    el.currentYear = Number(year);
    el.open(goal, { year, section });
    el.shadowRoot.querySelector('#action-move-btn').click();
    return el;
  }

  it('offers the switch for a type that records progress', () => {
    const el = openMove(weekly);
    expect(el.shadowRoot.querySelector('#move-reset-block').hidden).toBe(false);
  });

  it('hides it for countdown and aggregate, which record nothing of their own', () => {
    const cd = openMove({ id: '1', title: 'Year', dueDate: '2026-12-31', tracking: { type: 'countdown', startDate: '2026-01-01' } });
    expect(cd.shadowRoot.querySelector('#move-reset-block').hidden).toBe(true);
    const agg = openMove({ id: '2', title: 'Group', tracking: { type: 'aggregate', members: [] } });
    expect(agg.shadowRoot.querySelector('#move-reset-block').hidden).toBe(true);
  });

  it('starts off, and is off again on a second visit to the view', () => {
    const el = openMove(weekly);
    const check = el.shadowRoot.querySelector('#move-reset-check');
    expect(check.checked).toBe(false);
    check.checked = true;
    el.shadowRoot.querySelector('#move-back').click();
    el.shadowRoot.querySelector('#action-move-btn').click();
    expect(check.checked).toBe(false);
  });

  it('does not flip itself when the destination year changes', () => {
    // Only the hint reacts to the year picker — see _updateMoveResetHint.
    const el = openMove(weekly);
    const sel = el.shadowRoot.querySelector('#move-year-select');
    sel.value = '2027';
    sel.dispatchEvent(new Event('change'));
    expect(el.shadowRoot.querySelector('#move-reset-check').checked).toBe(false);
  });

  it('shows the carry-over hint only for a cross-year destination, naming the source year', () => {
    const el = openMove(weekly);
    const hint = el.shadowRoot.querySelector('#move-reset-hint');
    expect(hint.hidden).toBe(true);
    const sel = el.shadowRoot.querySelector('#move-year-select');
    sel.value = '2027';
    sel.dispatchEvent(new Event('change'));
    expect(hint.hidden).toBe(false);
    expect(hint.textContent).toContain('2026');
    sel.value = '2026';
    sel.dispatchEvent(new Event('change'));
    expect(hint.hidden).toBe(true);
  });

  it('reports resetProgress:false on both CTAs while the switch is off', () => {
    const el = openMove(weekly);
    const events = [];
    el.addEventListener('goal-move', e => events.push(e.detail));
    el.shadowRoot.querySelector('#copy-btn').click();
    expect(events[0].resetProgress).toBe(false);
  });

  it('reports resetProgress:true on Copy once the switch is on', () => {
    const el = openMove(weekly);
    el.shadowRoot.querySelector('#move-reset-check').checked = true;
    const events = [];
    el.addEventListener('goal-move', e => events.push(e.detail));
    el.shadowRoot.querySelector('#copy-btn').click();
    expect(events[0]).toMatchObject({ copy: true, resetProgress: true });
  });

  it('reports resetProgress:true on Move too — the switch serves both CTAs', () => {
    const el = openMove(weekly);
    const sel = el.shadowRoot.querySelector('#move-year-select');
    sel.value = '2027';
    sel.dispatchEvent(new Event('change'));
    el.shadowRoot.querySelector('#move-reset-check').checked = true;
    const events = [];
    el.addEventListener('goal-move', e => events.push(e.detail));
    el.shadowRoot.querySelector('#move-btn').click();
    expect(events[0]).toMatchObject({ copy: false, resetProgress: true });
  });
});

// ── Fix-a-day is bounded by the GOAL'S year, not today's ──────────────────
// The chip strip has always been year-bounded (buildFixDayChipNodes); the
// percentage variant read its bounds off todayISO() instead, so a goal filed
// under a past year offered only the current year — no reachable date
// anywhere inside the year the goal actually belonged to.
describe('goal-dialog — percentage Fix-a-day spans the goal\'s own year', () => {
  const pctGoal = { id: 'p1', title: 'Ship it', tags: [], tracking: { type: 'percentage', value: 40 } };
  const dateEl = el => el.shadowRoot.querySelector('#fixpct-date');
  const openFixDay = (el, year) => {
    el.currentYear = year;
    el.open(pctGoal, { year: String(year), section: 'capstone' });
    el.shadowRoot.querySelector('#fixday-chip').click();
  };

  it('a past year offers all of that year and nothing after it', () => {
    const el = mount();
    openFixDay(el, 2025);
    expect(dateEl(el).min).toBe('2025-01-01');
    expect(dateEl(el).max).toBe('2025-12-31');
    expect(dateEl(el).value).toBe('2025-12-31');
  });

  it('the running year still stops at today, never offering a future date', () => {
    const el = mount();
    const thisYear = new Date().getFullYear();
    openFixDay(el, thisYear);
    expect(dateEl(el).min).toBe(`${thisYear}-01-01`);
    expect(dateEl(el).max).toBe(todayISO());
    expect(dateEl(el).value).toBe(todayISO());
  });

  it('a year that has not started yet cannot produce an inverted range', () => {
    const el = mount();
    openFixDay(el, new Date().getFullYear() + 1);
    expect(dateEl(el).min <= dateEl(el).max).toBe(true);
  });
});

// ── Tapping a weekday chip keeps focus in the chip row ────────────────────
// The dialog focuses its title input on open and a shadowRoot-wide
// pointerdown preventDefault stops buttons taking focus, so focus used to
// stay on the title while the user tapped days further down the dialog. With
// the on-screen keyboard shrinking the layout viewport, that input is
// off-screen, and every relayout scrolled it back into view — yanking the
// dialog up to the title on each day tapped.
describe('goal-dialog — weekday chip focus', () => {
  const tapDay = (el, day) => {
    const chip = el.shadowRoot.querySelector(`.reminder-day-chip[data-day="${day}"]`);
    chip.click();
    return chip;
  };

  it('moves focus onto the tapped chip, off the title input', () => {
    const el = mount();
    el.open(null);
    el.shadowRoot.querySelector('.type-pill[data-type="weekly"]').click();
    el.shadowRoot.querySelector('#input').focus();
    const chip = tapDay(el, 'mon');
    expect(el.shadowRoot.activeElement).toBe(chip);
  });

  it('keeps the day row visible across the commit that blurring the title triggers', () => {
    // The commit flips _isNew false, and the type editor shows while
    // `_isNew || _typeExpanded` — so without expanding first, the row (and
    // the chip just focused) would be hidden mid-interaction.
    const el = mount();
    el.open(null);
    el.shadowRoot.querySelector('.type-pill[data-type="weekly"]').click();
    const input = el.shadowRoot.querySelector('#input');
    input.value = 'Run';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.focus();

    const chip = tapDay(el, 'tue');
    expect(el.shadowRoot.querySelector('#reminder-days-block').hidden).toBe(false);
    expect(chip.getAttribute('aria-pressed')).toBe('true');
    expect(el.shadowRoot.activeElement).toBe(chip);

    // and a second day still registers. Asserted on the draft the component
    // owns: in isolation nothing plays home-page's part of handing the
    // created goal back, so this._goal stays null here — the stored-goal
    // round trip is covered by tests/e2e/frequency-goals.spec.js instead.
    const chip2 = tapDay(el, 'thu');
    expect(chip2.getAttribute('aria-pressed')).toBe('true');
    expect(el._draftReminderDays).toEqual(['tue', 'thu']);
  });
});
