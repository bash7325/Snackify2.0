import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, Subject } from 'rxjs';
import { SnackRequest, VoteSummary } from './snack-request';
import { environment } from '../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class SnackRequestService {
private apiUrl = `${environment.apiUrl}/requests`;

  // Fires when the admin dashboard reloads after a change, so the navbar badge can update right away
  readonly pendingChanged = new Subject<void>();

  constructor(private http: HttpClient) { }

  createRequest(requestData: SnackRequest): Observable<any> {
    const httpOptions = {
      headers: new HttpHeaders({ 'Content-Type': 'application/json' })
    };
    return this.http.post(this.apiUrl, requestData, httpOptions);
  }

  getRequests(): Observable<SnackRequest[]> {
    return this.http.get<SnackRequest[]>(this.apiUrl);
  }

  getUserRequests(userId: number): Observable<SnackRequest[]> {
    return this.http.get<SnackRequest[]>(`${this.apiUrl}/user/${userId}`);
  }

  updateRequestStatus(requestId: number, ordered: boolean): Observable<any> {
    return this.http.put(`${this.apiUrl}/${requestId}/order`, { ordered }); // send ordered as a boolean 1 or 0
  }

  updateKeepOnHandStatus(requestId: number, keepOnHand: boolean): Observable<any> {
    return this.http.put(`${this.apiUrl}/${requestId}/keep`, { keep_on_hand: keepOnHand ? 1 : 0 }); 
  }  

  deleteRequest(requestId: number): Observable<any> {
    return this.http.delete(`${this.apiUrl}/${requestId}`);
  }

  vote(requestId: number): Observable<VoteSummary> {
    return this.http.post<VoteSummary>(`${this.apiUrl}/${requestId}/vote`, {});
  }

  unvote(requestId: number): Observable<VoteSummary> {
    return this.http.delete<VoteSummary>(`${this.apiUrl}/${requestId}/vote`);
  }

  getPendingRequestCount(): Observable<{ count: number }> {
    return this.http.get<{ count: number }>(`${this.apiUrl}/pending/count`);
  }
  
}
