// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { boot, setState, getState, setRuntimeState, reset } from '../../_lib/core/store/store.js';
import '../../app/strings.js';
import '../../app/pages/home-page.js';
import '../../app/components/goal-item/goal-item.js';
import '../../app/components/year-header/year-header.js';
import '../../app/components/goal-dialog/goal-dialog.js';
import { _resetToast } from '../../_lib/modules/toast/toast.js';

vi.mock('../../app/utils/handoff.js', () => ({
  buildGoalHandoff: vi.fn(goal => ({ __telosHandoff: true, kind: 'goal', goal })),
  buildYearHandoff: vi.fn((year, yearGoals) => ({ __telosHandoff: true, kind: 'year', goals: { [year]: yearGoals } })),
  shareHandoff: vi.fn().mockResolvedValue(true),
}));

import { buildGoalHandoff, buildYearHandoff, shareHandoff } from '../../app/utils/handoff.js';

HTMLElement.prototype.setPointerCapture    = () => {};
HTMLElement.prototype.releasePointerCapture = () => {};
HTMLElement.prototype.scrollIntoView        ??= () => {};

let dbSeq = 0;
function freshName() { return `home-page-test-${dbSeq++}`; }

function mount(year = 2026) {
  const el = document.createElement('home-page');
  el.params = { year: String(year) };
  document.body.appendChild(el);
  const header = el.shadowRoot.querySelector('year-header');
  if (header) {
    header.shadowRoot.querySelectorAll('dialog').forEach(d => {
      d.showModal = () => {};
      d.close    = () => {};
    });
  }
  // export-sheet's native <dialog> lives two shadow levels in (export-sheet -> modal-dialog -> dialog).
  const goalExportSheet = el.shadowRoot.querySelector('#goal-export-sheet');
  const innerDialog = goalExportSheet?.shadowRoot?.querySelector('#sheet')?.shadowRoot?.querySelector('dialog');
  if (innerDialog) { innerDialog.showModal = () => {}; innerDialog.close = () => {}; }
  return el;
}

afterEach(() => { document.body.innerHTML = ''; reset(); vi.clearAllMocks(); });

describe('home-page — structure', () => {
  it('renders a <main> landmark', () => {
    const el = mount();
    expect(el.shadowRoot.querySelector('main')).not.toBeNull();
  });

  it('renders a year-header component', () => {
    const el = mount();
    expect(el.shadowRoot.querySelector('year-header')).not.toBeNull();
  });

  it('renders the capstone section', () => {
    const el = mount();
    expect(el.shadowRoot.querySelector('#capstone-section')).not.toBeNull();
  });

  it('renders milestone and wow sections', () => {
    const el = mount();
    expect(el.shadowRoot.querySelector('#milestone-section')).not.toBeNull();
    expect(el.shadowRoot.querySelector('#wow-section')).not.toBeNull();
  });
});

describe('home-page — accent color defaults', () => {
  afterEach(() => {
    document.documentElement.style.removeProperty('--color-app-accent');
    document.documentElement.style.removeProperty('--color-app-accent-light');
  });

  it('reads default --color-accent from the --color-app-accent custom property (no per-app hardcoded hex)', async () => {
    document.documentElement.style.setProperty('--color-app-accent', '#123456');
    document.documentElement.style.setProperty('--color-app-accent-light', '#abcdef');
    await boot({ dbName: freshName(), initialState: { goals: {}, images: {} } });
    const el = mount(2026);
    await vi.waitFor(() => expect(el.style.getPropertyValue('--color-accent')).toBe('#123456'));
    expect(el.style.getPropertyValue('--color-accent-light')).toBe('#abcdef');
  });
});

describe('home-page — store integration', () => {
  it('renders capstone goal-items when goals set via setState', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {}, images: {} } });
    const el = mount(2026);
    setState('goals', {
      '2026': { capstone: [{ id: 'c1', title: 'Grand Capstone', tracking: { type: 'percentage', value: 0 } }], milestones: [], wow: [] },
    });
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#capstone-list').querySelectorAll('goal-item').length).toBe(1)
    );
  });

  it('renders milestone goal-items when milestones set', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {}, images: {} } });
    const el = mount(2026);
    setState('goals', {
      '2026': { capstone: [], milestones: [{ id: 'm1', title: 'Q1 target', tracking: { type: 'percentage', value: 0 } }], wow: [] },
    });
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#milestone-list').querySelectorAll('goal-item').length).toBe(1)
    );
  });

  it('renders wow goal-items when wow set', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {}, images: {} } });
    const el = mount(2026);
    setState('goals', {
      '2026': { capstone: [], milestones: [], wow: [{ id: 'w1', title: 'First marathon', tracking: { type: 'percentage', value: 0 } }] },
    });
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#wow-list').querySelectorAll('goal-item').length).toBe(1)
    );
  });

  it('does not show milestones for a different year', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {}, images: {} } });
    const el = mount(2026);
    setState('goals', {
      '2025': { capstone: [], milestones: [{ id: 'm1', title: 'Past milestone', tracking: { type: 'percentage', value: 0 } }], wow: [] },
    });
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#milestone-list').querySelectorAll('goal-item').length).toBe(0)
    );
  });

  it('adds a milestone goal when goal-created fires after clicking the section-add button', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {}, images: {} } });
    const el = mount(2026);
    el.shadowRoot.querySelector('#add-milestone').click();
    el.shadowRoot.dispatchEvent(new CustomEvent('goal-created', {
      bubbles: true, composed: true, detail: { title: 'New Milestone' },
    }));
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#milestone-list').querySelectorAll('goal-item').length).toBe(1)
    );
    expect(el.shadowRoot.querySelector('#milestone-list goal-item')._goal.title).toBe('New Milestone');
  });

  it('adds a wow goal when goal-created fires after clicking the section-add button', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {}, images: {} } });
    const el = mount(2026);
    el.shadowRoot.querySelector('#add-wow').click();
    el.shadowRoot.dispatchEvent(new CustomEvent('goal-created', {
      bubbles: true, composed: true, detail: { title: 'New Wow' },
    }));
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#wow-list').querySelectorAll('goal-item').length).toBe(1)
    );
    expect(el.shadowRoot.querySelector('#wow-list goal-item')._goal.title).toBe('New Wow');
  });

  it('adds a focus goal when goal-created fires after clicking the section-add button', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {}, images: {} } });
    const el = mount(2026);
    el.shadowRoot.querySelector('#add-focus').click();
    el.shadowRoot.dispatchEvent(new CustomEvent('goal-created', {
      bubbles: true, composed: true, detail: { title: 'New Focus' },
    }));
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#focus-list').querySelectorAll('goal-item').length).toBe(1)
    );
    expect(el.shadowRoot.querySelector('#focus-list goal-item')._goal.title).toBe('New Focus');
  });

  it('removes goal-item when milestone deleted via setState', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {}, images: {} } });
    const el = mount(2026);
    setState('goals', {
      '2026': { capstone: [], milestones: [{ id: 'm1', title: 'Q1', tracking: { type: 'percentage', value: 0 } }], wow: [] },
    });
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#milestone-list').querySelectorAll('goal-item').length).toBe(1)
    );
    setState('goals', { '2026': { capstone: [], milestones: [], wow: [] } });
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#milestone-list').querySelectorAll('goal-item').length).toBe(0)
    );
  });

  it('renders focus goal-items when focus set', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {}, images: {} } });
    const el = mount(2026);
    setState('goals', {
      '2026': { capstone: [], milestones: [], wow: [], focus: [{ id: 'f1', title: 'Daily habit', tracking: { type: 'percentage', value: 0 } }] },
    });
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#focus-list').querySelectorAll('goal-item').length).toBe(1)
    );
  });
});

describe('home-page — goal mutations', () => {
  it('adds a capstone goal when goal-created fires after clicking add', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {}, images: {} } });
    const el = mount(2026);
    el.shadowRoot.querySelector('#add-capstone').click();
    el.shadowRoot.dispatchEvent(new CustomEvent('goal-created', {
      bubbles: true, composed: true, detail: { title: 'New Capstone' },
    }));
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#capstone-list').querySelectorAll('goal-item').length).toBe(1)
    );
    const item = el.shadowRoot.querySelector('#capstone-list goal-item');
    expect(item._goal.title).toBe('New Capstone');
    expect(item._goal.tracking.value).toBe(0);
  });

  it('edits title when goal-title-changed fires after goal-tap on existing goal', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {
      '2026': { capstone: [{ id: 'c1', title: 'Old Title', tracking: { type: 'percentage', value: 0 } }], milestones: [], wow: [] },
    }, images: {} } });
    const el = mount(2026);
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#capstone-list').querySelectorAll('goal-item').length).toBe(1)
    );
    el.shadowRoot.querySelector('#capstone-list').dispatchEvent(new CustomEvent('goal-tap', {
      bubbles: true, composed: true, detail: { goal: { id: 'c1', title: 'Old Title', tracking: { type: 'percentage', value: 0 } } },
    }));
    el.shadowRoot.querySelector('#dialog').dispatchEvent(new CustomEvent('goal-title-changed', {
      bubbles: true, composed: true, detail: { title: 'New Title' },
    }));
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#capstone-list goal-item')._goal.title).toBe('New Title')
    );
  });

  it('updates progress when goal-progress fires', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {
      '2026': { capstone: [{ id: 'c1', title: 'Goal', tracking: { type: 'percentage', value: 0 } }], milestones: [], wow: [] },
    }, images: {} } });
    const el = mount(2026);
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#capstone-list').querySelectorAll('goal-item').length).toBe(1)
    );
    el.shadowRoot.querySelector('#capstone-list').dispatchEvent(new CustomEvent('goal-progress', {
      bubbles: true, composed: true,
      detail: { goal: { id: 'c1' }, percentage: 50 },
    }));
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#capstone-list goal-item')._goal.tracking.value).toBe(50)
    );
  });

  it('toggles today\'s entry when goal-log-toggle fires from a frequency goal-item', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {
      '2026': { capstone: [{ id: 'c1', title: 'Goal', tracking: { type: 'weekly', target: 3, entries: [] } }], milestones: [], wow: [] },
    }, images: {} } });
    const el = mount(2026);
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#capstone-list').querySelectorAll('goal-item').length).toBe(1)
    );
    el.shadowRoot.querySelector('#capstone-list').dispatchEvent(new CustomEvent('goal-log-toggle', {
      bubbles: true, composed: true,
      detail: { goal: { id: 'c1' } },
    }));
    await vi.waitFor(() => {
      const entries = getState().goals['2026'].capstone[0].tracking.entries;
      expect(entries).toHaveLength(1);
    });
  });

  it('goal-log-toggle also works on milestones/wow/focus — not just capstone', async () => {
    // The capstone test above exercises one of four nearly-identical, copy-
    // pasted listeners (_onCapstoneLogToggle/_onMilestoneLogToggle/etc.) — this
    // catches a typo in any of the other three going undetected.
    await boot({ dbName: freshName(), initialState: { goals: {
      '2026': {
        capstone: [],
        milestones: [{ id: 'm1', title: 'M', tracking: { type: 'weekly', target: 3, entries: [] } }],
        wow: [{ id: 'w1', title: 'W', tracking: { type: 'weekly', target: 3, entries: [] } }],
        focus: [{ id: 'f1', title: 'F', tracking: { type: 'weekly', target: 3, entries: [] } }],
      },
    }, images: {} } });
    const el = mount(2026);
    await vi.waitFor(() => {
      expect(el.shadowRoot.querySelector('#milestone-list').querySelectorAll('goal-item').length).toBe(1);
      expect(el.shadowRoot.querySelector('#wow-list').querySelectorAll('goal-item').length).toBe(1);
      expect(el.shadowRoot.querySelector('#focus-list').querySelectorAll('goal-item').length).toBe(1);
    });

    el.shadowRoot.querySelector('#milestone-list').dispatchEvent(new CustomEvent('goal-log-toggle', {
      bubbles: true, composed: true, detail: { goal: { id: 'm1' } },
    }));
    el.shadowRoot.querySelector('#wow-list').dispatchEvent(new CustomEvent('goal-log-toggle', {
      bubbles: true, composed: true, detail: { goal: { id: 'w1' } },
    }));
    el.shadowRoot.querySelector('#focus-list').dispatchEvent(new CustomEvent('goal-log-toggle', {
      bubbles: true, composed: true, detail: { goal: { id: 'f1' } },
    }));

    await vi.waitFor(() => {
      const yg = getState().goals['2026'];
      expect(yg.milestones[0].tracking.entries).toHaveLength(1);
      expect(yg.wow[0].tracking.entries).toHaveLength(1);
      expect(yg.focus[0].tracking.entries).toHaveLength(1);
    });
  });

  it('goal-log-toggle un-logs when today is already logged', async () => {
    const todayIso = (() => {
      const d = new Date();
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    })();
    await boot({ dbName: freshName(), initialState: { goals: {
      '2026': { capstone: [{ id: 'c1', title: 'Goal', tracking: { type: 'weekly', target: 3, entries: [todayIso] } }], milestones: [], wow: [] },
    }, images: {} } });
    const el = mount(2026);
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#capstone-list').querySelectorAll('goal-item').length).toBe(1)
    );
    el.shadowRoot.querySelector('#capstone-list').dispatchEvent(new CustomEvent('goal-log-toggle', {
      bubbles: true, composed: true,
      detail: { goal: { id: 'c1' } },
    }));
    await vi.waitFor(() => {
      expect(getState().goals['2026'].capstone[0].tracking.entries).toEqual([]);
    });
  });

  it('toggles an arbitrary entry when goal-entry-toggle fires from the dialog', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {
      '2026': { capstone: [{ id: 'c1', title: 'Goal', tracking: { type: 'weekly', target: 3, entries: [] } }], milestones: [], wow: [] },
    }, images: {} } });
    const el = mount(2026);
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#capstone-list').querySelectorAll('goal-item').length).toBe(1)
    );
    // goal-tap sets _editingGoal, which goal-entry-toggle relies on (mirrors
    // how goal-tags-changed etc. resolve which goal/section to mutate).
    el.shadowRoot.querySelector('#capstone-list').dispatchEvent(new CustomEvent('goal-tap', {
      bubbles: true, composed: true,
      detail: { goal: { id: 'c1', title: 'Goal', tracking: { type: 'weekly', target: 3, entries: [] } } },
    }));
    el.shadowRoot.querySelector('#dialog').dispatchEvent(new CustomEvent('goal-entry-toggle', {
      bubbles: true, composed: true,
      detail: { goal: { id: 'c1' }, iso: '2026-01-05' },
    }));
    await vi.waitFor(() => {
      expect(getState().goals['2026'].capstone[0].tracking.entries).toEqual(['2026-01-05']);
    });
  });

  it('updates tracking (weekly→monthly switch + target) when goal-tracking-changed fires from the dialog', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {
      '2026': { capstone: [{ id: 'c1', title: 'Goal', tracking: { type: 'weekly', target: 3, entries: ['2026-01-05'] } }], milestones: [], wow: [] },
    }, images: {} } });
    const el = mount(2026);
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#capstone-list').querySelectorAll('goal-item').length).toBe(1)
    );
    el.shadowRoot.querySelector('#capstone-list').dispatchEvent(new CustomEvent('goal-tap', {
      bubbles: true, composed: true,
      detail: { goal: { id: 'c1', title: 'Goal', tracking: { type: 'weekly', target: 3, entries: ['2026-01-05'] } } },
    }));
    el.shadowRoot.querySelector('#dialog').dispatchEvent(new CustomEvent('goal-tracking-changed', {
      bubbles: true, composed: true,
      detail: { tracking: { type: 'monthly', target: 6, entries: ['2026-01-05'] } },
    }));
    await vi.waitFor(() => {
      expect(getState().goals['2026'].capstone[0].tracking).toEqual({ type: 'monthly', target: 6, entries: ['2026-01-05'] });
    });
  });

  it('goal-created carries the chosen tracking through to the stored goal', async () => {
    await boot({ dbName: freshName(), initialState: { goals: { '2026': { capstone: [], milestones: [], wow: [] } }, images: {} } });
    const el = mount(2026);
    el.shadowRoot.querySelector('#add-capstone').click();
    el.shadowRoot.querySelector('#dialog').dispatchEvent(new CustomEvent('goal-created', {
      bubbles: true, composed: true,
      detail: { title: 'Move my body', notes: undefined, dueDate: undefined, tags: [], tracking: { type: 'weekly', target: 5, entries: [] } },
    }));
    await vi.waitFor(() => {
      const goal = getState().goals['2026'].capstone.find(g => g.title === 'Move my body');
      expect(goal.tracking).toEqual({ type: 'weekly', target: 5, entries: [] });
    });
  });

  it('removes goal when goal-delete fires from goal-item swipe', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {
      '2026': { capstone: [{ id: 'c1', title: 'Goal', tracking: { type: 'percentage', value: 0 } }], milestones: [], wow: [] },
    }, images: {} } });
    const el = mount(2026);
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#capstone-list').querySelectorAll('goal-item').length).toBe(1)
    );
    el.shadowRoot.querySelector('#capstone-list').dispatchEvent(new CustomEvent('goal-delete', {
      bubbles: true, composed: true, detail: { goal: { id: 'c1' } },
    }));
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#capstone-list').querySelectorAll('goal-item').length).toBe(0)
    );
  });

  it('advances colour to the next palette entry on goal-color-cycle event', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {
      '2026': { capstone: [{ id: 'c1', title: 'Goal', tracking: { type: 'percentage', value: 0 } }], milestones: [], wow: [] },
    }, images: {} } });
    const el = mount(2026);
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#capstone-list').querySelectorAll('goal-item').length).toBe(1)
    );
    el.shadowRoot.querySelector('#capstone-list').dispatchEvent(new CustomEvent('goal-color-cycle', {
      bubbles: true, composed: true, detail: { goal: { id: 'c1' } },
    }));
    await vi.waitFor(() =>
      expect(getState().goals['2026'].capstone[0].color).toBe('#E5534B')
    );
  });

  it('wraps colour from last palette entry back to no colour', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {
      '2026': { capstone: [{ id: 'c1', title: 'Goal', tracking: { type: 'percentage', value: 0 }, color: '#8B67D6' }], milestones: [], wow: [] },
    }, images: {} } });
    const el = mount(2026);
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#capstone-list').querySelectorAll('goal-item').length).toBe(1)
    );
    el.shadowRoot.querySelector('#capstone-list').dispatchEvent(new CustomEvent('goal-color-cycle', {
      bubbles: true, composed: true, detail: { goal: { id: 'c1', color: '#8B67D6' } },
    }));
    await vi.waitFor(() =>
      expect(getState().goals['2026'].capstone[0]).not.toHaveProperty('color')
    );
  });

  it('stores notes when goal-created includes one', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {}, images: {} } });
    const el = mount(2026);
    el.shadowRoot.querySelector('#add-capstone').click();
    el.shadowRoot.dispatchEvent(new CustomEvent('goal-created', {
      bubbles: true, composed: true, detail: { title: 'Goal', notes: 'Some context' },
    }));
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#capstone-list goal-item')?._goal?.notes).toBe('Some context')
    );
  });

  it('stores dueDate when goal-created includes one', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {}, images: {} } });
    const el = mount(2026);
    el.shadowRoot.querySelector('#add-capstone').click();
    el.shadowRoot.dispatchEvent(new CustomEvent('goal-created', {
      bubbles: true, composed: true, detail: { title: 'Goal', dueDate: '2026-12-31' },
    }));
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#capstone-list goal-item')?._goal?.dueDate).toBe('2026-12-31')
    );
  });

  it('updates notes when goal-notes-changed fires after goal-tap on existing goal', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {
      '2026': { capstone: [{ id: 'c1', title: 'Goal', tracking: { type: 'percentage', value: 0 } }], milestones: [], wow: [] },
    }, images: {} } });
    const el = mount(2026);
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#capstone-list').querySelectorAll('goal-item').length).toBe(1)
    );
    el.shadowRoot.querySelector('#capstone-list').dispatchEvent(new CustomEvent('goal-tap', {
      bubbles: true, composed: true, detail: { goal: { id: 'c1', title: 'Goal', tracking: { type: 'percentage', value: 0 } } },
    }));
    el.shadowRoot.querySelector('#dialog').dispatchEvent(new CustomEvent('goal-notes-changed', {
      bubbles: true, composed: true, detail: { notes: 'Updated notes' },
    }));
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#capstone-list goal-item')._goal.notes).toBe('Updated notes')
    );
  });

  it('updates dueDate when goal-duedate-changed fires after goal-tap on existing goal', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {
      '2026': { capstone: [{ id: 'c1', title: 'Goal', tracking: { type: 'percentage', value: 0 } }], milestones: [], wow: [] },
    }, images: {} } });
    const el = mount(2026);
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#capstone-list').querySelectorAll('goal-item').length).toBe(1)
    );
    el.shadowRoot.querySelector('#capstone-list').dispatchEvent(new CustomEvent('goal-tap', {
      bubbles: true, composed: true, detail: { goal: { id: 'c1', title: 'Goal', tracking: { type: 'percentage', value: 0 } } },
    }));
    el.shadowRoot.querySelector('#dialog').dispatchEvent(new CustomEvent('goal-duedate-changed', {
      bubbles: true, composed: true, detail: { dueDate: '2026-11-15' },
    }));
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#capstone-list goal-item')._goal.dueDate).toBe('2026-11-15')
    );
  });

  it('carries tags and dueDate onto the item created from a goal', async () => {
    await boot({ dbName: freshName(), initialState: {
      goals: {}, images: {},
      lists: [{ id: 'l1', name: 'Groceries', items: [] }],
    } });
    const el = mount(2026);
    el.shadowRoot.querySelector('#dialog').dispatchEvent(new CustomEvent('goal-create-item', {
      bubbles: true, composed: true,
      detail: {
        goal: { id: 'g1', title: 'Goal', tags: ['garden', 'urgent'], dueDate: '2026-08-01' },
        targetListIds: ['l1'], newListName: null, copy: true,
        fromYear: '2026', fromSection: 'capstone',
      },
    }));
    await vi.waitFor(() => {
      const item = getState().lists[0].items[0];
      expect(item.tags).toEqual(['garden', 'urgent']);
      expect(item.dueDate).toBe('2026-08-01');
    });
  });

  it('offers Go to and Undo on a goal turned into a list item, and Undo restores the goal', async () => {
    _resetToast();
    await boot({ dbName: freshName(), initialState: {
      goals: { '2026': { capstone: [{ id: 'g1', title: 'Becomes an item', tracking: { type: 'percentage', value: 0 } }], milestones: [], wow: [], focus: [] } },
      images: {},
      lists: [{ id: 'l1', name: 'Groceries', items: [] }],
    } });
    const el = mount(2026);
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#capstone-list goal-item')).not.toBeNull());

    el.shadowRoot.querySelector('#dialog').dispatchEvent(new CustomEvent('goal-create-item', {
      bubbles: true, composed: true,
      detail: {
        goal: { id: 'g1', title: 'Becomes an item', tags: [] },
        targetListIds: ['l1'], newListName: null, copy: false,
        fromYear: '2026', fromSection: 'capstone',
      },
    }));

    const btns = await vi.waitFor(() => {
      const b = [...document.querySelectorAll('#toast-container .socle-toast-btn')];
      expect(b.map(x => x.textContent)).toEqual(['Go to', 'Undo']);
      return b;
    });
    // A non-copy removed the goal as well as adding the item.
    await vi.waitFor(() => {
      expect(getState().lists[0].items).toHaveLength(1);
      expect(getState().goals['2026'].capstone).toEqual([]);
    });

    btns[1].click(); // Undo must put both slices back
    await vi.waitFor(() => {
      expect(getState().lists[0].items).toHaveLength(0);
      expect(getState().goals['2026'].capstone).toHaveLength(1);
    });
  });

  it('removes goal when goal-delete fires from dialog', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {
      '2026': { capstone: [{ id: 'c1', title: 'Goal', tracking: { type: 'percentage', value: 0 } }], milestones: [], wow: [] },
    }, images: {} } });
    const el = mount(2026);
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#capstone-list').querySelectorAll('goal-item').length).toBe(1)
    );
    el.shadowRoot.querySelector('#capstone-list').dispatchEvent(new CustomEvent('goal-tap', {
      bubbles: true, composed: true, detail: { goal: { id: 'c1', title: 'Goal', tracking: { type: 'percentage', value: 0 } } },
    }));
    el.shadowRoot.querySelector('#dialog').dispatchEvent(new CustomEvent('goal-delete', {
      bubbles: true, composed: true,
    }));
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#capstone-list').querySelectorAll('goal-item').length).toBe(0)
    );
  });
});

describe('home-page — _renderList key diffing', () => {
  it('reuses existing goal-item element when goal is updated', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {}, images: {} } });
    const el = mount(2026);
    setState('goals', {
      '2026': { capstone: [{ id: 'c1', title: 'Before', tracking: { type: 'percentage', value: 0 } }], milestones: [], wow: [] },
    });
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#capstone-list').querySelectorAll('goal-item').length).toBe(1)
    );
    const original = el.shadowRoot.querySelector('#capstone-list goal-item');
    setState('goals', {
      '2026': { capstone: [{ id: 'c1', title: 'After', tracking: { type: 'percentage', value: 50 } }], milestones: [], wow: [] },
    });
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#capstone-list goal-item')._goal.title).toBe('After')
    );
    expect(el.shadowRoot.querySelector('#capstone-list goal-item')).toBe(original);
  });

  it('removes the correct element when one of two goals is deleted', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {}, images: {} } });
    const el = mount(2026);
    setState('goals', {
      '2026': { capstone: [
        { id: 'c1', title: 'A', tracking: { type: 'percentage', value: 0 } },
        { id: 'c2', title: 'B', tracking: { type: 'percentage', value: 0 } },
      ], milestones: [], wow: [] },
    });
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#capstone-list').querySelectorAll('goal-item').length).toBe(2)
    );
    setState('goals', {
      '2026': { capstone: [{ id: 'c2', title: 'B', tracking: { type: 'percentage', value: 0 } }], milestones: [], wow: [] },
    });
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#capstone-list').querySelectorAll('goal-item').length).toBe(1)
    );
    expect(el.shadowRoot.querySelector('#capstone-list goal-item')._goal.id).toBe('c2');
  });
});

describe('home-page — goal reorder', () => {
  it('_placeGoal reorders within a section', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {}, images: {} } });
    const el = mount(2026);
    setState('goals', { '2026': { capstone: [
      { id: 'c1', title: 'A', tracking: { type: 'percentage', value: 0 } },
      { id: 'c2', title: 'B', tracking: { type: 'percentage', value: 0 } },
      { id: 'c3', title: 'C', tracking: { type: 'percentage', value: 0 } },
    ], milestones: [], wow: [], focus: [] } });
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#capstone-list').querySelectorAll('goal-item').length).toBe(3)
    );
    el._placeGoal('capstone', 0, 'capstone', 3); // move A to end
    await vi.waitFor(() =>
      expect(getState().goals['2026'].capstone.map(g => g.title)).toEqual(['B', 'C', 'A'])
    );
  });

  it('_placeGoal is a no-op when dropping in same position', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {}, images: {} } });
    const el = mount(2026);
    setState('goals', { '2026': { capstone: [
      { id: 'c1', title: 'A', tracking: { type: 'percentage', value: 0 } },
      { id: 'c2', title: 'B', tracking: { type: 'percentage', value: 0 } },
    ], milestones: [], wow: [], focus: [] } });
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#capstone-list').querySelectorAll('goal-item').length).toBe(2)
    );
    el._placeGoal('capstone', 0, 'capstone', 0);
    expect(getState().goals['2026'].capstone.map(g => g.title)).toEqual(['A', 'B']);
  });

  it('_placeGoal moves a goal to a precise position in another section', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {}, images: {} } });
    const el = mount(2026);
    setState('goals', { '2026': { capstone: [
      { id: 'c1', title: 'A', tracking: { type: 'percentage', value: 0 } },
    ], milestones: [
      { id: 'm1', title: 'M', tracking: { type: 'percentage', value: 0 } },
    ], wow: [], focus: [] } });
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#capstone-list').querySelectorAll('goal-item').length).toBe(1)
    );
    el._placeGoal('capstone', 0, 'milestones', 0); // drop A before M
    await vi.waitFor(() => {
      const goals = getState().goals['2026'];
      expect(goals.capstone).toHaveLength(0);
      expect(goals.milestones.map(g => g.title)).toEqual(['A', 'M']);
    });
  });
});

// ── home-page — _rebuildTagChips ──────────────────────────────────────────────

describe('home-page — _rebuildTagChips', () => {
  it('creates a chip for each unique tag across goals', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {}, images: {} } });
    const el = mount(2026);
    el._rebuildTagChips([
      { id: 'g1', title: 'A', tags: ['health', 'finance'] },
      { id: 'g2', title: 'B', tags: ['health'] },
    ]);
    const chips = el.shadowRoot.querySelector('#filter-tag-row').querySelectorAll('.filter-tag-chip');
    expect(chips.length).toBe(2);
  });

  it('sorts tags alphabetically', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {}, images: {} } });
    const el = mount(2026);
    el._rebuildTagChips([
      { id: 'g1', title: 'A', tags: ['zebra', 'apple', 'mango'] },
    ]);
    const chips = [...el.shadowRoot.querySelector('#filter-tag-row').querySelectorAll('.filter-tag-chip')];
    expect(chips.map(c => c.dataset.tag)).toEqual(['apple', 'mango', 'zebra']);
  });

  it('hides the tag row when no tags are present', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {}, images: {} } });
    const el = mount(2026);
    el._rebuildTagChips([{ id: 'g1', title: 'A', tags: [] }]);
    expect(el.shadowRoot.querySelector('#filter-tag-row').hidden).toBe(true);
  });

  it('shows the tag row when tags are present', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {}, images: {} } });
    const el = mount(2026);
    el._rebuildTagChips([{ id: 'g1', title: 'A', tags: ['focus'] }]);
    expect(el.shadowRoot.querySelector('#filter-tag-row').hidden).toBe(false);
  });

  it('marks active chips based on current filter', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {}, images: {} } });
    const el = mount(2026);
    el._filter.tags = new Set(['health']);
    el._rebuildTagChips([{ id: 'g1', title: 'A', tags: ['health', 'finance'] }]);
    const chips = [...el.shadowRoot.querySelector('#filter-tag-row').querySelectorAll('.filter-tag-chip')];
    const healthChip   = chips.find(c => c.dataset.tag === 'health');
    const financeChip  = chips.find(c => c.dataset.tag === 'finance');
    expect(healthChip.classList.contains('active')).toBe(true);
    expect(financeChip.classList.contains('active')).toBe(false);
  });
});

// ── home-page — _applyGoalFilter ─────────────────────────────────────────────

describe('home-page — _applyGoalFilter', () => {
  it('hides goal-items that do not match the text query', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {}, images: {} } });
    const el = mount(2026);
    setState('goals', { '2026': { capstone: [
      { id: 'c1', title: 'Run a marathon', tracking: { type: 'percentage', value: 0 }, tags: [] },
      { id: 'c2', title: 'Learn piano',    tracking: { type: 'percentage', value: 0 }, tags: [] },
    ], milestones: [], wow: [], focus: [] } });
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#capstone-list').querySelectorAll('goal-item').length).toBe(2)
    );

    el._filter = { query: 'piano', states: new Set(), dates: new Set(), tags: new Set() };
    el._applyGoalFilter();

    const items = [...el.shadowRoot.querySelector('#capstone-list').querySelectorAll('goal-item')];
    const marathon = items.find(i => i._goal.title === 'Run a marathon');
    const piano    = items.find(i => i._goal.title === 'Learn piano');
    expect(marathon.hidden).toBe(true);
    expect(piano.hidden).toBe(false);
  });

  it('shows all goal-items when query is empty', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {}, images: {} } });
    const el = mount(2026);
    setState('goals', { '2026': { capstone: [
      { id: 'c1', title: 'Alpha', tracking: { type: 'percentage', value: 0 }, tags: [] },
      { id: 'c2', title: 'Beta',  tracking: { type: 'percentage', value: 0 }, tags: [] },
    ], milestones: [], wow: [], focus: [] } });
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#capstone-list').querySelectorAll('goal-item').length).toBe(2)
    );

    el._filter = { query: '', states: new Set(), dates: new Set(), tags: new Set() };
    el._applyGoalFilter();

    const items = [...el.shadowRoot.querySelector('#capstone-list').querySelectorAll('goal-item')];
    expect(items.every(i => !i.hidden)).toBe(true);
  });

  it('filters by state: "done" shows only 100% goals', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {}, images: {} } });
    const el = mount(2026);
    setState('goals', { '2026': { capstone: [
      { id: 'c1', title: 'Done goal',    tracking: { type: 'percentage', value: 100 }, tags: [] },
      { id: 'c2', title: 'Ongoing goal', tracking: { type: 'percentage', value: 50 },  tags: [] },
      { id: 'c3', title: 'Fresh goal',   tracking: { type: 'percentage', value: 0 },   tags: [] },
    ], milestones: [], wow: [], focus: [] } });
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#capstone-list').querySelectorAll('goal-item').length).toBe(3)
    );

    el._filter = { query: '', states: new Set(['done']), dates: new Set(), tags: new Set() };
    el._applyGoalFilter();

    const items = [...el.shadowRoot.querySelector('#capstone-list').querySelectorAll('goal-item')];
    expect(items.find(i => i._goal.title === 'Done goal').hidden).toBe(false);
    expect(items.find(i => i._goal.title === 'Ongoing goal').hidden).toBe(true);
    expect(items.find(i => i._goal.title === 'Fresh goal').hidden).toBe(true);
  });

  it('filters by state: "not-started" shows only 0% goals', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {}, images: {} } });
    const el = mount(2026);
    setState('goals', { '2026': { capstone: [
      { id: 'c1', title: 'Done',    tracking: { type: 'percentage', value: 100 }, tags: [] },
      { id: 'c2', title: 'Ongoing', tracking: { type: 'percentage', value: 50 },  tags: [] },
      { id: 'c3', title: 'Fresh',   tracking: { type: 'percentage', value: 0 },   tags: [] },
    ], milestones: [], wow: [], focus: [] } });
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#capstone-list').querySelectorAll('goal-item').length).toBe(3)
    );

    el._filter = { query: '', states: new Set(['not-started']), dates: new Set(), tags: new Set() };
    el._applyGoalFilter();

    const items = [...el.shadowRoot.querySelector('#capstone-list').querySelectorAll('goal-item')];
    expect(items.find(i => i._goal.title === 'Fresh').hidden).toBe(false);
    expect(items.find(i => i._goal.title === 'Done').hidden).toBe(true);
    expect(items.find(i => i._goal.title === 'Ongoing').hidden).toBe(true);
  });

  it('filters by tag: hides goals that do not have the tag', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {}, images: {} } });
    const el = mount(2026);
    setState('goals', { '2026': { capstone: [
      { id: 'c1', title: 'Health goal',  tracking: { type: 'percentage', value: 0 }, tags: ['health'] },
      { id: 'c2', title: 'Finance goal', tracking: { type: 'percentage', value: 0 }, tags: ['finance'] },
    ], milestones: [], wow: [], focus: [] } });
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#capstone-list').querySelectorAll('goal-item').length).toBe(2)
    );

    el._filter = { query: '', states: new Set(), dates: new Set(), tags: new Set(['health']) };
    el._applyGoalFilter();

    const items = [...el.shadowRoot.querySelector('#capstone-list').querySelectorAll('goal-item')];
    expect(items.find(i => i._goal.title === 'Health goal').hidden).toBe(false);
    expect(items.find(i => i._goal.title === 'Finance goal').hidden).toBe(true);
  });

  it('archived goals are hidden by default (no showArchived flag)', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {}, images: {} } });
    const el = mount(2026);
    setState('goals', { '2026': { capstone: [
      { id: 'c1', title: 'Active goal',   tracking: { type: 'percentage', value: 0 }, tags: [] },
      { id: 'c2', title: 'Archived goal', tracking: { type: 'percentage', value: 0 }, tags: [], archived: true },
    ], milestones: [], wow: [], focus: [] } });
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#capstone-list').querySelectorAll('goal-item').length).toBe(2)
    );

    el._filter = { query: '', states: new Set(), dates: new Set(), tags: new Set() };
    el._applyGoalFilter();

    const items = [...el.shadowRoot.querySelector('#capstone-list').querySelectorAll('goal-item')];
    expect(items.find(i => i._goal.title === 'Active goal').hidden).toBe(false);
    expect(items.find(i => i._goal.title === 'Archived goal').hidden).toBe(true);
  });

  it('archived state pill reveals archived goals and hides non-archived', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {}, images: {} } });
    const el = mount(2026);
    setState('goals', { '2026': { capstone: [
      { id: 'c1', title: 'Active goal',   tracking: { type: 'percentage', value: 0 }, tags: [] },
      { id: 'c2', title: 'Archived goal', tracking: { type: 'percentage', value: 0 }, tags: [], archived: true },
    ], milestones: [], wow: [], focus: [] } });
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#capstone-list').querySelectorAll('goal-item').length).toBe(2)
    );

    el._filter = { query: '', states: new Set(['archived']), dates: new Set(), tags: new Set() };
    el._applyGoalFilter();

    const items = [...el.shadowRoot.querySelector('#capstone-list').querySelectorAll('goal-item')];
    expect(items.find(i => i._goal.title === 'Archived goal').hidden).toBe(false);
    expect(items.find(i => i._goal.title === 'Active goal').hidden).toBe(true);
  });

  it('archived + done pills are OR: shows archived goals and done non-archived goals', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {}, images: {} } });
    const el = mount(2026);
    setState('goals', { '2026': { capstone: [
      { id: 'c1', title: 'Done goal',     tracking: { type: 'percentage', value: 100 }, tags: [] },
      { id: 'c2', title: 'Ongoing goal',  tracking: { type: 'percentage', value: 50 },  tags: [] },
      { id: 'c3', title: 'Archived goal', tracking: { type: 'percentage', value: 0 },   tags: [], archived: true },
    ], milestones: [], wow: [], focus: [] } });
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#capstone-list').querySelectorAll('goal-item').length).toBe(3)
    );

    el._filter = { query: '', states: new Set(['done', 'archived']), dates: new Set(), tags: new Set() };
    el._applyGoalFilter();

    const items = [...el.shadowRoot.querySelector('#capstone-list').querySelectorAll('goal-item')];
    expect(items.find(i => i._goal.title === 'Done goal').hidden).toBe(false);
    expect(items.find(i => i._goal.title === 'Ongoing goal').hidden).toBe(true);
    expect(items.find(i => i._goal.title === 'Archived goal').hidden).toBe(false);
  });

  it('combines query and tag filter (AND logic)', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {}, images: {} } });
    const el = mount(2026);
    setState('goals', { '2026': { capstone: [
      { id: 'c1', title: 'Run daily',    tracking: { type: 'percentage', value: 0 }, tags: ['health'] },
      { id: 'c2', title: 'Run finances', tracking: { type: 'percentage', value: 0 }, tags: ['finance'] },
      { id: 'c3', title: 'Piano',        tracking: { type: 'percentage', value: 0 }, tags: ['health'] },
    ], milestones: [], wow: [], focus: [] } });
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#capstone-list').querySelectorAll('goal-item').length).toBe(3)
    );

    el._filter = { query: 'run', states: new Set(), dates: new Set(), tags: new Set(['health']) };
    el._applyGoalFilter();

    const items = [...el.shadowRoot.querySelector('#capstone-list').querySelectorAll('goal-item')];
    expect(items.find(i => i._goal.title === 'Run daily').hidden).toBe(false);
    expect(items.find(i => i._goal.title === 'Run finances').hidden).toBe(true);
    expect(items.find(i => i._goal.title === 'Piano').hidden).toBe(true);
  });

  it('filters by deadline: "overdue" and "none" pills', async () => {
    const iso = d => { const x = new Date(); x.setDate(x.getDate() + d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
    await boot({ dbName: freshName(), initialState: { goals: {}, images: {} } });
    const el = mount(2026);
    setState('goals', { '2026': { capstone: [
      { id: 'c1', title: 'Overdue goal', tracking: { type: 'percentage', value: 20 }, tags: [], dueDate: iso(-2) },
      { id: 'c2', title: 'Soon goal',    tracking: { type: 'percentage', value: 20 }, tags: [], dueDate: iso(20) },
      { id: 'c3', title: 'No-date goal', tracking: { type: 'percentage', value: 20 }, tags: [] },
    ], milestones: [], wow: [], focus: [] } });
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#capstone-list').querySelectorAll('goal-item').length).toBe(3)
    );
    const items = () => [...el.shadowRoot.querySelector('#capstone-list').querySelectorAll('goal-item')];
    const byTitle = t => items().find(i => i._goal.title === t);

    el._filter = { query: '', states: new Set(), dates: new Set(['overdue']), tags: new Set() };
    el._applyGoalFilter();
    expect(byTitle('Overdue goal').hidden).toBe(false);
    expect(byTitle('Soon goal').hidden).toBe(true);
    expect(byTitle('No-date goal').hidden).toBe(true);

    el._filter = { query: '', states: new Set(), dates: new Set(['none']), tags: new Set() };
    el._applyGoalFilter();
    expect(byTitle('No-date goal').hidden).toBe(false);
    expect(byTitle('Overdue goal').hidden).toBe(true);
  });
});

describe('home-page — create with active filter', () => {
  it('shows a hidden-by-filter toast whose Show action reveals the new goal', async () => {
    _resetToast();
    await boot({ dbName: freshName(), initialState: { goals: {}, images: {} } });
    const el = mount(2026);
    el._filter = { query: '', states: new Set(['done']), dates: new Set(), tags: new Set() };
    el.shadowRoot.querySelector('#add-capstone').click();
    el.shadowRoot.dispatchEvent(new CustomEvent('goal-created', {
      bubbles: true, composed: true, detail: { title: 'Invisible goal' },
    }));

    await vi.waitFor(() => {
      const toastEl = document.querySelector('#toast-container .socle-toast-info');
      expect(toastEl?.textContent).toContain('hidden by the current filter');
    });
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#capstone-list goal-item')?.hidden).toBe(true)
    );

    document.querySelector('#toast-container .socle-toast-btn').click();
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#capstone-list goal-item')?.hidden).toBe(false)
    );
  });

  it('keeps the saved toast when the new goal matches the active filter', async () => {
    _resetToast();
    await boot({ dbName: freshName(), initialState: { goals: {}, images: {} } });
    const el = mount(2026);
    el._filter = { query: '', states: new Set(['not-started']), dates: new Set(), tags: new Set() };
    el.shadowRoot.querySelector('#add-capstone').click();
    el.shadowRoot.dispatchEvent(new CustomEvent('goal-created', {
      bubbles: true, composed: true, detail: { title: 'Visible goal' },
    }));

    await vi.waitFor(() => {
      const toastEl = document.querySelector('#toast-container .socle-toast-success');
      expect(toastEl?.textContent).toContain('“Visible goal” goal saved');
    });
    expect(el.shadowRoot.querySelector('#capstone-list goal-item')?.hidden).toBe(false);
  });
});

describe('home-page — share goal', () => {
  it('shares the goal via goal-share-request from the dialog', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {
      '2026': { capstone: [{ id: 'c1', title: 'Goal', tags: [], tracking: { type: 'percentage', value: 40 } }], milestones: [], wow: [] },
    } } });
    const el = mount(2026);
    const goal = { id: 'c1', title: 'Goal', tags: [], tracking: { type: 'percentage', value: 40 } };
    el.shadowRoot.querySelector('#dialog').dispatchEvent(new CustomEvent('goal-share-request', {
      bubbles: true, composed: true, detail: { goal },
    }));
    await vi.waitFor(() => expect(shareHandoff).toHaveBeenCalledOnce());
    expect(buildGoalHandoff).toHaveBeenCalledWith(goal);
    expect(shareHandoff.mock.calls[0][1]).toBe('Goal');
  });

  it('toasts an error if sharing the goal fails', async () => {
    _resetToast();
    shareHandoff.mockRejectedValueOnce(new Error('share failed'));
    await boot({ dbName: freshName(), initialState: { goals: {} } });
    const el = mount(2026);
    el.shadowRoot.querySelector('#dialog').dispatchEvent(new CustomEvent('goal-share-request', {
      bubbles: true, composed: true, detail: { goal: { id: 'c1', title: 'Goal', tags: [], tracking: { type: 'percentage', value: 0 } } },
    }));
    await vi.waitFor(() => {
      const toastEl = document.querySelector('#toast-container .socle-toast-error');
      expect(toastEl).not.toBeNull();
    });
  });
});

describe('home-page — share goal markdown', () => {
  let writeText;
  beforeEach(() => {
    writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  });

  it('builds markdown for the goal and copies it (no navigator.share in this environment)', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {} } });
    const el = mount(2026);
    const goal = { id: 'c1', title: 'Run a 5k', tags: [], tracking: { type: 'percentage', value: 40 } };
    el.shadowRoot.querySelector('#dialog').dispatchEvent(new CustomEvent('goal-export-request', {
      bubbles: true, composed: true, detail: { goal },
    }));
    el.shadowRoot.querySelector('#goal-export-sheet').dispatchEvent(new CustomEvent('extract-confirm', {
      bubbles: true, composed: true, detail: { metadata: false, notes: false },
    }));
    await vi.waitFor(() => expect(writeText).toHaveBeenCalledOnce());
    expect(writeText.mock.calls[0][0]).toContain('Run a 5k');
  });

  it('shows the copied toast after the clipboard fallback', async () => {
    _resetToast();
    await boot({ dbName: freshName(), initialState: { goals: {} } });
    const el = mount(2026);
    const goal = { id: 'c1', title: 'Run a 5k', tags: [], tracking: { type: 'percentage', value: 40 } };
    el.shadowRoot.querySelector('#dialog').dispatchEvent(new CustomEvent('goal-export-request', {
      bubbles: true, composed: true, detail: { goal },
    }));
    el.shadowRoot.querySelector('#goal-export-sheet').dispatchEvent(new CustomEvent('extract-confirm', {
      bubbles: true, composed: true, detail: { metadata: false, notes: false },
    }));
    await vi.waitFor(() => {
      const toastEl = document.querySelector('#toast-container .socle-toast-success');
      expect(toastEl?.textContent).toContain('Copied to clipboard');
    });
  });

  it('does nothing if extract-confirm fires without a prior goal-export-request', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {} } });
    const el = mount(2026);
    el.shadowRoot.querySelector('#goal-export-sheet').dispatchEvent(new CustomEvent('extract-confirm', {
      bubbles: true, composed: true, detail: { metadata: false, notes: false },
    }));
    await new Promise(r => setTimeout(r, 0));
    expect(writeText).not.toHaveBeenCalled();
  });

  it('toasts an error if the clipboard write rejects', async () => {
    _resetToast();
    writeText.mockRejectedValueOnce(new Error('denied'));
    await boot({ dbName: freshName(), initialState: { goals: {} } });
    const el = mount(2026);
    const goal = { id: 'c1', title: 'Run a 5k', tags: [], tracking: { type: 'percentage', value: 40 } };
    el.shadowRoot.querySelector('#dialog').dispatchEvent(new CustomEvent('goal-export-request', {
      bubbles: true, composed: true, detail: { goal },
    }));
    el.shadowRoot.querySelector('#goal-export-sheet').dispatchEvent(new CustomEvent('extract-confirm', {
      bubbles: true, composed: true, detail: { metadata: false, notes: false },
    }));
    await vi.waitFor(() => {
      const toastEl = document.querySelector('#toast-container .socle-toast-error');
      expect(toastEl).not.toBeNull();
    });
  });
});

describe('home-page — share year', () => {
  it('shares the whole current year via year-share-request from year-header', async () => {
    const yearGoals = { capstone: [{ id: 'c1', title: 'Goal', tags: [], tracking: { type: 'percentage', value: 40 } }], milestones: [], wow: [], focus: [] };
    await boot({ dbName: freshName(), initialState: { goals: { '2026': yearGoals } } });
    const el = mount(2026);
    el.shadowRoot.querySelector('year-header').dispatchEvent(new CustomEvent('year-share-request', {
      bubbles: true, composed: true,
    }));
    await vi.waitFor(() => expect(shareHandoff).toHaveBeenCalledOnce());
    expect(buildYearHandoff).toHaveBeenCalledWith(2026, expect.objectContaining({ capstone: yearGoals.capstone }));
    expect(shareHandoff.mock.calls[0][1]).toBe('2026');
  });

  it('toasts an error if sharing the year fails', async () => {
    _resetToast();
    shareHandoff.mockRejectedValueOnce(new Error('share failed'));
    await boot({ dbName: freshName(), initialState: { goals: {} } });
    const el = mount(2026);
    el.shadowRoot.querySelector('year-header').dispatchEvent(new CustomEvent('year-share-request', {
      bubbles: true, composed: true,
    }));
    await vi.waitFor(() => {
      const toastEl = document.querySelector('#toast-container .socle-toast-error');
      expect(toastEl).not.toBeNull();
    });
  });
});

describe('home-page — export year markdown', () => {
  let writeText;
  beforeEach(() => {
    writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  });

  it('builds markdown for the whole year and copies it (no navigator.share in this environment)', async () => {
    const yearGoals = { capstone: [{ id: 'c1', title: 'Run a 5k', tags: [], tracking: { type: 'percentage', value: 40 } }], milestones: [], wow: [], focus: [] };
    await boot({ dbName: freshName(), initialState: { goals: { '2026': yearGoals } } });
    const el = mount(2026);
    el.shadowRoot.querySelector('year-header').dispatchEvent(new CustomEvent('year-export-confirm', {
      bubbles: true, composed: true, detail: { metadata: false, notes: false },
    }));
    await vi.waitFor(() => expect(writeText).toHaveBeenCalledOnce());
    expect(writeText.mock.calls[0][0]).toContain('Run a 5k');
  });

  it('shows the copied toast after the clipboard fallback', async () => {
    _resetToast();
    await boot({ dbName: freshName(), initialState: { goals: {} } });
    const el = mount(2026);
    el.shadowRoot.querySelector('year-header').dispatchEvent(new CustomEvent('year-export-confirm', {
      bubbles: true, composed: true, detail: { metadata: false, notes: false },
    }));
    await vi.waitFor(() => {
      const toastEl = document.querySelector('#toast-container .socle-toast-success');
      expect(toastEl?.textContent).toContain('Copied to clipboard');
    });
  });

  it('toasts an error if the clipboard write rejects', async () => {
    _resetToast();
    writeText.mockRejectedValueOnce(new Error('denied'));
    await boot({ dbName: freshName(), initialState: { goals: {} } });
    const el = mount(2026);
    el.shadowRoot.querySelector('year-header').dispatchEvent(new CustomEvent('year-export-confirm', {
      bubbles: true, composed: true, detail: { metadata: false, notes: false },
    }));
    await vi.waitFor(() => {
      const toastEl = document.querySelector('#toast-container .socle-toast-error');
      expect(toastEl).not.toBeNull();
    });
  });

  it('includes the reflection block only when the reflection option is checked', async () => {
    await boot({
      dbName: freshName(),
      initialState: {
        goals: {},
        reflections: { '2026': { scores: { people: 5 }, comment: 'Great year' } },
      },
    });
    const el = mount(2026);
    el.shadowRoot.querySelector('year-header').dispatchEvent(new CustomEvent('year-export-confirm', {
      bubbles: true, composed: true, detail: { metadata: false, notes: false, reflection: true },
    }));
    await vi.waitFor(() => expect(writeText).toHaveBeenCalledOnce());
    expect(writeText.mock.calls[0][0]).toContain('Great year');
  });

  it('omits the reflection block when the reflection option is unchecked, even if a reflection exists', async () => {
    await boot({
      dbName: freshName(),
      initialState: {
        goals: {},
        reflections: { '2026': { scores: { people: 5 }, comment: 'Great year' } },
      },
    });
    const el = mount(2026);
    el.shadowRoot.querySelector('year-header').dispatchEvent(new CustomEvent('year-export-confirm', {
      bubbles: true, composed: true, detail: { metadata: false, notes: false, reflection: false },
    }));
    await vi.waitFor(() => expect(writeText).toHaveBeenCalledOnce());
    expect(writeText.mock.calls[0][0]).not.toContain('Great year');
  });
});

// A plain scrollable-area element above Capstone — no fold/unfold-on-scroll
// behaviour (that lived on year-header.js's own fixed positioning in two
// earlier, reverted attempts; both broke in real testing). Opening the
// dialog itself is still owned by year-header.js (openReflection(), see
// year-header.test.js) — this only covers the card's own render + click.
describe('home-page — reflection summary card', () => {
  function stubReflectionDialog(el) {
    const dialog = el.shadowRoot.querySelector('year-header').shadowRoot.querySelector('#reflection-dialog');
    dialog._dialog.show  = vi.fn();
    dialog._dialog.close = vi.fn();
    return dialog;
  }

  it('is hidden when no reflection exists for the year', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {} } });
    const el = mount(2026);
    expect(el.shadowRoot.querySelector('#reflection-card').hidden).toBe(true);
  });

  it('shows the aggregate and comment once a reflection exists', async () => {
    await boot({
      dbName: freshName(),
      initialState: { goals: {}, reflections: { '2026': { scores: { people: 4, health: 4 }, comment: 'Good year' } } },
    });
    const el = mount(2026);
    expect(el.shadowRoot.querySelector('#reflection-card').hidden).toBe(false);
    expect(el.shadowRoot.querySelector('#reflection-card-num').textContent).toBe('4.0');
    expect(el.shadowRoot.querySelector('#reflection-card-comment').textContent).toBe('Good year');
  });

  it('hides the score row when nothing is scored yet but a comment exists', async () => {
    await boot({
      dbName: freshName(),
      initialState: { goals: {}, reflections: { '2026': { scores: {}, comment: 'Just a note' } } },
    });
    const el = mount(2026);
    expect(el.shadowRoot.querySelector('#reflection-card').hidden).toBe(false);
    expect(el.shadowRoot.querySelector('#reflection-card-row').hidden).toBe(true);
  });

  it('sets a fill height for every rated aspect and leaves unrated ones at 0', async () => {
    await boot({
      dbName: freshName(),
      initialState: { goals: {}, reflections: { '2026': { scores: { people: 4, wealth: 5 } } } },
    });
    const el = mount(2026);
    const bars = el.shadowRoot.querySelectorAll('.reflection-card-bar-wrap');
    const byAspect = Object.fromEntries([...bars].map(w => [w.dataset.aspect, w]));
    // The first render of the card grows the bars in from 0 via a double
    // rAF (see home-page.js's _onReflections) — wait for it to flush rather
    // than asserting the fill height synchronously.
    await vi.waitFor(() =>
      expect(byAspect.people.querySelector('.reflection-card-bar-fill').style.getPropertyValue('--bar-fill')).toBe('80%'));
    expect(byAspect.wealth.querySelector('.reflection-card-bar-fill').style.getPropertyValue('--bar-fill')).toBe('100%');
    expect(byAspect.health.querySelector('.reflection-card-bar-fill').style.getPropertyValue('--bar-fill')).toBe('0%');
  });

  it('positions the average tick from an average across all years, including the one being viewed', async () => {
    await boot({
      dbName: freshName(),
      initialState: {
        goals: {},
        reflections: {
          '2025': { scores: { people: 2 } },
          '2026': { scores: { people: 4, wealth: 5 } },
        },
      },
    });
    const el = mount(2026);
    const bars = el.shadowRoot.querySelectorAll('.reflection-card-bar-wrap');
    const byAspect = Object.fromEntries([...bars].map(w => [w.dataset.aspect, w]));
    // people: avg of 2025 (2) and 2026 (4) = 3 -> 3/5 = 60%
    const peopleTick = byAspect.people.querySelector('.reflection-card-bar-tick');
    expect(peopleTick.hidden).toBe(false);
    expect(peopleTick.style.getPropertyValue('--bar-avg')).toBe('60%');
    // wealth: only 2026 has ever rated it, so its average is just its own
    // score (5) — the tick coincides with the bar itself. Expected, not a bug.
    const wealthTick = byAspect.wealth.querySelector('.reflection-card-bar-tick');
    expect(wealthTick.hidden).toBe(false);
    expect(wealthTick.style.getPropertyValue('--bar-avg')).toBe('100%');
    // health: nobody has ever rated it — no average exists, tick stays hidden.
    expect(byAspect.health.querySelector('.reflection-card-bar-tick').hidden).toBe(true);
  });

  it('stays hidden when showCard is explicitly false, even with scores/comment set', async () => {
    await boot({
      dbName: freshName(),
      initialState: { goals: {}, reflections: { '2026': { scores: { people: 4 }, comment: 'hi', showCard: false } } },
    });
    const el = mount(2026);
    expect(el.shadowRoot.querySelector('#reflection-card').hidden).toBe(true);
  });

  it('clicking the card calls year-header\'s openReflection(), pre-filled', async () => {
    await boot({
      dbName: freshName(),
      initialState: { goals: {}, reflections: { '2026': { scores: { people: 4 }, comment: 'Good year' } } },
    });
    const el = mount(2026);
    const dialog = stubReflectionDialog(el);
    el.shadowRoot.querySelector('#reflection-card').click();
    expect(dialog._dialog.show).toHaveBeenCalledOnce();
    expect(dialog.shadowRoot.querySelector('#reflection-comment').value).toBe('Good year');
  });

  it('updates reactively when reflections changes after mount, not just on initial render', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {} } });
    const el = mount(2026);
    expect(el.shadowRoot.querySelector('#reflection-card').hidden).toBe(true);

    setState('reflections', { '2026': { scores: { people: 5 }, comment: 'Added later' } });

    expect(el.shadowRoot.querySelector('#reflection-card').hidden).toBe(false);
    expect(el.shadowRoot.querySelector('#reflection-card-num').textContent).toBe('5.0');
    expect(el.shadowRoot.querySelector('#reflection-card-comment').textContent).toBe('Added later');
  });
});

// ── Reflection card height -> year-header wiring ────────────────────────────
//
// year-header uses this to delay its own compact/photo-hide scroll
// transition until the card has scrolled out of view — see the matching
// threshold tests in year-header.test.js. happy-dom has no real layout
// engine (offsetHeight is always 0), so this only checks the wiring itself
// fires correctly, not real pixel values.

describe('home-page — reflection card height -> year-header wiring', () => {
  it('observes the reflection card and pushes its offsetHeight into year-header on resize', async () => {
    let capturedCallback;
    const observeSpy = vi.fn();
    const OriginalRO = global.ResizeObserver;
    global.ResizeObserver = class {
      constructor(cb) { capturedCallback = cb; }
      observe(el) { observeSpy(el); }
      disconnect() {}
    };
    try {
      await boot({ dbName: freshName(), initialState: { goals: {} } });
      const el = mount(2026);
      const header = el.shadowRoot.querySelector('year-header');
      const card = el.shadowRoot.querySelector('#reflection-card');
      expect(observeSpy).toHaveBeenCalledWith(card);

      Object.defineProperty(card, 'offsetHeight', { value: 123, configurable: true });
      capturedCallback();
      expect(header._reflectionCardHeight).toBe(123);
    } finally {
      global.ResizeObserver = OriginalRO;
    }
  });

  it('disconnects the observer on unsubscribe', async () => {
    // year-header.js has its own unrelated ResizeObserver (for its own
    // height tracking) that shares this same global stub while mounted
    // inside home-page, so this only checks disconnect fires at all, not
    // an exact call count.
    const disconnectSpy = vi.fn();
    const OriginalRO = global.ResizeObserver;
    global.ResizeObserver = class {
      observe() {}
      disconnect() { disconnectSpy(); }
    };
    try {
      await boot({ dbName: freshName(), initialState: { goals: {} } });
      const el = mount(2026);
      el.remove();
      expect(disconnectSpy).toHaveBeenCalled();
    } finally {
      global.ResizeObserver = OriginalRO;
    }
  });
});

// ── Upcoming-dialog pendingFocus landing ────────────────────────────────────

describe('home-page — pendingFocus (Upcoming dialog row tap)', () => {
  it('scrolls to and flashes the goal named in pendingFocus, without opening its dialog', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {
      '2026': { capstone: [], milestones: [{ id: 'm1', title: 'Ship it', tracking: { type: 'percentage', value: 10 } }], wow: [], focus: [] },
    }, images: {} } });
    const el = mount(2026);
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#milestone-list').querySelectorAll('goal-item').length).toBe(1)
    );
    const goalEl = el.shadowRoot.querySelector('#milestone-list goal-item');
    const scrollSpy = vi.spyOn(goalEl, 'scrollIntoView').mockImplementation(() => {});
    const dialogEl = el.shadowRoot.querySelector('#dialog');
    const openSpy = vi.spyOn(dialogEl, 'open');

    setRuntimeState('pendingFocus', { kind: 'goal', id: 'm1' });

    expect(scrollSpy).toHaveBeenCalledOnce();
    // The flash itself waits for the browser's 'scrollend' (so it doesn't play
    // out while the element is still off-screen mid-scroll) — see nav-flash.js.
    document.dispatchEvent(new Event('scrollend'));
    expect(goalEl.classList.contains('nav-flash')).toBe(true);
    // The tap lands you on the goal in its real year/section context — it
    // does not also pop the edit modal.
    expect(openSpy).not.toHaveBeenCalled();
  });

  it('forces the Archived filter pill on when landing on an archived goal, so the row is actually visible to scroll to', async () => {
    // Every goal-item is always rendered (filtering only toggles [hidden]),
    // so an archived goal reached from the Hidden-items dialog is always
    // findable — but its row starts out hidden by the default filter, which
    // would make scrollIntoView/flash a no-op on an invisible element.
    await boot({ dbName: freshName(), initialState: { goals: {
      '2026': { capstone: [{ id: 'a1', title: 'Old goal', tracking: { type: 'percentage', value: 40 }, archived: true }], milestones: [], wow: [], focus: [] },
    }, images: {} } });
    const el = mount(2026);
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#capstone-list').querySelectorAll('goal-item').length).toBe(1)
    );
    const goalEl = el.shadowRoot.querySelector('#capstone-list goal-item');
    expect(goalEl.hidden).toBe(true); // archived, and the Archived pill isn't active yet
    const scrollSpy = vi.spyOn(goalEl, 'scrollIntoView').mockImplementation(() => {});

    setRuntimeState('pendingFocus', { kind: 'goal', id: 'a1' });

    expect(goalEl.hidden).toBe(false);
    expect(el.shadowRoot.querySelector('#fstate-archived').classList.contains('active')).toBe(true);
    expect(scrollSpy).toHaveBeenCalledOnce();
    document.dispatchEvent(new Event('scrollend'));
    expect(goalEl.classList.contains('nav-flash')).toBe(true);
  });

  it('does not touch the Archived filter when landing on a non-archived goal', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {
      '2026': { capstone: [{ id: 'c1', title: 'X', tracking: { type: 'percentage', value: 0 } }], milestones: [], wow: [], focus: [] },
    }, images: {} } });
    const el = mount(2026);
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#capstone-list').querySelectorAll('goal-item').length).toBe(1)
    );
    vi.spyOn(el.shadowRoot.querySelector('#capstone-list goal-item'), 'scrollIntoView').mockImplementation(() => {});

    setRuntimeState('pendingFocus', { kind: 'goal', id: 'c1' });

    expect(el.shadowRoot.querySelector('#fstate-archived').classList.contains('active')).toBe(false);
  });

  it('clears pendingFocus after consuming it', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {
      '2026': { capstone: [{ id: 'c1', title: 'X', tracking: { type: 'percentage', value: 0 } }], milestones: [], wow: [], focus: [] },
    }, images: {} } });
    const el = mount(2026);
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#capstone-list').querySelectorAll('goal-item').length).toBe(1)
    );
    vi.spyOn(el.shadowRoot.querySelector('#capstone-list goal-item'), 'scrollIntoView').mockImplementation(() => {});

    setRuntimeState('pendingFocus', { kind: 'goal', id: 'c1' });

    expect(getState().pendingFocus).toBeNull();
  });

  it('does nothing for a pendingFocus of a different kind', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {} } });
    const el = mount(2026);

    setRuntimeState('pendingFocus', { kind: 'item', id: 'i1' });

    expect(getState().pendingFocus).toEqual({ kind: 'item', id: 'i1' });
  });

  it('does nothing when no goal on this page matches the id (e.g. wrong year)', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {} } });
    const el = mount(2026);

    setRuntimeState('pendingFocus', { kind: 'goal', id: 'does-not-exist' });

    // Left intact, not cleared — see _applyPendingGoalFocus's own comment on
    // why: a real other-year instance still needs to be able to consume it.
    expect(getState().pendingFocus).toEqual({ kind: 'goal', id: 'does-not-exist' });
  });
});

describe('home-page — resuming on a new calendar day refreshes goal urgency', () => {
  function setVisibility(state) {
    Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
  }

  // Fake timers are enabled only after boot()/mount() complete — fake-indexeddb's
  // own async internals rely on real timers, so freezing time any earlier hangs it.
  afterEach(() => { vi.useRealTimers(); setVisibility('visible'); });

  it('recomputes a goal-item\'s urgency icon on visibilitychange once the day has actually moved on', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {} } });
    const el = mount(2026);
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 7, 10)); // Monday
    setState('goals', {
      '2026': {
        capstone: [{ id: 'g1', title: 'Gym', tracking: { type: 'weekly', value: 0, target: 1, entries: [], reminderDays: ['mon'] } }],
        milestones: [], wow: [],
      },
    });
    const item = el.shadowRoot.querySelector('#capstone-list goal-item');
    expect(item.dataset.urgency).toBe('today'); // Monday is itself scheduled — setState notifies synchronously
    expect(item.hasAttribute('data-failed')).toBe(false);

    // Tuesday: Monday's scheduled day was missed and nothing has paid it
    // down since. The two mechanisms diverge here: the dialog-facing icon
    // only checks aggregate count vs. days left (6 days remain for the 1
    // still needed -> still recoverable -> 'today'), but the row's own debt
    // ledger asks the stricter question — was Monday's specific slot ever
    // paid? — and says no: Failed, regardless of the aggregate being fine.
    vi.setSystemTime(new Date(2026, 7, 11));
    setVisibility('visible');
    document.dispatchEvent(new Event('visibilitychange'));

    expect(item.dataset.urgency).toBe('today');
    expect(item.hasAttribute('data-failed')).toBe(true);
  });

  it('does not refresh while the tab stays hidden, even once the day has moved on', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {} } });
    const el = mount(2026);
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 7, 10)); // Monday
    setState('goals', {
      '2026': {
        capstone: [{ id: 'g1', title: 'Gym', tracking: { type: 'weekly', value: 0, target: 1, entries: [], reminderDays: ['mon'] } }],
        milestones: [], wow: [],
      },
    });
    expect(el.shadowRoot.querySelector('#capstone-list goal-item').dataset.urgency).toBe('today');

    vi.setSystemTime(new Date(2026, 7, 11));
    setVisibility('hidden');
    document.dispatchEvent(new Event('visibilitychange'));

    const item = el.shadowRoot.querySelector('#capstone-list goal-item');
    expect(item.dataset.urgency).toBe('today'); // unchanged — still hidden, nothing re-ran
  });
});

describe('home-page — goalsDeadlinesVisible gates every goal-item and year-header\'s own hidden badge', () => {
  // The badge lives next to year-header's always-visible filter-toggle
  // button, not inside the collapsible date-filter-row — it needs to warn
  // the user before they'd think to open the filter panel at all.
  function badgeHidden(el) {
    return el.shadowRoot.querySelector('year-header').shadowRoot.querySelector('#deadlines-hidden-badge').hidden;
  }

  it('defaults visible for the current year (2026, the year mount() uses) with nothing stored', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {} } });
    const el = mount(2026);
    setState('goals', {
      '2026': { capstone: [{ id: 'g1', title: 'Gym', tracking: { type: 'percentage', value: 40 }, dueDate: '2020-01-01' }], milestones: [], wow: [], focus: [] },
    });
    const item = el.shadowRoot.querySelector('#capstone-list goal-item');
    expect(item.dataset.urgency).toBe('overdue');
    expect(item.hasAttribute('data-failed')).toBe(true);
    expect(badgeHidden(el)).toBe(true);
  });

  it('setting goalsDeadlinesVisible[year] to false suppresses every goal-item\'s urgency and shows the hidden badge', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {} } });
    const el = mount(2026);
    setState('goals', {
      '2026': { capstone: [{ id: 'g1', title: 'Gym', tracking: { type: 'percentage', value: 40 }, dueDate: '2020-01-01' }], milestones: [], wow: [], focus: [] },
    });
    setState('goalsDeadlinesVisible', { 2026: 'off' });
    const item = el.shadowRoot.querySelector('#capstone-list goal-item');
    expect(item.dataset.urgency).toBe('none');
    expect(badgeHidden(el)).toBe(false);
  });

  it('explicitly showing a non-current year restores real urgency', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {} } });
    const el = mount(2020);
    setState('goals', {
      '2020': { capstone: [{ id: 'g1', title: 'Gym', tracking: { type: 'percentage', value: 40 }, dueDate: '2020-01-01' }], milestones: [], wow: [], focus: [] },
    });
    // 2020 isn't the real current year, so it defaults hidden.
    let item = el.shadowRoot.querySelector('#capstone-list goal-item');
    expect(item.dataset.urgency).toBe('none');
    expect(badgeHidden(el)).toBe(false);

    setState('goalsDeadlinesVisible', { 2020: 'full' });
    item = el.shadowRoot.querySelector('#capstone-list goal-item');
    expect(item.dataset.urgency).toBe('overdue');
    expect(item.hasAttribute('data-failed')).toBe(true);
    expect(badgeHidden(el)).toBe(true);
  });

  it('\'warn\' shows the icon and is not treated as hidden, but never shows Failed', async () => {
    await boot({ dbName: freshName(), initialState: { goals: {} } });
    const el = mount(2020);
    setState('goals', {
      '2020': { capstone: [{ id: 'g1', title: 'Gym', tracking: { type: 'percentage', value: 40 }, dueDate: '2020-01-01' }], milestones: [], wow: [], focus: [] },
    });
    setState('goalsDeadlinesVisible', { 2020: 'warn' });
    const item = el.shadowRoot.querySelector('#capstone-list goal-item');
    expect(item.dataset.urgency).toBe('overdue');
    expect(item.hasAttribute('data-failed')).toBe(false);
    expect(badgeHidden(el)).toBe(true); // badge's own .hidden stays true (not shown) — 'warn' is not "hidden", only 'off' shows the awareness badge
  });
});

// ── Aggregate ("Group") goals: the graph handed to the dialog, and the
//    prune that has to land before the edit snapshot ───────────────────────

describe('home-page — aggregate goals', () => {
  const pct = (id, value) => ({ id, title: id, tags: [], tracking: { type: 'percentage', value } });
  const agg = (id, members) => ({
    id, title: id, tags: [], tracking: { type: 'aggregate', aggValue: 0, members },
  });
  const ref = (goalId, section = 'focus', year = '2026') => ({ year, section, goalId });

  async function bootWith(goals) {
    await boot({ dbName: freshName(), initialState: { goals, images: {} } });
  }
  function tapGoal(el, listId, goal) {
    el.shadowRoot.querySelector(listId).dispatchEvent(new CustomEvent('goal-tap', {
      bubbles: true, composed: true, detail: { goal },
    }));
  }

  it('hands the dialog every goal in the store, flattened with its address', async () => {
    await bootWith({
      '2026': { capstone: [pct('c1', 10)], milestones: [], wow: [], focus: [pct('f1', 20)] },
      '2027': { capstone: [], milestones: [pct('m1', 30)], wow: [], focus: [] },
    });
    const el = mount(2026);
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#capstone-list').querySelectorAll('goal-item').length).toBe(1));

    tapGoal(el, '#capstone-list', pct('c1', 10));
    const available = el.shadowRoot.querySelector('#dialog').availableGoals;
    expect(available.map(e => `${e.year}|${e.section}|${e.goal.id}`).sort())
      .toEqual(['2026|capstone|c1', '2026|focus|f1', '2027|milestones|m1']);
  });

  it('skips non-array keys on a year object when collecting', async () => {
    // A year object is not guaranteed to hold only section arrays.
    await bootWith({
      '2026': { capstone: [pct('c1', 10)], milestones: [], wow: [], focus: [], stray: 'not an array' },
    });
    const el = mount(2026);
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#capstone-list').querySelectorAll('goal-item').length).toBe(1));
    tapGoal(el, '#capstone-list', pct('c1', 10));
    expect(el.shadowRoot.querySelector('#dialog').availableGoals).toHaveLength(1);
  });

  it('prunes a dead member reference when the dialog opens', async () => {
    await bootWith({
      '2026': {
        capstone: [agg('a1', [ref('f1'), ref('ghost')])],
        milestones: [], wow: [], focus: [pct('f1', 50)],
      },
    });
    const el = mount(2026);
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#capstone-list').querySelectorAll('goal-item').length).toBe(1));

    tapGoal(el, '#capstone-list', getState().goals['2026'].capstone[0]);
    await vi.waitFor(() =>
      expect(getState().goals['2026'].capstone[0].tracking.members).toEqual([ref('f1')]));
  });

  it('leaves a healthy group untouched on open — no write at all', async () => {
    await bootWith({
      '2026': {
        capstone: [agg('a1', [ref('f1')])],
        milestones: [], wow: [], focus: [pct('f1', 50)],
      },
    });
    const el = mount(2026);
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#capstone-list').querySelectorAll('goal-item').length).toBe(1));

    const before = getState().goals['2026'].capstone[0];
    tapGoal(el, '#capstone-list', before);
    expect(getState().goals['2026'].capstone[0]).toBe(before); // same reference
  });

  it('takes the edit snapshot AFTER the prune, so closing untouched shows no toast', async () => {
    // The ordering bug this guards: _onGoalClosed compares the store against
    // _editSnapshot, so a prune captured on the wrong side of that read reads
    // as a user edit and fires a "Goal saved" toast whose Undo would restore
    // the dead reference.
    _resetToast();
    await bootWith({
      '2026': {
        capstone: [agg('a1', [ref('f1'), ref('ghost')])],
        milestones: [], wow: [], focus: [pct('f1', 50)],
      },
    });
    const el = mount(2026);
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#capstone-list').querySelectorAll('goal-item').length).toBe(1));

    tapGoal(el, '#capstone-list', getState().goals['2026'].capstone[0]);
    await vi.waitFor(() =>
      expect(getState().goals['2026'].capstone[0].tracking.members).toHaveLength(1));

    // Close with no edits whatsoever.
    el.shadowRoot.querySelector('#dialog').dispatchEvent(new CustomEvent('goal-closed', {
      bubbles: true, composed: true, detail: {},
    }));
    await new Promise(r => setTimeout(r, 0));
    expect(document.querySelector('#toast-container .socle-toast-success')).toBeNull();
  });

  it('still toasts when the group is genuinely edited — the control for the test above', async () => {
    // Without this, a selector that stopped matching would make the previous
    // test pass for the wrong reason.
    _resetToast();
    await bootWith({
      '2026': {
        capstone: [agg('a1', [ref('f1')])],
        milestones: [], wow: [], focus: [pct('f1', 50)],
      },
    });
    const el = mount(2026);
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#capstone-list').querySelectorAll('goal-item').length).toBe(1));

    tapGoal(el, '#capstone-list', getState().goals['2026'].capstone[0]);
    el.shadowRoot.querySelector('#dialog').dispatchEvent(new CustomEvent('goal-title-changed', {
      bubbles: true, composed: true, detail: { title: 'Renamed' },
    }));
    await vi.waitFor(() =>
      expect(getState().goals['2026'].capstone[0].title).toBe('Renamed'));

    el.shadowRoot.querySelector('#dialog').dispatchEvent(new CustomEvent('goal-closed', {
      bubbles: true, composed: true, detail: {},
    }));
    await vi.waitFor(() =>
      expect(document.querySelector('#toast-container .socle-toast-success')?.textContent)
        // The live title, not the one captured when the dialog opened.
        .toContain('“Renamed” goal saved'));
  });
});

// ── Date-filter pills vs. the row's own marker ────────────────────────────
// These pills mirror the calendar marker, and for two types they silently
// did not: the filter gated on a bare `percentValue(goal) < 100`, but a
// countdown reads 100% from (just before) its due date onward and an Avoid
// goal reads 100% whenever it is within allowance — so both were gated out
// before their bucket was ever computed, and "Week" could not surface a goal
// due today. A third case was missed for a different reason: pace urgency
// was invisible to the filter entirely. See isActiveForUrgency (tracking.js)
// and matchesGoalDateBucket (frequency-urgency.js).
describe('home-page — date filter covers every goal type', () => {
  const YEAR = String(new Date().getFullYear());
  const offsetIso = n => {
    const d = new Date();
    d.setDate(d.getDate() + n);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const TODAY = offsetIso(0);

  // The goal filter is localStorage-backed (FilterState, keyed per year) and
  // store reset() does not touch localStorage, so a pill left selected by an
  // earlier test in this file would otherwise carry into these ones.
  beforeEach(() => { localStorage.removeItem(`telos:filter:goals:${YEAR}`); });

  async function mountWithGoals(capstone) {
    await boot({ dbName: freshName(), initialState: { goals: {}, images: {} } });
    const el = mount(YEAR);
    setState('goals', { [YEAR]: { capstone, milestones: [], wow: [], focus: [] } });
    setState('goalsDeadlinesVisible', { [YEAR]: 'full' });
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#capstone-list').querySelectorAll('goal-item').length)
        .toBe(capstone.length));
    return el;
  }

  function clickDatePill(el, key) {
    el.shadowRoot.querySelector('date-filter-row')
      .shadowRoot.querySelector(`.filter-date-pill[data-date="${key}"]`).click();
  }

  const shownIds = el => [...el.shadowRoot.querySelector('#capstone-list').querySelectorAll('goal-item')]
    .filter(g => !g.hidden).map(g => g._goal.id).sort();

  it('shows a countdown and an Avoid goal due today under the Week pill', async () => {
    const el = await mountWithGoals([
      { id: 'pct',   title: 'percentage',  dueDate: TODAY, tracking: { type: 'percentage', value: 50 } },
      { id: 'cd',    title: 'countdown',   dueDate: TODAY, tracking: { type: 'countdown', startDate: `${YEAR}-01-01` } },
      { id: 'avoid', title: 'avoid',       dueDate: TODAY, tracking: { type: 'decreasing', target: 2, entries: [] } },
      { id: 'far',   title: 'far off',     dueDate: offsetIso(90), tracking: { type: 'percentage', value: 50 } },
    ]);

    clickDatePill(el, 'week');
    await vi.waitFor(() => expect(shownIds(el)).toEqual(['avoid', 'cd', 'pct']));
  });

  it('gives the countdown and Avoid rows the same today marker the pill now matches', async () => {
    const el = await mountWithGoals([
      { id: 'cd',    title: 'countdown', dueDate: TODAY, tracking: { type: 'countdown', startDate: `${YEAR}-01-01` } },
      { id: 'avoid', title: 'avoid',     dueDate: TODAY, tracking: { type: 'decreasing', target: 2, entries: [] } },
    ]);
    const byId = id => [...el.shadowRoot.querySelectorAll('goal-item')].find(g => g._goal.id === id);
    await vi.waitFor(() => {
      expect(byId('cd').dataset.urgency).toBe('today');
      expect(byId('avoid').dataset.urgency).toBe('today');
    });
  });

  it('surfaces a pace-overdue frequency goal under Overdue despite having no dueDate', async () => {
    // 7x/week with nothing logged is unrecoverable on any day but Monday.
    const el = await mountWithGoals([
      { id: 'pace',  title: 'daily habit', tracking: { type: 'weekly', target: 7, entries: [], reminderDays: 'any' } },
      { id: 'quiet', title: 'undated',     tracking: { type: 'percentage', value: 50 } },
    ]);
    const pace = [...el.shadowRoot.querySelectorAll('goal-item')].find(g => g._goal.id === 'pace');
    // Only meaningful while the row itself reads overdue (not true on a Monday).
    await vi.waitFor(() => expect(pace.dataset.urgency).not.toBe(undefined));
    if (pace.dataset.urgency !== 'overdue') return;

    clickDatePill(el, 'overdue');
    await vi.waitFor(() => expect(shownIds(el)).toEqual(['pace']));
  });

  it('does not redden or flag a countdown past its due date — it is finished', async () => {
    const el = await mountWithGoals([
      { id: 'lapsed', title: 'lapsed countdown', dueDate: offsetIso(-10), tracking: { type: 'countdown', startDate: `${YEAR}-01-01` } },
      { id: 'late',   title: 'lapsed percentage', dueDate: offsetIso(-10), tracking: { type: 'percentage', value: 50 } },
    ]);
    const byId = id => [...el.shadowRoot.querySelectorAll('goal-item')].find(g => g._goal.id === id);
    await vi.waitFor(() => expect(byId('late').dataset.urgency).toBe('overdue'));
    // The countdown reached its date: no marker, no full-row red.
    expect(byId('lapsed').dataset.urgency).toBe('none');
    expect(byId('lapsed').hasAttribute('data-failed')).toBe(false);
    // ...and a percentage goal that genuinely missed its deadline still does.
    expect(byId('late').hasAttribute('data-failed')).toBe(true);

    clickDatePill(el, 'overdue');
    await vi.waitFor(() => expect(shownIds(el)).toEqual(['late']));
  });

  it('still hides a genuinely completed goal from every dated pill', async () => {
    const el = await mountWithGoals([
      { id: 'done', title: 'finished', dueDate: TODAY, tracking: { type: 'percentage', value: 100 } },
      { id: 'open', title: 'open',     dueDate: TODAY, tracking: { type: 'percentage', value: 40 } },
    ]);
    clickDatePill(el, 'week');
    await vi.waitFor(() => expect(shownIds(el)).toEqual(['open']));
  });
});

// Undo is rendered last so it keeps the end-edge position; every earlier
// button carries .socle-toast-btn-secondary (Socle 1.7.0's multi-action toast).
function undoBtn() {
  return document.querySelector('#toast-container .socle-toast-btn:not(.socle-toast-btn-secondary)');
}

describe('home-page — goal move/copy with clear-progress', () => {
  const logged = { id: 'g1', title: 'Gym', tracking: { type: 'weekly', target: 3, entries: ['2026-06-01', '2026-06-03'] } };

  async function seed() {
    await boot({ dbName: freshName(), initialState: { goals: {
      '2026': { capstone: [], milestones: [structuredClone(logged)], wow: [], focus: [] },
    }, images: {} } });
    const el = mount(2026);
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('#milestone-list').querySelectorAll('goal-item').length).toBe(1)
    );
    return el;
  }

  function move(el, detail) {
    el.shadowRoot.querySelector('#dialog').dispatchEvent(new CustomEvent('goal-move', {
      bubbles: true, composed: true,
      detail: { goal: structuredClone(logged), fromYear: '2026', fromSection: 'milestones', ...detail },
    }));
  }

  it('names the moved goal and its destination section in the toast', async () => {
    _resetToast();
    const el = await seed();
    move(el, { toYear: '2027', toSection: 'wow', copy: false, resetProgress: false });
    await vi.waitFor(() =>
      expect(document.querySelector('#toast-container .socle-toast-success')?.textContent)
        .toContain('“Gym” goal moved to Wow Moments'));
  });

  it('names the copied goal in the toast', async () => {
    _resetToast();
    const el = await seed();
    move(el, { toYear: '2027', toSection: 'milestones', copy: true, resetProgress: false });
    await vi.waitFor(() =>
      expect(document.querySelector('#toast-container .socle-toast-success')?.textContent)
        .toContain('“Gym” goal copied to Milestones'));
  });

  it('carries the log across by default, exactly as before', async () => {
    const el = await seed();
    move(el, { toYear: '2027', toSection: 'milestones', copy: true, resetProgress: false });
    await vi.waitFor(() =>
      expect(getState().goals['2027'].milestones[0].tracking.entries).toEqual(['2026-06-01', '2026-06-03'])
    );
  });

  it('lands a copy with an empty log when the switch was on, leaving the source intact', async () => {
    const el = await seed();
    move(el, { toYear: '2027', toSection: 'milestones', copy: true, resetProgress: true });
    await vi.waitFor(() =>
      expect(getState().goals['2027'].milestones[0].tracking.entries).toEqual([])
    );
    // The point of a copy: the original keeps its own history.
    expect(getState().goals['2026'].milestones[0].tracking.entries).toEqual(['2026-06-01', '2026-06-03']);
    expect(getState().goals['2027'].milestones[0].tracking.target).toBe(3);
    expect(getState().goals['2027'].milestones[0].id).not.toBe('g1');
  });

  it('clears the log on a move too, and leaves nothing behind in the source section', async () => {
    const el = await seed();
    move(el, { toYear: '2027', toSection: 'focus', copy: false, resetProgress: true });
    await vi.waitFor(() =>
      expect(getState().goals['2027'].focus[0].tracking.entries).toEqual([])
    );
    expect(getState().goals['2026'].milestones).toEqual([]);
    expect(getState().goals['2027'].focus[0].id).toBe('g1');
  });

  it('offers an Undo that puts the cleared log back', async () => {
    _resetToast();
    const el = await seed();
    move(el, { toYear: '2027', toSection: 'focus', copy: false, resetProgress: true });
    await vi.waitFor(() => expect(getState().goals['2026'].milestones).toEqual([]));
    await vi.waitFor(() => expect(undoBtn()).toBeTruthy());
    undoBtn().click();
    await vi.waitFor(() =>
      expect(getState().goals['2026'].milestones[0].tracking.entries).toEqual(['2026-06-01', '2026-06-03'])
    );
    expect(getState().goals['2027']?.focus ?? []).toEqual([]);
  });

  it('offers Go to alongside Undo, with Undo last', async () => {
    _resetToast();
    const el = await seed();
    move(el, { toYear: '2027', toSection: 'focus', copy: false, resetProgress: false });
    await vi.waitFor(() =>
      expect(document.querySelectorAll('#toast-container .socle-toast-btn').length).toBe(2));
    const labels = [...document.querySelectorAll('#toast-container .socle-toast-btn')]
      .map(b => b.textContent);
    expect(labels).toEqual(['Go to', 'Undo']);
    // Undo must stay at the end edge, so it is the non-secondary one.
    expect(undoBtn().textContent).toBe('Undo');
  });

  it('Go to hands the moved goal to the destination year via pendingFocus', async () => {
    _resetToast();
    const el = await seed();
    move(el, { toYear: '2027', toSection: 'focus', copy: false, resetProgress: false });
    await vi.waitFor(() =>
      expect(document.querySelectorAll('#toast-container .socle-toast-btn').length).toBe(2));
    document.querySelector('#toast-container .socle-toast-btn').click(); // Go to
    // Left set deliberately: only the page instance that finds the goal clears
    // it (see _applyPendingGoalFocus), and this page is on 2026.
    expect(getState().pendingFocus).toEqual({ kind: 'goal', id: 'g1' });
  });

  it('Go to also suppresses bottom-nav\'s own scroll restore, so it can\'t clobber the pendingFocus scrollIntoView', async () => {
    _resetToast();
    const el = await seed();
    move(el, { toYear: '2027', toSection: 'focus', copy: false, resetProgress: false });
    await vi.waitFor(() =>
      expect(document.querySelectorAll('#toast-container .socle-toast-btn').length).toBe(2));
    document.querySelector('#toast-container .socle-toast-btn').click(); // Go to
    expect(getState().suppressScrollRestore).toBe(true);
  });
});
