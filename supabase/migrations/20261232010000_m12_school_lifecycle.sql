alter table public.schools
  add column status text not null default 'active'
  check (status in ('active', 'suspended', 'terminated'));

create table public.school_lifecycle_audit (
  id uuid primary key default gen_random_uuid(),
  school_id uuid,
  school_name text not null,
  school_slug text not null,
  actor_user_id uuid references auth.users(id) on delete set null,
  action text not null check (action in ('school.suspended','school.reactivated','school.terminated','school.purged')),
  reason text not null check (length(btrim(reason)) between 1 and 2000),
  school_snapshot jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index school_lifecycle_audit_created_idx
  on public.school_lifecycle_audit(created_at desc);

create policy schools_read_platform_admin
  on public.schools for select to authenticated
  using (public.is_platform_admin());

create policy schools_update_platform_admin
  on public.schools for update to authenticated
  using (public.is_platform_admin())
  with check (public.is_platform_admin());

alter table public.school_lifecycle_audit enable row level security;
alter table public.school_lifecycle_audit force row level security;

create policy school_lifecycle_audit_platform_admin
  on public.school_lifecycle_audit for select to authenticated
  using (public.is_platform_admin());

revoke all on table public.school_lifecycle_audit
  from public, anon, authenticated;
grant select on public.school_lifecycle_audit to authenticated;
grant all on public.school_lifecycle_audit to service_role;

create or replace function public.suspend_school(
  p_school_id uuid,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_school public.schools%rowtype;
  v_reason text := btrim(p_reason);
begin
  if v_user_id is null then
    raise exception using errcode='28000', message='Authentication is required.';
  end if;
  if not private.is_platform_admin(v_user_id) then
    raise exception using errcode='42501', message='Only a platform administrator can suspend a school.';
  end if;
  if v_reason is null or length(v_reason) not between 1 and 2000 then
    raise exception using errcode='22023', message='A suspension reason is required.';
  end if;
  select * into v_school from public.schools where id=p_school_id;
  if not found then
    raise exception using errcode='P0002', message='School not found.';
  end if;

  update public.schools
  set status='terminated', updated_at=now()
  where id=p_school_id;

  update public.school_members
  set status='suspended'
  where school_id=p_school_id
    and status='active';

  insert into public.school_lifecycle_audit(
    school_id, school_name, school_slug, actor_user_id, action, reason, school_snapshot
  ) values (
    p_school_id, v_school.name, v_school.slug, v_user_id, 'school.suspended',
    v_reason, to_jsonb(v_school)
  );

  insert into public.audit_logs(school_id,actor_user_id,action,entity_type,entity_id,metadata)
  values (
    p_school_id,v_user_id,'school.suspended','school',p_school_id,
    jsonb_build_object('reason',v_reason)
  );
end;
$$;

revoke all on function public.suspend_school(uuid,text) from public, anon, authenticated;
grant execute on function public.suspend_school(uuid,text) to authenticated;

create or replace function public.reactivate_school(
  p_school_id uuid,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_school public.schools%rowtype;
  v_reason text := btrim(p_reason);
begin
  if v_user_id is null then
    raise exception using errcode='28000', message='Authentication is required.';
  end if;
  if not private.is_platform_admin(v_user_id) then
    raise exception using errcode='42501', message='Only a platform administrator can reactivate a school.';
  end if;
  if v_reason is null or length(v_reason) not between 1 and 2000 then
    raise exception using errcode='22023', message='A reactivation reason is required.';
  end if;
  select * into v_school from public.schools where id=p_school_id;
  if not found then
    raise exception using errcode='P0002', message='School not found.';
  end if;

  update public.schools
  set status='active', updated_at=now()
  where id=p_school_id;

  insert into public.school_lifecycle_audit(
    school_id, school_name, school_slug, actor_user_id, action, reason, school_snapshot
  ) values (
    p_school_id, v_school.name, v_school.slug, v_user_id, 'school.reactivated',
    v_reason, to_jsonb(v_school)
  );

  insert into public.audit_logs(school_id,actor_user_id,action,entity_type,entity_id,metadata)
  values (
    p_school_id,v_user_id,'school.reactivated','school',p_school_id,
    jsonb_build_object('reason',v_reason)
  );
end;
$$;

revoke all on function public.reactivate_school(uuid,text) from public, anon, authenticated;
grant execute on function public.reactivate_school(uuid,text) to authenticated;

create or replace function public.purge_school(
  p_school_id uuid,
  p_confirmation_name text,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_school public.schools%rowtype;
  v_reason text := btrim(p_reason);
begin
  if v_user_id is null then
    raise exception using errcode='28000', message='Authentication is required.';
  end if;
  if not private.is_platform_admin(v_user_id) then
    raise exception using errcode='42501', message='Only a platform administrator can permanently purge a school.';
  end if;
  select * into v_school from public.schools where id=p_school_id;
  if not found then
    raise exception using errcode='P0002', message='School not found.';
  end if;
  if v_school.status <> 'terminated' then
    raise exception using errcode='P0001', message='Suspend and terminate the school before permanent purge.';
  end if;
  if btrim(p_confirmation_name) <> v_school.name then
    raise exception using errcode='22023', message='The confirmation name does not match the school name.';
  end if;
  if v_reason is null or length(v_reason) not between 1 and 2000 then
    raise exception using errcode='22023', message='A purge reason is required.';
  end if;

  insert into public.school_lifecycle_audit(
    school_id, school_name, school_slug, actor_user_id, action, reason, school_snapshot
  ) values (
    p_school_id, v_school.name, v_school.slug, v_user_id, 'school.purged',
    v_reason,
    jsonb_build_object(
      'school', to_jsonb(v_school),
      'purged_at', now()
    )
  );

  delete from public.schools where id=p_school_id;
end;
$$;

revoke all on function public.purge_school(uuid,text,text) from public, anon, authenticated;
grant execute on function public.purge_school(uuid,text,text) to authenticated;

grant select(status) on public.schools to authenticated;
