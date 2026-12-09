import { Component, OnInit } from '@angular/core';
import { SnackRequestService } from '../snack-request.service';
import { SnackRequest } from '../snack-request';
import { AuthService } from '../auth.service';

@Component({
  selector: 'app-snack-list',
  templateUrl: './snack-list.component.html',
  styleUrls: ['./snack-list.component.css']
})
export class SnackListComponent implements OnInit {
  snackRequests: SnackRequest[] = [];
  loading = false;
  error: string | null = null;
  currentUserId: number | null = null;
  votingIds = new Set<number>();

  constructor(
    private snackRequestService: SnackRequestService,
    private authService: AuthService
  ) {}

  ngOnInit() {
    this.authService.getUser().subscribe(user => this.currentUserId = user ? user.id : null);

    this.loading = true;
    this.snackRequestService.getRequests().subscribe({
      next: (requests: SnackRequest[]) => {
        this.snackRequests = requests || [];
        this.loading = false;
      },
      error: (error) => {
        console.error('SnackListComponent: Error loading requests:', error);
        this.loading = false;
        this.error = error.message || 'Error fetching snack requests';
      }
    });
  }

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
        alert(error.error?.error || 'Could not save your vote');
      }
    });
  }
}
