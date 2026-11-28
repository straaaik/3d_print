-- Run in a disposable PostgreSQL database after supabase_schema.sql.
begin;
set local session_replication_role = replica;
insert into auth.users(id, email) values
  ('11000000-0000-4000-8000-000000000001', 'active@example.test'),
  ('11000000-0000-4000-8000-000000000002', 'other@example.test');
set local session_replication_role = origin;
insert into public.profiles(id, email, name) values
  ('11000000-0000-4000-8000-000000000001', 'active@example.test', 'Active'),
  ('11000000-0000-4000-8000-000000000002', 'other@example.test', 'Other');
insert into public.filaments(user_id, name, weight_g, price) values
  ('11000000-0000-4000-8000-000000000001', 'Own test material', 1000, 10),
  ('11000000-0000-4000-8000-000000000002', 'Other test material', 1000, 10);

set local request.jwt.claim.sub = '11000000-0000-4000-8000-000000000001';
set local role authenticated;
do $$ begin
  if (select count(*) from public.filaments) <> 1 then raise exception 'Active owner access changed'; end if;
  if public.business_inventory_snapshot()->>'user_id' is distinct from auth.uid()::text then raise exception 'Active RPC owner mismatch'; end if;
  if coalesce(public.allocate_order_number(), 0) < 1001 then raise exception 'Active allocation failed'; end if;
end $$;

reset role;
update public.profiles set is_active = false where id = auth.uid();
set local role authenticated;
do $$ begin
  if exists(select from public.filaments) then raise exception 'Inactive owner can read material'; end if;
  begin
    insert into public.filaments(name, weight_g, price) values ('Forbidden test material', 1000, 10);
    raise exception 'Inactive owner can insert material';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.business_inventory_snapshot();
    raise exception 'Inactive owner can load business inventory';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.allocate_order_number();
    raise exception 'Inactive owner can allocate an order number';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.get_workshop_spatial();
    raise exception 'Inactive owner can load workshop';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;
delete from public.profiles where id = auth.uid();
set local role authenticated;
do $$ begin
  if exists(select from public.filaments) then raise exception 'Owner without profile can read material'; end if;
  begin
    perform public.business_database_snapshot();
    raise exception 'Owner without profile can load a backup';
  exception when insufficient_privilege then null;
  end;
end $$;
rollback;
