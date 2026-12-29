insert into public.permissions (key, description) values
  ('attendance.read', 'Read attendance registers, sessions and reports.'),
  ('attendance.entry', 'Enter and save attendance for assigned classes.'),
  ('attendance.correct', 'Correct attendance and reopen attendance sessions.'),
  ('attendance.report', 'Read school attendance summaries and reports.')
on conflict (key) do nothing;

create or replace function private.provision_school_admin_attendance_permissions()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.is_system and new.key = 'school_admin' then
    insert into public.role_permissions (school_id, role_id, permission_key)
    values
      (new.school_id, new.id, 'attendance.read'),
      (new.school_id, new.id, 'attendance.entry'),
      (new.school_id, new.id, 'attendance.correct'),
      (new.school_id, new.id, 'attendance.report')
    on conflict do nothing;
  elsif new.is_system and new.key = 'teacher' then
    insert into public.role_permissions (school_id, role_id, permission_key)
    values
      (new.school_id, new.id, 'attendance.read'),
      (new.school_id, new.id, 'attendance.entry')
    on conflict do nothing;
  end if;
  return new;
end;
$$;

revoke all on function private.provision_school_admin_attendance_permissions()
  from public, anon, authenticated;

create trigger school_admin_attendance_permissions
  after insert on public.roles
  for each row execute function private.provision_school_admin_attendance_permissions();

insert into public.role_permissions (school_id, role_id, permission_key)
select role.school_id, role.id, permission.key
from public.roles as role
cross join public.permissions as permission
where role.is_system
  and (
    (role.key = 'school_admin' and permission.key like 'attendance.%')
    or (role.key = 'teacher' and permission.key in ('attendance.read', 'attendance.entry'))
  )
on conflict do nothing;

create table public.attendance_sessions (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  academic_year_id uuid not null,
  class_level_id uuid not null,
  class_stream_id uuid,
  attendance_date date not null,
  status text not null default 'draft'
    check (status in ('draft', 'finalized', 'reopened')),
  revision integer not null default 1 check (revision > 0),
  opened_by uuid references auth.users(id) on delete set null,
  finalized_by uuid references auth.users(id) on delete set null,
  finalized_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (school_id, academic_year_id)
    references public.academic_years(school_id, id) on delete restrict,
  foreign key (school_id, class_level_id)
    references public.class_levels(school_id, id) on delete restrict,
  foreign key (school_id, class_stream_id, class_level_id)
    references public.class_streams(school_id, id, class_level_id) on delete restrict,
  unique (school_id, id)
);

create unique index attendance_sessions_no_stream_idx
  on public.attendance_sessions(
    school_id, academic_year_id, attendance_date, class_level_id
  )
  where class_stream_id is null;
create unique index attendance_sessions_stream_idx
  on public.attendance_sessions(
    school_id, academic_year_id, attendance_date, class_level_id, class_stream_id
  )
  where class_stream_id is not null;

create table public.attendance_records (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  session_id uuid not null,
  student_id uuid not null,
  status text not null check (status in ('present', 'absent', 'late', 'excused')),
  note text check (note is null or length(note) <= 2000),
  recorded_by uuid references auth.users(id) on delete set null,
  corrected_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (school_id, session_id)
    references public.attendance_sessions(school_id, id) on delete cascade,
  foreign key (school_id, student_id)
    references public.students(school_id, id) on delete cascade,
  unique (school_id, session_id, student_id),
  unique (school_id, id)
);

create table public.attendance_corrections (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  session_id uuid not null,
  record_id uuid not null,
  student_id uuid not null,
  before_status text not null,
  after_status text not null check (after_status in ('present', 'absent', 'late', 'excused')),
  before_note text,
  after_note text,
  reason text not null check (length(btrim(reason)) between 1 and 2000),
  corrected_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (school_id, session_id)
    references public.attendance_sessions(school_id, id) on delete cascade,
  foreign key (school_id, record_id)
    references public.attendance_records(school_id, id) on delete cascade,
  foreign key (school_id, student_id)
    references public.students(school_id, id) on delete cascade
);

create index attendance_sessions_school_date_idx
  on public.attendance_sessions(school_id, attendance_date desc, academic_year_id);
create index attendance_records_session_idx
  on public.attendance_records(school_id, session_id);
create index attendance_corrections_session_idx
  on public.attendance_corrections(school_id, session_id, created_at desc);

create or replace function private.has_assigned_attendance_class(
  p_school_id uuid,
  p_academic_year_id uuid,
  p_class_level_id uuid,
  p_class_stream_id uuid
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
    join public.class_subjects as offering
      on offering.school_id = assignment.school_id
      and offering.academic_year_id = assignment.academic_year_id
      and offering.id = assignment.class_subject_id
    where staff.school_id = p_school_id
      and staff.user_id = (select auth.uid())
      and staff.employment_status = 'active'
      and private.is_active_school_member(staff.school_id)
      and offering.academic_year_id = p_academic_year_id
      and offering.class_level_id = p_class_level_id
      and offering.class_stream_id is not distinct from p_class_stream_id
  );
$$;

revoke all on function private.has_assigned_attendance_class(uuid, uuid, uuid, uuid)
  from public, anon, authenticated;
grant execute on function private.has_assigned_attendance_class(uuid, uuid, uuid, uuid)
  to authenticated;

create or replace function public.save_attendance_session(
  p_school_id uuid,
  p_academic_year_id uuid,
  p_class_level_id uuid,
  p_class_stream_id uuid,
  p_attendance_date date,
  p_expected_revision integer,
  p_records jsonb,
  p_finalize boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.attendance_sessions%rowtype;
  v_record jsonb;
  v_student_id uuid;
  v_status text;
  v_note text;
  v_seen_student_ids uuid[];
  v_year_start date;
  v_year_end date;
begin
  if not (
    private.has_school_permission(p_school_id, 'attendance.entry')
    or private.has_school_permission(p_school_id, 'attendance.correct')
  ) then
    raise exception using errcode = '42501', message = 'Attendance entry permission is required.';
  end if;

  if not private.has_school_permission(p_school_id, 'attendance.correct')
    and not private.has_assigned_attendance_class(
      p_school_id, p_academic_year_id, p_class_level_id, p_class_stream_id
    ) then
    raise exception using errcode = '42501', message = 'You are not assigned to this class.';
  end if;

  select starts_on, ends_on into v_year_start, v_year_end
  from public.academic_years
  where school_id = p_school_id and id = p_academic_year_id;
  if not found or p_attendance_date < v_year_start or p_attendance_date > v_year_end then
    raise exception using errcode = '22023', message = 'Attendance date must fall within the academic year.';
  end if;

  if p_records is null or jsonb_typeof(p_records) <> 'array' then
    raise exception using errcode = '22023', message = 'Attendance records must be a JSON array.';
  end if;

  begin
    insert into public.attendance_sessions (
      school_id, academic_year_id, class_level_id, class_stream_id,
      attendance_date, opened_by
    )
    values (
      p_school_id, p_academic_year_id, p_class_level_id, p_class_stream_id,
      p_attendance_date, auth.uid()
    )
    returning * into v_session;
  exception
    when unique_violation then
      v_session.id := null;
  end;

  if v_session.id is null then
    select * into v_session
    from public.attendance_sessions
    where school_id = p_school_id
      and academic_year_id = p_academic_year_id
      and attendance_date = p_attendance_date
      and class_level_id = p_class_level_id
      and class_stream_id is not distinct from p_class_stream_id
    for update;
  else
    perform 1 from public.attendance_sessions where id = v_session.id for update;
  end if;

  if v_session.revision <> p_expected_revision then
    raise exception using errcode = 'P0002', message = 'Stale attendance write rejected.';
  end if;
  if v_session.status = 'finalized' then
    raise exception using errcode = '23514', message = 'Finalize attendance is read-only; reopen it before correcting.';
  end if;

  v_seen_student_ids := '{}'::uuid[];
  for v_record in select * from jsonb_array_elements(p_records)
  loop
    v_student_id := nullif(v_record->>'student_id', '')::uuid;
    v_status := v_record->>'status';
    v_note := nullif(v_record->>'note', '');
    if v_student_id is null or v_status not in ('present', 'absent', 'late', 'excused') then
      raise exception using errcode = '22023', message = 'Invalid attendance record.';
    end if;
    if v_student_id = any(v_seen_student_ids) then
      raise exception using errcode = '23505', message = 'Duplicate student in attendance records.';
    end if;
    v_seen_student_ids := array_append(v_seen_student_ids, v_student_id);

    if not exists (
      select 1
      from public.enrollments as enrollment
      join public.students as student
        on student.school_id = enrollment.school_id and student.id = enrollment.student_id
      where enrollment.school_id = p_school_id
        and enrollment.academic_year_id = p_academic_year_id
        and enrollment.class_level_id = p_class_level_id
        and enrollment.class_stream_id is not distinct from p_class_stream_id
        and enrollment.student_id = v_student_id
        and enrollment.status = 'enrolled'
        and student.status = 'active'
    ) then
      raise exception using errcode = '23514', message = 'Student is not enrolled in the selected class.';
    end if;

    insert into public.attendance_records (
      school_id, session_id, student_id, status, note, recorded_by
    )
    values (p_school_id, v_session.id, v_student_id, v_status, v_note, auth.uid())
    on conflict (school_id, session_id, student_id)
    do update set
      status = excluded.status,
      note = excluded.note,
      updated_at = now();
  end loop;

  update public.attendance_sessions
  set
    status = case when p_finalize then 'finalized' else 'draft' end,
    revision = revision + 1,
    finalized_by = case when p_finalize then auth.uid() else finalized_by end,
    finalized_at = case when p_finalize then now() else finalized_at end,
    updated_at = now()
  where id = v_session.id;

  return v_session.id;
end;
$$;

create or replace function public.correct_attendance_record(
  p_record_id uuid,
  p_status text,
  p_note text,
  p_reason text,
  p_expected_revision integer
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_record public.attendance_records%rowtype;
  v_session public.attendance_sessions%rowtype;
begin
  if not private.has_school_permission(
    (select school_id from public.attendance_records where id = p_record_id),
    'attendance.correct'
  ) then
    raise exception using errcode = '42501', message = 'Attendance correction permission is required.';
  end if;
  if p_status not in ('present', 'absent', 'late', 'excused') then
    raise exception using errcode = '22023', message = 'Invalid attendance status.';
  end if;
  if length(btrim(coalesce(p_reason, ''))) < 1 then
    raise exception using errcode = '22023', message = 'A correction reason is required.';
  end if;

  select * into v_record
  from public.attendance_records
  where id = p_record_id
  for update;
  if not found then raise exception using errcode = 'P0002', message = 'Attendance record not found.'; end if;

  select * into v_session
  from public.attendance_sessions
  where school_id = v_record.school_id and id = v_record.session_id
  for update;
  if v_session.revision <> p_expected_revision then
    raise exception using errcode = 'P0002', message = 'Stale attendance write rejected.';
  end if;
  if v_session.status not in ('finalized', 'reopened') then
    raise exception using errcode = '23514', message = 'Only finalized or reopened attendance can be corrected.';
  end if;

  insert into public.attendance_corrections (
    school_id, session_id, record_id, student_id,
    before_status, after_status, before_note, after_note, reason, corrected_by
  )
  values (
    v_record.school_id, v_session.id, v_record.id, v_record.student_id,
    v_record.status, p_status, v_record.note, nullif(p_note, ''),
    btrim(p_reason), auth.uid()
  );

  update public.attendance_records
  set status = p_status,
      note = nullif(p_note, ''),
      corrected_by = auth.uid(),
      updated_at = now()
  where id = v_record.id;

  update public.attendance_sessions
  set revision = revision + 1, status = 'reopened', updated_at = now()
  where id = v_session.id;

  return v_record.id;
end;
$$;

create or replace function public.reopen_attendance_session(
  p_session_id uuid,
  p_reason text,
  p_expected_revision integer
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.attendance_sessions%rowtype;
begin
  select * into v_session
  from public.attendance_sessions
  where id = p_session_id
  for update;
  if not found then raise exception using errcode = 'P0002', message = 'Attendance session not found.'; end if;
  if not private.has_school_permission(v_session.school_id, 'attendance.correct') then
    raise exception using errcode = '42501', message = 'Attendance correction permission is required.';
  end if;
  if length(btrim(coalesce(p_reason, ''))) < 1 then
    raise exception using errcode = '22023', message = 'A reopen reason is required.';
  end if;
  if v_session.revision <> p_expected_revision then
    raise exception using errcode = 'P0002', message = 'Stale attendance write rejected.';
  end if;
  update public.attendance_sessions
  set status = 'reopened', revision = revision + 1, updated_at = now()
  where id = v_session.id;
  return v_session.id;
end;
$$;

create or replace view public.attendance_daily_summary
with (security_invoker=true)
as
select
  session.school_id,
  session.academic_year_id,
  session.class_level_id,
  session.class_stream_id,
  session.attendance_date,
  count(record.id) as recorded_count,
  count(*) filter (where record.status = 'present') as present_count,
  count(*) filter (where record.status = 'absent') as absent_count,
  count(*) filter (where record.status = 'late') as late_count,
  count(*) filter (where record.status = 'excused') as excused_count
from public.attendance_sessions as session
left join public.attendance_records as record
  on record.school_id = session.school_id and record.session_id = session.id
group by
  session.school_id, session.academic_year_id, session.class_level_id,
  session.class_stream_id, session.attendance_date;

create or replace function public.attendance_report(
  p_school_id uuid,
  p_academic_year_id uuid,
  p_class_level_id uuid,
  p_class_stream_id uuid,
  p_from date,
  p_to date
)
returns table (
  student_id uuid,
  student_number text,
  student_name text,
  present_count bigint,
  absent_count bigint,
  late_count bigint,
  excused_count bigint,
  recorded_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (
    private.has_school_permission(p_school_id, 'attendance.read')
    or private.has_school_permission(p_school_id, 'attendance.report')
    or private.has_school_permission(p_school_id, 'attendance.correct')
  ) then
    raise exception using errcode = '42501', message = 'Attendance report permission is required.';
  end if;
  if not private.has_school_permission(p_school_id, 'attendance.report')
    and not private.has_school_permission(p_school_id, 'attendance.correct')
    and not private.has_assigned_attendance_class(
      p_school_id, p_academic_year_id, p_class_level_id, p_class_stream_id
    ) then
    raise exception using errcode = '42501', message = 'You are not assigned to this class.';
  end if;

  return query
  select
    student.id,
    student.student_number,
    trim(concat_ws(' ', student.first_name, student.middle_name, student.last_name)),
    count(record.id) filter (where record.status = 'present'),
    count(record.id) filter (where record.status = 'absent'),
    count(record.id) filter (where record.status = 'late'),
    count(record.id) filter (where record.status = 'excused'),
    count(record.id)
  from public.students as student
  join public.enrollments as enrollment
    on enrollment.school_id = student.school_id
    and enrollment.student_id = student.id
    and enrollment.academic_year_id = p_academic_year_id
    and enrollment.class_level_id = p_class_level_id
    and enrollment.class_stream_id is not distinct from p_class_stream_id
  left join public.attendance_sessions as session
    on session.school_id = p_school_id
    and session.academic_year_id = p_academic_year_id
    and session.class_level_id = p_class_level_id
    and session.class_stream_id is not distinct from p_class_stream_id
    and session.attendance_date between p_from and p_to
  left join public.attendance_records as record
    on record.school_id = session.school_id
    and record.session_id = session.id
    and record.student_id = student.id
  where student.school_id = p_school_id
  group by student.id, student.student_number, student.first_name, student.middle_name, student.last_name
  order by student.last_name, student.first_name, student.student_number;
end;
$$;

create trigger attendance_sessions_touch_updated_at
  before update on public.attendance_sessions
  for each row execute function private.touch_updated_at();
create trigger attendance_records_touch_updated_at
  before update on public.attendance_records
  for each row execute function private.touch_updated_at();

alter table public.attendance_sessions enable row level security;
alter table public.attendance_sessions force row level security;
alter table public.attendance_records enable row level security;
alter table public.attendance_records force row level security;
alter table public.attendance_corrections enable row level security;
alter table public.attendance_corrections force row level security;

create policy attendance_sessions_read
  on public.attendance_sessions for select to authenticated
  using (
    private.has_school_permission(school_id, 'attendance.read')
    or private.has_school_permission(school_id, 'attendance.entry')
    or private.has_school_permission(school_id, 'attendance.correct')
    or private.has_school_permission(school_id, 'attendance.report')
    or private.has_assigned_attendance_class(
      school_id, academic_year_id, class_level_id, class_stream_id
    )
  );

create policy attendance_records_read
  on public.attendance_records for select to authenticated
  using (
    exists (
      select 1
      from public.attendance_sessions as session
      where session.school_id = attendance_records.school_id
        and session.id = attendance_records.session_id
        and (
          private.has_school_permission(session.school_id, 'attendance.read')
          or private.has_school_permission(session.school_id, 'attendance.entry')
          or private.has_school_permission(session.school_id, 'attendance.correct')
          or private.has_school_permission(session.school_id, 'attendance.report')
          or private.has_assigned_attendance_class(
            session.school_id, session.academic_year_id,
            session.class_level_id, session.class_stream_id
          )
        )
    )
  );

create policy attendance_corrections_read
  on public.attendance_corrections for select to authenticated
  using (
    private.has_school_permission(school_id, 'attendance.correct')
    or private.has_school_permission(school_id, 'attendance.report')
    or private.has_school_permission(school_id, 'attendance.read')
  );

revoke all on public.attendance_sessions, public.attendance_records,
  public.attendance_corrections from public, anon, authenticated;
grant select on public.attendance_sessions, public.attendance_records,
  public.attendance_corrections, public.attendance_daily_summary to authenticated;

revoke all on function public.save_attendance_session(
  uuid, uuid, uuid, uuid, date, integer, jsonb, boolean
) from public, anon, authenticated;
grant execute on function public.save_attendance_session(
  uuid, uuid, uuid, uuid, date, integer, jsonb, boolean
) to authenticated;

revoke all on function public.correct_attendance_record(uuid, text, text, text, integer)
  from public, anon, authenticated;
grant execute on function public.correct_attendance_record(uuid, text, text, text, integer)
  to authenticated;
revoke all on function public.reopen_attendance_session(uuid, text, integer)
  from public, anon, authenticated;
grant execute on function public.reopen_attendance_session(uuid, text, integer) to authenticated;

revoke all on function public.attendance_report(
  uuid, uuid, uuid, uuid, date, date
) from public, anon, authenticated;
grant execute on function public.attendance_report(
  uuid, uuid, uuid, uuid, date, date
) to authenticated;

grant all on public.attendance_sessions, public.attendance_records,
  public.attendance_corrections to service_role;
