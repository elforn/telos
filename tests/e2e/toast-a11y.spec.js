import { test, expect } from '@playwright/test';
import { waitForPage } from './helpers.js';
const currentYear = new Date().getFullYear();

// A two-action toast puts two small targets side by side, one of which (Undo)
// reverses what just happened — so both the 40px minimum and the gap between
// them matter more here than on a lone Undo. Computed layout, so e2e-only.
test('both toast actions meet the touch-target minimum and stay separated', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 700 });
  await page.goto(`/${currentYear}`);
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await waitForPage(page);

  // Create a goal, then move it so the toast has Go to + Undo.
  await page.waitForFunction(() => !!document.querySelector('app-router')?.shadowRoot
    ?.querySelector('home-page')?.shadowRoot?.querySelector('#add-capstone'));
  await page.evaluate(() => {
    const home = document.querySelector('app-router').shadowRoot.querySelector('home-page');
    home.shadowRoot.querySelector('#add-capstone').click();
  });
  await page.waitForFunction(() => {
    const d = document.querySelector('app-router')?.shadowRoot?.querySelector('home-page')
      ?.shadowRoot?.querySelector('goal-dialog')?.shadowRoot?.querySelector('#modal')
      ?.shadowRoot?.querySelector('dialog');
    return d?.open;
  });
  await page.evaluate(() => {
    const dlg = document.querySelector('app-router').shadowRoot.querySelector('home-page')
      .shadowRoot.querySelector('goal-dialog').shadowRoot;
    const inp = dlg.querySelector('input');
    inp.value = 'Measured goal';
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    dlg.querySelector('#close').click();
  });
  await page.waitForFunction(() =>
    !!document.querySelector('app-router').shadowRoot.querySelector('home-page')
      .shadowRoot.querySelector('#capstone-list goal-item'));

  await page.evaluate((year) => {
    const home = document.querySelector('app-router').shadowRoot.querySelector('home-page');
    const goal = home.shadowRoot.querySelector('#capstone-list goal-item')._goal;
    home.shadowRoot.querySelector('#capstone-list').dispatchEvent(new CustomEvent('goal-tap', {
      bubbles: true, composed: true, detail: { goal },
    }));
    const dlg = home.shadowRoot.querySelector('goal-dialog');
    dlg.dispatchEvent(new CustomEvent('goal-move', {
      bubbles: true, composed: true,
      detail: { goal, fromYear: String(year), fromSection: 'capstone',
                toYear: String(year + 1), toSection: 'focus', copy: false, resetProgress: false },
    }));
    dlg.shadowRoot.querySelector('#modal').close();
  }, currentYear);

  await page.waitForFunction(() =>
    document.querySelectorAll('#toast-container .socle-toast-btn').length === 2);

  const out = await page.evaluate(() => {
    const t = document.querySelector('#toast-container .socle-toast');
    const bs = [...t.querySelectorAll('.socle-toast-btn')];
    const cs = getComputedStyle(bs[0]);
    const r0 = bs[0].getBoundingClientRect(), r1 = bs[1].getBoundingClientRect();
    return {
      labels: bs.map(b => b.textContent),
      sizes: bs.map(b => { const r = b.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }),
      gapPx: Math.round(r1.left - r0.right),
      toast: Math.round(t.getBoundingClientRect().width),
      msgLines: Math.round(t.querySelector('.socle-toast-msg').getBoundingClientRect().height / 24),
      focusVisibleSupported: cs.outlineStyle,
      tabbable: bs.every(b => b.tagName === 'BUTTON' && !b.hasAttribute('disabled')),
      contrast: { bg: getComputedStyle(t).backgroundColor, fg: cs.color },
    };
  });
  expect(out.labels).toEqual(['Go to', 'Undo']);
  for (const [w, h] of out.sizes) {
    expect(h).toBeGreaterThanOrEqual(40); // --touch-target
    expect(w).toBeGreaterThanOrEqual(40);
  }
  // Expanding the hit area must not eat the separation between the two.
  expect(out.gapPx).toBeGreaterThanOrEqual(12);
  expect(out.tabbable).toBe(true);
  // White on the success green — 5.1:1, clears 4.5:1 for 16px semibold.
  expect(out.contrast.fg).toBe('rgb(255, 255, 255)');

  // Focus ring, measured while actually focused (an unfocused element always
  // computes outline-style: none, which says nothing).
  const focus = await page.evaluate(() => {
    const bs = [...document.querySelectorAll('#toast-container .socle-toast-btn')];
    bs[0].focus();
    const cs = getComputedStyle(bs[0]);
    return {
      activeIsButton: document.activeElement === bs[0] || document.activeElement?.shadowRoot != null,
      outline: `${cs.outlineStyle} ${cs.outlineWidth} ${cs.outlineColor}`,
      boxShadow: cs.boxShadow,
    };
  });
  // A keyboard user must be able to see which of the two is focused.
  expect(focus.activeIsButton).toBe(true);
  expect(focus.outline).not.toContain('none');
});
