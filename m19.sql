-- m19: سجل دخول التسويق: منو دخل، أي نظام، ومتى، وشكد بقى
create table if not exists public.mkt_visits (
  id bigserial primary key,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  sys text not null,
  sys_title text,
  opened_at timestamptz not null default now(),
  closed_at timestamptz
);
create index if not exists mkt_visits_opened on public.mkt_visits(opened_at desc);
alter table public.mkt_visits enable row level security;
drop policy if exists "own insert" on public.mkt_visits;
create policy "own insert" on public.mkt_visits for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "own close" on public.mkt_visits;
create policy "own close" on public.mkt_visits for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "staff read" on public.mkt_visits;
create policy "staff read" on public.mkt_visits for select to authenticated using (public.is_staff() or user_id = auth.uid());
grant select, insert, update on public.mkt_visits to authenticated;
grant usage, select on sequence public.mkt_visits_id_seq to authenticated;
select 'ok' as result;
