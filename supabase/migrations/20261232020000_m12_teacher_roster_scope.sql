create policy students_read_assigned_class
  on public.students for select to authenticated
  using (
    status = 'active'
    and
    exists (
      select 1
      from public.enrollments as enrollment
      where enrollment.school_id = students.school_id
        and enrollment.student_id = students.id
        and enrollment.status = 'enrolled'
        and private.has_assigned_attendance_class(
          enrollment.school_id,
          enrollment.academic_year_id,
          enrollment.class_level_id,
          enrollment.class_stream_id
        )
    )
  );

create policy enrollments_read_assigned_class
  on public.enrollments for select to authenticated
  using (
    status = 'enrolled'
    and private.has_assigned_attendance_class(
      school_id,
      academic_year_id,
      class_level_id,
      class_stream_id
    )
  );
