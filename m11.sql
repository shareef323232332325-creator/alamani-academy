-- m11: بنك المعلومات + صلاحيات مشرف الصالة ومدربات التسويق + أقسام الشركة + فتح التسويق للمتدرب
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('admin','trainer','trainee','supervisor','marketer'));
alter table public.profiles add column if not exists mkt_open boolean not null default false;

create or replace function public.is_bank() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role in ('admin','trainer','supervisor','marketer') from profiles where id = auth.uid()), false)
$$;
drop policy if exists "bank read" on public.profiles;
create policy "bank read" on public.profiles for select to authenticated using (public.is_bank());

-- أقسام الشركة
update public.departments set name = 'قسم الإكسسوار', sort = 5 where name = 'الاكسسوار';
update public.departments set name = 'قسم اللواصق', sort = 3 where name = 'اللواصق';
update public.departments set name = 'قسم الحافظات', sort = 4 where name = 'الحافظات';
update public.departments set name = 'قسم الحلول الأمنية', sort = 1 where name = 'حلول امنية';
update public.departments set sort = 10 where name = 'صالة الأجهزة';
update public.profiles set department = 'قسم الإكسسوار' where department = 'الاكسسوار';
insert into public.departments (name, sort)
select v.n, v.s from (values
  ('قسم الحلول الأمنية',1),('قسم الحسابات الآمنة',2),('قسم اللواصق',3),('قسم الحافظات',4),('قسم الإكسسوار',5),
  ('قسم الألعاب',6),('قسم الخطوط والأرصدة',7),('قسم الأماني آرت',8),('قسم الحاسبات',9),('صالة الأجهزة',10),
  ('قسم الصيانة',11),('قسم الشاشات',12),('قسم الأجهزة المنزلية',13),('قسم شراء المستخدم',14),('قسم التجهيز',15),
  ('قسم الأقساط',16),('المشتريات',17),('المخزن',18),('المتابعة',19),('الموارد البشرية',20),
  ('الإستاندات',21),('المهام',22),('الإعلام',23),('الخدمات',24),('الديكور',25),
  ('الشعبة الهندسية',26),('قسم التسويق',27),('إدارة المبيعات',28),('الحسابات',29)
) v(n, s) where not exists (select 1 from public.departments d where d.name = v.n);

-- بنك المعلومات
create table if not exists public.bank_people (
  id bigint generated always as identity primary key,
  full_name text not null, department text not null default '', job text not null default '', phone text not null default '',
  notes text not null default '', profile_id uuid references public.profiles(id) on delete set null,
  active boolean not null default true, created_by uuid default auth.uid(), created_at timestamptz not null default now());
create table if not exists public.bank_criteria (
  id bigint generated always as identity primary key,
  name text not null, grp text not null default '', sort int not null default 100, active boolean not null default true);
create table if not exists public.bank_entries (
  id bigint generated always as identity primary key,
  person_id bigint not null references public.bank_people(id) on delete cascade,
  criterion_id bigint references public.bank_criteria(id) on delete set null,
  ok boolean, note text not null default '', day date not null default current_date,
  by_id uuid default auth.uid(), by_name text not null default '', by_role text not null default '',
  created_at timestamptz not null default now());
create index if not exists bank_entries_person on public.bank_entries (person_id, day desc);

alter table public.bank_people enable row level security;
alter table public.bank_criteria enable row level security;
alter table public.bank_entries enable row level security;
drop policy if exists "bank read" on public.bank_people;   create policy "bank read" on public.bank_people for select to authenticated using (public.is_bank());
drop policy if exists "bank add" on public.bank_people;    create policy "bank add" on public.bank_people for insert to authenticated with check (public.is_bank());
drop policy if exists "bank edit" on public.bank_people;   create policy "bank edit" on public.bank_people for update to authenticated using (public.is_bank()) with check (public.is_bank());
drop policy if exists "admin del" on public.bank_people;   create policy "admin del" on public.bank_people for delete to authenticated using (public.is_admin());
drop policy if exists "bank read" on public.bank_criteria; create policy "bank read" on public.bank_criteria for select to authenticated using (public.is_bank());
drop policy if exists "staff write" on public.bank_criteria; create policy "staff write" on public.bank_criteria for all to authenticated using (public.is_staff()) with check (public.is_staff());
drop policy if exists "bank read" on public.bank_entries;  create policy "bank read" on public.bank_entries for select to authenticated using (public.is_bank());
drop policy if exists "bank add" on public.bank_entries;   create policy "bank add" on public.bank_entries for insert to authenticated with check (public.is_bank() and by_id = auth.uid());
drop policy if exists "own edit" on public.bank_entries;   create policy "own edit" on public.bank_entries for update to authenticated using (by_id = auth.uid() or public.is_admin()) with check (by_id = auth.uid() or public.is_admin());
drop policy if exists "own del" on public.bank_entries;    create policy "own del" on public.bank_entries for delete to authenticated using (by_id = auth.uid() or public.is_admin());

insert into public.bank_criteria (name, sort) select v.n, v.s from (values ('روح التعاون',1),('المسؤولية',2)) v(n, s)
where not exists (select 1 from public.bank_criteria);

grant select, insert, update, delete on public.bank_people, public.bank_criteria, public.bank_entries to authenticated;
select (select count(*) from public.departments) as deps, (select count(*) from public.bank_criteria) as criteria;
