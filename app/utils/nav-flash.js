// Scrolls an element into view and then flashes it, used by home-page.js and
// list-detail-page.js's pendingFocus handlers (a goal/item reached via an
// Upcoming-dialog row tap or a move/copy toast's "Go to"). The two steps
// can't just run back-to-back: a smooth scrollIntoView animates over time,
// so starting the (fixed 900ms) flash immediately means it plays out while
// the element is still off-screen mid-scroll and has largely or fully faded
// by the time the element actually arrives in view — the flash becomes
// invisible in practice even though the class was applied correctly. Waiting
// for the browser's own 'scrollend' event starts the flash only once the
// element is actually in its final, visible position. 'scrollend' fires on
// the document for a window-level scroll; a timeout fallback covers the rare
// case it never fires (e.g. the scroll distance was already zero).
export function scrollIntoViewAndFlash(el, { block = 'center' } = {}) {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const behavior = reduced ? 'auto' : 'smooth';
  el.scrollIntoView({ block, behavior });

  const flash = () => {
    el.classList.add('nav-flash');
    setTimeout(() => el.classList.remove('nav-flash'), 900);
  };

  if (reduced) {
    flash();
    return;
  }

  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    document.removeEventListener('scrollend', finish);
    clearTimeout(fallback);
    flash();
  };
  document.addEventListener('scrollend', finish, { once: true });
  const fallback = setTimeout(finish, 1000);
}
