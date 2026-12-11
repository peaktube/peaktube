-- Collections: user-made lists of approved videos, public to read.
create table public.collections (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles on delete cascade,
  title text not null check (char_length(title) between 2 and 80),
  description text not null default '' check (char_length(description) <= 280),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index collections_user_idx on public.collections (user_id, updated_at desc);
create index collections_updated_idx on public.collections (updated_at desc);

create table public.collection_items (
  collection_id bigint not null references public.collections on delete cascade,
  video_id text not null references public.videos on delete cascade,
  added_at timestamptz not null default now(),
  primary key (collection_id, video_id)
);
create index collection_items_video_idx on public.collection_items (video_id);

alter table public.collections enable row level security;
alter table public.collection_items enable row level security;

create policy "read collections" on public.collections for select using (true);
create policy "create own collections" on public.collections for insert with check (user_id = (select auth.uid()));
create policy "edit own collections" on public.collections for update using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "delete own collections" on public.collections for delete using (user_id = (select auth.uid()));

create policy "read collection items" on public.collection_items for select using (true);
create policy "add to own collections" on public.collection_items for insert with check (
  exists (select 1 from collections c where c.id = collection_id and c.user_id = (select auth.uid()))
  and exists (select 1 from videos v where v.id = video_id and v.status = 'approved')
);
create policy "remove from own collections" on public.collection_items for delete using (
  exists (select 1 from collections c where c.id = collection_id and c.user_id = (select auth.uid()))
);

-- Adding or removing a video bumps the collection to the top of "recently updated".
create or replace function public.touch_collection()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update collections set updated_at = now() where id = coalesce(new.collection_id, old.collection_id);
  return null;
end $$;
create trigger collection_items_touch after insert or delete on public.collection_items
  for each row execute function public.touch_collection();
revoke execute on function public.touch_collection() from public, anon, authenticated;
