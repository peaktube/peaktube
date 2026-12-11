-- Search, and notifications for curators.

-- ---------------------------------------------------------------------------
-- Search over approved videos: title, channel, why-it's-peak, topic, description.
-- Title and channel hits rank above description hits; votes break ties.
-- ---------------------------------------------------------------------------
create or replace function public.search_videos(p_query text, p_limit int default 48)
returns setof videos language sql stable security invoker set search_path = public as $$
  with q as (select '%' || replace(replace(replace(trim(p_query), '\', '\\'), '%', '\%'), '_', '\_') || '%' as pat)
  select v.* from videos v
  join channels c on c.id = v.channel_id
  left join topics t on t.slug = v.topic_slug
  cross join q
  where v.status = 'approved' and length(trim(p_query)) >= 2
    and (v.title ilike q.pat or c.title ilike q.pat or v.reason ilike q.pat or t.name ilike q.pat or v.description ilike q.pat)
  order by
    (v.title ilike q.pat)::int * 4 + (c.title ilike q.pat)::int * 3 + (t.name ilike q.pat)::int * 2 + (v.reason ilike q.pat)::int * 2 desc,
    v.score_all desc, v.approved_at desc
  limit least(p_limit, 100)
$$;

-- ---------------------------------------------------------------------------
-- Notifications
-- ---------------------------------------------------------------------------
create table public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles on delete cascade,
  kind text not null check (kind in ('approved', 'rejected', 'trended', 'badge')),
  video_id text references public.videos on delete cascade,
  body text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_video_idx on public.notifications (video_id);

alter table public.notifications enable row level security;
create policy "read own notifications" on public.notifications for select using (user_id = (select auth.uid()));

create or replace function public.mark_notifications_read()
returns void language sql volatile security definer set search_path = public as $$
  update notifications set read_at = now() where user_id = auth.uid() and read_at is null
$$;
revoke execute on function public.mark_notifications_read() from public, anon;
grant execute on function public.mark_notifications_read() to authenticated;

-- Your submission got in, or didn't.
create or replace function public.notify_review_decided()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  title text;
begin
  if new.kind <> 'submission' or new.submitted_by is null or old.status <> 'pending' or new.status = 'pending' then
    return new;
  end if;
  select v.title into title from videos v where v.id = new.video_id;
  insert into notifications (user_id, kind, video_id, body) values (
    new.submitted_by,
    case when new.status = 'approved' then 'approved' else 'rejected' end,
    new.video_id,
    case
      when new.status = 'approved' then format('Your pick “%s” got in! +%s curator points.', title, cfg('points_approved'))
      when new.expired then format('“%s” didn’t get enough votes in time, so it wasn’t added.', title)
      else format('Voters passed on “%s”. You can resubmit it in 90 days.', title)
    end);
  return new;
end $$;
create trigger reviews_notify after update of status on public.reviews
  for each row execute function public.notify_review_decided();

-- Your pick hit the daily top.
create or replace function public.notify_points()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.reason = 'trended' then
    insert into notifications (user_id, kind, video_id, body)
    select new.user_id, 'trended', new.video_id,
           format('“%s” is trending! +%s curator points.', v.title, new.points)
    from videos v where v.id = new.video_id;
  end if;
  return new;
end $$;
create trigger curator_points_notify after insert on public.curator_points
  for each row execute function public.notify_points();

-- New badge.
create or replace function public.notify_badge()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into notifications (user_id, kind, body) values (new.user_id, 'badge',
    case new.badge
      when 'trended_week' then '🔥 New badge: you trended this week.'
      when 'monthly_1' then format('🏆 New badge: #1 curator for %s.', new.scope)
      else format('🧭 New badge: %s Scout.', coalesce((select name from topics where slug = new.scope), new.scope))
    end);
  return new;
end $$;
create trigger user_badges_notify after insert on public.user_badges
  for each row execute function public.notify_badge();

revoke execute on function public.notify_review_decided() from public, anon, authenticated;
revoke execute on function public.notify_points() from public, anon, authenticated;
revoke execute on function public.notify_badge() from public, anon, authenticated;
