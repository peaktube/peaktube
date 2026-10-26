export type VideoStatus = "pending" | "approved" | "rejected" | "revote";

export type Video = {
  id: string;
  channel_id: string;
  title: string;
  description: string;
  duration_seconds: number;
  thumbnail_url: string | null;
  published_at: string | null;
  status: VideoStatus | null;
  topic_slug: string | null;
  format_slug: string | null;
  submitted_by: string | null;
  reason: string | null;
  approved_at: string | null;
  score_all: number;
  score_day: number;
  score_week: number;
  score_month: number;
};

export type Review = {
  id: number;
  video_id: string;
  kind: "submission" | "revote";
  submitted_by: string | null;
  reason: string | null;
  topic_slug: string | null;
  format_slug: string | null;
  status: "pending" | "approved" | "rejected";
  expired: boolean;
  vote_count: number;
  confidence: number;
  created_at: string;
  decided_at: string | null;
};

export type Taxon = { slug: string; name: string };

export type UserStats = {
  curator_score: number;
  approved: number;
  rejected: number;
  approval_rate: number | null;
  votes_cast: number;
  votes_decided: number;
  voter_accuracy: number | null;
  vote_weight: number;
  daily_cap: number;
  submissions_today: number;
  is_trusted: boolean;
};

export type FeedSort = "new" | "top" | "day" | "week" | "month";
export type LengthFilter = "short" | "medium" | "long";
