import { SnackRequest } from './snack-request';

// A request stores its item in one of three fields (snack, drink or misc).
// Some older requests filled in more than one, so this returns every part.
export interface ItemPart {
  type: 'snack' | 'drink' | 'misc';
  label: string;
  icon: string;
  name: string;
}

const TYPES: Omit<ItemPart, 'name'>[] = [
  { type: 'snack', label: 'Snack', icon: '🍿' },
  { type: 'drink', label: 'Drink', icon: '🥤' },
  { type: 'misc', label: 'Misc', icon: '📦' }
];

export function requestItemParts(request: SnackRequest | null | undefined): ItemPart[] {
  if (!request) {
    return [];
  }
  return TYPES
    .map(t => ({ ...t, name: (request[t.type] || '').trim() }))
    .filter(part => part.name.length > 0);
}

// Plain-text version, for tooltips and sorting
export function requestItemText(request: SnackRequest | null | undefined): string {
  return requestItemParts(request).map(p => p.name).join(' + ');
}
