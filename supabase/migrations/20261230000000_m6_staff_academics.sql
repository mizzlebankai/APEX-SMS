insert into public.permissions (key, description) values
  ('staff.read', 'Read school staff profiles and employment information.'),
  ('staff.manage', 'Create and update school staff profiles and employment status.'),
  ('academics.read', 'Read subjects, class-subject offerings and teaching assignments.'),
  ('academics.manage', 'Manage subjects, class-subject offerings and teaching assignments.'),
  ('timetable.read', 'Read timetable periods and assigned lessons.'),
  ('timetable.manage', 'Manage timetable periods and lesson scheduling.')
on conflict (key) do nothing;

create or replace function private.provision_school_admin_staff_academics_permissions()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.is_system and new.key = 'school_admin' then
    insert into public.role_permissions (school_id, role_id, permission_key)
    values
      (new.school_id, new.id, 'staff.read'),
      (new.school_id, new.id, 'staff.manage'),
      (new.school_id, new.id, 'academics.read'),
      (new.school_id, new.id, 'academics.manage'),
      (new.school_id, new.id, 'timetable.read'),
      (new.school_id, new.id, 'timetable.manage')
    on conflict do nothing;
  end if;
  return new;
end;
$$;

revoke all on function private.provision_school_admin_staff_academics_permissions()
  from public, anon, authenticated;

create trigger school_admin_staff_academics_permissions
  after insert on public.roles
  for each row execute function private.provision_school_admin_staff_academics_permissions();

insert into public.role_permissions (school_id, role_id, permission_key)
select role.school_id, role.id, permission.key
from public.roles as role
cross join public.permissions as permission
where role.is_system
  and role.key = 'school_admin'
  and permission.key in (
    'staff.read',
    'staff.manage',
    'academics.read',
    'academics.manage',
    'timetable.read',
    'timetable.manage'
  )
on conflict do nothing;

create table public.staff_profiles (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  user_id uuid,
  employee_number text check (
    employee_number is null or length(btrim(employee_number)) between 1 and 40
  ),
  first_name text not null check (length(btrim(first_name)) between 1 and 100),
  middle_name text check (middle_name is null or length(btrim(middle_name)) <= 100),
  last_name text not null check (length(btrim(last_name)) between 1 and 100),
  work_email text check (work_email is null or length(btrim(work_email)) <= 320),
  phone text check (phone is null or length(btrim(phone)) <= 40),
  job_title text check (job_title is null or length(btrim(job_title)) <= 100),
  employment_status text not null default 'active'
    check (employment_status in ('active', 'on_leave', 'suspended', 'terminated')),
  started_on date,
  ended_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (school_id, user_id)
    references public.school_members(school_id, user_id) on delete set null (user_id),
  unique (school_id, id),
  check (ended_on is null or started_on is null or ended_on >= started_on)
);

create unique index staff_profiles_employee_number_idx
  on public.staff_profiles(school_id, lower(employee_number))
  where employee_number is not null;
create unique index staff_profiles_user_idx
  on public.staff_profiles(school_id, user_id)
  where user_id is not null;
create index staff_profiles_school_name_idx
  on public.staff_profiles(school_id, lower(last_name), lower(first_name));

create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  code text not null check (length(btrim(code)) between 1 and 30),
  name text not null check (length(btrim(name)) between 1 and 120),
  category text not null default 'core'
    check (category in ('core', 'elective', 'other')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id)
);

create unique index subjects_school_code_idx
  on public.subjects(school_id, lower(code));
create unique index subjects_school_name_idx
  on public.subjects(school_id, lower(name));

create table public.class_subjects (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  academic_year_id uuid not null,
  class_level_id uuid not null,
  class_stream_id uuid,
  subject_id uuid not null,
  periods_per_week smallint not null default 0 check (periods_per_week between 0 and 50),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (school_id, academic_year_id)
    references public.academic_years(school_id, id) on delete cascade,
  foreign key (school_id, class_level_id)
    references public.class_levels(school_id, id) on delete restrict,
  constraint class_subjects_stream_level_fkey
    foreign key (school_id, class_stream_id, class_level_id)
    references public.class_streams(school_id, id, class_level_id) on delete restrict,
  foreign key (school_id, subject_id)
    references public.subjects(school_id, id) on delete restrict,
  unique (school_id, id),
  unique (school_id, academic_year_id, id)
);

create unique index class_subjects_level_subject_idx
  on public.class_subjects(school_id, academic_year_id, class_level_id, subject_id)
  where class_stream_id is null;
create unique index class_subjects_stream_subject_idx
  on public.class_subjects(
    school_id, academic_year_id, class_level_id, class_stream_id, subject_id
  )
  where class_stream_id is not null;
create index class_subjects_subject_idx
  on public.class_subjects(school_id, subject_id, academic_year_id);

create table public.teacher_assignments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  academic_year_id uuid not null,
  class_subject_id uuid not null,
  staff_profile_id uuid not null,
  assignment_role text not null default 'lead'
    check (assignment_role in ('lead', 'assistant')),
  status text not null default 'active' check (status in ('active', 'inactive')),
  starts_on date,
  ends_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (school_id, academic_year_id, class_subject_id)
    references public.class_subjects(school_id, academic_year_id, id) on delete cascade,
  foreign key (school_id, staff_profile_id)
    references public.staff_profiles(school_id, id) on delete restrict,
  unique (school_id, id),
  unique (school_id, academic_year_id, id),
  unique (school_id, class_subject_id, staff_profile_id),
  check (ends_on is null or starts_on is null or ends_on >= starts_on)
);

create index teacher_assignments_staff_idx
  on public.teacher_assignments(school_id, staff_profile_id, status, academic_year_id);
create index teacher_assignments_class_subject_idx
  on public.teacher_assignments(school_id, class_subject_id, status);

create table public.timetable_periods (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  academic_year_id uuid not null,
  weekday smallint not null check (weekday between 1 and 7),
  period_number smallint not null check (period_number > 0),
  name text not null check (length(btrim(name)) between 1 and 80),
  starts_at time not null,
  ends_at time not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (school_id, academic_year_id)
    references public.academic_years(school_id, id) on delete cascade,
  unique (school_id, id),
  unique (school_id, academic_year_id, id),
  unique (school_id, academic_year_id, weekday, period_number),
  check (ends_at > starts_at)
);

create index timetable_periods_year_day_idx
  on public.timetable_periods(school_id, academic_year_id, weekday, starts_at);

create table public.timetable_entries (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  academic_year_id uuid not null,
  timetable_period_id uuid not null,
  teacher_assignment_id uuid not null,
  room text check (room is null or length(btrim(room)) between 1 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (school_id, academic_year_id, timetable_period_id)
    references public.timetable_periods(school_id, academic_year_id, id) on delete cascade,
  foreign key (school_id, academic_year_id, teacher_assignment_id)
    references public.teacher_assignments(school_id, academic_year_id, id) on delete cascade,
  unique (school_id, id),
  unique (school_id, timetable_period_id, teacher_assignment_id)
);

create unique index timetable_entries_room_period_idx
  on public.timetable_entries(school_id, timetable_period_id, lower(room))
  where room is not null;
create index timetable_entries_assignment_idx
  on public.timetable_entries(school_id, teacher_assignment_id, timetable_period_id);

create or replace function private.has_assigned_teaching_access(
  p_school_id uuid,
  p_class_subject_id uuid default null,
  p_academic_year_id uuid default null
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.staff_profiles as staff
    join public.teacher_assignments as assignment
      on assignment.school_id = staff.school_id
      and assignment.staff_profile_id = staff.id
      and assignment.status = 'active'
      and (assignment.starts_on is null or assignment.starts_on <= current_date)
      and (assignment.ends_on is null or assignment.ends_on >= current_date)
    join public.class_subjects as class_subject
      on class_subject.school_id = assignment.school_id
      and class_subject.academic_year_id = assignment.academic_year_id
      and class_subject.id = assignment.class_subject_id
    where staff.school_id = p_school_id
      and staff.user_id = (select auth.uid())
      and staff.employment_status = 'active'
      and private.is_active_school_member(staff.school_id)
      and (p_class_subject_id is null or class_subject.id = p_class_subject_id)
      and (p_academic_year_id is null or class_subject.academic_year_id = p_academic_year_id)
  );
$$;

revoke all on function private.has_assigned_teaching_access(uuid, uuid, uuid)
  from public, anon, authenticated;
grant execute on function private.has_assigned_teaching_access(uuid, uuid, uuid)
  to authenticated;

create or replace function public.has_teaching_assignment(p_school_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_assigned_teaching_access(p_school_id);
$$;

revoke all on function public.has_teaching_assignment(uuid)
  from public, anon, authenticated;
grant execute on function public.has_teaching_assignment(uuid) to authenticated;

create or replace function public.list_staff_accounts(p_school_id uuid)
returns table (user_id uuid, full_name text, email text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.has_school_permission(p_school_id, 'staff.manage') then
    raise exception using errcode = '42501', message = 'Staff management permission is required.';
  end if;

  return query
    select member.user_id, profile.full_name, profile.email
    from public.school_members as member
    join public.profiles as profile on profile.id = member.user_id
    where member.school_id = p_school_id
      and member.status = 'active'
    order by lower(profile.full_name), lower(profile.email);
end;
$$;

revoke all on function public.list_staff_accounts(uuid) from public, anon, authenticated;
grant execute on function public.list_staff_accounts(uuid) to authenticated;

create or replace function private.validate_teacher_assignment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_employment_status text;
begin
  if new.status = 'active' then
    select employment_status into v_employment_status
    from public.staff_profiles
    where school_id = new.school_id and id = new.staff_profile_id
    for update;

    if v_employment_status is distinct from 'active' then
      raise exception using errcode = '23514', message = 'Only active staff can receive active teaching assignments.';
    end if;
  end if;

  return new;
end;
$$;

create trigger teacher_assignments_validate_staff
  before insert or update of status, staff_profile_id on public.teacher_assignments
  for each row execute function private.validate_teacher_assignment();

create or replace function private.validate_timetable_entry()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_staff_profile_id uuid;
  v_class_level_id uuid;
  v_class_stream_id uuid;
begin
  select assignment.staff_profile_id, class_subject.class_level_id, class_subject.class_stream_id
  into v_staff_profile_id, v_class_level_id, v_class_stream_id
  from public.teacher_assignments as assignment
  join public.class_subjects as class_subject
    on class_subject.school_id = assignment.school_id
    and class_subject.academic_year_id = assignment.academic_year_id
    and class_subject.id = assignment.class_subject_id
  where assignment.school_id = new.school_id
    and assignment.academic_year_id = new.academic_year_id
    and assignment.id = new.teacher_assignment_id
    and assignment.status = 'active'
  for key share of assignment;

  if not found then
    raise exception using errcode = '23514', message = 'Timetable entries require an active teaching assignment.';
  end if;

  perform 1
  from public.staff_profiles as staff
  where staff.school_id = new.school_id
    and staff.id = v_staff_profile_id
  for update;

  perform 1
  from public.class_levels as class_level
  where class_level.school_id = new.school_id
    and class_level.id = v_class_level_id
  for update;

  if exists (
    select 1
    from public.timetable_entries as entry
    join public.teacher_assignments as assignment
      on assignment.school_id = entry.school_id
      and assignment.academic_year_id = entry.academic_year_id
      and assignment.id = entry.teacher_assignment_id
    where entry.school_id = new.school_id
      and entry.timetable_period_id = new.timetable_period_id
      and entry.id <> new.id
      and assignment.staff_profile_id = v_staff_profile_id
  ) then
    raise exception using errcode = '23505', message = 'A teacher cannot be scheduled for two lessons in the same period.';
  end if;

  if exists (
    select 1
    from public.timetable_entries as entry
    join public.teacher_assignments as assignment
      on assignment.school_id = entry.school_id
      and assignment.academic_year_id = entry.academic_year_id
      and assignment.id = entry.teacher_assignment_id
    join public.class_subjects as class_subject
      on class_subject.school_id = assignment.school_id
      and class_subject.academic_year_id = assignment.academic_year_id
      and class_subject.id = assignment.class_subject_id
    where entry.school_id = new.school_id
      and entry.timetable_period_id = new.timetable_period_id
      and entry.id <> new.id
      and class_subject.class_level_id = v_class_level_id
      and class_subject.class_stream_id is not distinct from v_class_stream_id
  ) then
    raise exception using errcode = '23505', message = 'A class or stream cannot be scheduled for two lessons in the same period.';
  end if;

  return new;
end;
$$;

create or replace function private.validate_timetable_period()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1
  from public.academic_years as academic_year
  where academic_year.school_id = new.school_id
    and academic_year.id = new.academic_year_id
  for update;

  if exists (
    select 1
    from public.timetable_periods as period
    where period.school_id = new.school_id
      and period.academic_year_id = new.academic_year_id
      and period.weekday = new.weekday
      and period.id <> new.id
      and new.starts_at < period.ends_at
      and new.ends_at > period.starts_at
  ) then
    raise exception using errcode = '23514', message = 'Timetable periods cannot overlap on the same weekday.';
  end if;

  return new;
end;
$$;

create trigger timetable_periods_validate_overlap
  before insert or update on public.timetable_periods
  for each row execute function private.validate_timetable_period();

create trigger timetable_entries_validate_conflicts
  before insert or update of timetable_period_id, teacher_assignment_id on public.timetable_entries
  for each row execute function private.validate_timetable_entry();

revoke all on function private.validate_teacher_assignment() from public, anon, authenticated;
revoke all on function private.validate_timetable_entry() from public, anon, authenticated;
revoke all on function private.validate_timetable_period() from public, anon, authenticated;

create trigger staff_profiles_touch_updated_at
  before update on public.staff_profiles
  for each row execute function private.touch_updated_at();
create trigger subjects_touch_updated_at
  before update on public.subjects
  for each row execute function private.touch_updated_at();
create trigger class_subjects_touch_updated_at
  before update on public.class_subjects
  for each row execute function private.touch_updated_at();
create trigger teacher_assignments_touch_updated_at
  before update on public.teacher_assignments
  for each row execute function private.touch_updated_at();
create trigger timetable_periods_touch_updated_at
  before update on public.timetable_periods
  for each row execute function private.touch_updated_at();
create trigger timetable_entries_touch_updated_at
  before update on public.timetable_entries
  for each row execute function private.touch_updated_at();

alter table public.staff_profiles enable row level security;
alter table public.staff_profiles force row level security;
alter table public.subjects enable row level security;
alter table public.subjects force row level security;
alter table public.class_subjects enable row level security;
alter table public.class_subjects force row level security;
alter table public.teacher_assignments enable row level security;
alter table public.teacher_assignments force row level security;
alter table public.timetable_periods enable row level security;
alter table public.timetable_periods force row level security;
alter table public.timetable_entries enable row level security;
alter table public.timetable_entries force row level security;

create policy staff_profiles_read
  on public.staff_profiles for select to authenticated
  using (
    user_id = (select auth.uid())
    or private.has_school_permission(school_id, 'staff.read')
    or private.has_school_permission(school_id, 'staff.manage')
    or private.has_school_permission(school_id, 'academics.manage')
  );
create policy staff_profiles_manage
  on public.staff_profiles for all to authenticated
  using (private.has_school_permission(school_id, 'staff.manage'))
  with check (private.has_school_permission(school_id, 'staff.manage'));

create policy subjects_read
  on public.subjects for select to authenticated
  using (
    private.has_school_permission(school_id, 'academics.read')
    or private.has_school_permission(school_id, 'academics.manage')
    or exists (
      select 1 from public.class_subjects as class_subject
      where class_subject.school_id = subjects.school_id
        and class_subject.subject_id = subjects.id
        and private.has_assigned_teaching_access(
          subjects.school_id, class_subject.id, null
        )
    )
  );
create policy subjects_manage
  on public.subjects for all to authenticated
  using (private.has_school_permission(school_id, 'academics.manage'))
  with check (private.has_school_permission(school_id, 'academics.manage'));

create policy class_subjects_read
  on public.class_subjects for select to authenticated
  using (
    private.has_school_permission(school_id, 'academics.read')
    or private.has_school_permission(school_id, 'academics.manage')
    or private.has_assigned_teaching_access(school_id, id, null)
  );
create policy class_subjects_manage
  on public.class_subjects for all to authenticated
  using (private.has_school_permission(school_id, 'academics.manage'))
  with check (private.has_school_permission(school_id, 'academics.manage'));

create policy teacher_assignments_read
  on public.teacher_assignments for select to authenticated
  using (
    private.has_school_permission(school_id, 'staff.read')
    or private.has_school_permission(school_id, 'staff.manage')
    or private.has_school_permission(school_id, 'academics.read')
    or private.has_school_permission(school_id, 'academics.manage')
    or private.has_assigned_teaching_access(school_id, class_subject_id, academic_year_id)
  );
create policy teacher_assignments_manage
  on public.teacher_assignments for all to authenticated
  using (private.has_school_permission(school_id, 'academics.manage'))
  with check (private.has_school_permission(school_id, 'academics.manage'));

create policy timetable_periods_read
  on public.timetable_periods for select to authenticated
  using (
    private.has_school_permission(school_id, 'timetable.read')
    or private.has_school_permission(school_id, 'timetable.manage')
    or private.has_school_permission(school_id, 'academics.read')
    or private.has_school_permission(school_id, 'academics.manage')
    or private.has_assigned_teaching_access(school_id, null, academic_year_id)
  );
create policy timetable_periods_manage
  on public.timetable_periods for all to authenticated
  using (private.has_school_permission(school_id, 'timetable.manage'))
  with check (private.has_school_permission(school_id, 'timetable.manage'));

create policy timetable_entries_read
  on public.timetable_entries for select to authenticated
  using (
    private.has_school_permission(school_id, 'timetable.read')
    or private.has_school_permission(school_id, 'timetable.manage')
    or private.has_school_permission(school_id, 'academics.read')
    or private.has_school_permission(school_id, 'academics.manage')
    or private.has_assigned_teaching_access(
      school_id,
      (select assignment.class_subject_id
        from public.teacher_assignments as assignment
        where assignment.school_id = timetable_entries.school_id
          and assignment.academic_year_id = timetable_entries.academic_year_id
          and assignment.id = timetable_entries.teacher_assignment_id),
      academic_year_id
    )
  );
create policy timetable_entries_manage
  on public.timetable_entries for all to authenticated
  using (private.has_school_permission(school_id, 'timetable.manage'))
  with check (private.has_school_permission(school_id, 'timetable.manage'));

revoke all on public.staff_profiles, public.subjects, public.class_subjects,
  public.teacher_assignments, public.timetable_periods, public.timetable_entries
  from public, anon, authenticated;

grant select, insert, update, delete on public.staff_profiles,
  public.subjects, public.class_subjects, public.teacher_assignments,
  public.timetable_periods, public.timetable_entries to authenticated;

grant all on public.staff_profiles, public.subjects, public.class_subjects,
  public.teacher_assignments, public.timetable_periods, public.timetable_entries
  to service_role;
