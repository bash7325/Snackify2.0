// snack-request.ts
export interface SnackRequest {
  id?: number;
  user_id: number;
  snack?: string;
  drink?: string;
  misc?: string;
  link?: string;
  ordered_flag?: number; 
  created_at?: string;
  ordered_at?: string;
  user_name?: string;
  keep_on_hand: number;
  vote_count?: number;   // "Me too" votes from other people
  voted_by_me?: number;  // 1 if the logged-in user voted for it
}

export interface VoteSummary {
  vote_count: number;
  voted_by_me: number;
}
