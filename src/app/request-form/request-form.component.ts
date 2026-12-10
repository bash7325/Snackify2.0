import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { SnackRequestService } from '../snack-request.service';
import { AuthService } from '../auth.service';
import { Router } from '@angular/router';
import { SnackRequest } from '../snack-request';
import { User } from '../user'; //I probably dont need this anymore
import { launchConfetti } from '../confetti';
import { timeAgo, toTime } from '../time-ago';
import { requestItemText } from '../snack-item';
import { ToastService } from '../toast.service';

@Component({
  selector: 'app-request-form',
  templateUrl: './request-form.component.html',
  styleUrls: ['./request-form.component.css']
})
export class RequestFormComponent implements OnInit {
  requestForm: FormGroup;
  userId: number | null = null;
  submitting = false;
  submitError: string | null = null;
  showSuccessMessage = false;
  userRequests: SnackRequest[] = [];
  userName: string | null | undefined = null; // Fix the type of userName
  reorderingId: number | null = null;

  // History split like the Snack List board: pending as cards, ordered as a list
  pendingRequests: SnackRequest[] = [];
  orderedRequests: SnackRequest[] = [];
  readonly orderedPreviewCount = 8;
  showAllOrdered = false;
  readonly timeAgo = timeAgo;

  constructor(
    private formBuilder: FormBuilder,
    private snackRequestService: SnackRequestService,
    private authService: AuthService,
    private router: Router,
    private toastService: ToastService
  ) {
    this.requestForm = this.formBuilder.group({
      type: ['snack'], 
      item: ['', Validators.required],
      link: ['']
    });
  }

  isRecentlyOrdered(orderedAt: string | null | undefined): boolean {
    if (!orderedAt) return false;
    const orderedDate = new Date(orderedAt);
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    return orderedDate >= sevenDaysAgo;
  }

  ngOnInit() {
    // Get the user ID from the auth service
    this.authService.getUser().subscribe(user => { 
      this.userId = user ? user.id : null;
      this.userName = user ? user.name : null; 
    });
    this.loadUserRequests()
  }

  private loadUserRequests() {
    if (this.userId) {
      this.snackRequestService.getUserRequests(this.userId).subscribe(
        requests => {
          this.userRequests = requests;
          this.pendingRequests = requests
            .filter(r => r.ordered_flag === 0)
            .sort((a, b) => toTime(b.created_at) - toTime(a.created_at));
          this.orderedRequests = requests
            .filter(r => r.ordered_flag === 1)
            .sort((a, b) => toTime(b.ordered_at || b.created_at) - toTime(a.ordered_at || a.created_at));
        },
        error => {
          console.error('Error fetching user requests:', error);
        }
      );
    }
  }

  async cancelRequest(request: SnackRequest) {
    const ok = await this.toastService.confirm({
      title: 'Cancel this request?',
      message: requestItemText(request) || undefined,
      confirmLabel: 'Cancel Request',
      danger: true
    });
    if (!ok) return;

    this.snackRequestService.deleteRequest(request.id!).subscribe({
      next: () => {
        this.loadUserRequests();
        this.toastService.success('Request canceled');
      },
      error: (error) => {
        console.error('Error canceling request:', error);
        this.toastService.error("Couldn't cancel the request");
      }
    });
  }

  get visibleOrdered(): SnackRequest[] {
    return this.showAllOrdered ? this.orderedRequests : this.orderedRequests.slice(0, this.orderedPreviewCount);
  }

  private sameItem(a: SnackRequest, b: SnackRequest): boolean {
    const norm = (v?: string) => (v || '').trim().toLowerCase();
    return norm(a.snack) === norm(b.snack)
      && norm(a.drink) === norm(b.drink)
      && norm(a.misc) === norm(b.misc);
  }

  // True when the user already has this same item waiting to be ordered
  isAlreadyPending(request: SnackRequest): boolean {
    return this.userRequests.some(r =>
      r.ordered_flag === 0 && r.id !== request.id && this.sameItem(r, request)
    );
  }

  reorder(request: SnackRequest) {
    if (!this.userId || this.reorderingId !== null || this.isAlreadyPending(request)) {
      return;
    }

    this.reorderingId = request.id ?? null;

    const requestData: SnackRequest = {
      user_id: this.userId,
      snack: request.snack || '',
      drink: request.drink || '',
      misc: request.misc || '',
      link: request.link || '',
      keep_on_hand: 0
    };

    this.snackRequestService.createRequest(requestData).subscribe({
      next: () => {
        this.reorderingId = null;
        launchConfetti();
        this.loadUserRequests();
      },
      error: (error) => {
        this.reorderingId = null;
        console.error('Error reordering request:', error);
        this.toastService.error("Couldn't reorder that");
      }
    });
  }

  onSubmit() {
    console.log("Submit button clicked"); // This confirms the button works

    this.authService.getUser().subscribe(user => {
      if (user) {
        this.userId = user.id;
        console.log("User ID:", this.userId);
        console.log("Form Data:", this.requestForm.value);

        this.submitting = true;
        this.submitError = null; 

        const { type, item, link } = this.requestForm.value;

        // Create requestData
        const requestData: SnackRequest = {
          user_id: this.userId!,
          snack: item,
          drink: item,
          misc: item,
          link: link,
          keep_on_hand: 0
        };

        // Set the correct type to empty string based on the selected type
        if (type !== 'snack') {
          requestData.snack = '';
        }

        if (type !== 'drink') {
          requestData.drink = '';
        }

        if (type !== 'misc') {
          requestData.misc = '';
        }

        this.snackRequestService.createRequest(requestData).subscribe({
            next: response => {
                // Handle successful submission
                // Keep the chosen type; a plain reset() blanked it, and the next
                // submit then saved an empty request
                this.requestForm.reset({ type, item: '', link: '' });
                this.submitting = false; // Reset submitting flag
                this.showSuccessMessage = true;
                launchConfetti();
                console.log('Request submitted successfully!', response);
                setTimeout(() => {
                this.showSuccessMessage = false;
                }, 3000);
                this.loadUserRequests();
            },
            error: (error) => {
                this.submitting = false;
                this.submitError = error.message || 'An error occurred while submitting the request.';
                console.error('Error submitting request:', error);
            }
        });
    } else {
        this.submitError = 'Please log in to submit a request.';
    }
  });
}
}