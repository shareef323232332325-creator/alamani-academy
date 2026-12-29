-- m16: حذف الأشخاص. الإدارة تحذف أي أحد (عدا نفسها)، والمدرب يحذف المتدربين بس.
create or replace function public.delete_person(p uuid)
returns text
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  me_role text;
  p_role text;
  p_name text;
  r record;
begin
  select role into me_role from public.profiles where id = auth.uid();
  select role, full_name into p_role, p_name from public.profiles where id = p;
  if p_name is null and p_role is null then raise exception 'الشخص غير موجود'; end if;
  if p = auth.uid() then raise exception 'ما تكدر تحذف حسابك'; end if;
  if me_role = 'admin' then null;
  elsif me_role = 'trainer' and p_role = 'trainee' then null;
  else raise exception 'ما عندك صلاحية حذف هذا الشخص';
  end if;

  -- الروابط اللي تمنع الحذف: نفرغها بدل ما نمسح السجل
  begin update public.audit_log set actor = null where actor = p; exception when others then delete from public.audit_log where actor = p; end;
  begin update public.postponements set created_by = null where created_by = p; exception when others then null; end;
  begin update public.profiles set trainer_id = null where trainer_id = p; exception when others then null; end;
  begin update public.sessions set started_by = null where started_by = p; exception when others then null; end;

  -- كل جدول بيه عمود يخص الشخص (متدرب/مستخدم) نمسح صفوفه
  for r in
    select c.table_name, c.column_name
    from information_schema.columns c
    join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name and t.table_type = 'BASE TABLE'
    where c.table_schema = 'public'
      and c.column_name in ('trainee_id', 'user_id')
      and c.data_type = 'uuid'
      and c.table_name <> 'profiles'
  loop
    begin
      execute format('delete from public.%I where %I = $1', r.table_name, r.column_name) using p;
    exception when others then null;
    end;
  end loop;

  delete from public.profiles where id = p;
  begin delete from auth.users where id = p; exception when others then null; end;
  begin insert into public.audit_log(action, details) values ('حذف شخص', coalesce(p_name, '') || ' (' || coalesce(p_role, '') || ')'); exception when others then null; end;
  return p_name;
end;
$$;

revoke all on function public.delete_person(uuid) from public, anon;
grant execute on function public.delete_person(uuid) to authenticated;

select 'ok' as result;
