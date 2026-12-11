-- A real "For you" ranking. Every candidate gets a score from:
--   * the topics and formats you follow
--   * taste learned from what you watched and how you voted (topics and channels)
--   * community quality (votes) and freshness
--   * a big penalty once you've watched it, a smaller one if you opened it and bailed
--   * a fading penalty for every time it was on your screen and you didn't open it
--   * some randomness, so each visit reshuffles
-- then repeats of the same channel or topic are pushed down so the top is varied.

-- Cards that were actually on screen, recorded by the browser.
create table public.feed_impressions (
  user_id uuid not null references public.profiles on delete cascade,
  video_id text not null references public.videos on delete cascade,
  shown_count int not null default 1,
  last_shown_at timestamptz not null default now(),
  primary key (user_id, video_id)
);
create index feed_impressions_video_idx on public.feed_impressions (video_id);

alter table public.feed_impressions enable row level security;
create policy "read own impressions" on public.feed_impressions for select using (user_id = (select auth.uid()));

-- One count per video per 30 minutes, so refreshing doesn't pile them up.
create or replace function public.record_impressions(p_video_ids text[])
returns void language sql volatile security definer set search_path = public as $$
  insert into feed_impressions (user_id, video_id)
  select auth.uid(), v.id from videos v
  where auth.uid() is not null and v.id = any (p_video_ids[1:60])
  on conflict (user_id, video_id) do update
    set shown_count = feed_impressions.shown_count
                      + case when feed_impressions.last_shown_at < now() - interval '30 minutes' then 1 else 0 end,
        last_shown_at = case when feed_impressions.last_shown_at < now() - interval '30 minutes' then now()
                             else feed_impressions.last_shown_at end
$$;
revoke execute on function public.record_impressions(text[]) from public, anon;
grant execute on function public.record_impressions(text[]) to authenticated;

create or replace function public.for_you(p_length text default null, p_limit int default 100)
returns setof videos language sql volatile security invoker set search_path = public as $$
  with
  watched as (select video_id, watched_seconds, eligible from watch_progress where user_id = auth.uid()),
  voted as (select video_id, value from video_votes where user_id = auth.uid()),
  -- What you engaged with: upvote +1, downvote -1, watched a minute or more +0.5.
  signals as (
    select v.topic_slug, v.channel_id,
           coalesce(vv.value::numeric, 0) + case when w.watched_seconds >= 60 or w.eligible then 0.5 else 0 end as w
    from videos v
    left join voted vv on vv.video_id = v.id
    left join watched w on w.video_id = v.id
    where vv.video_id is not null or w.watched_seconds >= 60 or w.eligible
  ),
  topic_aff as (select topic_slug, sum(w) as a from signals group by 1),
  chan_aff as (select channel_id, sum(w) as a from signals group by 1),
  scored as (
    select v,
      v.channel_id, v.topic_slug,
        case when v.topic_slug in (select topic_slug from user_topics where user_id = auth.uid()) then 2 else 0 end
      + case when v.format_slug in (select format_slug from user_formats where user_id = auth.uid()) then 0.75 else 0 end
      + greatest(-2, least(1.5, coalesce(ta.a, 0) * 0.5))
      + greatest(-2, least(1.0, coalesce(ca.a, 0) * 0.5))
      + 0.6 * ln(1 + greatest(v.score_all, 0))
      + exp(-extract(epoch from now() - coalesce(v.approved_at, now())) / 86400 / 14)
      - case when vv.video_id is not null or w.eligible or w.watched_seconds >= least(60, v.duration_seconds * 0.25) then 10
             when w.video_id is not null then 1.5
             else 0 end
      - coalesce(0.8 * fi.shown_count * exp(-extract(epoch from now() - fi.last_shown_at) / 3600 / 48), 0)
      + random() * 1.2 as s
    from videos v
    left join topic_aff ta on ta.topic_slug = v.topic_slug
    left join chan_aff ca on ca.channel_id = v.channel_id
    left join watched w on w.video_id = v.id
    left join voted vv on vv.video_id = v.id
    left join feed_impressions fi on fi.user_id = auth.uid() and fi.video_id = v.id
    where v.status = 'approved'
      and (p_length is null
           or (p_length = 'short' and v.duration_seconds < 900)
           or (p_length = 'medium' and v.duration_seconds between 900 and 2700)
           or (p_length = 'long' and v.duration_seconds > 2700))
      and v.topic_slug not in (select topic_slug from muted_topics where user_id = auth.uid())
      and v.channel_id not in (select channel_id from muted_channels where user_id = auth.uid())
  ),
  -- Each extra video from the same channel or topic slides down, so the top stays varied.
  diverse as (
    select v, s
      - 0.8 * (row_number() over (partition by channel_id order by s desc) - 1)
      - 0.4 * (row_number() over (partition by topic_slug order by s desc) - 1) as s2
    from scored
  )
  select (d.v).* from diverse d order by d.s2 desc limit p_limit
$$;

-- The Hot/New/Top tabs: count a video as watched once you've seen a real chunk of it,
-- not only once you've watched enough to vote.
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
          v.topic_slug not in (select topic_slug from muted_topics where user_id = auth.uid())
      and v.channel_id not in (select channel_id from muted_channels where user_id = auth.uid())
    ))
  order by
    case when p_personal and auth.uid() is not null then
      (v.topic_slug in (select topic_slug from user_topics where user_id = auth.uid())
       and v.format_slug in (select format_slug from user_formats where user_id = auth.uid()))
    end desc nulls last,
    case when p_personal and auth.uid() is not null then
      v.id in (select video_id from watch_progress
               where user_id = auth.uid() and (eligible or watched_seconds >= least(60, v.duration_seconds * 0.25)))
    end asc nulls last,
    case p_sort when 'new' then extract(epoch from v.approved_at)
                when 'top' then v.score_all
                when 'day' then v.score_day
                when 'week' then v.score_week
                when 'month' then v.score_month end desc nulls last,
    v.score_all desc, v.approved_at desc
  limit p_limit offset p_offset
$$;
