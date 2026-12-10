import { AfterViewChecked, Component, ElementRef, HostListener, ViewChild } from '@angular/core';
import { ToastService } from '../toast.service';

// Draws the toasts and the confirm box from ToastService. Placed once in app.component.html.
@Component({
  selector: 'app-toasts',
  template: `
    <div class="toast-stack" aria-live="polite">
      <div *ngFor="let toast of toastService.toasts; trackBy: trackById" class="snack-toast" [ngClass]="'toast-' + toast.kind"
           [attr.role]="toast.kind === 'error' ? 'alert' : 'status'">
        <span class="toast-icon" aria-hidden="true">{{ toast.kind === 'success' ? '✓' : toast.kind === 'error' ? '!' : 'i' }}</span>
        <span class="toast-message">{{ toast.message }}</span>
        <button *ngIf="toast.action" type="button" class="toast-action" (click)="toastService.runAction(toast)">{{ toast.action.label }}</button>
        <button type="button" class="toast-close" aria-label="Dismiss" (click)="toastService.dismiss(toast.id)">×</button>
      </div>
    </div>

    <div *ngIf="toastService.confirmRequest as request" class="confirm-backdrop" (click)="toastService.answerConfirm(false)">
      <div class="confirm-box" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" (click)="$event.stopPropagation()">
        <h2 id="confirm-title" class="confirm-title">{{ request.title }}</h2>
        <p *ngIf="request.message" class="confirm-message">{{ request.message }}</p>
        <div class="confirm-actions">
          <button type="button" class="btn btn-outline-light" (click)="toastService.answerConfirm(false)">Cancel</button>
          <button #confirmButton type="button" class="btn" [class.btn-danger]="request.danger" [class.btn-success]="!request.danger"
                  (click)="toastService.answerConfirm(true)">{{ request.confirmLabel }}</button>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .toast-stack {
      position: fixed;
      left: 50%;
      bottom: 3.75rem; /* above the fixed footer */
      transform: translateX(-50%);
      z-index: 1100;
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      width: min(420px, calc(100vw - 2rem));
      pointer-events: none;
    }

    .snack-toast {
      display: flex;
      align-items: center;
      gap: 0.6rem;
      padding: 0.65rem 0.75rem 0.65rem 0.85rem;
      border-radius: 12px;
      background: #2b3035;
      border: 1px solid rgba(255, 255, 255, 0.08);
      border-left: 4px solid #75b798;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
      color: var(--text-primary);
      font-size: 0.95rem;
      pointer-events: auto;
      animation: toast-in 0.25s ease-out;
    }

    .toast-error { border-left-color: var(--primary-color); }
    .toast-info { border-left-color: var(--butter); }

    .toast-icon {
      flex-shrink: 0;
      width: 1.4rem;
      height: 1.4rem;
      border-radius: 50%;
      display: grid;
      place-items: center;
      font-size: 0.8rem;
      font-weight: 800;
      color: #75b798;
      background: rgba(25, 135, 84, 0.2);
    }

    .toast-error .toast-icon { color: #ff8a95; background: rgba(220, 53, 69, 0.2); }
    .toast-info .toast-icon { color: var(--butter); background: rgba(var(--butter-rgb), 0.15); }

    .toast-message { flex-grow: 1; min-width: 0; }

    .toast-action {
      flex-shrink: 0;
      border: none;
      border-radius: 999px;
      padding: 0.25rem 0.8rem;
      font-size: 0.85rem;
      font-weight: 700;
      background: var(--butter);
      color: var(--butter-ink);
    }

    .toast-action:hover { background: var(--butter-deep); }

    .toast-close {
      flex-shrink: 0;
      border: none;
      background: none;
      color: var(--text-secondary);
      font-size: 1.3rem;
      line-height: 1;
      padding: 0 0.2rem;
    }

    .toast-close:hover { color: var(--text-primary); }

    .confirm-backdrop {
      position: fixed;
      inset: 0;
      z-index: 1200;
      display: grid;
      place-items: center;
      padding: 1rem;
      background: rgba(0, 0, 0, 0.6);
      animation: fade-in 0.15s ease-out;
    }

    .confirm-box {
      width: min(400px, 100%);
      padding: 1.5rem;
      border-radius: 16px;
      background: linear-gradient(135deg, #2b3035 0%, #353a40 100%);
      border: 1px solid rgba(255, 255, 255, 0.06);
      border-top: 3px solid var(--butter);
      box-shadow: 0 16px 40px rgba(0, 0, 0, 0.5);
      animation: toast-in 0.2s ease-out;
    }

    .confirm-title {
      font-size: 1.3rem;
      margin: 0 0 0.5rem;
    }

    .confirm-message {
      color: var(--text-secondary);
      margin: 0;
      overflow-wrap: anywhere;
    }

    .confirm-actions {
      display: flex;
      justify-content: flex-end;
      gap: 0.5rem;
      margin-top: 1.5rem;
    }

    @keyframes toast-in {
      from { opacity: 0; transform: translateY(12px); }
      to { opacity: 1; transform: translateY(0); }
    }

    @keyframes fade-in {
      from { opacity: 0; }
      to { opacity: 1; }
    }

    @media (prefers-reduced-motion: reduce) {
      .snack-toast, .confirm-box, .confirm-backdrop { animation: none; }
    }
  `]
})
export class ToastsComponent implements AfterViewChecked {
  @ViewChild('confirmButton') confirmButton?: ElementRef<HTMLButtonElement>;
  private focusedFor: unknown = null;

  constructor(public toastService: ToastService) {}

  // Put the keyboard on the confirm button when the box opens
  ngAfterViewChecked() {
    const request = this.toastService.confirmRequest;
    if (request && request !== this.focusedFor && this.confirmButton) {
      this.focusedFor = request;
      this.confirmButton.nativeElement.focus();
    } else if (!request) {
      this.focusedFor = null;
    }
  }

  @HostListener('document:keydown.escape')
  onEscape() {
    if (this.toastService.confirmRequest) {
      this.toastService.answerConfirm(false);
    }
  }

  trackById(_: number, toast: { id: number }) {
    return toast.id;
  }
}
