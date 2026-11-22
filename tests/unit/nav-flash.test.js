// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { scrollIntoViewAndFlash } from '../../app/utils/nav-flash.js';

// These specs fake prefers-reduced-motion by replacing window.matchMedia,
// same pattern as goal-item.test.js / list-item.test.js.
let _realMatchMedia;
beforeEach(() => { _realMatchMedia = window.matchMedia; });
afterEach(() => { window.matchMedia = _realMatchMedia; vi.useRealTimers(); });

function mountEl() {
  const el = document.createElement('div');
  el.scrollIntoView = vi.fn();
  document.body.appendChild(el);
  return el;
}

describe('scrollIntoViewAndFlash', () => {
  it('calls scrollIntoView with the given block and a smooth behavior', () => {
    window.matchMedia = () => ({ matches: false });
    const el = mountEl();
    scrollIntoViewAndFlash(el, { block: 'center' });
    expect(el.scrollIntoView).toHaveBeenCalledWith({ block: 'center', behavior: 'smooth' });
  });

  it('defaults block to "center" when not given', () => {
    window.matchMedia = () => ({ matches: false });
    const el = mountEl();
    scrollIntoViewAndFlash(el);
    expect(el.scrollIntoView).toHaveBeenCalledWith({ block: 'center', behavior: 'smooth' });
  });

  it('does not add nav-flash before the scroll actually finishes', () => {
    window.matchMedia = () => ({ matches: false });
    const el = mountEl();
    scrollIntoViewAndFlash(el);
    expect(el.classList.contains('nav-flash')).toBe(false);
  });

  it('adds nav-flash once "scrollend" fires, and removes it again after 900ms', () => {
    vi.useFakeTimers();
    window.matchMedia = () => ({ matches: false });
    const el = mountEl();
    scrollIntoViewAndFlash(el);

    document.dispatchEvent(new Event('scrollend'));
    expect(el.classList.contains('nav-flash')).toBe(true);

    vi.advanceTimersByTime(900);
    expect(el.classList.contains('nav-flash')).toBe(false);
  });

  it('falls back to flashing after ~1s if "scrollend" never fires', () => {
    vi.useFakeTimers();
    window.matchMedia = () => ({ matches: false });
    const el = mountEl();
    scrollIntoViewAndFlash(el);

    vi.advanceTimersByTime(1000);
    expect(el.classList.contains('nav-flash')).toBe(true);
  });

  it('ignores a "scrollend" that arrives after the fallback already flashed it', () => {
    vi.useFakeTimers();
    window.matchMedia = () => ({ matches: false });
    const el = mountEl();
    scrollIntoViewAndFlash(el);

    vi.advanceTimersByTime(1000); // fallback fires, flash added
    vi.advanceTimersByTime(900); // flash's own removal timeout fires
    expect(el.classList.contains('nav-flash')).toBe(false);

    document.dispatchEvent(new Event('scrollend')); // late arrival, must be a no-op
    expect(el.classList.contains('nav-flash')).toBe(false);
  });

  it('uses an instant scroll and flashes immediately under prefers-reduced-motion', () => {
    window.matchMedia = () => ({ matches: true });
    const el = mountEl();
    scrollIntoViewAndFlash(el, { block: 'start' });
    expect(el.scrollIntoView).toHaveBeenCalledWith({ block: 'start', behavior: 'auto' });
    expect(el.classList.contains('nav-flash')).toBe(true);
  });

  it('still removes nav-flash after 900ms under prefers-reduced-motion', () => {
    vi.useFakeTimers();
    window.matchMedia = () => ({ matches: true });
    const el = mountEl();
    scrollIntoViewAndFlash(el);
    vi.advanceTimersByTime(900);
    expect(el.classList.contains('nav-flash')).toBe(false);
  });
});
