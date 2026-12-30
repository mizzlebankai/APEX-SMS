create or replace function public.get_portal_learner_summary(
  p_school_id uuid,
  p_student_id uuid
)
returns table (
  school_name text,
  student_number text,
  first_name text,
  middle_name text,
  last_name text,
  student_status text,
  enrollment_status text,
  class_level_name text,
  class_stream_name text,
  academic_year_name text,
  academic_term_name text,
  guardian_contacts jsonb,
  enrollment_history jsonb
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
  if not (
    private.is_linked_to_student(p_school_id, p_student_id)
    or private.has_school_permission(p_school_id, 'school.manage')
    or private.has_school_permission(p_school_id, 'portals.read')
    or private.has_school_permission(p_school_id, 'admissions.read')
    or private.has_school_permission(p_school_id, 'admissions.manage')
  ) then
    raise exception using errcode = '42501', message = 'Linked learner profile access is required.';
  end if;

  return query
  select
    school.name,
    student.student_number,
    student.first_name,
    student.middle_name,
    student.last_name,
    student.status,
    coalesce(current_enrollment.status, 'not_enrolled'),
    current_enrollment.class_level_name,
    current_enrollment.class_stream_name,
    current_enrollment.academic_year_name,
    current_enrollment.academic_term_name,
    coalesce(guardian_data.contacts, '[]'::jsonb),
    coalesce(enrollment_data.history, '[]'::jsonb)
  from public.students as student
  join public.schools as school on school.id = student.school_id
  left join lateral (
    select
      enrollment.status,
      class_level.name as class_level_name,
      class_stream.name as class_stream_name,
      academic_year.name as academic_year_name,
      active_term.name as academic_term_name
    from public.enrollments as enrollment
    join public.academic_years as academic_year
      on academic_year.school_id = enrollment.school_id
      and academic_year.id = enrollment.academic_year_id
    join public.class_levels as class_level
      on class_level.school_id = enrollment.school_id
      and class_level.id = enrollment.class_level_id
    left join public.class_streams as class_stream
      on class_stream.school_id = enrollment.school_id
      and class_stream.id = enrollment.class_stream_id
    left join lateral (
      select term.name
      from public.academic_terms as term
      where term.school_id = enrollment.school_id
        and term.academic_year_id = enrollment.academic_year_id
      order by
        (current_date between term.starts_on and term.ends_on) desc,
        abs(term.starts_on - current_date),
        term.position desc
      limit 1
    ) as active_term on true
    where enrollment.school_id = student.school_id
      and enrollment.student_id = student.id
    order by academic_year.is_current desc,
      (enrollment.status = 'enrolled') desc,
      enrollment.starts_on desc
    limit 1
  ) as current_enrollment on true
  left join lateral (
    select jsonb_agg(
      jsonb_build_object(
        'name', guardian.full_name,
        'relationship', student_guardian.relationship,
        'phone', guardian.phone,
        'is_primary', student_guardian.is_primary
      )
      order by student_guardian.is_primary desc, guardian.full_name
    ) as contacts
    from public.student_guardians as student_guardian
    join public.guardians as guardian
      on guardian.school_id = student_guardian.school_id
      and guardian.id = student_guardian.guardian_id
    where student_guardian.school_id = student.school_id
      and student_guardian.student_id = student.id
      and (
        private.has_school_permission(student.school_id, 'school.manage')
        or private.has_school_permission(student.school_id, 'admissions.read')
        or private.has_school_permission(student.school_id, 'admissions.manage')
        or exists (
          select 1
          from public.guardian_user_links as guardian_link
          where guardian_link.school_id = student_guardian.school_id
            and guardian_link.guardian_id = student_guardian.guardian_id
            and guardian_link.user_id = auth.uid()
        )
      )
  ) as guardian_data on true
  left join lateral (
    select jsonb_agg(
      jsonb_build_object(
        'academic_year', academic_year.name,
        'class_level', class_level.name,
        'class_stream', class_stream.name,
        'status', enrollment.status,
        'starts_on', enrollment.starts_on,
        'ends_on', enrollment.ends_on
      )
      order by academic_year.starts_on desc, enrollment.starts_on desc
    ) as history
    from public.enrollments as enrollment
    join public.academic_years as academic_year
      on academic_year.school_id = enrollment.school_id
      and academic_year.id = enrollment.academic_year_id
    join public.class_levels as class_level
      on class_level.school_id = enrollment.school_id
      and class_level.id = enrollment.class_level_id
    left join public.class_streams as class_stream
      on class_stream.school_id = enrollment.school_id
      and class_stream.id = enrollment.class_stream_id
    where enrollment.school_id = student.school_id
      and enrollment.student_id = student.id
  ) as enrollment_data on true
  where student.school_id = p_school_id
    and student.id = p_student_id;
end;
$$;

revoke all on function public.get_portal_learner_summary(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.get_portal_learner_summary(uuid, uuid)
  to authenticated;
