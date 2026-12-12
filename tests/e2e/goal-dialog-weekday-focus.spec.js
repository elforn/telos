import { test, expect } from '@playwright/test';
import { waitForPage } from './helpers.js';

// The dialog focuses its title input on open, and a shadowRoot-wide
// pointerdown preventDefault stops buttons from taking focus (so tapping one
// never dismisses the on-screen keyboard mid-edit). Together those left focus
// on the title while days were tapped further down the dialog — and with
// `interactive-widget=resizes-content` shrinking the layout viewport, that
// input is off-screen, so each relayout scrolled it back into view and yanked
// the dialog up to the title. The chip now takes focus itself. Driven through
// real clicks rather than dispatched events: a dispatched click moves no
// focus at all, so it would pass either way.
const currentYear = new Date().getFullYear();

test('weekday taps after the title is typed reach the stored goal', async ({ page }) => {
  await page.goto(`/${currentYear}`);
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await waitForPage(page);

  await page.evaluate(() => document.querySelector('app-router').shadowRoot
    .querySelector('home-page').shadowRoot.querySelector('#add-capstone').click());
  await page.waitForFunction(() => {
    const d = document.querySelector('app-router')?.shadowRoot
      ?.querySelector('home-page')?.shadowRoot?.querySelector('goal-dialog')?.shadowRoot
      ?.querySelector('#modal')?.shadowRoot?.querySelector('dialog');
    return d?.open;
  });
  await page.locator('.type-pill[data-type="weekly"]').click();
  // title typed and focused, exactly the state the fix changes
  await page.evaluate(() => {
    const r = document.querySelector('app-router').shadowRoot
      .querySelector('home-page').shadowRoot.querySelector('goal-dialog').shadowRoot;
    const inp = r.querySelector('#input');
    inp.value = 'Gym'; inp.dispatchEvent(new Event('input', { bubbles: true })); inp.focus();
  });
  await page.locator('.reminder-day-chip[data-day="mon"]').click();

  // focus moved onto the chip, and the day row survived the commit that
  // blurring the title triggers (it hides whenever !_isNew && !_typeExpanded)
  const afterTap = await page.evaluate(() => {
    const r = document.querySelector('app-router').shadowRoot
      .querySelector('home-page').shadowRoot.querySelector('goal-dialog').shadowRoot;
    const ae = r.activeElement;
    return {
      active: ae ? `${ae.tagName}.${ae.className}` : String(ae),
      day: ae?.dataset?.day,
      rowHidden: r.querySelector('#reminder-days-block').hidden,
    };
  });
  expect(afterTap.active).toBe('BUTTON.reminder-day-chip');
  expect(afterTap.day).toBe('mon');
  expect(afterTap.rowHidden).toBe(false);

  await page.locator('.reminder-day-chip[data-day="thu"]').click();
  await page.evaluate(() => document.querySelector('app-router').shadowRoot
    .querySelector('home-page').shadowRoot.querySelector('goal-dialog').shadowRoot
    .querySelector('#close').click());
  await page.waitForTimeout(300);
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await waitForPage(page);

  const stored = await page.evaluate(() => {
    const item = document.querySelector('app-router').shadowRoot
      .querySelector('home-page').shadowRoot.querySelector('#capstone-list goal-item');
    return { title: item?._goal?.title, tracking: item?._goal?.tracking };
  });
  
  expect(stored.title).toBe('Gym');
  expect(stored.tracking.reminderDays).toEqual(['mon', 'thu']);
  expect(stored.tracking.target).toBe(2);
});
