-- Apply after supabase_migration_20261001_business_maintenance.sql.
-- Safe to reapply. Repairs rounded head cost validation and serializes legacy
-- resource queue writes with complete restore/reset. No existing data is changed.
begin;

create or replace function public.business_apply_legacy_resource(p_generation bigint,p_operation jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare
  owner_id uuid:=auth.uid(); relation_name text:=p_operation->>'entity'; action_name text:=p_operation->>'action';
  payload jsonb:=p_operation->'payload'; columns_sql text; updates_sql text; conflict_sql text;
  column_name text; occupied boolean;
begin
  if owner_id is null then raise exception 'AUTH_REQUIRED'; end if;
  -- The same transaction lock guards maintenance. A reset either happens before
  -- this generation check (and rejects the write), or after this whole operation.
  perform public.business_assert_generation(jsonb_build_object('generation',p_generation));
  if relation_name is null or relation_name not in ('printers','filaments','settings','collections','saved_calculations','monthly_goals')
    or action_name is null or action_name not in ('upsert','delete') or nullif(p_operation->>'id','') is null
    then raise exception 'INVALID_LEGACY_RESOURCE_OPERATION'; end if;
  if action_name='delete' then
    if relation_name='settings' then raise exception 'INVALID_LEGACY_RESOURCE_OPERATION'; end if;
    execute format('delete from public.%I where id=$1::uuid and user_id=$2',relation_name)
      using p_operation->>'id',owner_id;
    return;
  end if;
  if jsonb_typeof(payload) is distinct from 'object' then raise exception 'INVALID_LEGACY_RESOURCE_PAYLOAD'; end if;
  if payload ? 'user_id' and payload->>'user_id' is distinct from owner_id::text then raise exception 'CROSS_OWNER_ROW'; end if;
  if relation_name not in ('settings','monthly_goals') and payload->>'id' is distinct from p_operation->>'id'
    then raise exception 'INVALID_LEGACY_RESOURCE_ID'; end if;
  if relation_name='monthly_goals' and payload->>'month_key' is distinct from p_operation->>'id'
    then raise exception 'INVALID_LEGACY_RESOURCE_ID'; end if;
  payload:=payload||jsonb_build_object('user_id',owner_id);
  if relation_name='settings' then payload:=payload||jsonb_build_object('updated_at',now()); end if;
  -- A definer must never update another owner's primary-key collision.
  if payload ? 'id' then
    execute format('select exists(select from public.%I where id=$1::uuid and user_id is distinct from $2)',relation_name)
      into occupied using payload->>'id',owner_id;
    if occupied then raise exception 'CROSS_OWNER_ID'; end if;
  end if;
  for column_name in select jsonb_object_keys(payload) loop
    if not exists(select from pg_catalog.pg_attribute a where a.attrelid=to_regclass('public.'||relation_name)
      and a.attname=column_name and a.attnum>0 and not a.attisdropped and a.attgenerated='') then
      raise exception 'column % does not exist',column_name using errcode='42703';
    end if;
  end loop;
  -- Only supplied columns are inserted/updated; table defaults and omitted
  -- historical fields retain the behavior of the old PostgREST partial upsert.
  select string_agg(format('%I',key),',' order by key),
    string_agg(format('%1$I=excluded.%1$I',key),',' order by key) filter(where key not in ('id','user_id'))
    into columns_sql,updates_sql from jsonb_object_keys(payload) keys(key);
  conflict_sql:=case relation_name when 'settings' then 'user_id' when 'monthly_goals' then 'user_id,month_key' else 'id' end;
  execute format('insert into public.%1$I(%2$s) select %2$s from jsonb_populate_record(null::public.%1$I,$1)
    on conflict(%3$s) do %4$s',relation_name,columns_sql,conflict_sql,
    case when updates_sql is null then 'nothing' else 'update set '||updates_sql||' where '||quote_ident(relation_name)||'.user_id=$2' end)
    using payload,owner_id;
end $$;
revoke all on function public.business_apply_legacy_resource(bigint,jsonb) from public,anon;
grant execute on function public.business_apply_legacy_resource(bigint,jsonb) to authenticated;


create or replace function public.business_restore_snapshot(p_expected_revision bigint,p_command jsonb,p_snapshot jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  owner_id uuid:=auth.uid(); state jsonb:=p_snapshot->'business'; mapping record; relation_name text;
  current_revision bigint; current_generation bigint; stored jsonb; receipt jsonb;
  rows_json jsonb; row_json jsonb; invalid boolean;
begin
  if owner_id is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_command->>'kind' is distinct from 'restoreBusinessSnapshot' or nullif(p_command->>'id','') is null
    or length(p_command->>'id')>160 or nullif(p_command->>'occurredAt','') is null then raise exception 'INVALID_MAINTENANCE_COMMAND'; end if;
  perform pg_advisory_xact_lock(hashtextextended('business_inventory:'||owner_id::text,0));
  receipt:=p_command||jsonb_build_object('snapshotHash',md5(p_snapshot::text));
  select command into stored from public.business_operation_receipts where user_id=owner_id and event_key=p_command->>'id';
  if found then
    if stored is distinct from receipt then raise exception 'IDEMPOTENCY_KEY_REUSED'; end if;
    return public.business_inventory_snapshot();
  end if;
  insert into public.business_state_revisions(user_id) values(owner_id) on conflict do nothing;
  select revision,generation into current_revision,current_generation from public.business_state_revisions where user_id=owner_id for update;
  if p_expected_revision is distinct from current_revision or (p_command->>'generation')::bigint is distinct from current_generation then
    raise exception 'BUSINESS_MAINTENANCE_REVISION_CONFLICT'; end if;
  if state->>'version' is distinct from '1' or state->>'user_id' is distinct from owner_id::text then raise exception 'INVALID_OWNER_OR_VERSION'; end if;
  foreach relation_name in array array['printers','filaments','settings','collections','saved_calculations','orders','monthly_goals'] loop
    if jsonb_typeof(p_snapshot->relation_name) is distinct from 'array' then raise exception 'INCOMPLETE_MAINTENANCE_SNAPSHOT: %',relation_name; end if;
    if exists(select from jsonb_array_elements(p_snapshot->relation_name) r where r ? 'user_id' and r->>'user_id' is distinct from owner_id::text) then raise exception 'CROSS_OWNER_ROW'; end if;
  end loop;
  -- Check all row boundaries and foreign primary-key collisions before deletion.
  for mapping in select * from (values
    ('manufacturers','filament_manufacturers'),('materialTypes','material_types'),('materialLines','material_lines'),
    ('variants','filament_variants'),('purchases','filament_purchases'),('projects','calculation_projects'),
    ('calculationItems','calculation_items'),('orderItems','order_items'),('productionEvents','production_events'),
    ('filamentMovements','filament_movements'),('deficits','filament_deficits'),('finishedBalances','finished_stock_balances'),
    ('finishedMovements','finished_stock_movements')) m(key,relation) loop
    rows_json:=state->mapping.key;
    if jsonb_typeof(rows_json) is distinct from 'array' then raise exception 'INVALID_COLLECTION: %',mapping.key; end if;
    if exists(select from jsonb_array_elements(rows_json) r where r->>'user_id' is distinct from owner_id::text) then raise exception 'CROSS_OWNER_ROW'; end if;
    execute format('select exists(select from jsonb_populate_recordset(null::public.%1$I,$2) incoming join public.%1$I old on incoming.id=old.id where old.user_id<>$1)',mapping.relation)
      into invalid using owner_id,rows_json;
    if invalid then raise exception 'CROSS_OWNER_ID'; end if;
  end loop;
  -- Nested snapshots are historical facts, but their identities still belong to this owner.
  if exists(with recursive nested(value) as (
    select p_snapshot union all select child from nested n cross join lateral (
      select v as child from jsonb_each(case when jsonb_typeof(n.value)='object' then n.value else '{}'::jsonb end) e(k,v)
      union all select v from jsonb_array_elements(case when jsonb_typeof(n.value)='array' then n.value else '[]'::jsonb end) e(v)
    ) c) select from nested where jsonb_typeof(value)='object' and value ? 'user_id' and value->>'user_id' is distinct from owner_id::text)
    then raise exception 'CROSS_OWNER_SNAPSHOT'; end if;
  foreach relation_name in array array['finished_stock_movements','filament_movements','filament_deficits','production_events',
    'order_items','calculation_items','calculation_projects','filament_purchases','finished_stock_balances','filament_variants',
    'material_lines','material_types','filament_manufacturers'] loop
    execute format('delete from public.%I where user_id=$1',relation_name) using owner_id;
  end loop;
  perform public.legacy_restore_database_snapshot_unlocked(p_snapshot-'business');
  for mapping in select * from (values
    ('manufacturers','filament_manufacturers'),('materialTypes','material_types'),('materialLines','material_lines'),
    ('variants','filament_variants'),('purchases','filament_purchases'),('projects','calculation_projects'),
    ('calculationItems','calculation_items'),('orderItems','order_items'),('productionEvents','production_events'),
    ('filamentMovements','filament_movements'),('deficits','filament_deficits'),('finishedBalances','finished_stock_balances'),
    ('finishedMovements','finished_stock_movements')) m(key,relation) loop
    execute format('insert into public.%1$I select r.* from jsonb_populate_recordset(null::public.%1$I,$1) r',mapping.relation) using state->mapping.key;
  end loop;
  if exists(select from public.order_items where user_id=owner_id and (coalesce(reserved_quantity,0)+production_quantity<>fulfilled_quantity
    or coalesce(returned_quantity,0)>fulfilled_quantity)) then raise exception 'INVALID_ALLOCATION_COUNTERS'; end if;
  if exists(select from public.order_items i where i.user_id=owner_id and not exists
    (select from public.orders o where o.user_id=owner_id and o.id::text=i.source_order_id and o.type='income'))
    then raise exception 'INVALID_ORDER_REFERENCE'; end if;
  if exists(select from public.orders o where o.user_id=owner_id and o.product_id is not null and not exists
    (select from public.saved_calculations p where p.id=o.product_id and p.user_id=owner_id)) then raise exception 'CROSS_OWNER_PRODUCT'; end if;
  if exists(select from public.orders o where o.user_id=owner_id and o.type='income' and not o.order_archived and
    o.cost is distinct from (select round(coalesce(sum(i.total_cost),0),2) from public.order_items i where i.user_id=owner_id and i.source_order_id=o.id::text and not coalesce(i.archived,false)))
    then raise exception 'ORDER_COST_SNAPSHOT_MISMATCH'; end if;
  -- JSON recipes have no relational FK: validate their material identities explicitly.
  for row_json in select recipe from public.calculation_items where user_id=owner_id union all
    select recipe_snapshot from public.production_events where user_id=owner_id union all
    select snapshot->'recipe' from public.order_items where user_id=owner_id and snapshot->'recipe'<>'null'::jsonb loop
    if row_json->>'version' is distinct from '1' or jsonb_typeof(row_json->'materials') is distinct from 'array'
      or jsonb_typeof(row_json->'non_material_unit_cost') is distinct from 'number'
      or (row_json->>'non_material_unit_cost')::numeric<0 or exists(select from jsonb_array_elements(row_json->'materials') m where
        jsonb_typeof(m->'grams_per_unit') is distinct from 'number' or (m->>'grams_per_unit')::numeric<=0
        or not exists(select from public.filament_variants v where v.user_id=owner_id and v.id::text=m->>'variant_id'))
      then raise exception 'INVALID_RECIPE_REFERENCE'; end if;
  end loop;
  update public.saved_calculations p set stock_quantity=b.quantity from public.finished_stock_balances b where p.user_id=owner_id and b.user_id=owner_id and p.id=b.product_id;
  update public.business_state_revisions set revision=current_revision+1,generation=current_generation+1 where user_id=owner_id;
  insert into public.business_operation_receipts(user_id,event_key,command,revision) values(owner_id,p_command->>'id',receipt,current_revision+1);
  return public.business_inventory_snapshot();
end $$;
revoke all on function public.business_restore_snapshot(bigint,jsonb,jsonb) from public,anon;
grant execute on function public.business_restore_snapshot(bigint,jsonb,jsonb) to authenticated;
commit;
