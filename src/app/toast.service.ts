import { Injectable } from '@angular/core';

// Small messages that slide up from the bottom, plus a styled confirm box.
// Used instead of the browser's alert() and confirm() pop-ups.
// Both are drawn by ToastsComponent, which sits once in app.component.html.

export interface ToastAction {
  label: string;
  run: () => void;
}

export interface Toast {
  id: number;
  message: string;
  kind: 'success' | 'error' | 'info';
  action?: ToastAction;
}

export interface ConfirmOptions {
  title: string;
  message?: string;
  confirmLabel?: string;
  danger?: boolean;
}

export interface ConfirmRequest extends ConfirmOptions {
  resolve: (ok: boolean) => void;
}

@Injectable({ providedIn: 'root' })
export class ToastService {
  toasts: Toast[] = [];
  confirmRequest: ConfirmRequest | null = null;
  private nextId = 1;

  success(message: string, action?: ToastAction) {
    this.show(message, 'success', action);
  }

  error(message: string) {
    this.show(message, 'error');
  }

  info(message: string) {
    this.show(message, 'info');
  }

  // Toasts with an Undo stay a little longer so there's time to tap it
  show(message: string, kind: Toast['kind'], action?: ToastAction) {
    const toast: Toast = { id: this.nextId++, message, kind, action };
    this.toasts = [...this.toasts, toast].slice(-3);
    setTimeout(() => this.dismiss(toast.id), action ? 7000 : kind === 'error' ? 6000 : 3500);
  }

  dismiss(id: number) {
    this.toasts = this.toasts.filter(t => t.id !== id);
  }

  runAction(toast: Toast) {
    this.dismiss(toast.id);
    toast.action?.run();
  }

  // Resolves true when the person confirms, false when they cancel
  confirm(options: ConfirmOptions): Promise<boolean> {
    this.confirmRequest?.resolve(false);
    return new Promise(resolve => {
      this.confirmRequest = { confirmLabel: 'OK', ...options, resolve };
    });
  }

  answerConfirm(ok: boolean) {
    const request = this.confirmRequest;
    this.confirmRequest = null;
    request?.resolve(ok);
  }
}
