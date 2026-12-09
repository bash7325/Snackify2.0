import { Component, Input, OnChanges } from '@angular/core';
import { SnackRequest } from '../snack-request';
import { ItemPart, requestItemParts } from '../snack-item';

// Shows what was requested as one line, e.g. "🍿 Takis" or "🍿 Oreos · 🥤 Milk"
@Component({
  selector: 'app-item-label',
  template: `
    <span class="item-label" [title]="tooltip">
      <ng-container *ngFor="let part of parts; let last = last">
        <span class="item-icon" aria-hidden="true">{{ part.icon }}</span>
        <span class="visually-hidden">{{ part.label }}:</span>
        <span class="item-name">{{ part.name }}</span>
        <span *ngIf="!last" class="item-sep" aria-hidden="true"> · </span>
      </ng-container>
      <span *ngIf="!parts.length" class="text-muted">—</span>
    </span>
  `,
  styles: [`
    /* relative keeps the screen-reader-only labels (position: absolute) inside
       the table's scroll box, otherwise they stretch the page below the table */
    .item-label { color: var(--text-primary); position: relative; }
    .item-icon { margin-right: 0.35rem; }
    .item-name { font-weight: 500; }
    .item-sep { color: var(--text-secondary); margin: 0 0.15rem; }
  `]
})
export class ItemLabelComponent implements OnChanges {
  @Input() request: SnackRequest | null | undefined;
  parts: ItemPart[] = [];
  tooltip = '';

  ngOnChanges() {
    this.parts = requestItemParts(this.request);
    this.tooltip = this.parts.map(p => `${p.label}: ${p.name}`).join('\n');
  }
}
