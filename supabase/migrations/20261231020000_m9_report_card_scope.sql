create or replace function public.get_student_report_card(
  p_school_id uuid,
  p_academic_year_id uuid,
  p_academic_term_id uuid,
  p_student_id uuid
)
returns table (
  student_id uuid,
  student_number text,
  first_name text,
  last_name text,
  subject_id uuid,
  subject_name text,
  score numeric,
  grade text,
  grade_label text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_school_wide_access boolean;
  v_assigned_only boolean := false;
begin
  if auth.uid() is null then
    raise exception using errcode = '28000', message = 'Authentication is required.';
  end if;

  v_school_wide_access :=
    private.has_school_permission(p_school_id, 'school.manage')
    or private.has_school_permission(p_school_id, 'assessments.read')
    or private.has_school_permission(p_school_id, 'assessments.manage')
    or private.has_school_permission(p_school_id, 'assessments.review')
    or private.has_school_permission(p_school_id, 'assessments.publish')
    or private.has_school_permission(p_school_id, 'assessments.report');

  if not v_school_wide_access then
    if not exists (
      select 1
      from public.class_subjects as offering
      join public.enrollments as enrollment
        on enrollment.school_id = offering.school_id
        and enrollment.academic_year_id = offering.academic_year_id
        and enrollment.class_level_id = offering.class_level_id
        and (
          offering.class_stream_id is null
          or enrollment.class_stream_id is not distinct from offering.class_stream_id
        )
      where offering.school_id = p_school_id
        and offering.academic_year_id = p_academic_year_id
        and enrollment.student_id = p_student_id
        and private.has_assigned_teaching_access(
          p_school_id, offering.id, p_academic_year_id
        )
    ) then
      raise exception using errcode = '42501', message = 'Published report-card access is required.';
    end if;
    v_assigned_only := true;
  end if;

  return query
  with eligible_offerings as (
    select offering.id as class_subject_id, offering.subject_id, subject.name as subject_name
    from public.class_subjects as offering
    join public.subjects as subject
      on subject.school_id = offering.school_id and subject.id = offering.subject_id
    join public.enrollments as enrollment
      on enrollment.school_id = offering.school_id
      and enrollment.academic_year_id = offering.academic_year_id
      and enrollment.class_level_id = offering.class_level_id
      and (
        offering.class_stream_id is null
        or enrollment.class_stream_id is not distinct from offering.class_stream_id
      )
    join public.students as student
      on student.school_id = enrollment.school_id and student.id = enrollment.student_id
    where offering.school_id = p_school_id
      and offering.academic_year_id = p_academic_year_id
      and enrollment.student_id = p_student_id
      and enrollment.status = 'enrolled'
      and student.status = 'active'
      and (
        not v_assigned_only
        or private.has_assigned_teaching_access(
          p_school_id, offering.id, p_academic_year_id
        )
      )
  ),
  term_components as (
    select component.id, component.class_subject_id, component.weight
    from public.assessment_components as component
    where component.school_id = p_school_id
      and component.academic_year_id = p_academic_year_id
      and component.academic_term_id = p_academic_term_id
  ),
  completed_components as (
    select component.class_subject_id, component.id, component.weight,
      avg(mark.score / assessment.maximum_score * 100) as component_score
    from term_components as component
    join public.assessments as assessment
      on assessment.school_id = p_school_id
      and assessment.academic_year_id = p_academic_year_id
      and assessment.academic_term_id = p_academic_term_id
      and assessment.class_subject_id = component.class_subject_id
      and assessment.component_id = component.id
      and assessment.status = 'published'
    join public.assessment_marks as mark
      on mark.school_id = assessment.school_id
      and mark.assessment_id = assessment.id
      and mark.student_id = p_student_id
    group by component.class_subject_id, component.id, component.weight
    having count(mark.id) = (
      select count(*) from public.assessments as expected
      where expected.school_id = p_school_id
        and expected.academic_year_id = p_academic_year_id
        and expected.academic_term_id = p_academic_term_id
        and expected.class_subject_id = component.class_subject_id
        and expected.component_id = component.id
    )
  ),
  complete_totals as (
    select offering.class_subject_id, offering.subject_id, offering.subject_name,
      sum(component.component_score * component.weight / 100) as total_score,
      count(component.id) as completed_count,
      (select count(*) from term_components as expected
       where expected.class_subject_id = offering.class_subject_id) as expected_count,
      (select coalesce(sum(expected.weight), 0) from term_components as expected
       where expected.class_subject_id = offering.class_subject_id) as weight_total
    from eligible_offerings as offering
    join completed_components as component
      on component.class_subject_id = offering.class_subject_id
    group by offering.class_subject_id, offering.subject_id, offering.subject_name
  )
  select p_student_id, student.student_number, student.first_name, student.last_name,
    total.subject_id, total.subject_name, round(total.total_score, 2),
    band.grade, band.label
  from complete_totals as total
  join public.students as student
    on student.school_id = p_school_id and student.id = p_student_id
  left join public.grading_schemes as scheme
    on scheme.school_id = p_school_id and scheme.is_default
  left join lateral (
    select candidate.grade, candidate.label
    from public.grading_bands as candidate
    where candidate.school_id = scheme.school_id
      and candidate.grading_scheme_id = scheme.id
      and candidate.minimum_score <= total.total_score * scheme.maximum_score / 100
    order by candidate.minimum_score desc
    limit 1
  ) as band on true
  where total.expected_count > 0
    and total.completed_count = total.expected_count
    and total.weight_total = 100
  order by total.subject_name;
end;
$$;

revoke all on function public.get_student_report_card(uuid, uuid, uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.get_student_report_card(uuid, uuid, uuid, uuid)
  to authenticated;
