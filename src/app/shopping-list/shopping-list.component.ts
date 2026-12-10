import { Component, EventEmitter, Input, OnChanges, Output } from '@angular/core';
import { SnackRequest } from '../snack-request';
import { requestItemParts, requestItemText } from '../snack-item';
import { ToastService } from '../toast.service';

export interface ShoppingItem {
  key: string;
  name: string;            // how most people wrote it
  sample: SnackRequest;    // used for the item label and icon
  requests: SnackRequest[];
  people: string[];
  votes: number;
  links: string[];         // every different link people added, oldest first
  oldest: string | undefined;
}

// "Cherry Pop Tarts", "cherry pop-tart" and "Cherry Pop Tart" all land on the same line
function itemKey(request: SnackRequest): string {
  return requestItemText(request).toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/s\b/g, '')
    .trim();
}

// Links opened since the page loaded. Kept outside the component so switching
// to "All requests" and back doesn't forget them.
const openedLinks = new Set<string>();

// The admin's Pending tab as a shopping list: one line per item, with everyone who wants it
@Component({
  selector: 'app-shopping-list',
  templateUrl: './shopping-list.component.html',
  styleUrls: ['./shopping-list.component.css']
})
export class ShoppingListComponent implements OnChanges {
  @Input() requests: SnackRequest[] = [];
  @Input() busy = false;
  @Output() ordered = new EventEmitter<ShoppingItem>();

  items: ShoppingItem[] = [];
  // Links opened this visit, so the shopper can see which ones they have already been to
  readonly opened = openedLinks;

  constructor(private toastService: ToastService) {}

  ngOnChanges() {
    const groups = new Map<string, SnackRequest[]>();
    for (const request of this.requests) {
      const key = itemKey(request);
      if (!key) {
        continue; // blank requests have nothing to buy
      }
      groups.set(key, [...(groups.get(key) || []), request]);
    }

    this.items = [...groups.entries()].map(([key, requests]) => {
      const sorted = [...requests].sort((a, b) => this.time(a.created_at) - this.time(b.created_at));
      return {
        key,
        name: this.mostCommonName(requests),
        sample: sorted[0],
        requests: sorted,
        people: [...new Set(sorted.map(r => r.user_name || 'Someone'))],
        votes: requests.reduce((sum, r) => sum + (r.vote_count || 0), 0),
        links: [...new Set(sorted.map(r => (r.link || '').trim()).filter(Boolean))],
        oldest: sorted[0].created_at
      };
    })
    // Most wanted first (requests + Me too votes), then whoever has waited longest
    .sort((a, b) => (b.requests.length + b.votes) - (a.requests.length + a.votes) || this.time(a.oldest) - this.time(b.oldest));
  }

  markOpened(link: string) {
    this.opened.add(link);
  }

  get skippedBlank(): number {
    return this.requests.filter(r => !itemKey(r)).length;
  }

  // Plain text for pasting into an order, an email or phone notes
  async copyList() {
    const today = new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    const lines = this.items.map(item => `☐ ${item.name}${item.requests.length > 1 ? ' ×' + item.requests.length : ''}`);
    const text = [`Snackify shopping list (${today})`, '', ...lines].join('\n');

    try {
      await navigator.clipboard.writeText(text);
      this.toastService.success(`Copied ${this.items.length} ${this.items.length === 1 ? 'item' : 'items'}`);
    } catch {
      this.toastService.error("Couldn't copy the list");
    }
  }

  private mostCommonName(requests: SnackRequest[]): string {
    const counts = new Map<string, number>();
    for (const request of requests) {
      const name = requestItemParts(request).map(p => p.name).join(' + ');
      counts.set(name, (counts.get(name) || 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
  }

  private time(date: string | undefined): number {
    return date ? new Date(date).getTime() : 0;
  }

  trackByKey(_: number, item: ShoppingItem) {
    return item.key;
  }
}
