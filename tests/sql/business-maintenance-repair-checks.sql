-- Run only in a disposable orders_checks_* database, after the repair migration.
-- This transaction rolls back; it also works on a DB that applied the old migration.
begin;
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
do $$
declare bundle jsonb; restored jsonb; bad jsonb; head_id text; cost_sum numeric; item_count integer; caught boolean:=false;
begin
  if current_database() not like 'orders_checks_%' then raise exception 'Disposable test database required'; end if;
  bundle:=public.business_database_snapshot();
  select o->>'id' into head_id from jsonb_array_elements(bundle->'orders') o
    where o->>'type'='income' and not coalesce((o->>'order_archived')::boolean,false)
      and exists(select from jsonb_array_elements(bundle#>'{business,orderItems}') i where i->>'source_order_id'=o->>'id' and not coalesce((i->>'archived')::boolean,false)) limit 1;
  if head_id is null then raise exception 'Active income fixture required'; end if;
  bundle:=jsonb_set(bundle,'{business,orderItems}',(select jsonb_agg(case when i->>'source_order_id'=head_id and not coalesce((i->>'archived')::boolean,false)
    then i||jsonb_build_object('total_cost',0.015,'unit_cost',0.015/(i->>'quantity')::numeric) else i end) from jsonb_array_elements(bundle#>'{business,orderItems}') i));
  select round(sum((i->>'total_cost')::numeric),2),count(*) into cost_sum,item_count from jsonb_array_elements(bundle#>'{business,orderItems}') i
    where i->>'source_order_id'=head_id and not coalesce((i->>'archived')::boolean,false);
  bundle:=jsonb_set(bundle,'{orders}',(select jsonb_agg(case when o->>'id'=head_id then o||jsonb_build_object('cost',cost_sum) else o end) from jsonb_array_elements(bundle->'orders') o));
  restored:=public.business_restore_snapshot((bundle#>>'{business,revision}')::bigint,
    jsonb_build_object('kind','restoreBusinessSnapshot','id','additive-repair-fractional','generation',bundle#>'{business,generation}','occurredAt','2026-10-03T12:00:00Z'),bundle);
  if (select count(*) from jsonb_array_elements(restored->'orderItems') i where i->>'source_order_id'=head_id
    and not coalesce((i->>'archived')::boolean,false) and (i->>'total_cost')::numeric=0.015)<>item_count then raise exception 'Fractional basis changed'; end if;
  bundle:=public.business_database_snapshot();
  if (select (o->>'cost')::numeric from jsonb_array_elements(bundle->'orders') o where o->>'id'=head_id)<>cost_sum then raise exception 'Wrong rounded aggregate'; end if;
  bad:=jsonb_set(bundle,'{orders}',(select jsonb_agg(case when o->>'id'=head_id then o||jsonb_build_object('cost',cost_sum+0.01) else o end) from jsonb_array_elements(bundle->'orders') o));
  begin
    perform public.business_restore_snapshot((bundle#>>'{business,revision}')::bigint,
      jsonb_build_object('kind','restoreBusinessSnapshot','id','additive-repair-wrong-head','generation',bundle#>'{business,generation}','occurredAt','2026-10-03T12:00:00Z'),bad);
  exception when others then
    if sqlerrm not like '%ORDER_COST_SNAPSHOT_MISMATCH%' then raise; end if;
    caught:=true;
  end;
  if not caught then raise exception 'Corrupted aggregate accepted'; end if;
  if public.business_database_snapshot() is distinct from bundle then raise exception 'Rejected restore changed DB'; end if;
  raise notice 'Additive maintenance repair checks passed: 4 assertions';
end $$;
rollback;
