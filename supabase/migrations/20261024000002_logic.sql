-- Peak Tube: voting, decisions, scoring and feeds.

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

-- Wilson score lower bound. `up` and `total` may be weighted.
create or replace function public.wilson_lower(up numeric, total numeric)
returns numeric language plpgsql stable set search_path = public as $$
declare
  z numeric := cfg('wilson_z');
  p numeric;
begin
  if total is null or total <= 0 then return 0; end if;
  p := up / total;
  return (p + z * z / (2 * total) - z * sqrt((p * (1 - p) + z * z / (4 * total)) / total))
         / (1 + z * z / total);
end $$;

create or replace function public.required_watch_seconds(duration int)
returns numeric language sql stable set search_path = public as $$
  select case
    when duration > cfg('long_video_seconds') then least(cfg('long_video_watch_seconds'), duration)
    else ceil(duration * cfg('watch_fraction'))
  end
$$;

create or replace function public.iso_week(t timestamptz default now())
returns text language sql immutable as $$ select to_char(t at time zone 'utc', 'IYYY-"W"IW') $$;

-- Everything the profile page and the submit/vote rules need about a user.
create or replace function public.user_stats(uid uuid)
returns table (
  curator_score bigint,
  approved int,
  rejected int,
  approval_rate numeric,
  votes_cast int,
  votes_decided int,
  voter_accuracy numeric,
  vote_weight numeric,
  daily_cap int,
  submissions_today int,
  is_trusted boolean
)
language plpgsql stable security definer set search_path = public as $$
declare
  a int; r int; cast_n int; vd int; vm int;
  acc numeric; w numeric := 1.0; cap int := cfg('cap_default'); rate numeric;
begin
  select count(*) filter (where status = 'approved'),
         count(*) filter (where status = 'rejected')
    into a, r
    from reviews where submitted_by = uid and kind = 'submission';

  select count(*), count(*) filter (where matched is not null), count(*) filter (where matched)
    into cast_n, vd, vm
    from review_votes where user_id = uid;
  cast_n := cast_n + (select count(*) from video_votes where user_id = uid);

  if vd > 0 then acc := vm::numeric / vd; end if;
  if vd >= cfg('accuracy_min_votes') then
    w := 1 + (cfg('max_vote_weight') - 1)
           * least(1, greatest(0, (acc - cfg('accuracy_floor')) / (cfg('accuracy_ceiling') - cfg('accuracy_floor'))));
  end if;
  if cast_n < cfg('min_votes_to_count') then w := 0; end if;

  if a + r > 0 then rate := a::numeric / (a + r); end if;
  if a + r >= cfg('cap_min_decided') then
    if rate < cfg('cap_low_rate') then cap := cfg('cap_low');
    elsif rate > cfg('cap_high_rate') then cap := cfg('cap_high');
    end if;
  end if;

  return query select
    coalesce((select sum(points) from curator_points where user_id = uid), 0)::bigint,
    a, r, round(rate, 3), cast_n, vd, round(acc, 3), round(w, 3), cap,
    (select count(*)::int from reviews
       where submitted_by = uid and kind = 'submission' and created_at > now() - interval '24 hours'),
    (a + r >= cfg('cap_min_decided') and rate > cfg('cap_high_rate'));
end $$;

-- ---------------------------------------------------------------------------
-- Watch tracking
-- The client sends seconds of playback since its last heartbeat. Credit is
-- capped by wall-clock time since the previous heartbeat (2x for sped-up
-- playback) so watch time can't be faked by sending big numbers.
-- ---------------------------------------------------------------------------
create or replace function public.record_watch(p_video_id text, p_seconds numeric)
returns table (watched_seconds numeric, required_seconds numeric, eligible boolean)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  uid uuid := auth.uid();
  dur int;
  req numeric;
  prev watch_progress%rowtype;
  credit numeric;
  total numeric;
begin
  if uid is null then raise exception 'Sign in to track watch time'; end if;
  select duration_seconds into dur from videos where id = p_video_id;
  if dur is null then raise exception 'Unknown video'; end if;
  req := required_watch_seconds(dur);

  select * into prev from watch_progress w where w.user_id = uid and w.video_id = p_video_id for update;
  if not found then
    -- first heartbeat starts the clock
    insert into watch_progress (user_id, video_id) values (uid, p_video_id);
    return query select 0::numeric, req, false;
    return;
  end if;

  credit := least(greatest(coalesce(p_seconds, 0), 0), 60,
                  extract(epoch from now() - prev.last_heartbeat_at) * 2 + 2);
  total := least(prev.watched_seconds + credit, dur);

  update watch_progress w
     set watched_seconds = total, eligible = w.eligible or total >= req, last_heartbeat_at = now()
   where w.user_id = uid and w.video_id = p_video_id;

  return query select total, req, (prev.eligible or total >= req);
end $$;

-- ---------------------------------------------------------------------------
-- Scores
-- ---------------------------------------------------------------------------
create or replace function public.refresh_video_scores(p_video_id text)
returns void language plpgsql security definer set search_path = public as $$
declare
  boost numeric;
begin
  select case when approved_at > now() - make_interval(days => cfg('trending_boost_days')::int)
              then 1 + cfg('trending_boost') else 1 end
    into boost from videos where id = p_video_id;

  update videos v set
    score_all = round(s.all_score, 4),
    score_day = s.day_net * boost,
    score_week = s.week_net * boost,
    score_month = s.month_net * boost
  from (
    select
      wilson_lower(coalesce(sum(weight) filter (where value = 1), 0), coalesce(sum(weight), 0)) as all_score,
      coalesce(sum(value * weight) filter (where updated_at > now() - interval '24 hours'), 0) as day_net,
      coalesce(sum(value * weight) filter (where updated_at > now() - interval '7 days'), 0) as week_net,
      coalesce(sum(value * weight) filter (where updated_at > now() - interval '30 days'), 0) as month_net
    from video_votes where video_id = p_video_id
  ) s
  where v.id = p_video_id;
end $$;

-- ---------------------------------------------------------------------------
-- Decisions
-- ---------------------------------------------------------------------------
create or replace function public.approve_review(p_review_id bigint)
returns void language plpgsql security definer set search_path = public as $$
declare
  rv reviews%rowtype;
  final_topic text;
  final_format text;
begin
  select * into rv from reviews where id = p_review_id for update;
  if rv.status <> 'pending' then return; end if;

  -- Voters confirm or fix the suggestion; the submitter's pick counts as one vote.
  select t into final_topic from (
    select topic_slug t, sum(weight) w from review_votes where review_id = rv.id and topic_slug is not null group by 1
    union all select rv.topic_slug, 1 where rv.topic_slug is not null
  ) x group by t order by sum(w) desc, t limit 1;
  select f into final_format from (
    select format_slug f, sum(weight) w from review_votes where review_id = rv.id and format_slug is not null group by 1
    union all select rv.format_slug, 1 where rv.format_slug is not null
  ) x group by f order by sum(w) desc, f limit 1;

  update reviews set status = 'approved', decided_at = now() where id = rv.id;
  update review_votes set matched = (value = 1) where review_id = rv.id;

  update videos set
    status = 'approved',
    topic_slug = coalesce(final_topic, topic_slug),
    format_slug = coalesce(final_format, format_slug),
    approved_at = coalesce(approved_at, now()),
    submitted_by = case when rv.kind = 'submission' then rv.submitted_by else submitted_by end,
    reason = case when rv.kind = 'submission' then rv.reason else reason end,
    rejected_at = null
  where id = rv.video_id;

  -- Carry the review votes over as ongoing votes (refreshes the re-vote window too).
  insert into video_votes (video_id, user_id, value, weight)
    select rv.video_id, user_id, value, weight from review_votes where review_id = rv.id
  on conflict (video_id, user_id) do update
    set value = excluded.value, weight = excluded.weight, updated_at = now();

  if rv.kind = 'submission' and rv.submitted_by is not null then
    insert into curator_points (user_id, points, reason, video_id)
      values (rv.submitted_by, cfg('points_approved')::int, 'approved', rv.video_id)
    on conflict do nothing;

    if final_topic is not null and (
      select count(*) from videos where submitted_by = rv.submitted_by and status = 'approved' and topic_slug = final_topic
    ) >= cfg('scout_threshold') then
      insert into user_badges (user_id, badge, scope) values (rv.submitted_by, 'scout', final_topic)
      on conflict do nothing;
    end if;
  end if;

  perform refresh_video_scores(rv.video_id);
end $$;

create or replace function public.reject_review(p_review_id bigint, p_expired boolean default false)
returns void language plpgsql security definer set search_path = public as $$
declare
  rv reviews%rowtype;
begin
  select * into rv from reviews where id = p_review_id for update;
  if rv.status <> 'pending' then return; end if;

  update reviews set status = 'rejected', expired = p_expired, decided_at = now() where id = rv.id;
  -- Expired reviews never reached a verdict, so they don't count toward accuracy.
  if not p_expired then
    update review_votes set matched = (value = -1) where review_id = rv.id;
  end if;
  update videos set status = 'rejected', rejected_at = now() where id = rv.video_id;
end $$;

create or replace function public.evaluate_review(p_review_id bigint)
returns void language plpgsql security definer set search_path = public as $$
declare
  up numeric; down numeric; n int; conf numeric;
begin
  select coalesce(sum(weight) filter (where value = 1), 0),
         coalesce(sum(weight) filter (where value = -1), 0),
         count(*) filter (where weight > 0)
    into up, down, n
    from review_votes where review_id = p_review_id;
  conf := wilson_lower(up, up + down);

  update reviews set up_weight = up, down_weight = down, vote_count = n, confidence = round(conf, 4)
   where id = p_review_id;

  if n >= cfg('decision_min_votes') then
    if conf >= cfg('approve_confidence') then perform approve_review(p_review_id);
    elsif conf < cfg('reject_confidence') then perform reject_review(p_review_id);
    end if;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Submitting
-- ---------------------------------------------------------------------------

-- Returns null if the user may submit this (already cached) video, otherwise
-- a message explaining why not.
create or replace function public.submission_problem(p_video_id text)
returns text language plpgsql stable security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  v videos%rowtype;
  st record;
begin
  if uid is null then return 'Sign in to submit.'; end if;
  if not exists (select 1 from profiles where id = uid and onboarded) then return 'Finish onboarding first.'; end if;

  select * into st from user_stats(uid);
  if st.submissions_today >= st.daily_cap then
    return format('You''ve used all %s submissions for today. Your cap grows as more of your picks get approved.', st.daily_cap);
  end if;

  select * into v from videos where id = p_video_id;
  if not found then return 'We couldn''t find that video.'; end if;
  if v.duration_seconds <= cfg('min_duration_seconds') then
    return 'Videos need to be longer than 3 minutes (no Shorts).';
  end if;
  if v.status = 'approved' then return 'That video is already on Peak Tube.'; end if;
  if v.status in ('pending', 'revote') then return 'That video is already being voted on.'; end if;
  if v.status = 'rejected'
     and v.rejected_at > now() - make_interval(days => cfg('resubmit_cooldown_days')::int) then
    return format('That video was rejected recently. It can be resubmitted after %s.',
                  to_char(v.rejected_at + make_interval(days => cfg('resubmit_cooldown_days')::int), 'Mon FMDD, YYYY'));
  end if;
  return null;
end $$;

create or replace function public.submit_video(p_video_id text, p_reason text, p_topic text, p_format text)
returns bigint language plpgsql security definer set search_path = public as $$
declare
  problem text;
  rid bigint;
begin
  -- serialize submissions per user so the daily cap can't be raced
  perform pg_advisory_xact_lock(hashtext('submit:' || auth.uid()::text));
  problem := submission_problem(p_video_id);
  if problem is not null then raise exception '%', problem; end if;
  if p_reason is null or char_length(trim(p_reason)) < 5 then
    raise exception 'Add a one-line reason (at least 5 characters).';
  end if;
  if p_topic is null or p_format is null then raise exception 'Pick a topic and a format.'; end if;

  insert into reviews (video_id, kind, submitted_by, reason, topic_slug, format_slug)
    values (p_video_id, 'submission', auth.uid(), trim(p_reason), p_topic, p_format)
    returning id into rid;
  update videos set status = 'pending' where id = p_video_id;
  return rid;
end $$;

-- ---------------------------------------------------------------------------
-- Voting
-- ---------------------------------------------------------------------------
create or replace function public.cast_review_vote(p_review_id bigint, p_value int, p_topic text, p_format text)
returns reviews language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  rv reviews%rowtype;
  w numeric;
begin
  if uid is null then raise exception 'Sign in to vote.'; end if;
  if p_value not in (-1, 1) then raise exception 'Invalid vote.'; end if;

  select * into rv from reviews where id = p_review_id for update;
  if not found or rv.status <> 'pending' then raise exception 'Voting on this video has closed.'; end if;
  if rv.submitted_by = uid then raise exception 'You can''t vote on your own submission.'; end if;
  if not exists (select 1 from user_topics where user_id = uid and topic_slug = rv.topic_slug) then
    raise exception 'This video isn''t in one of your topics.';
  end if;
  if not exists (select 1 from watch_progress where user_id = uid and video_id = rv.video_id and eligible) then
    raise exception 'Keep watching — your vote counts once you''ve seen enough of the video.';
  end if;

  select vote_weight into w from user_stats(uid);
  insert into review_votes (review_id, user_id, value, weight, topic_slug, format_slug)
    values (rv.id, uid, p_value, w, p_topic, p_format)
  on conflict (review_id, user_id) do update
    set value = excluded.value, topic_slug = excluded.topic_slug, format_slug = excluded.format_slug;

  perform evaluate_review(rv.id);
  select * into rv from reviews where id = p_review_id;
  return rv;
end $$;

-- p_value 0 clears your vote.
create or replace function public.cast_video_vote(p_video_id text, p_value int)
returns void language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  w numeric;
begin
  if uid is null then raise exception 'Sign in to vote.'; end if;
  if p_value not in (-1, 0, 1) then raise exception 'Invalid vote.'; end if;
  if not exists (select 1 from videos where id = p_video_id and status = 'approved') then
    raise exception 'This video isn''t open for votes.';
  end if;

  if p_value = 0 then
    delete from video_votes where video_id = p_video_id and user_id = uid;
  else
    if not exists (select 1 from watch_progress where user_id = uid and video_id = p_video_id and eligible) then
      raise exception 'Keep watching — your vote counts once you''ve seen enough of the video.';
    end if;
    select vote_weight into w from user_stats(uid);
    insert into video_votes (video_id, user_id, value, weight) values (p_video_id, uid, p_value, w)
    on conflict (video_id, user_id) do update
      set value = excluded.value, weight = excluded.weight, updated_at = now();
  end if;

  perform refresh_video_scores(p_video_id);
end $$;

-- Your current vote on a video (ongoing) or, while it's under review, on its review.
create or replace function public.my_vote(p_video_id text)
returns int language sql stable security definer set search_path = public as $$
  select coalesce(
    (select rv.value from review_votes rv join reviews r on r.id = rv.review_id
      where r.video_id = p_video_id and r.status = 'pending' and rv.user_id = auth.uid()),
    (select value from video_votes where video_id = p_video_id and user_id = auth.uid()),
    0)::int
$$;

-- One random pending review the current user is eligible to vote on.
-- Random order on purpose: popular submissions shouldn't snowball.
create or replace function public.next_review(p_skip bigint[] default '{}')
returns setof reviews language sql volatile security definer set search_path = public as $$
  select r.* from reviews r
  where r.status = 'pending'
    and r.submitted_by is distinct from auth.uid()
    and r.topic_slug in (select topic_slug from user_topics where user_id = auth.uid())
    and not exists (select 1 from review_votes v where v.review_id = r.id and v.user_id = auth.uid())
    and r.id <> all (p_skip)
  order by random()
  limit 1
$$;

-- ---------------------------------------------------------------------------
-- Feeds
-- p_sort: 'new' | 'top' | 'day' | 'week' | 'month'
-- p_length: null | 'short' (<15m) | 'medium' (15–45m) | 'long' (>45m)
-- p_personal: apply your topics, formats, mutes and hide watched videos
-- ---------------------------------------------------------------------------
create or replace function public.feed(
  p_sort text default 'week',
  p_personal boolean default false,
  p_topic text default null,
  p_channel text default null,
  p_length text default null,
  p_limit int default 24,
  p_offset int default 0
)
returns setof videos language sql stable security invoker set search_path = public as $$
  select v.* from videos v
  where v.status = 'approved'
    and (p_topic is null or v.topic_slug = p_topic)
    and (p_channel is null or v.channel_id = p_channel)
    and (p_length is null
         or (p_length = 'short' and v.duration_seconds < 900)
         or (p_length = 'medium' and v.duration_seconds between 900 and 2700)
         or (p_length = 'long' and v.duration_seconds > 2700))
    and (not p_personal or auth.uid() is null or (
          v.topic_slug in (select topic_slug from user_topics where user_id = auth.uid())
      and v.format_slug in (select format_slug from user_formats where user_id = auth.uid())
      and v.topic_slug not in (select topic_slug from muted_topics where user_id = auth.uid())
      and v.channel_id not in (select channel_id from muted_channels where user_id = auth.uid())
      and v.id not in (select video_id from watch_progress where user_id = auth.uid() and eligible)
    ))
    -- trending lists only include videos with votes in the window
    and (p_sort not in ('day', 'week', 'month')
         or (p_sort = 'day' and v.score_day > 0)
         or (p_sort = 'week' and v.score_week > 0)
         or (p_sort = 'month' and v.score_month > 0))
  order by
    case p_sort when 'new' then extract(epoch from v.approved_at)
                when 'top' then v.score_all
                when 'day' then v.score_day
                when 'week' then v.score_week
                when 'month' then v.score_month end desc nulls last,
    v.score_all desc, v.approved_at desc
  limit p_limit offset p_offset
$$;

create or replace function public.leaderboard(p_days int, p_limit int default 50)
returns table (user_id uuid, username text, points bigint)
language sql stable set search_path = public as $$
  select p.id, p.username, sum(c.points)::bigint
  from curator_points c join profiles p on p.id = c.user_id
  where c.created_at > now() - make_interval(days => p_days)
  group by p.id, p.username
  order by 3 desc, p.username
  limit p_limit
$$;

-- ---------------------------------------------------------------------------
-- Periodic job: expiries, re-votes, trending scores, bonuses and badges.
-- ---------------------------------------------------------------------------
create or replace function public.run_maintenance()
returns void language plpgsql security definer set search_path = public as $$
declare
  r record;
  wk text := iso_week();
  last_month text := to_char((now() at time zone 'utc') - interval '1 month', 'YYYY-MM');
  top_user uuid;
begin
  -- 1. No decision after 7 days -> rejected
  for r in select id from reviews
            where status = 'pending' and created_at < now() - make_interval(days => cfg('review_expiry_days')::int)
  loop
    perform reject_review(r.id, true);
  end loop;

  -- 2. Approved videos whose recent rating fell below the floor go back to a vote
  for r in
    select v.id, v.topic_slug, v.format_slug from videos v
    join lateral (
      select coalesce(sum(weight) filter (where value = 1), 0) up, coalesce(sum(weight), 0) total,
             count(*) filter (where weight > 0) n
      from video_votes vv
      where vv.video_id = v.id and vv.updated_at > now() - make_interval(days => cfg('revote_window_days')::int)
    ) s on true
    where v.status = 'approved'
      and s.n >= cfg('revote_min_votes')
      and wilson_lower(s.up, s.total) < cfg('revote_floor')
  loop
    insert into reviews (video_id, kind, topic_slug, format_slug) values (r.id, 'revote', r.topic_slug, r.format_slug);
    update videos set status = 'revote' where id = r.id;
  end loop;

  -- 3. Trending windows decay, so recompute every approved video's scores
  for r in select id from videos where status = 'approved' loop
    perform refresh_video_scores(r.id);
  end loop;

  -- 4. Today's top N earns its submitter a bonus and the weekly badge
  for r in
    select id, submitted_by from videos
    where status = 'approved' and submitted_by is not null and score_day > 0
    order by score_day desc limit cfg('trending_top_n')::int
  loop
    insert into curator_points (user_id, points, reason, video_id, period)
      values (r.submitted_by, cfg('points_trended')::int, 'trended', r.id, wk)
    on conflict do nothing;
    insert into user_badges (user_id, badge, scope) values (r.submitted_by, 'trended_week', wk)
    on conflict do nothing;
  end loop;

  -- 5. Monthly #1 for last month, once
  if not exists (select 1 from user_badges where badge = 'monthly_1' and scope = last_month) then
    select user_id into top_user from curator_points
     where to_char(created_at at time zone 'utc', 'YYYY-MM') = last_month
     group by user_id order by sum(points) desc limit 1;
    if top_user is not null then
      insert into user_badges (user_id, badge, scope) values (top_user, 'monthly_1', last_month);
    end if;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Permissions: internal functions are not callable from the API.
-- ---------------------------------------------------------------------------
revoke execute on function public.approve_review(bigint) from public, anon, authenticated;
revoke execute on function public.reject_review(bigint, boolean) from public, anon, authenticated;
revoke execute on function public.evaluate_review(bigint) from public, anon, authenticated;
revoke execute on function public.refresh_video_scores(text) from public, anon, authenticated;
revoke execute on function public.run_maintenance() from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

revoke execute on function public.submit_video(text, text, text, text) from public, anon;
revoke execute on function public.cast_review_vote(bigint, int, text, text) from public, anon;
revoke execute on function public.cast_video_vote(text, int) from public, anon;
revoke execute on function public.record_watch(text, numeric) from public, anon;
revoke execute on function public.next_review(bigint[]) from public, anon;

grant execute on function public.submit_video(text, text, text, text) to authenticated;
grant execute on function public.cast_review_vote(bigint, int, text, text) to authenticated;
grant execute on function public.cast_video_vote(text, int) to authenticated;
grant execute on function public.record_watch(text, numeric) to authenticated;
grant execute on function public.next_review(bigint[]) to authenticated;
