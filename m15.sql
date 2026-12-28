-- m15: بنك المعلومات الذكي: رقم البصمة + السجلات من كل المصادر + التقارير + صلاحية التقرير الذكي
alter table public.bank_people add column if not exists fingerprint text;
alter table public.bank_people add column if not exists hire_date date;
create unique index if not exists bank_people_fp on public.bank_people (fingerprint) where fingerprint is not null and fingerprint <> '';
alter table public.profiles add column if not exists bank_ai boolean not null default false;

create or replace function public.bank_ai() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role = 'admin' or bank_ai from profiles where id = auth.uid()), false)
$$;

-- كل معلومة واردة: مصدرها + تاريخها + نوعها (موثّق/درجة/إكسل)
create table if not exists public.bank_records (
  id bigserial primary key,
  person_id bigint references public.bank_people(id) on delete cascade,
  fingerprint text not null default '',
  source text not null default '',          -- sup / mkt / trn / excel / admin
  source_label text not null default '',
  kind text not null default 'note',        -- note / score / excel
  field text not null default '',
  value text not null default '',
  score numeric,
  data jsonb,
  day date not null default current_date,
  file_name text not null default '',
  row_hash text,
  by_id uuid default auth.uid(),
  by_name text not null default '',
  by_role text not null default '',
  created_at timestamptz not null default now()
);
create unique index if not exists bank_records_hash on public.bank_records (row_hash);
create index if not exists bank_records_person on public.bank_records (person_id, day desc);
create index if not exists bank_records_fp on public.bank_records (fingerprint);

create table if not exists public.bank_reports (
  id bigserial primary key,
  person_id bigint references public.bank_people(id) on delete cascade,
  report jsonb not null,
  by_id uuid default auth.uid(),
  by_name text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists bank_reports_person on public.bank_reports (person_id, created_at desc);

alter table public.bank_records enable row level security;
alter table public.bank_reports enable row level security;
drop policy if exists "rec read" on public.bank_records;  create policy "rec read" on public.bank_records for select to authenticated using (public.bank_ai() or by_id = auth.uid());
drop policy if exists "rec add" on public.bank_records;   create policy "rec add" on public.bank_records for insert to authenticated with check (public.is_bank() and by_id = auth.uid());
drop policy if exists "rec edit" on public.bank_records;  create policy "rec edit" on public.bank_records for update to authenticated using (by_id = auth.uid() or public.is_admin()) with check (by_id = auth.uid() or public.is_admin());
drop policy if exists "rec del" on public.bank_records;   create policy "rec del" on public.bank_records for delete to authenticated using (by_id = auth.uid() or public.is_admin());
drop policy if exists "rep read" on public.bank_reports;  create policy "rep read" on public.bank_reports for select to authenticated using (public.bank_ai());
drop policy if exists "rep add" on public.bank_reports;   create policy "rep add" on public.bank_reports for insert to authenticated with check (public.bank_ai() and by_id = auth.uid());
drop policy if exists "rep del" on public.bank_reports;   create policy "rep del" on public.bank_reports for delete to authenticated using (public.is_admin());
grant select, insert, update, delete on public.bank_records, public.bank_reports to authenticated;
grant usage, select on sequence public.bank_records_id_seq, public.bank_reports_id_seq to authenticated;
select (select count(*) from public.bank_people) as people, (select count(*) from public.bank_records) as records;
