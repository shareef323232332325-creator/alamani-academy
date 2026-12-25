-- أنظمة تسويق متعددة: كل نظام بمجموعاته (trainees_cc, calls_cc, content_cc, settings_cc...)
drop policy if exists "mkt read" on public.mkt_kv;
create policy "mkt read" on public.mkt_kv for select to authenticated using (owner = auth.uid() or coll like 'content%' or coll like 'settings%' or public.is_mkt());
drop policy if exists "mkt add" on public.mkt_kv;
create policy "mkt add" on public.mkt_kv for insert to authenticated with check (((coll like 'calls%' or (coll like 'trainees%' and path = coll || '/' || auth.uid()::text)) and owner = auth.uid()) or public.is_mkt());
drop policy if exists "mkt edit" on public.mkt_kv;
create policy "mkt edit" on public.mkt_kv for update to authenticated using (((coll like 'calls%' or (coll like 'trainees%' and path = coll || '/' || auth.uid()::text)) and owner = auth.uid()) or public.is_mkt()) with check (((coll like 'calls%' or (coll like 'trainees%' and path = coll || '/' || auth.uid()::text)) and owner = auth.uid()) or public.is_mkt());
select count(*) from public.mkt_kv;
