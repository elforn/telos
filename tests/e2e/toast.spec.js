import { test, expect } from '@playwright/test';
import { waitForPage } from './helpers.js';

const currentYear = new Date().getFullYear();

async function openAndSaveGoal(page, title) {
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
  await page.evaluate((t) => {
    const inp = document.querySelector('app-router').shadowRoot
      .querySelector('home-page').shadowRoot
      .querySelector('goal-dialog').shadowRoot
      .querySelector('input');
    inp.value = t;
    inp.dispatchEvent(new Event('input', { bubbles: true }));
  }, title);
  await page.evaluate(() => {
    document.querySelector('app-router').shadowRoot
      .querySelector('home-page').shadowRoot
      .querySelector('goal-dialog').shadowRoot
      .querySelector('#close').click();
  });
}

test.describe('Toast feedback', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(`/${currentYear}`);
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    await waitForPage(page);
  });

  test('shows success toast naming the saved goal', async ({ page }) => {
    await openAndSaveGoal(page, 'Toast test goal');
    await expect(page.locator('#toast-container')).toBeVisible();
    await expect(page.locator('.socle-toast-success')).toContainText('“Toast test goal” goal saved');
  });

  // The module centers the container with inset-inline-start: 50% + a -50%
  // transform, which silently caps a toast's layout width at half the
  // viewport — on a phone that left ~12 characters for the message, far too
  // few to name anything. index.html overrides it; this guards that override,
  // which no unit test can see (computed layout, not a DOM property).
  test('a toast can use more than half the viewport width, still centred', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 700 });
    await openAndSaveGoal(page, 'A goal with a deliberately long title');
    await expect(page.locator('.socle-toast-success')).toBeVisible();

    const box = await page.evaluate(() => {
      const r = document.querySelector('#toast-container .socle-toast').getBoundingClientRect();
      return { left: r.left, right: r.right, width: r.width, vw: window.innerWidth };
    });
    expect(box.width).toBeGreaterThan(box.vw / 2);
    expect(box.left).toBeGreaterThanOrEqual(0);
    expect(box.right).toBeLessThanOrEqual(box.vw);
    // Centred to within a pixel of rounding.
    expect(Math.abs(box.left - (box.vw - box.right))).toBeLessThan(2);

    // Widening the container means it now covers the full width of the strip
    // the bottom nav sits in, so its pointer-events: none has to hold — a
    // point just inside the container but outside the toast pill must fall
    // through to the page, not be swallowed by the container.
    const hit = await page.evaluate(() => {
      const t = document.querySelector('#toast-container .socle-toast');
      const r = t.getBoundingClientRect();
      const el = document.elementFromPoint(4, r.top + r.height / 2);
      return {
        container: getComputedStyle(document.querySelector('#toast-container')).pointerEvents,
        toast: getComputedStyle(t).pointerEvents,
        tag: el?.tagName?.toLowerCase() ?? null,
      };
    });
    expect(hit.container).toBe('none');
    expect(hit.toast).toBe('auto');
    expect(hit.tag).toBe('body');
  });

  // The message is clamped to two lines visually; assistive tech reads
  // textContent, so the clamp must not be allowed to become a real truncation.
  test('the full message, title included, is what screen readers get', async ({ page }) => {
    await openAndSaveGoal(page, 'A goal with a deliberately long title');
    await expect(page.locator('.socle-toast-success')).toBeVisible();
    const info = await page.evaluate(() => ({
      role: document.querySelector('#toast-container .socle-toast').getAttribute('role'),
      ariaLive: document.querySelector('#toast-container').getAttribute('aria-live'),
      text: document.querySelector('#toast-container .socle-toast-msg').textContent,
    }));
    expect(info.role).toBe('status');
    expect(info.ariaLive).toBe('polite');
    expect(info.text).toBe('“A goal with a de…itle” goal saved');
  });

  test('toast auto-dismisses after 3 seconds', async ({ page }) => {
    await openAndSaveGoal(page, 'Auto-dismiss goal');
    await expect(page.locator('.socle-toast-success')).toBeVisible();
    await page.waitForTimeout(3500);
    await expect(page.locator('.socle-toast-success')).toHaveCount(0);
  });
});

// Go to on a move/copy toast — the full round trip: two buttons, Undo last,
// and tapping Go to lands on the destination year with the goal flashed.
// Unit tests can assert the pendingFocus handoff but not the navigation.
test.describe('Toast — Go to', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(`/${currentYear}`);
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    await waitForPage(page);
  });

  test('a moved goal gets Go to and Undo, and Go to navigates and flashes it', async ({ page }) => {
    await openAndSaveGoal(page, 'Movable goal');
    await expect(page.locator('.socle-toast-success')).toBeVisible();

    // Driven so that goal-dialog's own modal close runs too, not just the
    // goal-move dispatch: the close fires goal-closed, which used to raise a
    // "goal saved" toast that replaced this one and took Go to with it. A
    // dispatch-only test cannot see that, because nothing closes the modal.
    const nextYear = String(currentYear + 1);
    // Open via the row's own goal-tap, so home-page's _openGoalDialog runs and
    // takes the edit snapshot the close path then compares against. Calling
    // dlg.open() directly skips that and makes this test pass vacuously.
    await page.evaluate(() => {
      const home = document.querySelector('app-router').shadowRoot.querySelector('home-page');
      const goal = home.shadowRoot.querySelector('#capstone-list goal-item')._goal;
      home.shadowRoot.querySelector('#capstone-list').dispatchEvent(new CustomEvent('goal-tap', {
        bubbles: true, composed: true, detail: { goal },
      }));
    });
    await page.waitForFunction(() => {
      const d = document.querySelector('app-router')?.shadowRoot
        ?.querySelector('home-page')?.shadowRoot?.querySelector('goal-dialog')?.shadowRoot
        ?.querySelector('#modal')?.shadowRoot?.querySelector('dialog');
      return d?.open;
    });

    await page.evaluate((year) => {
      const home = document.querySelector('app-router').shadowRoot.querySelector('home-page');
      const dlg  = home.shadowRoot.querySelector('goal-dialog');
      const goal = home.shadowRoot.querySelector('#capstone-list goal-item')._goal;
      dlg.dispatchEvent(new CustomEvent('goal-move', {
        bubbles: true, composed: true,
        detail: {
          goal, fromYear: String(new Date().getFullYear()), fromSection: 'capstone',
          toYear: year, toSection: 'focus', copy: false, resetProgress: false,
        },
      }));
      dlg.shadowRoot.querySelector('#modal').close();
    }, nextYear);

    const btns = page.locator('#toast-container .socle-toast-btn');
    await expect(btns).toHaveCount(2);
    await expect(btns.nth(0)).toHaveText('Go to');
    await expect(btns.nth(1)).toHaveText('Undo');
    // Undo keeps the end edge: it is the one without the secondary class.
    await expect(page.locator('#toast-container .socle-toast-btn:not(.socle-toast-btn-secondary)'))
      .toHaveText('Undo');

    await btns.nth(0).click();
    await page.waitForURL(u => u.pathname.endsWith(`/${nextYear}`));
    await waitForPage(page);

    // The goal is on screen in its new section, and briefly flashed.
    await page.waitForFunction(() => {
      const el = document.querySelector('app-router')?.shadowRoot
        ?.querySelector('home-page')?.shadowRoot?.querySelector('#focus-list goal-item');
      return el?.classList.contains('nav-flash');
    });
  });
});
