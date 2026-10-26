-- Peak Tube: core tables.
-- Writes to votes, reviews and videos only happen through the security definer
-- functions in the next migration; clients get read access via RLS.

-- ---------------------------------------------------------------------------
-- Tunable rules. Every number from the "Rules and numbers" table lives here so
-- it can be changed without a migration.
-- ---------------------------------------------------------------------------
create table public.app_config (
  key text primary key,
  value numeric not null,
  note text
);

insert into public.app_config (key, value, note) values
  ('wilson_z',                 1.96, 'z for the Wilson lower bound (1.96 = 95%)'),
  ('watch_fraction',           0.5,  'share of a video that must be watched before a vote counts'),
  ('long_video_seconds',       600,  'videos longer than this only need long_video_watch_seconds'),
  ('long_video_watch_seconds', 300,  'watch requirement for long videos'),
  ('decision_min_votes',       25,   'votes needed before a review can be decided'),
  ('approve_confidence',       0.70, 'approve at or above this confidence'),
  ('reject_confidence',        0.50, 'reject below this confidence'),
  ('review_expiry_days',       7,    'undecided reviews are rejected after this many days'),
  ('revote_floor',             0.55, 'approved videos below this 30-day confidence go to re-vote'),
  ('revote_window_days',       30,   'window used for the re-vote check'),
  ('revote_min_votes',         25,   'votes needed in the window before a re-vote can trigger'),
  ('min_duration_seconds',     180,  'videos must be longer than this (rules out Shorts)'),
  ('resubmit_cooldown_days',   90,   'rejected videos cannot be resubmitted for this long'),
  ('cap_default',              3,    'daily submissions for new users'),
  ('cap_min_decided',          5,    'decided submissions before the cap adjusts'),
  ('cap_low_rate',             0.30, 'approval rate below which the low cap applies'),
  ('cap_low',                  1,    'daily submissions for low approval rate'),
  ('cap_high_rate',            0.70, 'approval rate above which the high cap + Trusted Curator apply'),
  ('cap_high',                 5,    'daily submissions for high approval rate'),
  ('max_vote_weight',          1.5,  'vote weight for the most accurate voters'),
  ('accuracy_min_votes',       20,   'decided votes needed before accuracy affects weight'),
  ('accuracy_floor',           0.60, 'accuracy at which weight starts rising above 1.0'),
  ('accuracy_ceiling',         0.90, 'accuracy at which weight reaches max_vote_weight'),
  ('min_votes_to_count',       0,    'open question from the spec: votes cast before a user''s votes carry weight (0 = off)'),
  ('trending_boost',           0.25, 'extra weight for videos approved recently'),
  ('trending_boost_days',      14,   'how recent counts as recently approved'),
  ('trending_top_n',           10,   'daily top-N counts as "trended" for points and badges'),
  ('points_approved',          10,   'curator points per approved submission'),
  ('points_trended',           5,    'bonus points when a submission trends (once per week)'),
  ('scout_threshold',          5,    'approved submissions in one topic for that topic''s scout badge');

create or replace function public.cfg(k text)
returns numeric language sql stable set search_path = public as $$
  select value from public.app_config where key = k
$$;

-- ---------------------------------------------------------------------------
-- Taxonomy
-- ---------------------------------------------------------------------------
create table public.topics (
  slug text primary key,
  name text not null,
  sort int not null default 0
);

create table public.formats (
  slug text primary key,
  name text not null,
  sort int not null default 0
);

insert into public.topics (slug, name, sort) values
  ('science', 'Science', 1),
  ('history', 'History', 2),
  ('tech', 'Tech', 3),
  ('gaming', 'Gaming', 4),
  ('film', 'Film', 5),
  ('music', 'Music', 6),
  ('math', 'Math', 7),
  ('engineering', 'Engineering', 8),
  ('space', 'Space', 9),
  ('nature', 'Nature', 10),
  ('economics', 'Economics', 11),
  ('politics', 'Politics', 12),
  ('philosophy', 'Philosophy', 13),
  ('art-design', 'Art & Design', 14),
  ('food', 'Food', 15),
  ('travel', 'Travel', 16),
  ('sports', 'Sports', 17),
  ('health', 'Health', 18);

insert into public.formats (slug, name, sort) values
  ('video-essay', 'Video essay', 1),
  ('documentary', 'Documentary', 2),
  ('explainer', 'Explainer', 3),
  ('interview', 'Interview', 4),
  ('build-diy', 'Build/DIY', 5);

-- ---------------------------------------------------------------------------
-- Users
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  username text unique check (username ~ '^[a-z0-9_]{3,20}$'),
  onboarded boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.user_topics (
  user_id uuid not null references public.profiles on delete cascade,
  topic_slug text not null references public.topics on delete cascade,
  primary key (user_id, topic_slug)
);

create table public.user_formats (
  user_id uuid not null references public.profiles on delete cascade,
  format_slug text not null references public.formats on delete cascade,
  primary key (user_id, format_slug)
);

-- ---------------------------------------------------------------------------
-- YouTube data (cached because the Data API quota is limited)
-- ---------------------------------------------------------------------------
create table public.channels (
  id text primary key,
  title text not null,
  fetched_at timestamptz not null default now()
);

create type public.video_status as enum ('pending', 'approved', 'rejected', 'revote');

create table public.videos (
  id text primary key,
  channel_id text not null references public.channels,
  title text not null,
  description text not null default '',
  duration_seconds int not null,
  thumbnail_url text,
  published_at timestamptz,
  fetched_at timestamptz not null default now(),
  -- null until someone submits it
  status public.video_status,
  topic_slug text references public.topics,
  format_slug text references public.formats,
  -- credit for the submission that got it in
  submitted_by uuid references public.profiles on delete set null,
  reason text,
  approved_at timestamptz,
  rejected_at timestamptz,
  -- denormalized scores, refreshed on every vote and by run_maintenance()
  score_all numeric not null default 0,
  score_day numeric not null default 0,
  score_week numeric not null default 0,
  score_month numeric not null default 0
);

create index videos_approved_idx on public.videos (status, topic_slug, format_slug);
create index videos_channel_idx on public.videos (channel_id);
create index videos_submitted_by_idx on public.videos (submitted_by);

-- ---------------------------------------------------------------------------
-- Reviews: a submission waiting for a decision, or an approved video sent back
-- for a re-vote.
-- ---------------------------------------------------------------------------
create type public.review_kind as enum ('submission', 'revote');
create type public.review_status as enum ('pending', 'approved', 'rejected');

create table public.reviews (
  id bigint generated always as identity primary key,
  video_id text not null references public.videos on delete cascade,
  kind public.review_kind not null,
  submitted_by uuid references public.profiles on delete set null,
  reason text check (reason is null or char_length(reason) between 5 and 140),
  topic_slug text references public.topics,
  format_slug text references public.formats,
  status public.review_status not null default 'pending',
  expired boolean not null default false,
  up_weight numeric not null default 0,
  down_weight numeric not null default 0,
  vote_count int not null default 0,
  confidence numeric not null default 0,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  check (kind = 'revote' or reason is not null)
);

create unique index reviews_one_pending_per_video on public.reviews (video_id) where status = 'pending';
create index reviews_pending_topic_idx on public.reviews (status, topic_slug);
create index reviews_submitted_by_idx on public.reviews (submitted_by, created_at);

create table public.review_votes (
  review_id bigint not null references public.reviews on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  value smallint not null check (value in (-1, 1)),
  weight numeric not null,
  -- the voter's confirmation or fix of the suggested topic and format
  topic_slug text references public.topics,
  format_slug text references public.formats,
  -- set when the review is decided: did this vote match the result?
  matched boolean,
  created_at timestamptz not null default now(),
  primary key (review_id, user_id)
);

create index review_votes_user_idx on public.review_votes (user_id);

-- Ongoing votes on approved videos. Review votes are copied in on approval so
-- voters don't have to vote twice.
create table public.video_votes (
  video_id text not null references public.videos on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  value smallint not null check (value in (-1, 1)),
  weight numeric not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (video_id, user_id)
);

create index video_votes_window_idx on public.video_votes (video_id, updated_at);
create index video_votes_updated_idx on public.video_votes (updated_at);
create index video_votes_user_idx on public.video_votes (user_id);

-- Watch time reported by the IFrame player, checked against wall-clock time.
create table public.watch_progress (
  user_id uuid not null references public.profiles on delete cascade,
  video_id text not null references public.videos on delete cascade,
  watched_seconds numeric not null default 0,
  eligible boolean not null default false,
  last_heartbeat_at timestamptz not null default now(),
  primary key (user_id, video_id)
);

-- ---------------------------------------------------------------------------
-- Personal organization
-- ---------------------------------------------------------------------------
create table public.watch_later (
  user_id uuid not null references public.profiles on delete cascade,
  video_id text not null references public.videos on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, video_id)
);

create table public.muted_topics (
  user_id uuid not null references public.profiles on delete cascade,
  topic_slug text not null references public.topics on delete cascade,
  primary key (user_id, topic_slug)
);

create table public.muted_channels (
  user_id uuid not null references public.profiles on delete cascade,
  channel_id text not null references public.channels on delete cascade,
  primary key (user_id, channel_id)
);

-- ---------------------------------------------------------------------------
-- Gamification
-- ---------------------------------------------------------------------------
create table public.curator_points (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles on delete cascade,
  points int not null,
  reason text not null check (reason in ('approved', 'trended')),
  video_id text references public.videos on delete set null,
  -- dedupe key, e.g. ISO week for trending bonuses
  period text not null default '',
  created_at timestamptz not null default now(),
  unique (user_id, reason, video_id, period)
);

create index curator_points_window_idx on public.curator_points (created_at, user_id);

create table public.user_badges (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles on delete cascade,
  badge text not null check (badge in ('trended_week', 'monthly_1', 'scout')),
  -- ISO week, YYYY-MM, or topic slug depending on the badge
  scope text not null default '',
  awarded_at timestamptz not null default now(),
  unique (user_id, badge, scope)
);

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------
alter table public.app_config enable row level security;
alter table public.topics enable row level security;
alter table public.formats enable row level security;
alter table public.profiles enable row level security;
alter table public.user_topics enable row level security;
alter table public.user_formats enable row level security;
alter table public.channels enable row level security;
alter table public.videos enable row level security;
alter table public.reviews enable row level security;
alter table public.review_votes enable row level security;
alter table public.video_votes enable row level security;
alter table public.watch_progress enable row level security;
alter table public.watch_later enable row level security;
alter table public.muted_topics enable row level security;
alter table public.muted_channels enable row level security;
alter table public.curator_points enable row level security;
alter table public.user_badges enable row level security;

-- Public reads
create policy "read config" on public.app_config for select using (true);
create policy "read topics" on public.topics for select using (true);
create policy "read formats" on public.formats for select using (true);
create policy "read profiles" on public.profiles for select using (true);
create policy "read channels" on public.channels for select using (true);
create policy "read videos" on public.videos for select using (true);
create policy "read reviews" on public.reviews for select using (true);
create policy "read points" on public.curator_points for select using (true);
create policy "read badges" on public.user_badges for select using (true);

-- Own profile: username and onboarding flag only
create policy "update own profile" on public.profiles for update
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Votes are private: you can see your own, nobody writes directly
create policy "read own review votes" on public.review_votes for select
  using (user_id = (select auth.uid()));
create policy "read own video votes" on public.video_votes for select
  using (user_id = (select auth.uid()));
create policy "read own watch progress" on public.watch_progress for select
  using (user_id = (select auth.uid()));

-- Personal lists: full control over your own rows
create policy "own topics" on public.user_topics for all
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own formats" on public.user_formats for all
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own watch later" on public.watch_later for all
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own muted topics" on public.muted_topics for all
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own muted channels" on public.muted_channels for all
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Profile row for every new auth user
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
