export type ConfirmModalTone = 'neutral' | 'accent' | 'danger';

export interface ConfirmActionOptions {
  title: string;
  message?: string;
  inputLabel?: string;
  inputPlaceholder?: string;
  initialValue?: string;
  confirmText?: string;
  cancelText?: string;
  tone?: ConfirmModalTone;
  opener?: HTMLElement | null;
  onConfirm?: (value: string) => Promise<void> | void;
}

export interface ConfirmActionResult {
  confirmed: boolean;
  value: string;
}

let dialogSeq = 0;

/**
 * Diálogo modal accesible para confirmaciones y entradas opcionales.
 * Construye todo el DOM con `createElement` / `textContent` (cero `innerHTML`).
 */
export class ConfirmModalView {
  private activeBackdrop: HTMLElement | null = null;
  private closeCurrent: (() => void) | null = null;

  isOpen(): boolean {
    return this.activeBackdrop !== null;
  }

  confirmAction(options: ConfirmActionOptions): Promise<ConfirmActionResult> {
    if (this.closeCurrent) {
      this.closeCurrent();
    }

    const seq = ++dialogSeq;
    const titleId = `confirm-modal-title-${seq}`;
    const descId = `confirm-modal-desc-${seq}`;
    const inputId = `confirm-modal-input-${seq}`;
    const tone: ConfirmModalTone = options.tone ?? 'neutral';
    const confirmLabel = options.confirmText ?? 'Aceptar';
    const cancelLabel = options.cancelText ?? 'Cancelar';
    const returnFocusEl =
      options.opener !== undefined
        ? options.opener
        : document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;

    return new Promise<ConfirmActionResult>((resolve) => {
      let settled = false;
      let busy = false;

      const backdrop = document.createElement('div');
      backdrop.className = 'confirm-modal-backdrop';
      backdrop.setAttribute('role', 'dialog');
      backdrop.setAttribute('aria-modal', 'true');
      backdrop.setAttribute('aria-labelledby', titleId);
      if (options.message) {
        backdrop.setAttribute('aria-describedby', descId);
      }

      const form = document.createElement('form');
      form.className = 'confirm-modal-dialog';
      form.noValidate = true;

      // Encabezado
      const head = document.createElement('div');
      head.className = 'confirm-modal-head';

      const titleEl = document.createElement('h3');
      titleEl.id = titleId;
      titleEl.className = 'confirm-modal-title';
      titleEl.textContent = options.title;

      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'confirm-modal-close';
      closeBtn.setAttribute('aria-label', 'Cerrar diálogo');
      closeBtn.textContent = '×';

      head.appendChild(titleEl);
      head.appendChild(closeBtn);
      form.appendChild(head);

      // Mensaje opcional
      if (options.message) {
        const msgEl = document.createElement('p');
        msgEl.id = descId;
        msgEl.className = 'confirm-modal-message';
        msgEl.textContent = options.message;
        form.appendChild(msgEl);
      }

      // Campo de texto opcional
      let inputEl: HTMLInputElement | null = null;
      if (options.inputLabel !== undefined) {
        const field = document.createElement('div');
        field.className = 'confirm-modal-field';

        const labelEl = document.createElement('label');
        labelEl.className = 'lbl';
        labelEl.htmlFor = inputId;
        labelEl.textContent = options.inputLabel;

        inputEl = document.createElement('input');
        inputEl.type = 'text';
        inputEl.id = inputId;
        inputEl.className = 'inp';
        inputEl.placeholder = options.inputPlaceholder ?? '';
        inputEl.value = options.initialValue ?? '';
        inputEl.autocomplete = 'off';

        field.appendChild(labelEl);
        field.appendChild(inputEl);
        form.appendChild(field);
      }

      // Error inline si onConfirm lanza
      const errorEl = document.createElement('p');
      errorEl.className = 'confirm-modal-error hidden';
      errorEl.setAttribute('role', 'alert');
      form.appendChild(errorEl);

      // Acciones
      const actions = document.createElement('div');
      actions.className = 'confirm-modal-actions';

      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'btn confirm-btn-cancel';
      cancelBtn.textContent = cancelLabel;

      const confirmBtn = document.createElement('button');
      confirmBtn.type = 'submit';
      confirmBtn.className = `btn confirm-btn-${tone}`;
      confirmBtn.textContent = confirmLabel;

      actions.appendChild(cancelBtn);
      actions.appendChild(confirmBtn);
      form.appendChild(actions);

      backdrop.appendChild(form);

      const setBusyState = (nextBusy: boolean): void => {
        busy = nextBusy;
        confirmBtn.disabled = nextBusy;
        cancelBtn.disabled = nextBusy;
        closeBtn.disabled = nextBusy;
        if (inputEl) inputEl.disabled = nextBusy;
        confirmBtn.textContent = nextBusy ? 'Enviando…' : confirmLabel;
      };

      const finish = (result: ConfirmActionResult): void => {
        if (settled) return;
        settled = true;
        document.removeEventListener('keydown', onKeyDown, true);
        backdrop.remove();
        document.body.classList.remove('confirm-modal-open');
        if (this.activeBackdrop === backdrop) {
          this.activeBackdrop = null;
          this.closeCurrent = null;
        }
        if (returnFocusEl && document.body.contains(returnFocusEl)) {
          returnFocusEl.focus();
        }
        resolve(result);
      };

      const cancel = (): void => {
        if (busy) return;
        finish({ confirmed: false, value: '' });
      };

      const onKeyDown = (event: KeyboardEvent): void => {
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          cancel();
        }
      };

      backdrop.addEventListener('click', (event) => {
        if (event.target === backdrop) {
          cancel();
        }
      });

      closeBtn.addEventListener('click', cancel);
      cancelBtn.addEventListener('click', cancel);

      form.addEventListener('submit', (event) => {
        event.preventDefault();
        if (busy || settled) return;
        const value = inputEl ? inputEl.value : '';
        if (!options.onConfirm) {
          finish({ confirmed: true, value });
          return;
        }

        errorEl.classList.add('hidden');
        errorEl.textContent = '';
        setBusyState(true);

        Promise.resolve()
          .then(() => options.onConfirm!(value))
          .then(
            () => {
              setBusyState(false);
              finish({ confirmed: true, value });
            },
            (err: unknown) => {
              setBusyState(false);
              const msg =
                err instanceof Error && err.message.trim().length > 0
                  ? err.message
                  : 'No se pudo completar la acción. Intenta de nuevo.';
              errorEl.textContent = msg;
              errorEl.classList.remove('hidden');
            },
          );
      });

      this.activeBackdrop = backdrop;
      this.closeCurrent = () => {
        busy = false;
        finish({ confirmed: false, value: '' });
      };

      document.body.appendChild(backdrop);
      document.body.classList.add('confirm-modal-open');
      document.addEventListener('keydown', onKeyDown, true);

      if (inputEl) {
        inputEl.focus();
        inputEl.select();
      } else {
        confirmBtn.focus();
      }
    });
  }
}
