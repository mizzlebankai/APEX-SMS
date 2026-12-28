alter table public.schools
  add column address text,
  add column region text,
  add column contact_email text,
  add column contact_phone text,
  add column website_url text,
  add column logo_url text;

alter table public.profiles
  add column email text;

update public.profiles as profile
set email = lower(auth_user.email)
from auth.users as auth_user
where auth_user.id = profile.id
  and auth_user.email is not null;

create index profiles_email_idx on public.profiles(email);

create or replace function private.handle_auth_user_created()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, email)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    lower(new.email)
  )
  on conflict (id) do update
    set email = excluded.email;
  return new;
end;
$$;

create or replace function private.handle_auth_user_email_updated()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles
  set email = lower(new.email),
      updated_at = now()
  where id = new.id;
  return new;
end;
$$;

revoke all on function private.handle_auth_user_email_updated() from public, anon, authenticated;

create trigger on_auth_user_email_updated
  after update of email on auth.users
  for each row
  when (old.email is distinct from new.email)
  execute function private.handle_auth_user_email_updated();

create or replace function private.activate_invited_school_memberships()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  with activated_memberships as (
    update public.school_members
    set status = 'active'
    where user_id = new.id
      and status = 'invited'
    returning school_id, user_id
  )
  insert into public.audit_logs (
    school_id, actor_user_id, action, entity_type, entity_id, metadata
  )
  select
    school_id,
    new.id,
    'member.activated',
    'school_member',
    user_id,
    jsonb_build_object('status', 'active', 'source', 'email_confirmation')
  from activated_memberships;

  return new;
end;
$$;

revoke all on function private.activate_invited_school_memberships() from public, anon, authenticated;

create trigger on_auth_user_confirmed
  after update of email_confirmed_at on auth.users
  for each row
  when (old.email_confirmed_at is null and new.email_confirmed_at is not null)
  execute function private.activate_invited_school_memberships();

create table public.academic_years (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 80),
  starts_on date not null,
  ends_on date not null,
  is_current boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  unique (school_id, name),
  check (ends_on >= starts_on)
);

create unique index academic_years_single_current_idx
  on public.academic_years(school_id)
  where is_current;

create table public.academic_terms (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  academic_year_id uuid not null,
  name text not null check (length(btrim(name)) between 1 and 80),
  position smallint not null check (position between 1 and 3),
  starts_on date not null,
  ends_on date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (school_id, academic_year_id)
    references public.academic_years(school_id, id) on delete cascade,
  unique (school_id, id),
  unique (school_id, academic_year_id, position),
  unique (school_id, academic_year_id, name),
  check (ends_on >= starts_on)
);

create table public.class_levels (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 80),
  position integer not null check (position > 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  unique (school_id, position)
);

create unique index class_levels_school_name_idx
  on public.class_levels(school_id, lower(name));

create table public.class_streams (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  class_level_id uuid not null,
  name text not null check (length(btrim(name)) between 1 and 80),
  position integer not null default 1 check (position > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (school_id, class_level_id)
    references public.class_levels(school_id, id) on delete cascade,
  unique (school_id, id),
  unique (school_id, class_level_id, position)
);

create unique index class_streams_level_name_idx
  on public.class_streams(school_id, class_level_id, lower(name));

create table public.grading_schemes (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 100),
  maximum_score numeric(8, 2) not null check (maximum_score > 0),
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  unique (school_id, name)
);

create unique index grading_schemes_single_default_idx
  on public.grading_schemes(school_id)
  where is_default;

create table public.grading_bands (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  grading_scheme_id uuid not null,
  grade text not null check (length(btrim(grade)) between 1 and 20),
  label text not null check (length(btrim(label)) between 1 and 100),
  minimum_score numeric(8, 2) not null check (minimum_score >= 0),
  position integer not null check (position > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (school_id, grading_scheme_id)
    references public.grading_schemes(school_id, id) on delete cascade,
  unique (school_id, id),
  unique (school_id, grading_scheme_id, position),
  unique (school_id, grading_scheme_id, minimum_score)
);

create unique index grading_bands_grade_idx
  on public.grading_bands(school_id, grading_scheme_id, lower(grade));

create or replace function private.validate_academic_term()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_year_start date;
  v_year_end date;
begin
  select starts_on, ends_on
  into v_year_start, v_year_end
  from public.academic_years
  where school_id = new.school_id
    and id = new.academic_year_id
  for update;

  if not found then
    raise exception using errcode = '23503', message = 'Academic year does not belong to this school.';
  end if;

  if new.starts_on < v_year_start or new.ends_on > v_year_end then
    raise exception using errcode = '23514', message = 'Academic terms must fall within their academic year.';
  end if;

  if exists (
    select 1
    from public.academic_terms as term
    where term.school_id = new.school_id
      and term.academic_year_id = new.academic_year_id
      and term.id <> new.id
      and daterange(term.starts_on, term.ends_on, '[]')
          && daterange(new.starts_on, new.ends_on, '[]')
  ) then
    raise exception using errcode = '23514', message = 'Academic terms cannot overlap.';
  end if;

  return new;
end;
$$;

create trigger academic_terms_validate_dates
  before insert or update on public.academic_terms
  for each row execute function private.validate_academic_term();

create or replace function private.validate_academic_year_dates()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (
    select 1
    from public.academic_terms as term
    where term.school_id = new.school_id
      and term.academic_year_id = new.id
      and (term.starts_on < new.starts_on or term.ends_on > new.ends_on)
  ) then
    raise exception using errcode = '23514', message = 'Academic year dates must contain all of its terms.';
  end if;

  return new;
end;
$$;

create trigger academic_years_validate_dates
  before update of starts_on, ends_on on public.academic_years
  for each row execute function private.validate_academic_year_dates();

create or replace function private.validate_grading_band()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_maximum_score numeric(8, 2);
  v_next_minimum numeric(8, 2);
begin
  select maximum_score
  into v_maximum_score
  from public.grading_schemes
  where school_id = new.school_id
    and id = new.grading_scheme_id
  for update;

  if not found then
    raise exception using errcode = '23503', message = 'Grading scheme does not belong to this school.';
  end if;

  if new.minimum_score > v_maximum_score then
    raise exception using errcode = '23514', message = 'Grade thresholds cannot exceed the scheme maximum score.';
  end if;

  if new.position = 1 and new.minimum_score <> 0 then
    raise exception using errcode = '23514', message = 'The first grade threshold must start at zero.';
  end if;

  select min(minimum_score)
  into v_next_minimum
  from public.grading_bands
  where school_id = new.school_id
    and grading_scheme_id = new.grading_scheme_id
    and id <> new.id
    and position > new.position;

  if v_next_minimum is not null and new.minimum_score >= v_next_minimum then
    raise exception using errcode = '23514', message = 'Grade thresholds must increase with their position.';
  end if;

  if exists (
    select 1
    from public.grading_bands as band
    where band.school_id = new.school_id
      and band.grading_scheme_id = new.grading_scheme_id
      and band.id <> new.id
      and band.position < new.position
      and band.minimum_score >= new.minimum_score
  ) then
    raise exception using errcode = '23514', message = 'Grade thresholds must increase with their position.';
  end if;

  return new;
end;
$$;

create trigger grading_bands_validate_thresholds
  before insert or update on public.grading_bands
  for each row execute function private.validate_grading_band();

create or replace function private.validate_grading_scheme()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (
    select 1
    from public.grading_bands as band
    where band.school_id = new.school_id
      and band.grading_scheme_id = new.id
      and band.minimum_score > new.maximum_score
  ) then
    raise exception using errcode = '23514', message = 'Grading scheme maximum score cannot be lower than an existing grade threshold.';
  end if;

  return new;
end;
$$;

create trigger grading_schemes_validate_maximum
  before update of maximum_score on public.grading_schemes
  for each row execute function private.validate_grading_scheme();

create trigger academic_years_touch_updated_at
  before update on public.academic_years
  for each row execute function private.touch_updated_at();
create trigger academic_terms_touch_updated_at
  before update on public.academic_terms
  for each row execute function private.touch_updated_at();
create trigger class_levels_touch_updated_at
  before update on public.class_levels
  for each row execute function private.touch_updated_at();
create trigger class_streams_touch_updated_at
  before update on public.class_streams
  for each row execute function private.touch_updated_at();
create trigger grading_schemes_touch_updated_at
  before update on public.grading_schemes
  for each row execute function private.touch_updated_at();
create trigger grading_bands_touch_updated_at
  before update on public.grading_bands
  for each row execute function private.touch_updated_at();

revoke all on function private.validate_academic_term() from public, anon, authenticated;
revoke all on function private.validate_academic_year_dates() from public, anon, authenticated;
revoke all on function private.validate_grading_band() from public, anon, authenticated;
revoke all on function private.validate_grading_scheme() from public, anon, authenticated;

create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_platform_admin((select auth.uid()));
$$;

create or replace function public.has_school_permission(
  p_school_id uuid,
  p_permission_key text
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_school_permission(p_school_id, p_permission_key);
$$;

revoke all on function public.is_platform_admin() from public, anon, authenticated;
revoke all on function public.has_school_permission(uuid, text) from public, anon, authenticated;
grant execute on function public.is_platform_admin() to authenticated;
grant execute on function public.has_school_permission(uuid, text) to authenticated;

create or replace function public.assign_school_member(
  p_school_id uuid,
  p_user_id uuid,
  p_role_key text,
  p_status text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_id uuid := auth.uid();
  v_role_id uuid;
  v_had_admin_role boolean;
  v_email_confirmed_at timestamptz;
begin
  if v_actor_id is null then
    raise exception using errcode = '28000', message = 'Authentication is required.';
  end if;

  if p_status is null or p_status not in ('invited', 'active') then
    raise exception using errcode = '22023', message = 'Membership status must be invited or active.';
  end if;

  if p_role_key is null then
    raise exception using errcode = '22023', message = 'A school role is required.';
  end if;

  if not private.has_school_permission(p_school_id, 'members.manage') then
    raise exception using errcode = '42501', message = 'School member management permission is required.';
  end if;

  perform 1
  from public.schools
  where id = p_school_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'The school was not found.';
  end if;

  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception using errcode = '22023', message = 'The user must have an existing account.';
  end if;

  select email_confirmed_at
  into v_email_confirmed_at
  from auth.users
  where id = p_user_id;

  if not found then
    raise exception using errcode = '22023', message = 'The user must have an existing account.';
  end if;

  if p_status = 'active' and v_email_confirmed_at is null then
    raise exception using errcode = '22023', message = 'The user must confirm their email before becoming an active school member.';
  end if;

  if p_status = 'invited' and v_email_confirmed_at is not null then
    raise exception using errcode = '22023', message = 'Only an unconfirmed user can be assigned an invited membership.';
  end if;

  select id into v_role_id
  from public.roles
  where school_id = p_school_id
    and key = p_role_key;

  if not found then
    raise exception using errcode = '22023', message = 'The selected role does not exist in this school.';
  end if;

  if p_role_key = 'school_admin'
     and not private.has_school_permission(p_school_id, 'school.manage') then
    raise exception using errcode = '42501', message = 'Only a school administrator can assign the administrator role.';
  end if;

  select exists (
    select 1
    from public.user_role_assignments as assignment
    join public.roles as role
      on role.school_id = assignment.school_id
      and role.id = assignment.role_id
    where assignment.school_id = p_school_id
      and assignment.user_id = p_user_id
      and role.key = 'school_admin'
      and role.is_system
  ) into v_had_admin_role;

  if v_had_admin_role
     and (p_role_key <> 'school_admin' or p_status <> 'active')
     and not exists (
       select 1
       from public.school_members as member
       join public.user_role_assignments as assignment
         on assignment.school_id = member.school_id
         and assignment.user_id = member.user_id
       join public.roles as role
         on role.school_id = assignment.school_id
         and role.id = assignment.role_id
       where member.school_id = p_school_id
         and member.user_id <> p_user_id
         and member.status = 'active'
         and role.key = 'school_admin'
         and role.is_system
     ) then
    raise exception using errcode = '23514', message = 'A school must retain at least one active school administrator.';
  end if;

  insert into public.school_members (school_id, user_id, status)
  values (p_school_id, p_user_id, p_status)
  on conflict (school_id, user_id)
  do update set status = excluded.status;

  delete from public.user_role_assignments
  where school_id = p_school_id
    and user_id = p_user_id;

  insert into public.user_role_assignments (school_id, user_id, role_id)
  values (p_school_id, p_user_id, v_role_id);

  insert into public.audit_logs (
    school_id, actor_user_id, action, entity_type, entity_id, metadata
  ) values (
    p_school_id,
    v_actor_id,
    case when p_status = 'invited' then 'member.invited' else 'member.role_assigned' end,
    'school_member',
    p_user_id,
    jsonb_build_object('role_key', p_role_key, 'status', p_status)
  );
end;
$$;

create or replace function public.set_school_member_status(
  p_school_id uuid,
  p_user_id uuid,
  p_status text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_id uuid := auth.uid();
  v_is_admin boolean;
  v_email_confirmed_at timestamptz;
begin
  if v_actor_id is null then
    raise exception using errcode = '28000', message = 'Authentication is required.';
  end if;

  if p_status is null or p_status not in ('active', 'suspended') then
    raise exception using errcode = '22023', message = 'Membership status must be active or suspended.';
  end if;

  if not private.has_school_permission(p_school_id, 'members.manage') then
    raise exception using errcode = '42501', message = 'School member management permission is required.';
  end if;

  perform 1
  from public.schools
  where id = p_school_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'The school was not found.';
  end if;

  if p_status = 'active' then
    select email_confirmed_at
    into v_email_confirmed_at
    from auth.users
    where id = p_user_id;

    if not found then
      raise exception using errcode = 'P0002', message = 'The school member was not found.';
    end if;

    if v_email_confirmed_at is null then
      raise exception using errcode = '22023', message = 'The user must confirm their email before becoming an active school member.';
    end if;
  end if;

  select exists (
    select 1
    from public.user_role_assignments as assignment
    join public.roles as role
      on role.school_id = assignment.school_id
      and role.id = assignment.role_id
    where assignment.school_id = p_school_id
      and assignment.user_id = p_user_id
      and role.key = 'school_admin'
      and role.is_system
  ) into v_is_admin;

  if v_is_admin
     and p_status = 'suspended'
     and not exists (
       select 1
       from public.school_members as member
       join public.user_role_assignments as assignment
         on assignment.school_id = member.school_id
         and assignment.user_id = member.user_id
       join public.roles as role
         on role.school_id = assignment.school_id
         and role.id = assignment.role_id
       where member.school_id = p_school_id
         and member.user_id <> p_user_id
         and member.status = 'active'
         and role.key = 'school_admin'
         and role.is_system
     ) then
    raise exception using errcode = '23514', message = 'A school must retain at least one active school administrator.';
  end if;

  update public.school_members
  set status = p_status
  where school_id = p_school_id
    and user_id = p_user_id;

  if not found then
    raise exception using errcode = 'P0002', message = 'The school member was not found.';
  end if;

  insert into public.audit_logs (
    school_id, actor_user_id, action, entity_type, entity_id, metadata
  ) values (
    p_school_id,
    v_actor_id,
    case when p_status = 'suspended' then 'member.suspended' else 'member.activated' end,
    'school_member',
    p_user_id,
    jsonb_build_object('status', p_status)
  );
end;
$$;

revoke all on function public.assign_school_member(uuid, uuid, text, text) from public, anon, authenticated;
revoke all on function public.set_school_member_status(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.assign_school_member(uuid, uuid, text, text) to authenticated;
grant execute on function public.set_school_member_status(uuid, uuid, text) to authenticated;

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
  v_initial_admin_status text;
  v_name text := btrim(p_name);
  v_slug text := lower(btrim(p_slug));
begin
  if v_user_id is null then
    raise exception using errcode = '28000', message = 'Authentication is required to create a school.';
  end if;

  if not private.is_platform_admin(v_user_id) then
    raise exception using errcode = '42501', message = 'Only a platform administrator can create a school.';
  end if;

  select case
    when email_confirmed_at is null then 'invited'
    else 'active'
  end
  into v_initial_admin_status
  from auth.users
  where id = p_initial_admin_user_id;

  if not found or p_initial_admin_user_id is null then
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
  values (v_school_id, p_initial_admin_user_id, v_initial_admin_status);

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

  insert into public.class_levels (school_id, name, position)
  values
    (v_school_id, 'KG1', 1),
    (v_school_id, 'KG2', 2),
    (v_school_id, 'Primary 1', 3),
    (v_school_id, 'Primary 2', 4),
    (v_school_id, 'Primary 3', 5),
    (v_school_id, 'Primary 4', 6),
    (v_school_id, 'Primary 5', 7),
    (v_school_id, 'Primary 6', 8),
    (v_school_id, 'JHS 1', 9),
    (v_school_id, 'JHS 2', 10),
    (v_school_id, 'JHS 3', 11);

  insert into public.audit_logs (
    school_id, actor_user_id, action, entity_type, entity_id, metadata
  ) values (
    v_school_id,
    v_user_id,
    'school.created',
    'school',
    v_school_id,
    jsonb_build_object(
      'school_name', v_name,
      'school_slug', v_slug,
      'initial_admin_user_id', p_initial_admin_user_id,
      'initial_admin_status', v_initial_admin_status
    )
  );

  return v_school_id;
end;
$$;

revoke all on function public.create_school(text, text, uuid) from public, anon, authenticated;
grant execute on function public.create_school(text, text, uuid) to authenticated;

create or replace function public.save_academic_year(
  p_school_id uuid,
  p_academic_year_id uuid,
  p_name text,
  p_starts_on date,
  p_ends_on date,
  p_is_current boolean,
  p_terms jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_id uuid := auth.uid();
  v_academic_year_id uuid := p_academic_year_id;
  v_term record;
  v_expected_position integer := 1;
  v_previous_end date;
begin
  if v_actor_id is null then
    raise exception using errcode = '28000', message = 'Authentication is required.';
  end if;

  if not private.has_school_permission(p_school_id, 'school.manage') then
    raise exception using errcode = '42501', message = 'School management permission is required.';
  end if;

  if p_name is null or length(btrim(p_name)) not between 1 and 80 then
    raise exception using errcode = '22023', message = 'Academic year name must be between 1 and 80 characters.';
  end if;

  if p_starts_on is null or p_ends_on is null or p_ends_on < p_starts_on then
    raise exception using errcode = '22023', message = 'Academic year end date must be on or after its start date.';
  end if;

  if p_is_current is null
     or jsonb_typeof(p_terms) is distinct from 'array'
     or jsonb_array_length(p_terms) <> 3 then
    raise exception using errcode = '22023', message = 'An academic year requires exactly three named terms.';
  end if;

  for v_term in
    select *
    from jsonb_to_recordset(p_terms) as terms(
      position integer,
      name text,
      starts_on date,
      ends_on date
    )
    order by terms.position
  loop
    if v_term.position is distinct from v_expected_position
       or v_term.name is null
       or length(btrim(v_term.name)) not between 1 and 80
       or v_term.starts_on is null
       or v_term.ends_on is null
       or v_term.ends_on < v_term.starts_on
       or v_term.starts_on < p_starts_on
       or v_term.ends_on > p_ends_on then
      raise exception using errcode = '22023', message = 'Each term must be named, ordered, and contained within its academic year.';
    end if;

    if v_previous_end is not null and v_term.starts_on <= v_previous_end then
      raise exception using errcode = '22023', message = 'Academic terms must not overlap.';
    end if;

    v_previous_end := v_term.ends_on;
    v_expected_position := v_expected_position + 1;
  end loop;

  if v_expected_position <> 4 then
    raise exception using errcode = '22023', message = 'Academic terms must have positions 1, 2, and 3.';
  end if;

  if v_academic_year_id is not null then
    perform 1
    from public.academic_years
    where school_id = p_school_id
      and id = v_academic_year_id
    for update;

    if not found then
      raise exception using errcode = 'P0002', message = 'The academic year was not found for this school.';
    end if;

    delete from public.academic_terms
    where school_id = p_school_id
      and academic_year_id = v_academic_year_id;
  end if;

  if p_is_current then
    update public.academic_years
    set is_current = false
    where school_id = p_school_id
      and is_current
      and id is distinct from v_academic_year_id;
  end if;

  if v_academic_year_id is null then
    insert into public.academic_years (
      school_id, name, starts_on, ends_on, is_current
    ) values (
      p_school_id, btrim(p_name), p_starts_on, p_ends_on, p_is_current
    )
    returning id into v_academic_year_id;
  else
    update public.academic_years
    set name = btrim(p_name),
        starts_on = p_starts_on,
        ends_on = p_ends_on,
        is_current = p_is_current
    where school_id = p_school_id
      and id = v_academic_year_id;
  end if;

  insert into public.academic_terms (
    school_id, academic_year_id, name, position, starts_on, ends_on
  )
  select
    p_school_id,
    v_academic_year_id,
    btrim(terms.name),
    terms.position,
    terms.starts_on,
    terms.ends_on
  from jsonb_to_recordset(p_terms) as terms(
    position integer,
    name text,
    starts_on date,
    ends_on date
  )
  order by terms.position;

  insert into public.audit_logs (
    school_id, actor_user_id, action, entity_type, entity_id, metadata
  ) values (
    p_school_id,
    v_actor_id,
    case when p_academic_year_id is null then 'academic_year.created' else 'academic_year.updated' end,
    'academic_year',
    v_academic_year_id,
    jsonb_build_object('name', btrim(p_name), 'term_count', 3, 'is_current', p_is_current)
  );

  return v_academic_year_id;
end;
$$;

revoke all on function public.save_academic_year(uuid, uuid, text, date, date, boolean, jsonb)
  from public, anon, authenticated;
grant execute on function public.save_academic_year(uuid, uuid, text, date, date, boolean, jsonb)
  to authenticated;

create or replace function public.set_default_grading_scheme(
  p_school_id uuid,
  p_grading_scheme_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_id uuid := auth.uid();
begin
  if v_actor_id is null then
    raise exception using errcode = '28000', message = 'Authentication is required.';
  end if;

  if not private.has_school_permission(p_school_id, 'school.manage') then
    raise exception using errcode = '42501', message = 'School management permission is required.';
  end if;

  perform 1
  from public.schools
  where id = p_school_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'The school was not found.';
  end if;

  perform 1
  from public.grading_schemes
  where school_id = p_school_id
    and id = p_grading_scheme_id;
  if not found then
    raise exception using errcode = 'P0002', message = 'The grading scheme was not found for this school.';
  end if;

  update public.grading_schemes
  set is_default = false
  where school_id = p_school_id
    and is_default;

  update public.grading_schemes
  set is_default = true
  where school_id = p_school_id
    and id = p_grading_scheme_id;

  insert into public.audit_logs (
    school_id, actor_user_id, action, entity_type, entity_id, metadata
  ) values (
    p_school_id,
    v_actor_id,
    'grading_scheme.default_changed',
    'grading_scheme',
    p_grading_scheme_id,
    jsonb_build_object('is_default', true)
  );
end;
$$;

revoke all on function public.set_default_grading_scheme(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.set_default_grading_scheme(uuid, uuid)
  to authenticated;

alter table public.academic_years enable row level security;
alter table public.academic_years force row level security;
alter table public.academic_terms enable row level security;
alter table public.academic_terms force row level security;
alter table public.class_levels enable row level security;
alter table public.class_levels force row level security;
alter table public.class_streams enable row level security;
alter table public.class_streams force row level security;
alter table public.grading_schemes enable row level security;
alter table public.grading_schemes force row level security;
alter table public.grading_bands enable row level security;
alter table public.grading_bands force row level security;

create policy academic_years_read_member
  on public.academic_years for select to authenticated
  using (private.is_active_school_member(school_id));
create policy academic_years_manage
  on public.academic_years for all to authenticated
  using (private.has_school_permission(school_id, 'school.manage'))
  with check (private.has_school_permission(school_id, 'school.manage'));

create policy academic_terms_read_member
  on public.academic_terms for select to authenticated
  using (private.is_active_school_member(school_id));
create policy academic_terms_manage
  on public.academic_terms for all to authenticated
  using (private.has_school_permission(school_id, 'school.manage'))
  with check (private.has_school_permission(school_id, 'school.manage'));

create policy class_levels_read_member
  on public.class_levels for select to authenticated
  using (private.is_active_school_member(school_id));
create policy class_levels_manage
  on public.class_levels for all to authenticated
  using (private.has_school_permission(school_id, 'school.manage'))
  with check (private.has_school_permission(school_id, 'school.manage'));

create policy class_streams_read_member
  on public.class_streams for select to authenticated
  using (private.is_active_school_member(school_id));
create policy class_streams_manage
  on public.class_streams for all to authenticated
  using (private.has_school_permission(school_id, 'school.manage'))
  with check (private.has_school_permission(school_id, 'school.manage'));

create policy grading_schemes_read_member
  on public.grading_schemes for select to authenticated
  using (private.is_active_school_member(school_id));
create policy grading_schemes_manage
  on public.grading_schemes for all to authenticated
  using (private.has_school_permission(school_id, 'school.manage'))
  with check (private.has_school_permission(school_id, 'school.manage'));

create policy grading_bands_read_member
  on public.grading_bands for select to authenticated
  using (private.is_active_school_member(school_id));
create policy grading_bands_manage
  on public.grading_bands for all to authenticated
  using (private.has_school_permission(school_id, 'school.manage'))
  with check (private.has_school_permission(school_id, 'school.manage'));

drop policy profiles_read_self_or_school_admin on public.profiles;
create policy profiles_read_self_or_school_admin
  on public.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or exists (
      select 1
      from public.school_members as member
      where member.user_id = profiles.id
        and (
          private.has_school_permission(member.school_id, 'members.read')
          or private.has_school_permission(member.school_id, 'members.manage')
        )
    )
  );

drop policy school_members_read_self_or_admin on public.school_members;
create policy school_members_read_self_or_admin
  on public.school_members for select to authenticated
  using (
    user_id = (select auth.uid())
    or private.has_school_permission(school_id, 'members.read')
    or private.has_school_permission(school_id, 'members.manage')
  );

drop policy user_role_assignments_read_self_or_admin on public.user_role_assignments;
create policy user_role_assignments_read_self_or_admin
  on public.user_role_assignments for select to authenticated
  using (
    user_id = (select auth.uid())
    or private.has_school_permission(school_id, 'members.read')
    or private.has_school_permission(school_id, 'members.manage')
  );

revoke all on public.academic_years, public.academic_terms, public.class_levels,
  public.class_streams, public.grading_schemes, public.grading_bands
  from public, anon, authenticated;

grant select, insert, update, delete on public.academic_years,
  public.academic_terms, public.class_levels, public.class_streams,
  public.grading_schemes, public.grading_bands to authenticated;

grant update (name, slug, address, region, contact_email, contact_phone, website_url, logo_url)
  on public.schools to authenticated;

revoke insert, update (status) on public.school_members from authenticated;
revoke insert, delete on public.user_role_assignments from authenticated;

grant all on public.academic_years, public.academic_terms, public.class_levels,
  public.class_streams, public.grading_schemes, public.grading_bands
  to service_role;
