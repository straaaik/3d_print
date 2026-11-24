-- Apply after the business maintenance and workshop migrations.
begin;

create schema if not exists business_access;
revoke all on schema business_access from public, anon, authenticated;
grant usage on schema business_access to authenticated;

create or replace function business_access.has_active_profile()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and is_active is true
  );
$$;
revoke all on function business_access.has_active_profile() from public, anon, authenticated;
grant execute on function business_access.has_active_profile() to authenticated;

create or replace function business_access.require_active_profile()
returns void language plpgsql stable security invoker set search_path = '' as $$
begin
  if not business_access.has_active_profile() then
    raise exception 'ACTIVE_PROFILE_REQUIRED' using errcode = '42501';
  end if;
end;
$$;
revoke all on function business_access.require_active_profile() from public, anon, authenticated;
grant execute on function business_access.require_active_profile() to authenticated;

-- Keep ownership and operation-specific policies in force.
do $policies$
declare relation regclass; table_name text;
begin
  foreach table_name in array array[
    'printers', 'filaments', 'settings', 'collections', 'saved_calculations', 'orders',
    'monthly_goals', 'order_counters', 'workshop_revisions', 'workshop_rooms',
    'workshop_furniture', 'workshop_slots', 'workshop_printer_placements',
    'workshop_filament_placements', 'filament_manufacturers', 'material_types',
    'material_lines', 'filament_variants', 'filament_purchases', 'calculation_projects',
    'calculation_items', 'order_items', 'production_events', 'filament_movements',
    'filament_deficits', 'finished_stock_balances', 'finished_stock_movements',
    'business_state_revisions', 'business_operation_receipts'
  ] loop
    relation := to_regclass(format('public.%I', table_name));
    if relation is null then continue; end if;
    execute format('drop policy if exists active_business_account on %s', relation);
    execute format('create policy active_business_account on %s as restrictive for all to authenticated
      using ((select business_access.has_active_profile()))
      with check ((select business_access.has_active_profile()))', relation);
  end loop;
end;
$policies$;

-- Install the guard on existing entry points in place. Keeping their OIDs,
-- argument names and bodies preserves RPC contracts and internal dependencies.
do $rpc$
declare signature text; routine regprocedure; source text; guarded text; body text;
begin
  foreach signature in array array[
    'allocate_order_number()', 'business_inventory_snapshot()', 'business_database_snapshot()',
    'business_assert_generation(jsonb)', 'business_apply_legacy_resource(bigint,jsonb)',
    'business_restore_snapshot(bigint,jsonb,jsonb)', 'business_create_project_order(bigint,jsonb,jsonb)',
    'business_save_calculation_project(bigint,jsonb,jsonb)', 'business_apply_catalog(bigint,jsonb,jsonb)',
    'business_apply_order(bigint,jsonb,jsonb)', 'commit_business_inventory(bigint,jsonb,jsonb)',
    'business_apply_legacy_order(jsonb)', 'save_order_with_inventory(jsonb)', 'delete_orders_atomic(uuid[])',
    'restore_orders_snapshot(jsonb)', 'restore_saved_calculations_snapshot(jsonb)',
    'restore_collections_snapshot(jsonb)', 'restore_database_snapshot(jsonb)',
    'get_workshop()', 'save_workshop(jsonb,bigint)', 'save_workshop_spatial(jsonb,bigint)'
  ] loop
    routine := to_regprocedure('public.' || signature);
    if routine is null then continue; end if;
    select prosrc into body from pg_catalog.pg_proc where oid = routine;
    if strpos(body, 'perform business_access.require_active_profile();') > 0 then continue; end if;
    source := pg_get_functiondef(routine);
    -- Match the executable block, not any comments preceding it.
    guarded := regexp_replace(body, E'(^|\\n)([ \\t]*begin\\y)',
      E'\\1\\2\n  perform business_access.require_active_profile();', 'i');
    if guarded = body then
      raise exception 'Cannot install active-profile guard on %', routine;
    end if;
    execute replace(source, body, guarded);
  end loop;
end;
$rpc$;

commit;
