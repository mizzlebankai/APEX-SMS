create or replace function public.list_class_subject_learners(
  p_school_id uuid,
  p_academic_year_id uuid,
  p_class_subject_id uuid
)
returns table (
  student_id uuid,
  student_number text,
  first_name text,
  last_name text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_offering public.class_subjects%rowtype;
begin
  select * into v_offering
  from public.class_subjects
  where school_id = p_school_id
    and academic_year_id = p_academic_year_id
    and id = p_class_subject_id;

  if not found or not private.can_read_assessment_scope(
    p_school_id, p_class_subject_id, p_academic_year_id
  ) then
    raise exception using errcode = '42501', message = 'Assessment access is required.';
  end if;

  return query
  select student.id, student.student_number, student.first_name, student.last_name
  from public.enrollments as enrollment
  join public.students as student
    on student.school_id = enrollment.school_id
    and student.id = enrollment.student_id
  where enrollment.school_id = p_school_id
    and enrollment.academic_year_id = p_academic_year_id
    and enrollment.class_level_id = v_offering.class_level_id
    and (
      v_offering.class_stream_id is null
      or enrollment.class_stream_id is not distinct from v_offering.class_stream_id
    )
    and enrollment.status = 'enrolled'
    and student.status = 'active'
  order by student.last_name, student.first_name, student.student_number;
end;
$$;

revoke all on function public.list_class_subject_learners(uuid, uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.list_class_subject_learners(uuid, uuid, uuid)
  to authenticated;
