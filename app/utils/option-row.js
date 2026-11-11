// The app's switch row: a full-width label, its text at the start and a
// styled checkbox at the end. Shared by <export-sheet>, goal-dialog's move
// view and bottom-nav's goal-handoff landing — three copies of these ~55
// lines existed before this was extracted.
//
// A real <input type="checkbox"> inside a <label>, deliberately: click,
// Space and the label-to-input association all come from the platform, and
// the implicit association means no id/for pair to break across a shadow
// boundary. The label carries the touch target (--touch-target-lg, full
// width) because the 44x26 switch alone is under the 40px minimum — a
// native label forwards its clicks to the input, so the whole row is
// tappable.
//
// State is not carried by colour alone: the thumb slides from one end to
// the other, so position reads as on/off independently of hue.
//
// Interpolate into a component's template() the same way filterBarStyles()
// and dayStripStyles() are used. No matching markup helper — each call site
// has its own ids, label and hint, and sharing that would add indirection
// without removing duplication.
export function optionRowStyles() {
  return `
    .option-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      inline-size: 100%;
      min-block-size: var(--touch-target-lg);
      border-block-start: 0.5px solid var(--color-border);
      cursor: pointer;
      font-size: var(--font-size-body);
      font-weight: var(--font-weight-medium);
      gap: var(--space-3);
    }

    .option-row input[type="checkbox"] {
      --_toggle-w:     44px;
      --_toggle-h:     26px;
      --_thumb-size:   20px;
      --_thumb-offset: 3px;

      appearance: none;
      inline-size: var(--_toggle-w);
      block-size: var(--_toggle-h);
      border-radius: var(--radius-full);
      background: var(--color-border);
      border: none;
      cursor: pointer;
      flex-shrink: 0;
      position: relative;
      transition: background 0.2s;
    }

    .option-row input[type="checkbox"]::after {
      content: '';
      position: absolute;
      inset-block-start: var(--_thumb-offset);
      inset-inline-start: var(--_thumb-offset);
      inline-size: var(--_thumb-size);
      block-size: var(--_thumb-size);
      border-radius: 50%;
      /* Literal, not a token, and deliberately so: the thumb stays white in both
         themes because its backdrop is always the accent or the border colour,
         never the page surface. --color-text-inverse is the shape-alike here and
         flips to near-black in dark mode, which would sink the thumb into the
         track. Same plain white year-header.js uses over a photo. */
      background: white;
      box-shadow: var(--shadow-card);
      transition: inset-inline-start 0.2s;
    }

    .option-row input[type="checkbox"]:checked { background: var(--color-accent); }

    .option-row input[type="checkbox"]:checked::after {
      inset-inline-start: calc(var(--_toggle-w) - var(--_thumb-size) - var(--_thumb-offset));
    }

    /* Absent from the idiom's first two copies — added when this was
       extracted, so every switch in the app now has a focus ring. */
    .option-row input[type="checkbox"]:focus-visible {
      outline: 2px solid var(--color-accent);
      outline-offset: 2px;
    }

    /* Explanatory text under a row, for what carries over if the switch is
       left alone. Muted and non-actionable — the row's own label is what
       carries the action. */
    .option-hint {
      margin: var(--space-1) 0 0;
      font-size: var(--font-size-micro);
      color: var(--color-text-muted);
    }
  `;
}
