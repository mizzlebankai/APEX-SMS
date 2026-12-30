create or replace function public.report_attendance_summary(
  p_school_id uuid,
  p_academic_year_id uuid,
  p_class_level_id uuid default null,
  p_class_stream_id uuid default null,
  p_from date default null,
  p_to date default null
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
    private.has_school_permission(p_school_id, 'school.manage')
    or private.has_school_permission(p_school_id, 'attendance.read')
    or private.has_school_permission(p_school_id, 'attendance.report')
    or private.has_school_permission(p_school_id, 'attendance.correct')
    or private.has_school_permission(p_school_id, 'reports.read')
  ) then
    raise exception using errcode = '42501', message = 'Attendance report permission is required.';
  end if;
  if not (
    private.has_school_permission(p_school_id, 'school.manage')
    or private.has_school_permission(p_school_id, 'attendance.report')
    or private.has_school_permission(p_school_id, 'attendance.correct')
    or private.has_school_permission(p_school_id, 'reports.read')
  ) and (
    p_class_level_id is null
    or not private.has_assigned_attendance_class(
      p_school_id, p_academic_year_id, p_class_level_id, p_class_stream_id
    )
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
    and (p_class_level_id is null or enrollment.class_level_id = p_class_level_id)
    and (p_class_stream_id is null or enrollment.class_stream_id = p_class_stream_id)
  left join public.attendance_sessions as session
    on session.school_id = enrollment.school_id
    and session.academic_year_id = enrollment.academic_year_id
    and session.class_level_id = enrollment.class_level_id
    and session.class_stream_id is not distinct from enrollment.class_stream_id
    and (p_from is null or session.attendance_date >= p_from)
    and (p_to is null or session.attendance_date <= p_to)
  left join public.attendance_records as record
    on record.school_id = session.school_id
    and record.session_id = session.id
    and record.student_id = student.id
  where student.school_id = p_school_id
  group by student.id, student.student_number, student.first_name, student.middle_name, student.last_name
  order by student.last_name, student.first_name, student.student_number;
end;
$$;

revoke all on function public.report_attendance_summary(uuid, uuid, uuid, uuid, date, date)
  from public, anon, authenticated;
grant execute on function public.report_attendance_summary(uuid, uuid, uuid, uuid, date, date)
  to authenticated;
