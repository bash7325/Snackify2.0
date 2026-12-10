import { Component, OnInit } from '@angular/core';
import { SnackRequestService } from '../snack-request.service';
import { SnackRequest } from '../snack-request';
import { AuthService } from '../auth.service';
import { timeAgo, toTime } from '../time-ago';
import { ToastService } from '../toast.service';

@Component({
  selector: 'app-snack-list',
  templateUrl: './snack-list.component.html',
  styleUrls: ['./snack-list.component.css']
})
export class SnackListComponent implements OnInit {
  snackRequests: SnackRequest[] = [];
  waiting: SnackRequest[] = [];
  arrived: SnackRequest[] = [];
  loading = false;
  error: string | null = null;
  currentUserId: number | null = null;
  votingIds = new Set<number>();

  readonly arrivedPreviewCount = 8;
  showAllArrived = false;

  constructor(
    private snackRequestService: SnackRequestService,
    private authService: AuthService,
    private toastService: ToastService
  ) {}

  ngOnInit() {
    this.authService.getUser().subscribe(user => this.currentUserId = user ? user.id : null);

    this.loading = true;
    this.snackRequestService.getRequests().subscribe({
      next: (requests: SnackRequest[]) => {
        this.snackRequests = requests || [];
        this.buildBoard();
        this.loading = false;
      },
      error: (error) => {
        console.error('SnackListComponent: Error loading requests:', error);
        this.loading = false;
        this.error = error.message || 'Error fetching snack requests';
      }
    });
  }

  // Waiting: most "Me too" votes first, then whoever has waited longest.
  // Sorted once on load so cards don't jump around while people vote.
  private buildBoard() {
    this.waiting = this.snackRequests
      .filter(r => r.ordered_flag === 0)
      .sort((a, b) => (b.vote_count || 0) - (a.vote_count || 0) || this.time(a.created_at) - this.time(b.created_at));

    this.arrived = this.snackRequests
      .filter(r => r.ordered_flag === 1)
      .sort((a, b) => this.time(b.ordered_at || b.created_at) - this.time(a.ordered_at || a.created_at));
  }

  get visibleArrived(): SnackRequest[] {
    return this.showAllArrived ? this.arrived : this.arrived.slice(0, this.arrivedPreviewCount);
  }

  // The top waiting request gets a "Most wanted" tag once anyone has voted for it
  isMostWanted(request: SnackRequest): boolean {
    return request === this.waiting[0] && (request.vote_count || 0) > 0;
  }

  isMine(request: SnackRequest): boolean {
    return request.user_id === this.currentUserId;
  }

  readonly timeAgo = timeAgo;
  private readonly time = toTime;

  // Only other people's pending requests can get a "Me too"
  canVote(request: SnackRequest): boolean {
    return request.ordered_flag === 0 && request.user_id !== this.currentUserId;
  }

  toggleVote(request: SnackRequest) {
    if (!request.id || this.votingIds.has(request.id)) {
      return;
    }
    const id = request.id;
    const wasVoted = !!request.voted_by_me;

    // Update right away so the button feels instant, then sync with the server
    request.voted_by_me = wasVoted ? 0 : 1;
    request.vote_count = (request.vote_count || 0) + (wasVoted ? -1 : 1);
    this.votingIds.add(id);

    const call = wasVoted ? this.snackRequestService.unvote(id) : this.snackRequestService.vote(id);
    call.subscribe({
      next: summary => {
        request.vote_count = summary.vote_count;
        request.voted_by_me = summary.voted_by_me;
        this.votingIds.delete(id);
      },
      error: error => {
        request.voted_by_me = wasVoted ? 1 : 0;
        request.vote_count = (request.vote_count || 0) + (wasVoted ? 1 : -1);
        this.votingIds.delete(id);
        this.toastService.error(error.error?.error || 'Could not save your vote');
      }
    });
  }
}
