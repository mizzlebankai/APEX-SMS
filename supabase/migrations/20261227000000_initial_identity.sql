create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;
alter default privileges in schema public
  revoke all on tables from anon, authenticated;
alter default privileges in schema public
  revoke execute on functions from public, anon, authenticated;

create table public.schools (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 160),
  slug text not null unique
    check (length(slug) <= 80 and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.school_members (
  school_id uuid not null references public.schools(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'invited'
    check (status in ('invited', 'active', 'suspended')),
  created_at timestamptz not null default now(),
  primary key (school_id, user_id)
);

create table public.roles (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  key text not null check (key ~ '^[a-z][a-z0-9_]*$'),
  name text not null check (length(btrim(name)) between 1 and 100),
  is_system boolean not null default false,
  created_at timestamptz not null default now(),
  unique (school_id, key),
  unique (school_id, id)
);

create table public.permissions (
  key text primary key check (key ~ '^[a-z][a-z0-9_.]*$'),
  description text not null
);

create table public.role_permissions (
  school_id uuid not null,
  role_id uuid not null,
  permission_key text not null references public.permissions(key) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (school_id, role_id, permission_key),
  foreign key (school_id, role_id)
    references public.roles(school_id, id) on delete cascade
);

create table public.user_role_assignments (
  school_id uuid not null,
  user_id uuid not null,
  role_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (school_id, user_id, role_id),
  foreign key (school_id, user_id)
    references public.school_members(school_id, user_id) on delete cascade,
  foreign key (school_id, role_id)
    references public.roles(school_id, id) on delete cascade
);

create table public.platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  actor_user_id uuid references auth.users(id) on delete set null,
  action text not null check (length(btrim(action)) > 0),
  entity_type text not null check (length(btrim(entity_type)) > 0),
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index school_members_user_status_idx
  on public.school_members(user_id, status);
create index user_role_assignments_user_idx
  on public.user_role_assignments(school_id, user_id);
create index audit_logs_school_created_at_idx
  on public.audit_logs(school_id, created_at desc);

insert into public.permissions (key, description) values
  ('school.manage', 'Manage the school profile and core settings.'),
  ('members.read', 'View school members and their profiles.'),
  ('members.manage', 'Invite, suspend and assign roles to school members.'),
  ('roles.manage', 'Create custom roles and manage role permissions.'),
  ('audit.read', 'Review school audit history.')
on conflict (key) do nothing;

create or replace function private.handle_auth_user_created()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function private.handle_auth_user_created() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_auth_user_created();

create or replace function private.is_active_school_member(p_school_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.school_members as member
    where member.school_id = p_school_id
      and member.user_id = (select auth.uid())
      and member.status = 'active'
  );
$$;

create or replace function private.has_school_permission(
  p_school_id uuid,
  p_permission_key text
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.school_members as member
    join public.user_role_assignments as assignment
      on assignment.school_id = member.school_id
      and assignment.user_id = member.user_id
    join public.roles as role
      on role.school_id = assignment.school_id
      and role.id = assignment.role_id
    where member.school_id = p_school_id
      and member.user_id = (select auth.uid())
      and member.status = 'active'
      and (
        (role.key = 'school_admin' and role.is_system)
        or exists (
          select 1
          from public.role_permissions as role_permission
          where role_permission.school_id = role.school_id
            and role_permission.role_id = role.id
            and role_permission.permission_key = p_permission_key
        )
      )
  );
$$;

revoke all on function private.is_active_school_member(uuid) from public, anon, authenticated;
revoke all on function private.has_school_permission(uuid, text) from public, anon, authenticated;
grant execute on function private.is_active_school_member(uuid) to authenticated;
grant execute on function private.has_school_permission(uuid, text) to authenticated;

create or replace function private.is_platform_admin(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.platform_admins as platform_admin
    where platform_admin.user_id = p_user_id
  );
$$;

revoke all on function private.is_platform_admin(uuid) from public, anon, authenticated;

create or replace function private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function private.touch_updated_at() from public, anon, authenticated;

create trigger schools_touch_updated_at
  before update on public.schools
  for each row execute function private.touch_updated_at();
create trigger profiles_touch_updated_at
  before update on public.profiles
  for each row execute function private.touch_updated_at();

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

  return v_school_id;
end;
$$;

revoke all on function public.create_school(text, text, uuid) from public, anon, authenticated;
grant execute on function public.create_school(text, text, uuid) to authenticated;

alter table public.schools enable row level security;
alter table public.schools force row level security;
alter table public.profiles enable row level security;
alter table public.profiles force row level security;
alter table public.school_members enable row level security;
alter table public.school_members force row level security;
alter table public.roles enable row level security;
alter table public.roles force row level security;
alter table public.permissions enable row level security;
alter table public.permissions force row level security;
alter table public.role_permissions enable row level security;
alter table public.role_permissions force row level security;
alter table public.user_role_assignments enable row level security;
alter table public.user_role_assignments force row level security;
alter table public.platform_admins enable row level security;
alter table public.platform_admins force row level security;
alter table public.audit_logs enable row level security;
alter table public.audit_logs force row level security;

create policy schools_read_member
  on public.schools for select to authenticated
  using (private.is_active_school_member(id));

create policy schools_update_admin
  on public.schools for update to authenticated
  using (private.has_school_permission(id, 'school.manage'))
  with check (private.has_school_permission(id, 'school.manage'));

create policy profiles_read_self_or_school_admin
  on public.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or exists (
      select 1
      from public.school_members as member
      where member.user_id = profiles.id
        and private.has_school_permission(member.school_id, 'members.read')
    )
  );

create policy profiles_update_self
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy school_members_read_self_or_admin
  on public.school_members for select to authenticated
  using (
    user_id = (select auth.uid())
    or private.has_school_permission(school_id, 'members.read')
  );

create policy school_members_insert_admin
  on public.school_members for insert to authenticated
  with check (private.has_school_permission(school_id, 'members.manage'));

create policy school_members_update_admin
  on public.school_members for update to authenticated
  using (private.has_school_permission(school_id, 'members.manage'))
  with check (private.has_school_permission(school_id, 'members.manage'));

create policy roles_read_member
  on public.roles for select to authenticated
  using (private.is_active_school_member(school_id));

create policy roles_insert_custom
  on public.roles for insert to authenticated
  with check (
    not is_system
    and key <> 'school_admin'
    and private.has_school_permission(school_id, 'roles.manage')
  );

create policy roles_update_custom
  on public.roles for update to authenticated
  using (not is_system and private.has_school_permission(school_id, 'roles.manage'))
  with check (not is_system and private.has_school_permission(school_id, 'roles.manage'));

create policy roles_delete_custom
  on public.roles for delete to authenticated
  using (not is_system and private.has_school_permission(school_id, 'roles.manage'));

create policy permissions_read_authenticated
  on public.permissions for select to authenticated
  using (true);

create policy role_permissions_read_member
  on public.role_permissions for select to authenticated
  using (private.is_active_school_member(school_id));

create policy role_permissions_insert_admin
  on public.role_permissions for insert to authenticated
  with check (private.has_school_permission(school_id, 'roles.manage'));

create policy role_permissions_delete_admin
  on public.role_permissions for delete to authenticated
  using (private.has_school_permission(school_id, 'roles.manage'));

create policy user_role_assignments_read_self_or_admin
  on public.user_role_assignments for select to authenticated
  using (
    user_id = (select auth.uid())
    or private.has_school_permission(school_id, 'members.read')
  );

create policy user_role_assignments_insert_admin
  on public.user_role_assignments for insert to authenticated
  with check (private.has_school_permission(school_id, 'members.manage'));

create policy user_role_assignments_delete_admin
  on public.user_role_assignments for delete to authenticated
  using (private.has_school_permission(school_id, 'members.manage'));

create policy audit_logs_read_admin
  on public.audit_logs for select to authenticated
  using (private.has_school_permission(school_id, 'audit.read'));

revoke all on public.schools, public.profiles, public.school_members, public.roles,
  public.permissions, public.role_permissions, public.user_role_assignments,
  public.platform_admins, public.audit_logs from public, anon, authenticated;

grant select on public.schools, public.profiles, public.school_members, public.roles,
  public.permissions, public.role_permissions, public.user_role_assignments,
  public.audit_logs to authenticated;
grant update (name, slug) on public.schools to authenticated;
grant update (full_name) on public.profiles to authenticated;
grant insert, update (status) on public.school_members to authenticated;
grant insert (school_id, key, name), update (name), delete on public.roles to authenticated;
grant insert, delete on public.role_permissions to authenticated;
grant insert, delete on public.user_role_assignments to authenticated;
grant all on public.schools, public.profiles, public.school_members, public.roles,
  public.permissions, public.role_permissions, public.user_role_assignments,
  public.platform_admins, public.audit_logs to service_role;
