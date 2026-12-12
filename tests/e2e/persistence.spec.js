import { test, expect } from '@playwright/test';
import { waitForPage as waitForHomePage, waitForListsPage, waitForListDetailPage, waitForIDBFlush } from './helpers.js';

const currentYear = new Date().getFullYear();

async function createCapstoneGoal(page, title) {
  await page.evaluate(() => {
    document.querySelector('app-router').shadowRoot
      .querySelector('home-page').shadowRoot
      .querySelector('#add-capstone').click();
  });
  await page.waitForFunction(() => {
    const d = document.querySelector('app-router')?.shadowRoot
      ?.querySelector('home-page')?.shadowRoot
      ?.querySelector('goal-dialog')?.shadowRoot
      ?.querySelector('#modal')?.shadowRoot?.querySelector('dialog');
    return d?.open;
  });
  await page.evaluate(t => {
    const sr = document.querySelector('app-router').shadowRoot
      .querySelector('home-page').shadowRoot
      .querySelector('goal-dialog').shadowRoot;
    const inp = sr.querySelector('input');
    inp.value = t;
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    sr.querySelector('#close').click();
  }, title);
  await page.waitForFunction(() => {
    const list = document.querySelector('app-router')?.shadowRoot
      ?.querySelector('home-page')?.shadowRoot
      ?.querySelector('#capstone-list');
    return list?.querySelectorAll('goal-item').length > 0;
  });
}

function getCapstoneItem(page) {
  return page.evaluate(() => {
    const item = document.querySelector('app-router')?.shadowRoot
      ?.querySelector('home-page')?.shadowRoot
      ?.querySelector('#capstone-list goal-item');
    return item ? { title: item._goal?.title, percentage: item._goal?.tracking?.value } : null;
  });
}

test.describe('Data persistence', () => {
  test('capstone goal title persists across page reload', async ({ page }) => {
    await page.goto(`/${currentYear}`);
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    await waitForHomePage(page);

    await createCapstoneGoal(page, 'Run a marathon');

    await waitForIDBFlush(page);
    await page.reload();
    await waitForHomePage(page);

    await page.waitForFunction(() => {
      const list = document.querySelector('app-router')?.shadowRoot
        ?.querySelector('home-page')?.shadowRoot
        ?.querySelector('#capstone-list');
      return list?.querySelectorAll('goal-item').length > 0;
    });

    const item = await getCapstoneItem(page);
    expect(item?.title).toBe('Run a marathon');
  });

  test('capstone goal progress persists across page reload', async ({ page }) => {
    await page.goto(`/${currentYear}`);
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    await waitForHomePage(page);

    await createCapstoneGoal(page, 'Persistence test');

    await page.evaluate(() => {
      const bar = document.querySelector('app-router').shadowRoot
        .querySelector('home-page').shadowRoot
        .querySelector('#capstone-list goal-item').shadowRoot
        .querySelector('.bar');
      bar?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    });

    await page.waitForFunction(() => {
      const item = document.querySelector('app-router')?.shadowRoot
        ?.querySelector('home-page')?.shadowRoot
        ?.querySelector('#capstone-list goal-item');
      return (item?._goal?.tracking?.value ?? 0) > 0;
    });

    const before = await getCapstoneItem(page);

    await waitForIDBFlush(page);
    await page.reload();
    await waitForHomePage(page);

    await page.waitForFunction(() => {
      const list = document.querySelector('app-router')?.shadowRoot
        ?.querySelector('home-page')?.shadowRoot?.querySelector('#capstone-list');
      return list?.querySelectorAll('goal-item').length > 0;
    });

    const after = await getCapstoneItem(page);
    expect(after?.percentage).toBe(before?.percentage);
  });

  test('editing an existing frequency goal (weekly→monthly switch + target) persists across page reload', async ({ page }) => {
    await page.goto(`/${currentYear}`);
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    await waitForHomePage(page);

    // Create as weekly via the type pill, same as frequency-goals.spec.js.
    await page.evaluate(() => {
      document.querySelector('app-router').shadowRoot
        .querySelector('home-page').shadowRoot
        .querySelector('#add-capstone').click();
    });
    await page.waitForFunction(() => {
      const d = document.querySelector('app-router')?.shadowRoot
        ?.querySelector('home-page')?.shadowRoot
        ?.querySelector('goal-dialog')?.shadowRoot
        ?.querySelector('#modal')?.shadowRoot?.querySelector('dialog');
      return d?.open;
    });
    await page.evaluate(() => {
      document.querySelector('app-router').shadowRoot
        .querySelector('home-page').shadowRoot
        .querySelector('goal-dialog').shadowRoot
        .querySelector('.type-pill[data-type="weekly"]').click();
    });
    await page.evaluate(() => {
      const sr = document.querySelector('app-router').shadowRoot
        .querySelector('home-page').shadowRoot
        .querySelector('goal-dialog').shadowRoot;
      const inp = sr.querySelector('input');
      inp.value = 'Stretch';
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      sr.querySelector('#close').click();
    });
    await page.waitForFunction(() => {
      const list = document.querySelector('app-router')?.shadowRoot
        ?.querySelector('home-page')?.shadowRoot
        ?.querySelector('#capstone-list');
      return list?.querySelectorAll('goal-item').length > 0;
    });

    // Reopen and switch weekly → monthly, bump the target.
    const barBox = await page.evaluate(() => {
      const bar = document.querySelector('app-router').shadowRoot
        .querySelector('home-page').shadowRoot
        .querySelector('#capstone-list goal-item').shadowRoot
        .querySelector('.bar');
      return bar.getBoundingClientRect().toJSON();
    });
    await page.mouse.move(barBox.x + barBox.width * 0.5, barBox.y + barBox.height / 2);
    await page.mouse.down();
    await page.mouse.up();
    await page.waitForFunction(() => {
      const d = document.querySelector('app-router')?.shadowRoot
        ?.querySelector('home-page')?.shadowRoot
        ?.querySelector('goal-dialog')?.shadowRoot
        ?.querySelector('#modal')?.shadowRoot?.querySelector('dialog');
      return d?.open;
    });
    // Type/target show a plain readout for an existing goal — "Change type"
    // in the ⋮ menu reveals the pill group before interacting with it.
    await page.evaluate(() => {
      document.querySelector('app-router').shadowRoot
        .querySelector('home-page').shadowRoot
        .querySelector('goal-dialog').shadowRoot
        .querySelector('#menu-btn').click();
    });
    await page.waitForFunction(() => {
      const sheet = document.querySelector('app-router')?.shadowRoot
        ?.querySelector('home-page')?.shadowRoot
        ?.querySelector('goal-dialog')?.shadowRoot
        ?.querySelector('#action-sheet')?.shadowRoot?.querySelector('dialog');
      return sheet?.open;
    });
    await page.evaluate(() => {
      document.querySelector('app-router').shadowRoot
        .querySelector('home-page').shadowRoot
        .querySelector('goal-dialog').shadowRoot
        .querySelector('#action-change-type-btn').click();
    });
    await page.evaluate(() => {
      document.querySelector('app-router').shadowRoot
        .querySelector('home-page').shadowRoot
        .querySelector('goal-dialog').shadowRoot
        .querySelector('.type-pill[data-type="monthly"]').click();
    });
    await page.evaluate(() => {
      document.querySelector('app-router').shadowRoot
        .querySelector('home-page').shadowRoot
        .querySelector('goal-dialog').shadowRoot
        .querySelector('#target-up').click();
    });
    await page.waitForFunction(() => {
      const item = document.querySelector('app-router').shadowRoot
        .querySelector('home-page').shadowRoot
        .querySelector('#capstone-list goal-item');
      return item?._goal?.tracking?.type === 'monthly' && item?._goal?.tracking?.target === 5;
    });
    await page.evaluate(() => {
      document.querySelector('app-router').shadowRoot
        .querySelector('home-page').shadowRoot
        .querySelector('goal-dialog').shadowRoot
        .querySelector('#close').click();
    });

    await waitForIDBFlush(page);
    await page.reload();
    await waitForHomePage(page);
    await page.waitForFunction(() => {
      const list = document.querySelector('app-router')?.shadowRoot
        ?.querySelector('home-page')?.shadowRoot?.querySelector('#capstone-list');
      return list?.querySelectorAll('goal-item').length > 0;
    });

    const tracking = await page.evaluate(() => {
      const item = document.querySelector('app-router').shadowRoot
        .querySelector('home-page').shadowRoot
        .querySelector('#capstone-list goal-item');
      return item._goal.tracking;
    });
    expect(tracking.type).toBe('monthly');
    expect(tracking.target).toBe(5);
  });

  test('app shell renders after reload', async ({ page }) => {
    await page.goto('/');
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    await waitForHomePage(page);
    await page.reload();
    await waitForHomePage(page);
    await expect(page.locator('app-router')).toBeAttached();
  });

  test('year navigation shows independent goals per year', async ({ page }) => {
    await page.goto(`/${currentYear}`);
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    await waitForHomePage(page);

    const prevYear = currentYear - 1;
    await page.goto(`/${prevYear}`);
    await waitForHomePage(page);

    const yearDisplayed = await page.evaluate(() =>
      document.querySelector('app-router')?.shadowRoot
        ?.querySelector('home-page')?.shadowRoot
        ?.querySelector('year-header')?.shadowRoot
        ?.querySelector('#year')?.textContent
    );
    expect(yearDisplayed).toBe(String(prevYear));
  });

  // Guards the pre-boot bottom-nav timing fix: the nav pill mounts (and
  // subscribes) before boot() loads state, so its urgency roll-up must be
  // refreshed after boot — which must also hold on a cold reload from IDB.
  test('nav-pill urgency roll-up appears after a cold reload from persisted data', async ({ page }) => {
    await page.goto(`/${currentYear}`);
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    await waitForHomePage(page);

    // Seed a list holding one overdue open item, then reload so the app boots
    // from persisted state rather than a live setState.
    await page.evaluate(async () => {
      const d = new Date();
      d.setDate(d.getDate() - 2);
      const overdue = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const lists = [{ id: 'l1', name: 'Groceries', items: [
        { id: 'i1', title: 'Milk', status: 'open', tags: [], inGoals: [], dueDate: overdue },
      ] }];
      await new Promise((res, rej) => {
        const r = indexedDB.open('telos', 1);
        r.onsuccess = () => {
          const db = r.result;
          const tx = db.transaction('state', 'readwrite');
          const os = tx.objectStore('state');
          const g = os.get('root');
          g.onsuccess = () => os.put({ id: 'root', data: { ...(g.result?.data ?? {}), lists } });
          tx.oncomplete = () => { db.close(); res(); };
          tx.onerror = () => { db.close(); rej(tx.error); };
        };
        r.onerror = () => rej(r.error);
      });
    });

    await page.reload();
    await waitForHomePage(page);

    const handle = await page.waitForFunction(() => {
      const dot = document.querySelector('bottom-nav')?.shadowRoot?.querySelector('#lists-dot');
      return dot && !dot.hidden ? { urgency: dot.dataset.urgency, count: dot.dataset.count } : null;
    });
    const val = await handle.jsonValue();
    expect(val.urgency).toBe('overdue');
    expect(val.count).toBe('1');
  });

  // Guards the new archived field's round-trip through the real IDB boot path
  // (unit tests use fake-indexeddb; this exercises the genuine browser store).
  test('archiving a list persists across a cold reload from IDB', async ({ page }) => {
    await page.goto(`/${currentYear}`);
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    await waitForHomePage(page);

    await page.evaluate(() =>
      document.querySelector('bottom-nav').shadowRoot.querySelector('#pill-lists').click()
    );
    await waitForListsPage(page);

    await page.evaluate(() => {
      document.querySelector('app-router').shadowRoot
        .querySelector('lists-page').shadowRoot
        .querySelector('#add-row').click();
    });
    await page.waitForFunction(() => {
      const d = document.querySelector('app-router')?.shadowRoot
        ?.querySelector('lists-page')?.shadowRoot
        ?.querySelector('list-dialog')?.shadowRoot
        ?.querySelector('#modal')?.shadowRoot?.querySelector('dialog');
      return d?.open;
    });
    await page.evaluate(() => {
      const inp = document.querySelector('app-router').shadowRoot
        .querySelector('lists-page').shadowRoot
        .querySelector('list-dialog').shadowRoot
        .querySelector('#input');
      inp.value = 'Persist archive test';
      inp.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.evaluate(() => {
      document.querySelector('app-router').shadowRoot
        .querySelector('lists-page').shadowRoot
        .querySelector('list-dialog').shadowRoot
        .querySelector('#close').click();
    });
    await page.waitForFunction(() =>
      (document.querySelector('app-router')?.shadowRoot
        ?.querySelector('lists-page')?.shadowRoot
        ?.querySelector('#list-container')?.querySelectorAll('lists-page-item').length ?? 0) >= 1
    );

    await page.evaluate(() => {
      const item = document.querySelector('app-router').shadowRoot
        .querySelector('lists-page').shadowRoot
        .querySelector('#list-container lists-page-item');
      const row = item.shadowRoot.querySelector('.row');
      row.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true, pointerId: 1, button: 0 }));
      row.dispatchEvent(new PointerEvent('pointerup',   { bubbles: true, composed: true, pointerId: 1, button: 0 }));
    });
    await waitForListDetailPage(page);

    await page.evaluate(() => {
      document.querySelector('app-router').shadowRoot
        .querySelector('list-detail-page').shadowRoot
        .querySelector('#menu-btn').click();
    });
    await page.waitForFunction(() => {
      const d = document.querySelector('app-router')?.shadowRoot
        ?.querySelector('list-detail-page')?.shadowRoot
        ?.querySelector('#menu')?.shadowRoot?.querySelector('dialog');
      return d?.open;
    });
    await page.evaluate(() => {
      document.querySelector('app-router').shadowRoot
        .querySelector('list-detail-page').shadowRoot
        .querySelector('#archive-toggle-btn').click();
    });
    // Navigate back to the Lists overview so the reload below lands on that
    // route (page.reload() reloads whatever URL we're currently on).
    await page.evaluate(() => {
      document.querySelector('app-router').shadowRoot
        .querySelector('list-detail-page').shadowRoot
        .querySelector('#back-btn').click();
    });
    await waitForListsPage(page);

    await waitForIDBFlush(page);
    await page.reload();
    await waitForListsPage(page);

    const archived = await page.evaluate(() => {
      const item = document.querySelector('app-router').shadowRoot
        .querySelector('lists-page').shadowRoot
        .querySelector('#list-container lists-page-item');
      return item?._list?.archived ?? null;
    });
    expect(archived).toBe(true);

    // Hidden by default on the overview after the cold reload, same as a live session.
    const hidden = await page.evaluate(() =>
      document.querySelector('app-router').shadowRoot
        .querySelector('lists-page').shadowRoot
        .querySelector('#list-container lists-page-item')?.hidden
    );
    expect(hidden).toBe(true);
  });

  test('turning off deadline markers for the current year persists across a cold reload from IDB', async ({ page }) => {
    await page.goto(`/${currentYear}`);
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    await waitForHomePage(page);

    // Real UI toggle, not a synthetic IDB seed — proves the actual click
    // handler's setState() round-trips through IDB, not just that the
    // derived urgency effect happens to look right afterward.
    await page.evaluate(() => {
      document.querySelector('app-router').shadowRoot
        .querySelector('home-page').shadowRoot
        .querySelector('year-header').shadowRoot
        .querySelector('#menu-btn').click();
    });
    await page.waitForFunction(() =>
      document.querySelector('app-router')?.shadowRoot
        ?.querySelector('home-page')?.shadowRoot
        ?.querySelector('year-header')?.shadowRoot
        ?.querySelector('#menu')?.shadowRoot?.querySelector('dialog')?.open
    );
    await page.evaluate(() => {
      document.querySelector('app-router').shadowRoot
        .querySelector('home-page').shadowRoot
        .querySelector('year-header').shadowRoot
        .querySelector('#deadlines-off-btn').click();
    });

    await waitForIDBFlush(page);
    await page.reload();
    await waitForHomePage(page);

    const stored = await page.evaluate(() => new Promise(res => {
      const r = indexedDB.open('telos', 1);
      r.onsuccess = () => {
        const db = r.result;
        const tx = db.transaction('state', 'readonly');
        const req = tx.objectStore('state').get('root');
        req.onsuccess = () => { db.close(); res(req.result?.data?.goalsDeadlinesVisible); };
      };
    }));
    expect(stored).toEqual({ [currentYear]: 'off' });

    // The menu's own pill state reflects the persisted value after the
    // cold reload too, not just the raw IDB record.
    await page.evaluate(() => {
      document.querySelector('app-router').shadowRoot
        .querySelector('home-page').shadowRoot
        .querySelector('year-header').shadowRoot
        .querySelector('#menu-btn').click();
    });
    await page.waitForFunction(() =>
      document.querySelector('app-router')?.shadowRoot
        ?.querySelector('home-page')?.shadowRoot
        ?.querySelector('year-header')?.shadowRoot
        ?.querySelector('#menu')?.shadowRoot?.querySelector('dialog')?.open
    );
    const offActive = await page.evaluate(() =>
      document.querySelector('app-router').shadowRoot
        .querySelector('home-page').shadowRoot
        .querySelector('year-header').shadowRoot
        .querySelector('#deadlines-off-btn').classList.contains('active')
    );
    expect(offActive).toBe(true);
  });

  test('a percentage goal\'s progress-history snapshots survive a cold reload from IDB', async ({ page }) => {
    await page.goto(`/${currentYear}`);
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    await waitForHomePage(page);
    await createCapstoneGoal(page, 'History persistence');

    // Nudge the value with the bar's own ArrowRight handler rather than writing
    // tracking.history directly — history is only ever appended by setPercent,
    // so going through the real interaction is what actually proves the wiring.
    await page.evaluate(() => {
      const bar = document.querySelector('app-router').shadowRoot
        .querySelector('home-page').shadowRoot
        .querySelector('#capstone-list goal-item').shadowRoot.querySelector('.bar');
      bar.focus();
      bar.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    });
    await page.waitForFunction(() =>
      (document.querySelector('app-router').shadowRoot
        .querySelector('home-page').shadowRoot
        .querySelector('#capstone-list goal-item')._goal.tracking.history ?? []).length > 0);
    await waitForIDBFlush(page);

    await page.reload();
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    await waitForHomePage(page);
    await page.waitForFunction(() =>
      !!document.querySelector('app-router')?.shadowRoot
        ?.querySelector('home-page')?.shadowRoot
        ?.querySelector('#capstone-list goal-item'));

    const tracking = await page.evaluate(() =>
      document.querySelector('app-router').shadowRoot
        .querySelector('home-page').shadowRoot
        .querySelector('#capstone-list goal-item')._goal.tracking);

    const today = new Date();
    const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    expect(Array.isArray(tracking.history)).toBe(true);
    expect(tracking.history.length).toBeGreaterThan(0);
    expect(tracking.history.at(-1).date).toBe(iso);
    expect(tracking.history.at(-1).value).toBe(tracking.value);
  });
});

// ── Aggregate ("Group") goals ────────────────────────────────────────────────
// A group stores only its member references and their weights. Its percentage
// is a cache recomputed by app/store/aggregate-reconciler.js — at boot among
// other triggers — so a cold reload is the real test of the whole chain:
// IDB → boot → reconcile → rendered row.

test.describe('Aggregate goal persistence', () => {
  const Y = String(currentYear);

  async function seed(page, goals) {
    await page.evaluate(async goals => {
      await new Promise((res, rej) => {
        const r = indexedDB.open('telos', 1);
        r.onsuccess = () => {
          const db = r.result;
          const tx = db.transaction('state', 'readwrite');
          const os = tx.objectStore('state');
          const g = os.get('root');
          g.onsuccess = () => os.put({ id: 'root', data: { ...(g.result?.data ?? {}), goals } });
          tx.oncomplete = () => { db.close(); res(); };
          tx.onerror = () => { db.close(); rej(tx.error); };
        };
        r.onerror = () => rej(r.error);
      });
    }, goals);
  }

  const readRow = (page, id) => page.evaluate(id => {
    const row = [...document.querySelector('app-router').shadowRoot
      .querySelector('home-page').shadowRoot.querySelectorAll('goal-item')]
      .find(el => el._goal?.id === id);
    if (!row) return null;
    return {
      fill: row.shadowRoot.querySelector('.fill').style.width,
      label: row.shadowRoot.querySelector('.pct-label').textContent,
      members: row._goal.tracking.members,
      aggValue: row._goal.tracking.aggValue,
    };
  }, id);

  test('weighted membership survives a cold reload and the value is recomputed at boot', async ({ page }) => {
    await page.goto(`/${currentYear}`);
    await waitForHomePage(page);

    // aggValue deliberately absent: the boot pass has to produce it.
    // m1 100% x1 with f1 0% x3 -> 25%.
    await seed(page, {
      [Y]: {
        capstone: [{ id: 'grp', title: 'Ship the book', tags: [], tracking: {
          type: 'aggregate',
          members: [
            { year: Y, section: 'milestones', goalId: 'm1' },
            { year: Y, section: 'focus', goalId: 'f1', weight: 3 },
          ],
        } }],
        milestones: [{ id: 'm1', title: 'Outline', tags: [], tracking: { type: 'percentage', value: 100 } }],
        wow: [],
        focus: [{ id: 'f1', title: 'First draft', tags: [], tracking: { type: 'percentage', value: 0 } }],
      },
    });
    await page.reload();
    await waitForHomePage(page);

    await page.waitForFunction(() => {
      const row = [...document.querySelector('app-router').shadowRoot
        .querySelector('home-page').shadowRoot.querySelectorAll('goal-item')]
        .find(el => el._goal?.id === 'grp');
      return row?._goal?.tracking?.aggValue === 25;
    });

    const r = await readRow(page, 'grp');
    expect(r.fill).toBe('25%');
    expect(r.label).toBe('2 goals');
    // The authored data is what persisted; the weight omitted at 1 stays omitted.
    expect(r.members).toEqual([
      { year: Y, section: 'milestones', goalId: 'm1' },
      { year: Y, section: 'focus', goalId: 'f1', weight: 3 },
    ]);
  });

  test('the recomputed value is written back to IDB, not just rendered', async ({ page }) => {
    await page.goto(`/${currentYear}`);
    await waitForHomePage(page);
    await seed(page, {
      [Y]: {
        capstone: [{ id: 'grp', title: 'Group', tags: [], tracking: {
          type: 'aggregate', members: [{ year: Y, section: 'focus', goalId: 'f1' }],
        } }],
        milestones: [], wow: [],
        focus: [{ id: 'f1', title: 'Member', tags: [], tracking: { type: 'percentage', value: 80 } }],
      },
    });
    await page.reload();
    await waitForHomePage(page);
    await page.waitForFunction(() => {
      const row = [...document.querySelector('app-router').shadowRoot
        .querySelector('home-page').shadowRoot.querySelectorAll('goal-item')]
        .find(el => el._goal?.id === 'grp');
      return row?._goal?.tracking?.aggValue === 80;
    });
    await waitForIDBFlush(page);

    const persisted = await page.evaluate(() => new Promise(res => {
      const r = indexedDB.open('telos', 1);
      r.onsuccess = () => {
        const db = r.result;
        const g = db.transaction('state', 'readonly').objectStore('state').get('root');
        g.onsuccess = () => { res(g.result?.data); db.close(); };
      };
    }));
    const grp = persisted.goals[Y].capstone[0];
    expect(grp.tracking.aggValue).toBe(80);
    // A group records no history — the evolution curve is derived at render time.
    expect('history' in grp.tracking).toBe(false);
  });

  test('a cross-year member still resolves after a cold reload', async ({ page }) => {
    const next = String(currentYear + 1);
    await page.goto(`/${currentYear}`);
    await waitForHomePage(page);
    await seed(page, {
      [Y]: {
        capstone: [{ id: 'grp', title: 'Multi-year', tags: [], tracking: {
          type: 'aggregate', members: [{ year: next, section: 'focus', goalId: 'future' }],
        } }],
        milestones: [], wow: [], focus: [],
      },
      [next]: {
        capstone: [], milestones: [], wow: [],
        focus: [{ id: 'future', title: 'Next year', tags: [], tracking: { type: 'percentage', value: 60 } }],
      },
    });
    await page.reload();
    await waitForHomePage(page);

    await page.waitForFunction(() => {
      const row = [...document.querySelector('app-router').shadowRoot
        .querySelector('home-page').shadowRoot.querySelectorAll('goal-item')]
        .find(el => el._goal?.id === 'grp');
      return row?._goal?.tracking?.aggValue === 60;
    });
    expect((await readRow(page, 'grp')).fill).toBe('60%');
  });

  test('a group whose member no longer exists reads 0 rather than breaking the page', async ({ page }) => {
    // Pruning is scoped to opening the dialog, so a dangling reference has to
    // survive a boot untouched and simply not contribute.
    await page.goto(`/${currentYear}`);
    await waitForHomePage(page);
    await seed(page, {
      [Y]: {
        capstone: [{ id: 'grp', title: 'Orphaned', tags: [], tracking: {
          type: 'aggregate', members: [{ year: '1999', section: 'focus', goalId: 'ghost' }],
        } }],
        milestones: [], wow: [], focus: [],
      },
    });
    await page.reload();
    await waitForHomePage(page);

    const r = await readRow(page, 'grp');
    expect(r.fill).toBe('0%');
    expect(r.label).toBe('1 goal');
    expect(r.members).toHaveLength(1); // not pruned on the write path
  });
  // A closed year's scores are computed at that year's own as-of date (see
  // app/utils/as-of.js), and the boot reconciliation is the one place that
  // could quietly undo it: it recomputes every group's aggValue and writes
  // the result back to IDB, so a member read at real today instead of at its
  // own year's freeze date would persist a decayed number over a frozen one.
  // Only a cold reload exercises that whole chain.
  test("a closed year's frozen member score survives the boot reconciliation", async ({ page }) => {
    const past = String(currentYear - 1);
    await page.goto(`/${past}`);
    await waitForHomePage(page);
    // Target met in the last ISO week wholly inside that year (Mon-Sun), the
    // heaviest-weighted period of its own window — so the frozen reading is
    // well above zero, while reading it live months later is exactly zero.
    const lastFullWeek = (() => {
      const dec31 = new Date(Number(past), 11, 31);
      const sunday = new Date(Number(past), 11, 31 - dec31.getDay());
      const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      return [6, 4, 2].map(back => iso(new Date(sunday.getFullYear(), sunday.getMonth(), sunday.getDate() - back)));
    })();

    await seed(page, {
      [past]: {
        capstone: [{ id: 'grp', title: 'Last year group', tags: [], tracking: {
          type: 'aggregate', members: [{ year: past, section: 'focus', goalId: 'w1' }],
        } }],
        milestones: [], wow: [],
        focus: [{ id: 'w1', title: 'Ran all year', tags: [], tracking: {
          type: 'weekly', target: 3, entries: lastFullWeek,
        } }],
      },
    });
    await page.reload();
    await waitForHomePage(page);

    const member = await readRow(page, 'w1');
    const group  = await readRow(page, 'grp');
    // The member holds the score it ended the year on rather than decaying to 0.
    expect(parseInt(member.fill, 10)).toBeGreaterThan(0);
    // And the value the reconciler persisted agrees with it, which is only
    // true if it read the member at the member's own year's as-of date.
    expect(group.aggValue).toBe(parseInt(member.fill, 10));
  });
});
