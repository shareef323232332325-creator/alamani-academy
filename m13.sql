-- نظام التسويق التفاعلي: خزن التقدم والمحادثات والمنهج
create or replace function public.is_mkt() returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.profiles where id = auth.uid() and role in ('admin','trainer','marketer'))
$$;
create table if not exists public.mkt_kv (
  path text primary key,
  coll text not null,
  owner uuid default auth.uid(),
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create index if not exists mkt_kv_coll on public.mkt_kv(coll);
alter table public.mkt_kv enable row level security;
drop policy if exists "mkt read" on public.mkt_kv;
create policy "mkt read" on public.mkt_kv for select to authenticated using (owner = auth.uid() or coll in ('content','settings') or public.is_mkt());
drop policy if exists "mkt add" on public.mkt_kv;
create policy "mkt add" on public.mkt_kv for insert to authenticated with check (((coll = 'calls' or path = 'trainees/' || auth.uid()::text) and owner = auth.uid()) or public.is_mkt());
drop policy if exists "mkt edit" on public.mkt_kv;
create policy "mkt edit" on public.mkt_kv for update to authenticated using (((coll = 'calls' or path = 'trainees/' || auth.uid()::text) and owner = auth.uid()) or public.is_mkt()) with check (((coll = 'calls' or path = 'trainees/' || auth.uid()::text) and owner = auth.uid()) or public.is_mkt());
drop policy if exists "mkt del" on public.mkt_kv;
create policy "mkt del" on public.mkt_kv for delete to authenticated using (public.is_mkt());
grant select, insert, update, delete on public.mkt_kv to authenticated;
alter table public.profiles add column if not exists mkt_units text[] not null default '{}';
