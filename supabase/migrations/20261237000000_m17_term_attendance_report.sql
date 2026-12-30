create or replace function public.get_student_term_attendance(
  p_school_id uuid,
  p_academic_year_id uuid,
  p_academic_term_id uuid,
  p_student_id uuid
)
returns table (
  school_days bigint,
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
declare
  v_term_start date;
  v_term_end date;
begin
  if auth.uid() is null then
    raise exception using errcode = '28000', message = 'Authentication is required.';
  end if;
  if not (
    private.is_linked_to_student(p_school_id, p_student_id)
    or private.has_school_permission(p_school_id, 'school.manage')
    or private.has_school_permission(p_school_id, 'attendance.read')
    or private.has_school_permission(p_school_id, 'attendance.report')
    or private.has_school_permission(p_school_id, 'attendance.correct')
    or private.has_school_permission(p_school_id, 'reports.read')
    or exists (
      select 1
      from public.enrollments as enrollment
      where enrollment.school_id = p_school_id
        and enrollment.student_id = p_student_id
        and enrollment.academic_year_id = p_academic_year_id
        and private.has_assigned_attendance_class(
          p_school_id,
          enrollment.academic_year_id,
          enrollment.class_level_id,
          enrollment.class_stream_id
        )
    )
  ) then
    raise exception using errcode = '42501', message = 'Linked learner or attendance report access is required.';
  end if;

  select term.starts_on, term.ends_on
    into v_term_start, v_term_end
  from public.academic_terms as term
  where term.school_id = p_school_id
    and term.academic_year_id = p_academic_year_id
    and term.id = p_academic_term_id;
  if not found then
    raise exception using errcode = 'P0002', message = 'Academic term was not found.';
  end if;

  return query
  select
    count(distinct session.id) filter (where record.id is not null),
    count(record.id) filter (where record.status = 'present'),
    count(record.id) filter (where record.status = 'absent'),
    count(record.id) filter (where record.status = 'late'),
    count(record.id) filter (where record.status = 'excused'),
    count(record.id)
  from public.enrollments as enrollment
  join public.students as student
    on student.school_id = enrollment.school_id and student.id = enrollment.student_id
  left join public.attendance_sessions as session
    on session.school_id = enrollment.school_id
    and session.academic_year_id = enrollment.academic_year_id
    and session.class_level_id = enrollment.class_level_id
    and session.class_stream_id is not distinct from enrollment.class_stream_id
    and session.attendance_date between v_term_start and v_term_end
    and session.status = 'finalized'
  left join public.attendance_records as record
    on record.school_id = session.school_id
    and record.session_id = session.id
    and record.student_id = enrollment.student_id
  where enrollment.school_id = p_school_id
    and enrollment.academic_year_id = p_academic_year_id
    and enrollment.student_id = p_student_id
    and enrollment.status in ('enrolled', 'completed')
    and student.status = 'active';
end;
$$;

revoke all on function public.get_student_term_attendance(uuid, uuid, uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.get_student_term_attendance(uuid, uuid, uuid, uuid)
  to authenticated;
