import { test, expect } from '@playwright/test';
import { waitForListsPage, waitForListDetailPage } from './helpers.js';

// Driven through the dialog's own picker and close, not by dispatching
// item-move at the page: item-dialog closes the modal right after dispatching,
// and the resulting item-closed used to raise an "item saved" toast that
// replaced this one — so the move confirmation, Go to included, was never
// visible in the real app even though a dispatch-only test saw it fine.
test('moving an item through the real dialog shows Go to + Undo, and Go to lands on the destination', async ({ page }) => {
  await page.goto('/lists');
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await waitForListsPage(page);

  await page.evaluate(() => {
    const lp = document.querySelector('app-router').shadowRoot.querySelector('lists-page');
    for (const name of ['Source', 'Target']) {
      lp.shadowRoot.dispatchEvent(new CustomEvent('list-created', {
        bubbles: true, composed: true, detail: { name },
      }));
    }
  });
  await page.waitForFunction(() =>
    document.querySelector('app-router').shadowRoot.querySelector('lists-page')
      .shadowRoot.querySelectorAll('lists-page-item').length === 2);

  const srcId = await page.evaluate(() => {
    const lp = document.querySelector('app-router').shadowRoot.querySelector('lists-page');
    return [...lp.shadowRoot.querySelectorAll('lists-page-item')]
      .find(i => i._list.name === 'Source')._list.id;
  });
  await page.goto(`/lists/${srcId}`);
  await waitForListDetailPage(page);

  await page.evaluate(() => {
    document.querySelector('app-router').shadowRoot.querySelector('list-detail-page')
      .shadowRoot.dispatchEvent(new CustomEvent('item-created', {
        bubbles: true, composed: true,
        detail: { id: crypto.randomUUID(), title: 'Probe item', status: 'open', tags: [] },
      }));
  });
  await page.waitForFunction(() =>
    document.querySelector('app-router').shadowRoot.querySelector('list-detail-page')
      .shadowRoot.querySelectorAll('list-item').length === 1);

  await page.evaluate(() => {
    const row = document.querySelector('app-router').shadowRoot.querySelector('list-detail-page')
      .shadowRoot.querySelector('list-item').shadowRoot.querySelector('.row');
    row.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true, pointerId: 1, button: 0 }));
    row.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, composed: true, pointerId: 1, button: 0 }));
  });
  await page.waitForFunction(() => {
    const d = document.querySelector('app-router').shadowRoot.querySelector('list-detail-page')
      .shadowRoot.querySelector('item-dialog')?.shadowRoot
      ?.querySelector('#modal')?.shadowRoot?.querySelector('dialog');
    return d?.open;
  });

  await page.evaluate(() => {
    const dlg = document.querySelector('app-router').shadowRoot
      .querySelector('list-detail-page').shadowRoot.querySelector('item-dialog');
    const target = (dlg.availableLists ?? []).find(l => l.name === 'Target');
    dlg.shadowRoot.querySelector('#list-picker').dispatchEvent(new CustomEvent('list-pick', {
      bubbles: true, composed: true,
      detail: { targetListIds: [target.id], newListName: null, copy: false },
    }));
  });

  await page.waitForFunction(() => !!document.querySelector('#toast-container .socle-toast'));
  const out = await page.evaluate(() => {
    const t = document.querySelector('#toast-container .socle-toast');
    return {
      msg: t.querySelector('.socle-toast-msg').textContent,
      buttons: [...t.querySelectorAll('.socle-toast-btn')].map(b => b.textContent),
      undoIsLast: t.querySelector('.socle-toast-btn:not(.socle-toast-btn-secondary)')?.textContent,
    };
  });
  expect(out.msg).toBe('“Probe item” moved to Target');
  expect(out.buttons).toEqual(['Go to', 'Undo']);
  expect(out.undoIsLast).toBe('Undo');

  // Tap Go to and confirm it lands on Target with the row flashed.
  await page.locator('#toast-container .socle-toast-btn').first().click();
  await page.waitForFunction(() => {
    const el = document.querySelector('app-router')?.shadowRoot
      ?.querySelector('list-detail-page')?.shadowRoot?.querySelector('list-item');
    return el?.classList.contains('nav-flash');
  });
});
