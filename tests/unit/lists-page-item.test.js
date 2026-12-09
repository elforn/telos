// @vitest-environment happy-dom
import { describe, it, expect, afterEach, vi, beforeEach } from 'vitest';
import '../../app/strings.js';
import '../../app/components/lists-page-item/lists-page-item.js';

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


HTMLElement.prototype.setPointerCapture    = () => {};
HTMLElement.prototype.releasePointerCapture = () => {};

const LIST = { id: 'l1', name: 'Gift ideas', items: [], color: undefined };

function mount(list = LIST) {
  const el = document.createElement('lists-page-item');
  document.body.appendChild(el);
  el.list = list;
  return el;
}

function tap(el) {
  el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 50, clientY: 50, pointerId: 1, button: 0 }));
  el.dispatchEvent(new PointerEvent('pointerup',   { bubbles: true, clientX: 50, clientY: 50, pointerId: 1, button: 0 }));
}

afterEach(() => { document.body.innerHTML = ''; });

// ── Structure ─────────────────────────────────────────────────────────────────

describe('lists-page-item — structure', () => {
  it('renders the list name', () => {
    const el = mount();
    expect(el.shadowRoot.querySelector('.list-name').textContent).toBe('Gift ideas');
  });

  it('renders the item count', () => {
    const el = mount({ ...LIST, items: [
      { id: 'i1', title: 'a', status: 'open', tags: [], inGoals: [] },
      { id: 'i2', title: 'b', status: 'open', tags: [], inGoals: [] },
    ] });
    expect(el.shadowRoot.querySelector('.item-count').textContent).toBe('2');
  });

  it('renders 0 item count for empty list', () => {
    const el = mount();
    expect(el.shadowRoot.querySelector('.item-count').textContent).toBe('0');
  });

  it('has a decorative chevron', () => {
    const el = mount();
    expect(el.shadowRoot.querySelector('.chevron')).not.toBeNull();
  });

  it('has role=listitem on host', () => {
    const el = mount();
    expect(el.getAttribute('role')).toBe('listitem');
  });

  it('updates name when list property changes', () => {
    const el = mount();
    el.list = { ...LIST, name: 'Books' };
    expect(el.shadowRoot.querySelector('.list-name').textContent).toBe('Books');
  });

  it('updates item count when list changes', () => {
    const el = mount();
    el.list = { ...LIST, items: [{ id: 'i1', title: 'a', status: 'open', tags: [], inGoals: [] }] };
    expect(el.shadowRoot.querySelector('.item-count').textContent).toBe('1');
  });
});

// ── Archived indicator ────────────────────────────────────────────────────────

describe('lists-page-item — archived indicator', () => {
  it('sets data-archived to false for a non-archived list', () => {
    const el = mount();
    expect(el.dataset.archived).toBe('false');
  });

  it('sets data-archived to true for an archived list', () => {
    const el = mount({ ...LIST, archived: true });
    expect(el.dataset.archived).toBe('true');
  });

  it('updates data-archived when the list property changes', () => {
    const el = mount();
    el.list = { ...LIST, archived: true };
    expect(el.dataset.archived).toBe('true');
  });

  it('renders a decorative archive-dot element', () => {
    const el = mount();
    const dot = el.shadowRoot.querySelector('.archive-dot');
    expect(dot).not.toBeNull();
    expect(dot.getAttribute('aria-hidden')).toBe('true');
  });
});

// ── list-tap event (tap on row) ───────────────────────────────────────────────

describe('lists-page-item — list-tap event', () => {
  it('dispatches list-tap on tap', () => {
    const el = mount();
    const events = [];
    el.addEventListener('list-tap', e => events.push(e));
    tap(el);
    expect(events).toHaveLength(1);
  });

  it('list-tap detail contains the list', () => {
    const el = mount();
    const events = [];
    el.addEventListener('list-tap', e => events.push(e));
    tap(el);
    expect(events[0].detail.list.id).toBe('l1');
    expect(events[0].detail.list.name).toBe('Gift ideas');
  });

  it('list-tap bubbles and is composed', () => {
    const el = mount();
    const events = [];
    el.addEventListener('list-tap', e => events.push(e));
    tap(el);
    expect(events[0].bubbles).toBe(true);
    expect(events[0].composed).toBe(true);
  });

  it('tap does not dispatch list-edit', () => {
    const el = mount();
    const editEvents = [];
    el.addEventListener('list-edit', e => editEvents.push(e));
    tap(el);
    expect(editEvents).toHaveLength(0);
  });
});


// ── Accessibility ─────────────────────────────────────────────────────────────

describe('lists-page-item — accessibility', () => {
  it('row has role=button', () => {
    const el = mount();
    expect(el.shadowRoot.querySelector('.row').getAttribute('role')).toBe('button');
  });

  it('row aria-label matches the list name', () => {
    const el = mount();
    expect(el.shadowRoot.querySelector('.row').getAttribute('aria-label')).toBe('Gift ideas');
  });

  it('row aria-label updates when name changes', () => {
    const el = mount();
    el.list = { ...LIST, name: 'Books' };
    expect(el.shadowRoot.querySelector('.row').getAttribute('aria-label')).toBe('Books');
  });

  it('host aria-label matches the list name', () => {
    const el = mount();
    expect(el.getAttribute('aria-label')).toBe('Gift ideas');
  });

  it('host aria-label updates when name changes', () => {
    const el = mount();
    el.list = { ...LIST, name: 'Books' };
    expect(el.getAttribute('aria-label')).toBe('Books');
  });

  it('drag button has an aria-label', () => {
    const el = mount();
    const label = el.shadowRoot.querySelector('#drag-btn').getAttribute('aria-label');
    expect(label).toBeTruthy();
    expect(label.length).toBeGreaterThan(0);
  });

  it('drag button has no visible text content', () => {
    const el = mount();
    expect(el.shadowRoot.querySelector('#drag-btn').textContent.trim()).toBe('');
  });
});

// ── Swipe ─────────────────────────────────────────────────────────────────────

describe('lists-page-item — swipe', () => {
  it('left swipe does not move the row (dx=-5)', () => {
    const el = mount();
    el.onSwipeMove({ dx: -5 });
    expect(el.shadowRoot.querySelector('.row').style.transform).toBe('translateX(0px)');
  });

  it('left swipe beyond dead zone still does not move row (dx=-20)', () => {
    const el = mount();
    el.onSwipeMove({ dx: -20 });
    expect(el.shadowRoot.querySelector('.row').style.transform).toBe('translateX(0px)');
  });

  it('right swipe past dead zone moves row right (dx=20 → offset 5)', () => {
    const el = mount();
    el.onSwipeMove({ dx: 20 });
    expect(el.shadowRoot.querySelector('.row').style.transform).toBe('translateX(5px)');
  });

  it('right swipe within dead zone does not move row (dx=15)', () => {
    const el = mount();
    el.onSwipeMove({ dx: 15 });
    expect(el.shadowRoot.querySelector('.row').style.transform).toBe('translateX(0px)');
  });

  it('left swipe does not dispatch list-color-cycle', () => {
    const el = mount();
    const events = [];
    el.addEventListener('list-color-cycle', e => events.push(e));
    el.onSwipe({ direction: 'left', distance: 160, velocity: 0 });
    expect(events).toHaveLength(0);
  });

  it('fast left flick does not dispatch list-color-cycle', () => {
    const el = mount();
    const events = [];
    el.addEventListener('list-color-cycle', e => events.push(e));
    el.onSwipe({ direction: 'left', distance: 10, velocity: 0.5 });
    expect(events).toHaveLength(0);
  });

  it('right swipe at 2× color-panel width (96px) dispatches list-color-cycle', () => {
    const el = mount();
    const events = [];
    el.addEventListener('list-color-cycle', e => events.push(e));
    el.onSwipe({ direction: 'right', distance: 96, velocity: 0 });
    expect(events).toHaveLength(1);
    expect(events[0].detail.list.id).toBe('l1');
  });

  it('right swipe below commit threshold does not dispatch list-color-cycle', () => {
    const el = mount();
    const events = [];
    el.addEventListener('list-color-cycle', e => events.push(e));
    el.onSwipe({ direction: 'right', distance: 95, velocity: 0 });
    expect(events).toHaveLength(0);
  });

  it('fast right flick commits color cycle regardless of distance', () => {
    const el = mount();
    const events = [];
    el.addEventListener('list-color-cycle', e => events.push(e));
    el.onSwipe({ direction: 'right', distance: 10, velocity: 0.5 });
    expect(events).toHaveLength(1);
  });

  it('right swipe always snaps back (row transform cleared)', () => {
    const el = mount();
    window.matchMedia = () => ({ matches: true });
    el.shadowRoot.querySelector('.row').style.transform = 'translateX(48px)';
    el.onSwipe({ direction: 'right', distance: 96, velocity: 0 });
    expect(el.shadowRoot.querySelector('.row').style.transform).toBe('');
  });

  it('_closeReveal applies spring snap-back transition when reduced motion is off', () => {
    const el = mount();
    window.matchMedia = () => ({ matches: false });
    el._closeReveal();
    expect(el.shadowRoot.querySelector('.row').style.transition)
      .toBe('transform 0.28s var(--ease-spring)');
  });

  it('_closeReveal uses transition:none when prefers-reduced-motion is set', () => {
    const el = mount();
    window.matchMedia = () => ({ matches: true });
    el._closeReveal();
    expect(el.shadowRoot.querySelector('.row').style.transition).toBe('none');
  });

  // An interrupted pointer sequence (the OS takes over mid-drag) delivers no
  // pointerup, so onSwipe never fires — onSwipeCancel is the Gestures mixin's
  // own hook for exactly that case (socle 1.8.0).
  it('onSwipeCancel snaps a mid-drag row back to rest', () => {
    const el = mount();
    el.onSwipeMove({ dx: 20 });
    expect(el.shadowRoot.querySelector('.row').style.transform).not.toBe('');
    el.onSwipeCancel();
    expect(el.shadowRoot.querySelector('.row').style.transform).toBe('');
  });
});

// ── Drag handle ───────────────────────────────────────────────────────────────

describe('lists-page-item — drag', () => {
  it('dispatches list-drag-start on drag-btn pointerdown', () => {
    const el = mount();
    const events = [];
    el.addEventListener('list-drag-start', e => events.push(e));
    el.shadowRoot.querySelector('#drag-btn').dispatchEvent(
      new PointerEvent('pointerdown', { bubbles: true, pointerId: 1, clientX: 10, clientY: 10 })
    );
    expect(events).toHaveLength(1);
    expect(events[0].detail.list.id).toBe('l1');
  });

  it('dispatches list-reorder-key with direction -1 on ArrowUp', () => {
    const el = mount();
    const events = [];
    el.addEventListener('list-reorder-key', e => events.push(e));
    el.shadowRoot.querySelector('#drag-btn').dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true })
    );
    expect(events[0].detail.direction).toBe(-1);
    expect(events[0].detail.list.id).toBe('l1');
  });

  it('dispatches list-reorder-key with direction 1 on ArrowDown', () => {
    const el = mount();
    const events = [];
    el.addEventListener('list-reorder-key', e => events.push(e));
    el.shadowRoot.querySelector('#drag-btn').dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })
    );
    expect(events[0].detail.direction).toBe(1);
  });

  it('other keys on drag-btn do not dispatch list-reorder-key', () => {
    const el = mount();
    const events = [];
    el.addEventListener('list-reorder-key', e => events.push(e));
    el.shadowRoot.querySelector('#drag-btn').dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })
    );
    expect(events).toHaveLength(0);
  });
});

// ── Color ─────────────────────────────────────────────────────────────────────

describe('lists-page-item — color', () => {
  it('applies color to row via CSS custom property', () => {
    const el = mount({ ...LIST, color: '#ff0000' });
    const val = el.shadowRoot.querySelector('.row').style.getPropertyValue('--row-accent-color');
    expect(val).toBe('#ff0000');
  });

  it('applies transparent when no color set', () => {
    const el = mount();
    const val = el.shadowRoot.querySelector('.row').style.getPropertyValue('--row-accent-color');
    expect(val).toBe('transparent');
  });

  it('sets color-panel background when list has a color', () => {
    const el = mount({ ...LIST, color: '#3DAD6A' });
    const val = el.shadowRoot.querySelector('#color-panel').style.getPropertyValue('--color-panel-bg');
    expect(val).toBe('#3DAD6A');
  });

  it('removes color-panel background when list has no color', () => {
    const el = mount();
    const val = el.shadowRoot.querySelector('#color-panel').style.getPropertyValue('--color-panel-bg');
    expect(val).toBe('');
  });
});

// ── Urgency roll-up ───────────────────────────────────────────────────────────

function isoDaysFromNow(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const item = (over) => ({ id: 'x', title: 't', status: 'open', tags: [], inGoals: [], ...over });

describe('lists-page-item — urgency roll-up', () => {
  const dot = el => el.shadowRoot.querySelector('.urgency');

  it('hides the dot when no item is due soon', () => {
    const el = mount({ ...LIST, items: [item({ dueDate: isoDaysFromNow(60) }), item({})] });
    expect(dot(el).hidden).toBe(true);
  });

  it('shows the most-urgent colour without a count for green/yellow', () => {
    const el = mount({ ...LIST, items: [item({ dueDate: isoDaysFromNow(20) }), item({ dueDate: isoDaysFromNow(5) })] });
    expect(dot(el).hidden).toBe(false);
    expect(dot(el).dataset.urgency).toBe('week');
    expect(dot(el).dataset.count).toBeUndefined();
    expect(dot(el).textContent).toBe('');
  });

  it('shows a count of today+overdue items when red', () => {
    const el = mount({ ...LIST, items: [
      item({ dueDate: isoDaysFromNow(-1) }),
      item({ dueDate: isoDaysFromNow(0) }),
      item({ dueDate: isoDaysFromNow(5) }),
    ] });
    expect(dot(el).dataset.urgency).toBe('overdue');
    expect(dot(el).dataset.count).toBe('2');
    expect(dot(el).textContent).toBe('2');
  });

  it('ignores done and closed items', () => {
    const el = mount({ ...LIST, items: [
      item({ status: 'done', dueDate: isoDaysFromNow(-1) }),
      item({ status: 'closed', dueDate: isoDaysFromNow(0) }),
    ] });
    expect(dot(el).hidden).toBe(true);
  });

  it('suppresses the dot when rollupVisible is set to false', () => {
    const el = mount({ ...LIST, items: [item({ dueDate: isoDaysFromNow(-1) })] });
    expect(dot(el).hidden).toBe(false);
    el.rollupVisible = false;
    expect(dot(el).hidden).toBe(true);
  });

  it('shows the dot again when rollupVisible is set back to true', () => {
    const el = mount({ ...LIST, items: [item({ dueDate: isoDaysFromNow(-1) })] });
    el.rollupVisible = false;
    el.rollupVisible = true;
    expect(dot(el).hidden).toBe(false);
    expect(dot(el).dataset.urgency).toBe('overdue');
  });

  // The host's own data-urgency (distinct from the inner .urgency dot's,
  // tested above) mirrors the same bucket; data-failed (its own boolean
  // attribute) drives the full-row Failed trickle-up CSS — see
  // lists-page-item.js's :host([data-failed]) rules.
  it('sets data-urgency on the host to the list\'s most-urgent bucket, and data-failed when that bucket is overdue', () => {
    const el = mount({ ...LIST, items: [item({ dueDate: isoDaysFromNow(-1) })] });
    expect(el.dataset.urgency).toBe('overdue');
    expect(el.hasAttribute('data-failed')).toBe(true);
  });

  it('sets the host\'s data-urgency to "none" when no item has a due date', () => {
    const el = mount({ ...LIST, items: [item({}), item({})] });
    expect(el.dataset.urgency).toBe('none');
  });

  it('host data-urgency ignores urgency when rollupVisible is false, matching the dot', () => {
    const el = mount({ ...LIST, items: [item({ dueDate: isoDaysFromNow(-1) })] });
    el.rollupVisible = false;
    expect(el.dataset.urgency).toBe('none');
  });
});
