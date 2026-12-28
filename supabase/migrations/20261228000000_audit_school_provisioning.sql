create or replace function public.create_school(
  p_name text,
  p_slug text,
  p_initial_admin_user_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_school_id uuid;
  v_name text := btrim(p_name);
  v_slug text := lower(btrim(p_slug));
begin
  if v_user_id is null then
    raise exception using errcode = '28000', message = 'Authentication is required to create a school.';
  end if;

  if not private.is_platform_admin(v_user_id) then
    raise exception using errcode = '42501', message = 'Only a platform administrator can create a school.';
  end if;

  if p_initial_admin_user_id is null
     or not exists (
       select 1 from public.profiles where id = p_initial_admin_user_id
     ) then
    raise exception using errcode = '22023', message = 'The initial school administrator must have an existing account.';
  end if;

  if v_name is null or length(v_name) not between 1 and 160 then
    raise exception using errcode = '22023', message = 'School name must be between 1 and 160 characters.';
  end if;

  if v_slug is null or length(v_slug) > 80 or v_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then
    raise exception using errcode = '22023', message = 'School slug must contain lowercase letters, numbers and single hyphens.';
  end if;

  insert into public.schools (name, slug)
  values (v_name, v_slug)
  returning id into v_school_id;

  insert into public.school_members (school_id, user_id, status)
  values (v_school_id, p_initial_admin_user_id, 'active');

  insert into public.roles (school_id, key, name, is_system)
  values
    (v_school_id, 'school_admin', 'School Administrator', true),
    (v_school_id, 'teacher', 'Teacher', true),
    (v_school_id, 'bursar', 'Bursar / Accountant', true),
    (v_school_id, 'parent', 'Parent / Guardian', true),
    (v_school_id, 'learner', 'Learner / Student', true);

  insert into public.user_role_assignments (school_id, user_id, role_id)
  select v_school_id, p_initial_admin_user_id, role.id
  from public.roles as role
  where role.school_id = v_school_id
    and role.key = 'school_admin';

  insert into public.audit_logs (
    school_id,
    actor_user_id,
    action,
    entity_type,
    entity_id,
    metadata
  ) values (
    v_school_id,
    v_user_id,
    'school.created',
    'school',
    v_school_id,
    jsonb_build_object(
      'school_name', v_name,
      'school_slug', v_slug,
      'initial_admin_user_id', p_initial_admin_user_id
    )
  );

  return v_school_id;
end;
$$;
