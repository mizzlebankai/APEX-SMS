create table public.school_person_lifecycle_audit (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  person_type text not null check (person_type in ('student', 'staff')),
  person_id uuid not null,
  action text not null check (action in ('archive', 'delete')),
  actor_user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index school_person_lifecycle_audit_school_created_idx
  on public.school_person_lifecycle_audit(school_id, created_at desc);

alter table public.school_person_lifecycle_audit enable row level security;
alter table public.school_person_lifecycle_audit force row level security;
revoke all on public.school_person_lifecycle_audit from public, anon, authenticated;
grant all on public.school_person_lifecycle_audit to service_role;

create or replace function public.manage_school_person(
  p_school_id uuid,
  p_person_type text,
  p_person_id uuid,
  p_action text,
  p_confirmation_name text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_applicant_id uuid;
  v_guardian_ids uuid[];
  v_user_id uuid;
  v_first_name text;
  v_middle_name text;
  v_last_name text;
  v_full_name text;
begin
  if auth.uid() is null then
    raise exception using errcode = '28000', message = 'Authentication is required.';
  end if;
  if p_person_type is null or p_person_type not in ('student', 'staff') then
    raise exception using errcode = '22023', message = 'Person type must be student or staff.';
  end if;
  if p_action is null or p_action not in ('archive', 'delete') then
    raise exception using errcode = '22023', message = 'Action must be archive or delete.';
  end if;
  if not (
    private.has_school_permission(p_school_id, 'school.manage')
    or public.is_platform_admin()
  ) then
    raise exception using errcode = '42501', message = 'School administrator permission is required.';
  end if;

  if p_person_type = 'student' then
    select student.applicant_id, student.first_name, student.middle_name, student.last_name
      into v_applicant_id, v_first_name, v_middle_name, v_last_name
    from public.students as student
    where student.school_id = p_school_id and student.id = p_person_id
    for update;
    if not found then
      raise exception using errcode = 'P0002', message = 'Student was not found in this school.';
    end if;
    v_full_name := concat_ws(' ', v_first_name, nullif(btrim(v_middle_name), ''), v_last_name);
    if p_confirmation_name is distinct from v_full_name then
      raise exception using errcode = '22023', message = 'Type the student’s full name to confirm this action.';
    end if;

    if p_action = 'archive' then
      update public.students
      set status = 'withdrawn', updated_at = now()
      where school_id = p_school_id and id = p_person_id;
      update public.enrollments
      set status = 'withdrawn', updated_at = now()
      where school_id = p_school_id and student_id = p_person_id and status = 'enrolled';
    else
      if exists (
        select 1 from public.invoices
        where school_id = p_school_id and student_id = p_person_id
      ) or exists (
        select 1 from public.invoice_items
        where school_id = p_school_id and student_id = p_person_id
      ) or exists (
        select 1 from public.payments
        where school_id = p_school_id and student_id = p_person_id
      ) then
        raise exception using
          errcode = '23514',
          message = 'This student has finance history and cannot be permanently deleted. Archive the student to preserve those records.';
      end if;

      select coalesce(array_agg(guardian_id), '{}'::uuid[])
        into v_guardian_ids
      from public.student_guardians
      where school_id = p_school_id and student_id = p_person_id;

      delete from public.students
      where school_id = p_school_id and id = p_person_id;
      delete from public.applicants
      where school_id = p_school_id and id = v_applicant_id;
      delete from public.guardians as guardian
      where guardian.school_id = p_school_id
        and guardian.id = any(v_guardian_ids)
        and not exists (
          select 1 from public.student_guardians as link
          where link.school_id = guardian.school_id and link.guardian_id = guardian.id
        );
    end if;
  else
    select staff.user_id, staff.first_name, staff.middle_name, staff.last_name
      into v_user_id, v_first_name, v_middle_name, v_last_name
    from public.staff_profiles as staff
    where staff.school_id = p_school_id and staff.id = p_person_id
    for update;
    if not found then
      raise exception using errcode = 'P0002', message = 'Staff profile was not found in this school.';
    end if;
    v_full_name := concat_ws(' ', v_first_name, nullif(btrim(v_middle_name), ''), v_last_name);
    if p_confirmation_name is distinct from v_full_name then
      raise exception using errcode = '22023', message = 'Type the staff member’s full name to confirm this action.';
    end if;

    if v_user_id is not null and exists (
      select 1
      from public.user_role_assignments as assignment
      join public.role_permissions as role_permission
        on role_permission.school_id = assignment.school_id
        and role_permission.role_id = assignment.role_id
      where assignment.school_id = p_school_id
        and assignment.user_id = v_user_id
        and role_permission.permission_key = 'school.manage'
    ) then
      raise exception using
        errcode = '23514',
        message = 'This staff account has school-administrator access. Reassign its administrator role before removing the staff profile.';
    end if;

    if p_action = 'archive' then
      update public.staff_profiles
      set employment_status = 'terminated',
          ended_on = case
            when started_on is null or started_on <= current_date then coalesce(ended_on, current_date)
            else ended_on
          end,
          updated_at = now()
      where school_id = p_school_id and id = p_person_id;
      update public.teacher_assignments
      set status = 'inactive', updated_at = now()
      where school_id = p_school_id and staff_profile_id = p_person_id;
      update public.school_members
      set status = 'suspended'
      where school_id = p_school_id and user_id = v_user_id;
    else
      if exists (
        select 1 from public.teacher_assignments
        where school_id = p_school_id and staff_profile_id = p_person_id
      ) then
        raise exception using
          errcode = '23514',
          message = 'This staff member has teaching-assignment history and cannot be permanently deleted. Archive the staff profile to preserve it.';
      end if;
      delete from public.staff_profiles
      where school_id = p_school_id and id = p_person_id;
      delete from public.school_members
      where school_id = p_school_id and user_id = v_user_id;
    end if;
  end if;

  insert into public.school_person_lifecycle_audit (
    school_id, person_type, person_id, action, actor_user_id
  ) values (
    p_school_id, p_person_type, p_person_id, p_action, auth.uid()
  );
end;
$$;

revoke all on function public.manage_school_person(uuid, text, uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.manage_school_person(uuid, text, uuid, text, text)
  to authenticated;

create or replace function private.is_linked_to_student(p_school_id uuid, p_student_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.students as student
    join public.learner_user_links as learner_link
      on learner_link.school_id = student.school_id
      and learner_link.student_id = student.id
    where student.school_id = p_school_id
      and student.id = p_student_id
      and student.status = 'active'
      and learner_link.user_id = auth.uid()
  ) or exists (
    select 1
    from public.students as student
    join public.student_guardians as student_guardian
      on student_guardian.school_id = student.school_id
      and student_guardian.student_id = student.id
    join public.guardian_user_links as guardian_link
      on guardian_link.school_id = student_guardian.school_id
      and guardian_link.guardian_id = student_guardian.guardian_id
    where student.school_id = p_school_id
      and student.id = p_student_id
      and student.status = 'active'
      and guardian_link.user_id = auth.uid()
  );
$$;

create or replace function public.list_portal_context()
returns table (
  school_id uuid,
  school_name text,
  relationship text,
  student_id uuid,
  student_number text,
  student_first_name text,
  student_last_name text,
  guardian_id uuid,
  guardian_name text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception using errcode = '28000', message = 'Authentication is required.';
  end if;
  return query
  select distinct school.id, school.name,
    'learner'::text, student.id, student.student_number,
    student.first_name, student.last_name, null::uuid, null::text
  from public.learner_user_links as link
  join public.schools as school on school.id = link.school_id
  join public.students as student
    on student.school_id = link.school_id and student.id = link.student_id
  where link.user_id = auth.uid() and student.status = 'active'
  union
  select distinct school.id, school.name,
    'guardian'::text, student.id, student.student_number,
    student.first_name, student.last_name, guardian.id, guardian.full_name
  from public.guardian_user_links as link
  join public.schools as school on school.id = link.school_id
  join public.student_guardians as student_guardian
    on student_guardian.school_id = link.school_id
    and student_guardian.guardian_id = link.guardian_id
  join public.students as student
    on student.school_id = student_guardian.school_id
    and student.id = student_guardian.student_id
  join public.guardians as guardian
    on guardian.school_id = link.school_id and guardian.id = link.guardian_id
  where link.user_id = auth.uid() and student.status = 'active'
  order by 2, 4;
end;
$$;

revoke all on function public.list_portal_context() from public, anon, authenticated;
grant execute on function public.list_portal_context() to authenticated;
