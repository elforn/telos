// @vitest-environment happy-dom
import { describe, it, expect, vi, afterEach } from 'vitest';
import '../../app/strings.js';
import { _resetToast } from '../../_lib/modules/toast/toast.js';
import { moveToast } from '../../app/utils/move-toast.js';

const btns = () => [...document.querySelectorAll('#toast-container .socle-toast-btn')];

afterEach(() => _resetToast());

describe('moveToast', () => {
  it('renders Go to then Undo, so Undo holds the end edge', () => {
    moveToast('moved', { goTo: () => {}, undo: () => {} });
    expect(btns().map(b => b.textContent)).toEqual(['Go to', 'Undo']);
    // The end-edge button is the one without the secondary marker.
    expect(document.querySelector('.socle-toast-btn:not(.socle-toast-btn-secondary)').textContent)
      .toBe('Undo');
  });

  it('renders Undo alone when there is nowhere single to go', () => {
    moveToast('moved to 3 lists', { undo: () => {} });
    expect(btns().map(b => b.textContent)).toEqual(['Undo']);
  });

  it('runs the handler belonging to the button clicked', () => {
    const goTo = vi.fn(), undo = vi.fn();
    moveToast('moved', { goTo, undo });
    btns()[0].click();
    expect(goTo).toHaveBeenCalledOnce();
    expect(undo).not.toHaveBeenCalled();
  });

  it('runs undo from the end-edge button', () => {
    const goTo = vi.fn(), undo = vi.fn();
    moveToast('moved', { goTo, undo });
    btns()[1].click();
    expect(undo).toHaveBeenCalledOnce();
    expect(goTo).not.toHaveBeenCalled();
  });

  it('styles the confirmation as a success by default', () => {
    moveToast('moved', { undo: () => {} });
    expect(document.querySelector('#toast-container .socle-toast-success')).toBeTruthy();
  });
});
