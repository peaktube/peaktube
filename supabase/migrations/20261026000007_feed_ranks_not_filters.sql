-- With a small catalog, hiding videos made feeds look empty. Now:
--  * day/week/month sorts put videos voted on in that window first, then everything else
--  * the personal feed puts followed topics/formats first and already-watched videos last,
--    and only hides muted topics and channels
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
      v.id in (select video_id from watch_progress where user_id = auth.uid() and eligible)
    end asc nulls last,
    case p_sort when 'new' then extract(epoch from v.approved_at)
                when 'top' then v.score_all
                when 'day' then v.score_day
                when 'week' then v.score_week
                when 'month' then v.score_month end desc nulls last,
    v.score_all desc, v.approved_at desc
  limit p_limit offset p_offset
$$;
