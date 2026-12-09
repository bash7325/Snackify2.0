import { Component, Input } from '@angular/core';

// The Snackify butter as a little character.
// mode "bounce" is for loading; "float" is a slow idle sway for empty states.
@Component({
  selector: 'app-butter',
  template: `
    <span class="butter-wrap" [class.bounce]="mode === 'bounce'" [class.float]="mode === 'float'"
          [style.width.px]="size" aria-hidden="true">
      <img src="assets/snackify-logo.webp" alt="" [width]="size" [height]="size" class="butter" />
      <span *ngIf="mode === 'bounce'" class="butter-shadow"></span>
    </span>
  `,
  styles: [`
    .butter-wrap {
      display: inline-flex;
      flex-direction: column;
      align-items: center;
    }
    .butter {
      display: block;
      filter: drop-shadow(0 4px 6px rgba(0, 0, 0, 0.45));
      transform-origin: 50% 100%;
    }
    .bounce .butter {
      animation: butter-bounce 0.9s cubic-bezier(0.3, 0, 0.4, 1) infinite;
    }
    .butter-shadow {
      width: 60%;
      height: 8px;
      margin-top: 4px;
      border-radius: 50%;
      background: rgba(0, 0, 0, 0.45);
      animation: butter-shadow 0.9s cubic-bezier(0.3, 0, 0.4, 1) infinite;
    }
    .float .butter {
      animation: butter-float 3.2s ease-in-out infinite;
    }
    @keyframes butter-bounce {
      0%, 100% { transform: translateY(0) scale(1.12, 0.86); }
      15% { transform: translateY(0) scale(1, 1); }
      50% { transform: translateY(-38%) scale(0.95, 1.06); }
      85% { transform: translateY(0) scale(1, 1); }
    }
    @keyframes butter-shadow {
      0%, 100% { transform: scaleX(1); opacity: 1; }
      50% { transform: scaleX(0.6); opacity: 0.45; }
    }
    @keyframes butter-float {
      0%, 100% { transform: translateY(0) rotate(-4deg); }
      50% { transform: translateY(-6px) rotate(4deg); }
    }
    @media (prefers-reduced-motion: reduce) {
      .butter, .butter-shadow { animation: none !important; }
    }
  `]
})
export class ButterComponent {
  @Input() size = 64;
  @Input() mode: 'bounce' | 'float' | 'still' = 'still';
}
