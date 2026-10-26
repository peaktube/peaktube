-- From the Supabase security advisor. The remaining "signed-in users can execute
-- security definer function" warnings are intentional: those functions are the API.
alter function public.iso_week(timestamptz) set search_path = public;
revoke execute on function public.my_vote(text) from public, anon;
revoke execute on function public.submission_problem(text) from public, anon;
grant execute on function public.my_vote(text) to authenticated;
grant execute on function public.submission_problem(text) to authenticated;
