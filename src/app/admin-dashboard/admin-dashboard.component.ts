import { Component, OnInit } from '@angular/core';
import { SnackRequestService } from '../snack-request.service';
import { SnackRequest } from '../snack-request';
import { iconFor, requestItemText } from '../snack-item';
import { AuthService } from '../auth.service';
import { User } from '../user';
import { ToastService } from '../toast.service';
import { ShoppingItem } from '../shopping-list/shopping-list.component';
import { launchConfetti } from '../confetti';
import { forkJoin } from 'rxjs';
import Fuse from 'fuse.js';

type ItemType = 'snack' | 'drink' | 'misc';

interface RankedItem {
  name: string;
  count: number;
  icon?: string;
  variants?: string[];
}

interface Stats {
  waiting: number;
  oldestWait: string;          // e.g. "3 weeks", or '' when nothing is waiting
  orderedThisMonth: number;
  orderedLastMonth: number;
  typicalWaitDays: number | null;
  typicalWaitBasis: string;    // which orders the typical wait is based on
  waitingVotes: number;
  votedRequests: number;
  topItems: Record<ItemType, RankedItem[]>;
  topUsers: RankedItem[];
}

const DAY_MS = 24 * 60 * 60 * 1000;
const TYPE_ICONS: Record<ItemType, string> = { snack: '🍿', drink: '🥤', misc: '📦' };

// "today", "5 days", "3 weeks", "2 months"
function durationText(days: number): string {
  if (days < 1) return 'today';
  if (days < 14) return `${Math.floor(days)} ${Math.floor(days) === 1 ? 'day' : 'days'}`;
  if (days < 60) return `${Math.floor(days / 7)} weeks`;
  return `${Math.floor(days / 30)} months`;
}

function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

@Component({
  selector: 'app-admin-dashboard',
  templateUrl: './admin-dashboard.component.html',
  styleUrls: ['./admin-dashboard.component.css']
})
export class AdminDashboardComponent implements OnInit {
  snackRequests: SnackRequest[] = [];
  orderedRequests: SnackRequest[] = [];
  keepOnHand: SnackRequest[] = [];
  allRequests: SnackRequest[] = [];
  
  // Filtered/sorted arrays
  filteredSnackRequests: SnackRequest[] = [];
  filteredOrderedRequests: SnackRequest[] = [];
  filteredKeepOnHand: SnackRequest[] = [];
  
  loading = true;
  error: string | null = null;
  
  // Search and filter
  searchTerm = '';
  dateFilter = 'all'; // all, week, month
  
  // Bulk actions
  selectedPending: Set<number> = new Set();
  selectAllPending = false;
  
  // Sorting
  pendingSortColumn = 'created_at';
  pendingSortDirection: 'asc' | 'desc' = 'desc';
  orderedSortColumn = 'ordered_at';
  orderedSortDirection: 'asc' | 'desc' = 'desc';
  
  // UI state
  activeTab: 'pending' | 'ordered' | 'keepOnHand' | 'users' = 'pending';
  showStats = true;

  // Stats bar lists: top items show 5 until expanded, so both cards stay the same height
  readonly medals = ['🥇', '🥈', '🥉'];
  readonly collapsedSnackCount = 5;
  showAllSnacks = false;
  topType: ItemType = 'snack';
  readonly topTypes: { type: ItemType, label: string }[] = [
    { type: 'snack', label: 'Snacks' },
    { type: 'drink', label: 'Drinks' },
    { type: 'misc', label: 'Misc' }
  ];

  get topItems(): RankedItem[] {
    return this.stats.topItems[this.topType];
  }

  get visibleTopItems(): RankedItem[] {
    return this.showAllSnacks ? this.topItems : this.topItems.slice(0, this.collapsedSnackCount);
  }

  // Shown on the Top Requested and Most Active cards, which follow the date filter
  get statsRangeLabel(): string {
    return this.dateFilter === 'week' ? 'Last 7 days' : this.dateFilter === 'month' ? 'Last 30 days' : 'All time';
  }
  // Each entry is one "mark ordered" action (one request, a shopping list line, or a bulk selection)
  undoStack: SnackRequest[][] = [];

  // Pending tab: the grouped shopping list or the full table. Remembered between visits.
  pendingView: 'list' | 'table' = localStorage.getItem('adminPendingView') === 'table' ? 'table' : 'list';
  busy = false;
  
  // Statistics
  stats: Stats = {
    waiting: 0,
    oldestWait: '',
    orderedThisMonth: 0,
    orderedLastMonth: 0,
    typicalWaitDays: null,
    typicalWaitBasis: '',
    waitingVotes: 0,
    votedRequests: 0,
    topItems: { snack: [], drink: [], misc: [] },
    topUsers: []
  };

  // User Management
  users: User[] = [];
  filteredUsers: User[] = [];
  editingUser: User | null = null;
  resettingPasswordUser: User | null = null;
  newPassword = '';

  constructor(
    private snackRequestService: SnackRequestService,
    private authService: AuthService,
    private toastService: ToastService
  ) {}

  setPendingView(view: 'list' | 'table') {
    this.pendingView = view;
    localStorage.setItem('adminPendingView', view);
  }

  ngOnInit() {
    this.loadData();
  }

  loadData() {
    // Only the first load shows the spinner; later refreshes keep the page in place
    if (this.allRequests.length === 0) {
      this.loading = true;
    }
    this.snackRequestService.getRequests().subscribe({
      next: (requests: SnackRequest[]) => {
        this.allRequests = requests;
        this.snackRequests = requests.filter(req => req.ordered_flag === 0);
        this.orderedRequests = requests.filter(req => req.ordered_flag === 1);
        this.keepOnHand = requests.filter(req => req.keep_on_hand === 1);
        
        this.calculateStats();
        this.applyFilters();
        this.loading = false;
        this.snackRequestService.pendingChanged.next();
      },
      error: (error) => {
        this.loading = false;
        this.error = error.message || 'Error fetching snack requests';
      }
    });
  }

  calculateStats() {
    const now = new Date();
    const time = (date: string | undefined) => date ? new Date(date).getTime() : NaN;

    // Waiting: how many, and how long the oldest one has waited
    this.stats.waiting = this.snackRequests.length;
    const oldest = Math.min(...this.snackRequests.map(r => time(r.created_at)).filter(t => !isNaN(t)));
    this.stats.oldestWait = isFinite(oldest) ? durationText((now.getTime() - oldest) / DAY_MS) : '';

    // Ordered this calendar month, next to last month for comparison
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime();
    const orderedTimes = this.orderedRequests.map(r => time(r.ordered_at)).filter(t => !isNaN(t));
    this.stats.orderedThisMonth = orderedTimes.filter(t => t >= monthStart).length;
    this.stats.orderedLastMonth = orderedTimes.filter(t => t >= lastMonthStart && t < monthStart).length;

    // Typical wait: the median days from request to order over the last 90 days,
    // so a few very old requests don't drag it up the way an average would
    const waits = (since: number) => this.orderedRequests
      .filter(r => time(r.ordered_at) >= since && !isNaN(time(r.created_at)))
      .map(r => Math.max(0, (time(r.ordered_at) - time(r.created_at)) / DAY_MS));
    let recentWaits = waits(now.getTime() - 90 * DAY_MS);
    this.stats.typicalWaitBasis = `${recentWaits.length} ${recentWaits.length === 1 ? 'order' : 'orders'} in the last 90 days`;
    if (!recentWaits.length) {
      recentWaits = waits(0);
      this.stats.typicalWaitBasis = recentWaits.length ? 'all orders' : '';
    }
    const typical = median(recentWaits);
    this.stats.typicalWaitDays = typical === null ? null : Math.round(typical);

    // Me too votes on what's waiting right now
    this.stats.waitingVotes = this.snackRequests.reduce((sum, r) => sum + (r.vote_count || 0), 0);
    this.stats.votedRequests = this.snackRequests.filter(r => (r.vote_count || 0) > 0).length;

    // The ranked lists follow the date filter (by when things were requested)
    const cutoff = this.dateFilter === 'all' ? 0 : now.getTime() - (this.dateFilter === 'week' ? 7 : 30) * DAY_MS;
    const inRange = this.allRequests.filter(r => cutoff === 0 || time(r.created_at) >= cutoff);

    // Top items with enhanced fuzzy matching
    const itemCounts: Record<ItemType, {[key: string]: {count: number, variants: string[]}}> = { snack: {}, drink: {}, misc: {} };
    
    // Normalize string: remove plurals, punctuation, extra spaces
    const normalizeString = (str: string): string => {
      return str.toLowerCase()
        .replace(/[^\w\s]/g, ' ') // Remove punctuation
        .replace(/\s+/g, ' ') // Multiple spaces to single
        .replace(/s\b/g, '') // Remove trailing 's' for plurals
        .trim();
    };
    
    // Categorize snacks using smart keyword extraction with fuse.js
    const categorizeSnack = (snack: string): string => {
      const lower = snack.toLowerCase().trim();
      const normalized = normalizeString(snack);
      
      // Expanded brand/category mappings with variations and common misspellings
      const categories: {[key: string]: string[]} = {
        'Pop Tarts': ['pop tart', 'poptart', 'pop-tart', 'poptarts', 'pop tarts'],
        'Cheez-Its': ['cheez it', 'cheezit', 'cheez-it', 'cheese it', 'cheezits', 'cheese its', 'chees it', 'cheez its'],
        'Goldfish': ['goldfish', 'gold fish', 'goldfish cracker', 'golfish'],
        'Oreos': ['oreo', 'oreos', 'orieo', 'orieos', 'oreo cookie'],
        'Chips Ahoy': ['chips ahoy', 'chip ahoy', 'chipsahoy', 'chips ahoy cookie'],
        'Doritos': ['dorito', 'doritos', 'dorritos', 'doritto', 'dorito chip'],
        'Cheetos': ['cheeto', 'cheetos', 'hot cheeto', 'flamin hot', 'flaming hot', 'flammin hot', 'cheato', 'cheatos'],
        'Fritos': ['frito', 'fritos', 'frito chip', 'freetos'],
        'Lays': ['lay chip', 'lays chip', 'lays', 'lay', 'lays potato chip'],
        'Pringles': ['pringle', 'pringles', 'pringel', 'pringels'],
        'Ritz': ['ritz cracker', 'ritz', 'ritz crackers'],
        'Wheat Thins': ['wheat thin', 'wheat thins', 'wheatthins'],
        'Triscuits': ['triscuit', 'triscuits', 'triscit'],
        'Snickers': ['snicker', 'snickers', 'sniker', 'snikkers'],
        'M&Ms': ['m&m', 'mnm', 'm and m', 'm&ms', 'mnms'],
        'Reeses': ['reese', 'reeses', 'peanut butter cup', 'reese cup', 'reeses cup', 'reese piece', 'reeses pieces'],
        'Kit Kat': ['kit kat', 'kitkat', 'kit-kat', 'kikat'],
        'Twix': ['twix', 'twix bar'],
        'Skittles': ['skittle', 'skittles', 'skitle', 'skitles'],
        'Starburst': ['starburst', 'star burst', 'starbursts'],
        'Granola Bars': ['granola bar', 'nature valley', 'granola', 'naturevalley', 'nature valley bar'],
        'Protein Bars': ['protein bar', 'cliff bar', 'clif bar', 'quest bar', 'protein', 'kind bar', 'rx bar'],
        'Rice Krispies': ['rice krispie', 'rice crispy', 'rice krispies', 'rice krispie treat', 'krispie treat'],
        'Fruit Snacks': ['fruit snack', 'gusher', 'fruit roll', 'fruit rollup', 'welch fruit snack', 'gummy', 'gummies', 'sour gummy', 'gummy worm', 'gummy bear', 'frogeroni'],
        'Nutri-Grain': ['nutri grain', 'nutrigrain', 'nutri-grain', 'nutri grain bar'],
        'Crackers': ['cracker', 'saltine', 'saltines', 'crackers'],
        'Pretzels': ['pretzel', 'pretzels', 'pretsel'],
        'Popcorn': ['popcorn', 'pop corn', 'smartfood', 'kettle corn'],
        'Trail Mix': ['trail mix', 'mixed nut', 'trailmix', 'trail'],
        'Peanuts': ['peanut', 'planter', 'planters', 'peanuts', 'planters peanut'],
        'Almonds': ['almond', 'almonds'],
        'Cashews': ['cashew', 'cashews', 'cashoo'],
        'Cookies': ['cookie', 'chocolate chip cookie', 'cookies', 'choc chip'],
        'Brownies': ['brownie', 'cosmic brownie', 'brownies', 'cosmic'],
        'Muffins': ['muffin', 'muffins'],
        'Donuts': ['donut', 'doughnut', 'krispy kreme', 'donuts', 'doughnuts', 'dunkin'],
        'Candy Bars': ['candy bar', 'chocolate bar', 'candy', 'candybar'],
        'Gum': ['chewing gum', 'bubblegum', 'bubble gum', 'gum pack', 'stick of gum', 'trident', 'orbit', 'extra gum'],
        'Mints': ['mint', 'tic tac', 'altoid', 'mints', 'tictac', 'altoids'],
        'Soda': ['coke', 'coca cola', 'pepsi', 'soda', 'pop', 'cola', 'diet coke', 'coke zero', 'dr pepper'],
        'Energy Drinks': ['red bull', 'monster', 'redbull', 'energy drink', 'rockstar'],
        'Water': ['water', 'aquafina', 'dasani', 'sparkling water', 'la croix'],
        'Gatorade': ['gatorade', 'gatoraid', 'powerade', 'sports drink']
      };
      
      // Check exact and normalized matches first
      for (const [category, keywords] of Object.entries(categories)) {
        for (const keyword of keywords) {
          if (lower.includes(keyword) || normalized.includes(normalizeString(keyword))) {
            return category;
          }
        }
      }
      
      // If no exact match, use fuse.js ONLY on individual keywords for typo tolerance
      // Build a flat list of all keywords with their category
      const keywordList: {keyword: string, category: string}[] = [];
      Object.entries(categories).forEach(([category, keywords]) => {
        keywords.forEach(kw => keywordList.push({keyword: kw, category}));
      });
      
      const fuse = new Fuse(keywordList, {
        keys: ['keyword'],
        threshold: 0.2, // Stricter threshold (only 1-2 character differences)
        distance: 50,
        includeScore: true
      });
      
      const fuseResult = fuse.search(normalized);
      if (fuseResult.length > 0 && fuseResult[0].score! < 0.2) {
        return fuseResult[0].item.category;
      }
      
      // If no match found, return the exact original snack name
      // This prevents incorrect grouping of unrelated items
      return snack;
    };
    
    const types: ItemType[] = ['snack', 'drink', 'misc'];
    inRange.forEach(r => {
      for (const type of types) {
        const name = (r[type] || '').trim();
        if (!name) continue;
        const counts = itemCounts[type];
        const category = categorizeSnack(name);
        if (!counts[category]) {
          counts[category] = {count: 0, variants: []};
        }
        // Each "Me too" vote counts as another request for the same item
        counts[category].count += 1 + (r.vote_count || 0);
        // Track unique variants (case-insensitive), skipping ones that just repeat the category name
        const lowerVariant = name.toLowerCase();
        if (lowerVariant !== category.toLowerCase() && !counts[category].variants.some(v => v.toLowerCase() === lowerVariant)) {
          counts[category].variants.push(name);
        }
      }
    });

    for (const type of types) {
      this.stats.topItems[type] = Object.entries(itemCounts[type])
        .map(([name, {count, variants}]) => ({
          name,
          count,
          // The icon comes from the name, or from what people actually typed when the name is a category
          icon: iconFor([name, ...variants].join(' '), TYPE_ICONS[type]),
          variants: variants.length > 1 ? variants.slice(0, 3) : undefined
        }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 10);
    }

    // Top users
    const userCounts: {[key: string]: number} = {};
    inRange.forEach(r => {
      if (r.user_name) userCounts[r.user_name] = (userCounts[r.user_name] || 0) + 1;
    });
    this.stats.topUsers = Object.entries(userCounts)
      .map(([name, count]) => ({name, count}))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }

  applyFilters() {
    let pending = [...this.snackRequests];
    let ordered = [...this.orderedRequests];
    let keepHand = [...this.keepOnHand];
    
    // Search filter
    if (this.searchTerm) {
      const term = this.searchTerm.toLowerCase();
      const filterFn = (r: SnackRequest) => 
        r.user_name?.toLowerCase().includes(term) ||
        r.snack?.toLowerCase().includes(term) ||
        r.drink?.toLowerCase().includes(term) ||
        r.misc?.toLowerCase().includes(term);
      
      pending = pending.filter(filterFn);
      ordered = ordered.filter(filterFn);
      keepHand = keepHand.filter(filterFn);
    }
    
    // Date filter
    if (this.dateFilter !== 'all') {
      const now = new Date();
      const daysAgo = this.dateFilter === 'week' ? 7 : 30;
      const cutoffDate = new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000);
      
      pending = pending.filter(r => r.created_at && new Date(r.created_at) >= cutoffDate);
      ordered = ordered.filter(r => r.ordered_at && new Date(r.ordered_at) >= cutoffDate);
    }
    
    // Sort
    pending = this.sortRequests(pending, this.pendingSortColumn, this.pendingSortDirection);
    ordered = this.sortRequests(ordered, this.orderedSortColumn, this.orderedSortDirection);
    
    this.filteredSnackRequests = pending;
    this.filteredOrderedRequests = ordered;
    this.filteredKeepOnHand = keepHand;
  }

  sortRequests(requests: SnackRequest[], column: string, direction: 'asc' | 'desc'): SnackRequest[] {
    return requests.sort((a, b) => {
      let aVal: any = (a as any)[column];
      let bVal: any = (b as any)[column];

      if (column === 'item') {
        aVal = requestItemText(a).toLowerCase();
        bVal = requestItemText(b).toLowerCase();
      }
      
      if (column.includes('_at')) {
        aVal = aVal ? new Date(aVal).getTime() : 0;
        bVal = bVal ? new Date(bVal).getTime() : 0;
      }
      
      if (aVal < bVal) return direction === 'asc' ? -1 : 1;
      if (aVal > bVal) return direction === 'asc' ? 1 : -1;
      return 0;
    });
  }

  onSearchChange() {
    this.applyFilters();
  }

  onDateFilterChange() {
    this.calculateStats();
    this.applyFilters();
  }

  sortBy(column: string, table: 'pending' | 'ordered') {
    if (table === 'pending') {
      if (this.pendingSortColumn === column) {
        this.pendingSortDirection = this.pendingSortDirection === 'asc' ? 'desc' : 'asc';
      } else {
        this.pendingSortColumn = column;
        this.pendingSortDirection = 'asc';
      }
    } else {
      if (this.orderedSortColumn === column) {
        this.orderedSortDirection = this.orderedSortDirection === 'asc' ? 'desc' : 'asc';
      } else {
        this.orderedSortColumn = column;
        this.orderedSortDirection = 'asc';
      }
    }
    this.applyFilters();
  }

  // Bulk actions
  toggleSelectAll() {
    this.selectAllPending = !this.selectAllPending;
    if (this.selectAllPending) {
      this.filteredSnackRequests.forEach(r => {
        if (r.id) this.selectedPending.add(r.id);
      });
    } else {
      this.selectedPending.clear();
    }
  }

  toggleSelect(id: number | undefined) {
    if (!id) return;
    if (this.selectedPending.has(id)) {
      this.selectedPending.delete(id);
    } else {
      this.selectedPending.add(id);
    }
    this.selectAllPending = this.selectedPending.size === this.filteredSnackRequests.length;
  }

  async bulkMarkAsOrdered() {
    const count = this.selectedPending.size;
    if (count === 0) return;

    const ok = await this.toastService.confirm({
      title: `Mark ${count} ${count === 1 ? 'request' : 'requests'} ordered?`,
      confirmLabel: 'Mark ordered'
    });
    if (!ok) return;

    const requests = this.snackRequests.filter(r => r.id !== undefined && this.selectedPending.has(r.id));
    this.selectedPending.clear();
    this.selectAllPending = false;
    this.markOrdered(requests, `${requests.length} ${requests.length === 1 ? 'request' : 'requests'} marked ordered`);
  }

  async bulkDelete() {
    const ids = Array.from(this.selectedPending);
    if (ids.length === 0) return;

    const ok = await this.toastService.confirm({
      title: `Delete ${ids.length} ${ids.length === 1 ? 'request' : 'requests'}?`,
      message: "This can't be undone.",
      confirmLabel: 'Delete',
      danger: true
    });
    if (!ok) return;

    forkJoin(ids.map(id => this.snackRequestService.deleteRequest(id))).subscribe({
      next: () => {
        this.selectedPending.clear();
        this.selectAllPending = false;
        this.toastService.success(`${ids.length} ${ids.length === 1 ? 'request' : 'requests'} deleted`);
        this.loadData();
      },
      error: (err) => {
        console.error('Error deleting requests:', err);
        this.toastService.error("Couldn't delete all of them");
        this.loadData();
      }
    });
  }

  // Export
  exportToCsv(type: 'pending' | 'ordered' | 'keepOnHand') {
    let data: SnackRequest[] = [];
    let filename = '';
    
    if (type === 'pending') {
      data = this.filteredSnackRequests;
      filename = 'pending_requests.csv';
    } else if (type === 'ordered') {
      data = this.filteredOrderedRequests;
      filename = 'ordered_requests.csv';
    } else {
      data = this.filteredKeepOnHand;
      filename = 'keep_on_hand.csv';
    }
    
    if (data.length === 0) {
      this.toastService.info('Nothing to export');
      return;
    }
    
    const headers = ['Name', 'Snack', 'Drink', 'Misc', 'Link', 'Date Requested', 'Date Ordered'];
    const rows = data.map(r => [
      r.user_name || '',
      r.snack || '',
      r.drink || '',
      r.misc || '',
      r.link || '',
      r.created_at || '',
      r.ordered_at || ''
    ]);
    
    const csvContent = [headers, ...rows]
      .map(row => row.map(cell => `"${cell}"`).join(','))
      .join('\n');
    
    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    window.URL.revokeObjectURL(url);
  }

  markAsOrdered(request: SnackRequest) {
    this.markOrdered([request], `${requestItemText(request) || 'Request'} marked ordered`);
  }

  // A shopping list line: every request for that item at once
  orderShoppingItem(item: ShoppingItem) {
    const qty = item.requests.length > 1 ? ` ×${item.requests.length}` : '';
    this.markOrdered(item.requests, `${item.name}${qty} marked ordered`);
  }

  // Marks requests ordered, offers Undo, and cheers when that empties the Pending list
  private markOrdered(requests: SnackRequest[], message: string) {
    const ids = requests.map(r => r.id).filter((id): id is number => id !== undefined);
    if (ids.length === 0 || this.busy) return;

    this.busy = true;
    forkJoin(ids.map(id => this.snackRequestService.updateRequestStatus(id, true))).subscribe({
      next: () => {
        this.busy = false;
        const batch = requests.map(r => ({ ...r }));
        this.undoStack.push(batch);
        if (this.undoStack.length > 10) this.undoStack.shift();

        const caughtUp = this.snackRequests.every(r => r.id !== undefined && ids.includes(r.id));
        if (caughtUp) {
          launchConfetti();
        }
        this.toastService.success(message, { label: 'Undo', run: () => this.undoBatch(batch) });
        this.loadData();
      },
      error: (error) => {
        this.busy = false;
        console.error('Error updating request:', error);
        this.toastService.error("Couldn't mark that ordered");
        this.loadData();
      }
    });
  }

  markKeepOnHand(request: SnackRequest) {
    if (request.keep_on_hand === 1) return;

    this.snackRequestService.updateKeepOnHandStatus(request.id!, true).subscribe({
      next: () => {
        this.toastService.success(`${requestItemText(request) || 'Item'} added to Keep on Hand`);
        this.loadData();
      },
      error: (error) => {
        console.error('Error updating keep on hand status:', error);
        this.toastService.error("Couldn't add it to Keep on Hand");
      }
    });
  }

  markNotKeepOnHand(request: SnackRequest) {
    this.snackRequestService.updateKeepOnHandStatus(request.id!, false).subscribe({
      next: () => {
        this.toastService.success(`${requestItemText(request) || 'Item'} removed from Keep on Hand`);
        this.loadData();
      },
      error: (error) => {
        console.error('Error updating keep on hand status:', error);
        this.toastService.error("Couldn't remove it from Keep on Hand");
      }
    });
  }

  async deleteRequest(request: SnackRequest) {
    const item = requestItemText(request);
    const ok = await this.toastService.confirm({
      title: 'Delete this request?',
      message: `${item || 'Blank request'}${request.user_name ? ' from ' + request.user_name : ''}. This can't be undone.`,
      confirmLabel: 'Delete',
      danger: true
    });
    if (!ok) return;

    this.snackRequestService.deleteRequest(request.id!).subscribe({
      next: () => {
        this.toastService.success('Request deleted');
        this.loadData();
      },
      error: (error) => {
        console.error('Error deleting request:', error);
        this.toastService.error("Couldn't delete the request");
      }
    });
  }

  // The toolbar's Undo button: reverses the most recent "mark ordered"
  undo() {
    const last = this.undoStack[this.undoStack.length - 1];
    if (last) {
      this.undoBatch(last);
    }
  }

  private undoBatch(batch: SnackRequest[]) {
    this.undoStack = this.undoStack.filter(b => b !== batch);
    const ids = batch.map(r => r.id).filter((id): id is number => id !== undefined);

    forkJoin(ids.map(id => this.snackRequestService.updateRequestStatus(id, false))).subscribe({
      next: () => {
        this.toastService.info(ids.length === 1 ? 'Moved back to Pending' : `${ids.length} moved back to Pending`);
        this.loadData();
      },
      error: (err) => {
        console.error('Error undoing action:', err);
        this.toastService.error("Couldn't undo that");
        this.loadData();
      }
    });
  }

  getSortIcon(column: string, table: 'pending' | 'ordered'): string {
    const sortColumn = table === 'pending' ? this.pendingSortColumn : this.orderedSortColumn;
    const sortDirection = table === 'pending' ? this.pendingSortDirection : this.orderedSortDirection;
    
    if (sortColumn !== column) return '↕';
    return sortDirection === 'asc' ? '↑' : '↓';
  }

  isOlderThan(date: string | undefined, days: number): boolean {
    if (!date) return false;
    const requestDate = new Date(date);
    const now = new Date();
    const diffDays = (now.getTime() - requestDate.getTime()) / (1000 * 60 * 60 * 24);
    return diffDays > days;
  }

  // User Management Methods
  loadUsers() {
    this.loading = true;
    this.authService.getAllUsers().subscribe({
      next: (users) => {
        this.users = users;
        this.filteredUsers = users;
        this.loading = false;
      },
      error: (err) => {
        console.error('Error loading users:', err);
        this.error = 'Failed to load users';
        this.loading = false;
      }
    });
  }

  editUser(user: User) {
    this.editingUser = { ...user };
  }

  saveUser() {
    if (!this.editingUser) return;
    
    this.authService.updateUser(this.editingUser.id!, {
      name: this.editingUser.name!,
      role: this.editingUser.role!
    }).subscribe({
      next: () => {
        this.editingUser = null;
        this.loadUsers();
        this.toastService.success('User updated');
      },
      error: (err) => {
        console.error('Error updating user:', err);
        this.toastService.error("Couldn't update the user");
      }
    });
  }

  cancelEdit() {
    this.editingUser = null;
  }

  promptResetPassword(user: User) {
    this.resettingPasswordUser = user;
    this.newPassword = '';
  }

  resetPassword() {
    if (!this.resettingPasswordUser || !this.newPassword) return;
    
    // Same minimum as signing up
    if (this.newPassword.length < 6) {
      this.toastService.error('Password must be at least 6 characters');
      return;
    }

    this.authService.resetUserPassword(this.resettingPasswordUser.id!, this.newPassword).subscribe({
      next: () => {
        this.toastService.success(`Password reset for ${this.resettingPasswordUser!.name}`);
        this.resettingPasswordUser = null;
        this.newPassword = '';
      },
      error: (err) => {
        console.error('Error resetting password:', err);
        this.toastService.error(err.error?.error || "Couldn't reset the password");
      }
    });
  }

  cancelResetPassword() {
    this.resettingPasswordUser = null;
    this.newPassword = '';
  }

  async deleteUserConfirm(user: User) {
    const ok = await this.toastService.confirm({
      title: `Delete ${user.name || user.username}?`,
      message: "This also deletes all of their snack requests. It can't be undone.",
      confirmLabel: 'Delete user',
      danger: true
    });
    if (!ok) return;

    this.authService.deleteUser(user.id!).subscribe({
      next: () => {
        this.loadUsers();
        this.toastService.success(`${user.name || user.username} deleted`);
      },
      error: (err) => {
        console.error('Error deleting user:', err);
        this.toastService.error("Couldn't delete the user");
      }
    });
  }
}
