-- Supabase Dashboard -> SQL Editor. Existing ownership and RLS policies remain in force.
begin;
alter table public.settings
  add column if not exists default_discount_percent numeric not null default 5;
do $$
begin
  if not exists (select 1 from pg_constraint
    where conrelid = 'public.settings'::regclass and conname = 'settings_default_discount_percent_check') then
    alter table public.settings add constraint settings_default_discount_percent_check
      check (default_discount_percent between 0 and 100);
  end if;
end $$;
notify pgrst, 'reload schema';
commit;
