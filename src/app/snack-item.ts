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

// A matching icon for well-known items, checked in order (first match wins).
// Anything not listed keeps its type's icon (🍿 snack, 🥤 drink, 📦 misc).
const ITEM_ICONS: [RegExp, string][] = [
  [/hot ?dog/, '🌭'],
  [/pizza/, '🍕'],
  [/donut|doughnut/, '🍩'],
  [/pretzel/, '🥨'],
  [/popcorn/, '🍿'],
  [/cookie|oreo|chips ahoy/, '🍪'],
  [/coffee|latte|espresso|cold brew|creamer/, '☕'],
  [/\btea\b/, '🍵'],
  [/milk/, '🥛'],
  [/water|la ?croix|sparkling|bubly/, '💧'],
  [/juice|lemonade/, '🧃'],
  [/energy|red bull|monster|celsius|bang\b/, '⚡'],
  [/coke|pepsi|sprite|dr\.? ?pepper|dew\b|soda|root beer|fanta|ginger ale/, '🥤'],
  [/flamin|takis|spicy|hot chip|hot cheeto|jalape/, '🌶️'],
  [/cheez|cheese|cheeto|goldfish/, '🧀'],
  [/dorito|tortilla|frito|tostito|corn chip/, '🌽'],
  [/chip|lays|lay's|pringle|ruffles/, '🥔'],
  [/granola|nature valley|\boat/, '🌾'],
  [/protein/, '💪'],
  [/chocolate|candy|m&m|reese|snickers|kit ?kat|twix|hershey/, '🍫'],
  [/gumm|skittles|sour patch|starburst|twizzler/, '🍬'],
  [/nut|almond|cashew|trail mix/, '🥜'],
  [/jerky|beef/, '🥩'],
  [/cherr/, '🍒'],
  [/strawberr/, '🍓'],
  [/blueberr/, '🫐'],
  [/apple/, '🍎'],
  [/banana/, '🍌'],
  [/orange|clementine|cutie/, '🍊'],
  [/grape/, '🍇'],
  [/fork|spoon|knife|knives|utensil/, '🍴'],
  [/plate|bowl/, '🍽️'],
  [/napkin|paper towel|tissue/, '🧻']
];

export function iconFor(name: string, fallback: string): string {
  const lower = name.toLowerCase();
  const match = ITEM_ICONS.find(([pattern]) => pattern.test(lower));
  return match ? match[1] : fallback;
}

export function requestItemParts(request: SnackRequest | null | undefined): ItemPart[] {
  if (!request) {
    return [];
  }
  return TYPES
    .map(t => {
      const name = (request[t.type] || '').trim();
      return { ...t, name, icon: iconFor(name, t.icon) };
    })
    .filter(part => part.name.length > 0);
}

// Plain-text version, for tooltips and sorting
export function requestItemText(request: SnackRequest | null | undefined): string {
  return requestItemParts(request).map(p => p.name).join(' + ');
}
