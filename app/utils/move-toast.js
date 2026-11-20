import { t } from '../../_lib/core/strings.js';
import { toast } from '../../_lib/modules/toast/toast.js';

// One place that builds the confirmation for a move/copy, so the button order
// is a property of the helper rather than a convention restated at each of the
// five call sites (goal move/copy, item to list(s), promote to goal, goal to
// list item, an item arriving from another install).
//
// Undo is always last, because the last action renders at the end edge and
// that is where Undo has sat since before there was a second button — a toast
// whose Undo moved would be worse than one with no Go to at all.
//
// `goTo` is optional on purpose: a move to several destinations has no single
// place to go, so it gets Undo alone rather than an arbitrary first pick.
export function moveToast(message, { goTo, undo, type = 'success' } = {}) {
  const undoAction = { label: t('undo.button'), onClick: undo };
  return toast(message, type, {
    actions: goTo
      ? [{ label: t('toast.goto'), onClick: goTo }, undoAction]
      : [undoAction],
  });
}
