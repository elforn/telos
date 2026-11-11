// Guards against a silent, cross-cutting regression class that no unit test
// can see: happy-dom checks the .hidden DOM property, never real computed CSS.
//
// socle 1.6.0 dropped the !important from base.js's `[hidden] { display: none }`.
// That rule keeps a bare (0,1,0) selector deliberately, so it TIES a
// single-class rule and wins only on source order (adopted sheets come after a
// shadow root's own <style>). Anything stronger — an id selector (1,0,0), a
// two-class selector (0,2,0), or `display` with !important — now beats it, and
// the element renders while `hidden` is set.
//
// Six such elements existed in app/ when 1.6.0 landed, each an id rule setting
// `display: flex` on a control that ships with `hidden` in its markup. Each now
// carries an explicit `#id[hidden] { display: none }` guard. This spec asserts
// the computed result rather than the guards' presence, so it keeps holding if
// the mechanism changes again on a future update.
import { test, expect } from '@playwright/test';
import { waitForPage } from './helpers.js';

const currentYear = new Date().getFullYear();

test.describe('hidden attribute vs author display rules', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(`/${currentYear}`);
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    await waitForPage(page);
  });

  test('every hidden id-styled control computes display:none', async ({ page }) => {
    const result = await page.evaluate(() => {
      const home = document.querySelector('app-router').shadowRoot.querySelector('home-page');
      home.shadowRoot.querySelector('#add-milestone').click();
      const goalDialog = home.shadowRoot.querySelector('goal-dialog').shadowRoot;
      const listPicker = goalDialog.querySelector('#list-picker').shadowRoot;
      const itemDialog = document.createElement('item-dialog');
      document.body.appendChild(itemDialog);

      const out = {};
      const probe = (label, root, sel) => {
        const el = root.querySelector(sel);
        out[label] = el
          ? { hidden: el.hidden, display: getComputedStyle(el).display }
          : 'missing';
      };
      probe('goal-dialog #fixpct-clear',  goalDialog, '#fixpct-clear');
      probe('list-picker #count-row',     listPicker, '#count-row');
      probe('list-picker #new-list-form', listPicker, '#new-list-form');
      probe('item-dialog #url-open',      itemDialog.shadowRoot, '#url-open');
      probe('item-dialog #menu-btn',      itemDialog.shadowRoot, '#menu-btn');
      return out;
    });

    for (const [label, state] of Object.entries(result)) {
      expect(state, `${label} should exist`).not.toBe('missing');
      expect(state.hidden, `${label} should start hidden`).toBe(true);
      expect(state.display, `${label} renders despite [hidden]`).toBe('none');
    }
  });

  // The mechanism itself, pinned independently of any one element: if a future
  // socle release changes how [hidden] cascades, this fails with a clear reason
  // rather than surfacing as a stray control somewhere in the UI.
  test('a single-class display rule still loses to [hidden]', async ({ page }) => {
    const display = await page.evaluate(() => {
      const sr = document.querySelector('app-router').shadowRoot
        .querySelector('home-page').shadowRoot;
      const style = document.createElement('style');
      style.textContent = '.probe-single-class { display: flex; }';
      sr.appendChild(style);
      const el = document.createElement('div');
      el.className = 'probe-single-class';
      el.hidden = true;
      sr.appendChild(el);
      const d = getComputedStyle(el).display;
      el.remove(); style.remove();
      return d;
    });
    expect(display).toBe('none');
  });
});
