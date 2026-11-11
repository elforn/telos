import { AppElement } from '../../../_lib/core/app-element.js';
import { t } from '../../../_lib/core/strings.js';
import { optionRowStyles } from '../../utils/option-row.js';
import '../../../_lib/modules/modal-dialog/modal-dialog.js';

class ExportSheet extends AppElement {
  template() {
    return `
      <style>
        /* Consistent modal padding across the app: --space-5 on both axes. */
        #sheet { --space-6: var(--space-5); }

        ${optionRowStyles()}

        .copy-btn {
          display: block;
          inline-size: 100%;
          margin-block-start: var(--space-3);
          padding-block: var(--space-3);
          background: var(--color-accent);
          color: white;
          border: none;
          border-radius: var(--radius-md);
          font-family: var(--font-family);
          font-size: var(--font-size-body);
          font-weight: var(--font-weight-semibold);
          cursor: pointer;
          text-align: center;
        }

        .copy-btn:active {
          opacity: 0.8;
        }
      </style>

      <modal-dialog id="sheet">
        <label class="option-row" id="metadata-row">
          <span>${t('export-sheet.metadata')}</span>
          <input type="checkbox" id="metadata-check">
        </label>
        <label class="option-row" id="notes-row">
          <span>${t('export-sheet.notes')}</span>
          <input type="checkbox" id="notes-check">
        </label>
        <label class="option-row" id="reflection-row" hidden>
          <span>${t('export-sheet.reflection')}</span>
          <input type="checkbox" id="reflection-check">
        </label>
        <button class="copy-btn" id="copy-btn">${t('export-sheet.extract')}</button>
      </modal-dialog>
    `;
  }

  subscribe() {
    this._dialog         = this.shadowRoot.querySelector('#sheet');
    this._metadataCheck  = this.shadowRoot.querySelector('#metadata-check');
    this._notesCheck     = this.shadowRoot.querySelector('#notes-check');
    this._reflectionRow   = this.shadowRoot.querySelector('#reflection-row');
    this._reflectionCheck = this.shadowRoot.querySelector('#reflection-check');

    this._onCopy = () => {
      const metadata   = this._metadataCheck.checked;
      const notes      = this._notesCheck.checked;
      const reflection = this._reflectionCheck.checked;
      this._dialog.close();
      this.dispatchEvent(new CustomEvent('extract-confirm', {
        bubbles: true, composed: true, detail: { metadata, notes, reflection },
      }));
    };
    this.shadowRoot.querySelector('#copy-btn').addEventListener('click', this._onCopy);
  }

  unsubscribe() {
    this.shadowRoot.querySelector('#copy-btn').removeEventListener('click', this._onCopy);
  }

  // showReflection: only the year export (home-page.js, via year-header.js)
  // has a reflection to offer including — list/item exports (list-detail-page.js)
  // never pass this, so the row stays hidden and `reflection` in the emitted
  // detail is simply ignored by that caller.
  show({ showReflection = false } = {}) {
    this._metadataCheck.checked   = false;
    this._notesCheck.checked      = false;
    this._reflectionCheck.checked = false;
    this._reflectionRow.hidden    = !showReflection;
    this._dialog.show();
  }
}

customElements.define('export-sheet', ExportSheet);
