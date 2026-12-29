insert into public.permissions (key, description) values
  ('reports.read', 'Read cross-module school reports and audit summaries.'),
  ('reports.export', 'Print or export school reports.')
on conflict (key) do nothing;

create or replace function private.provision_school_admin_report_permissions()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.is_system and new.key = 'school_admin' then
    insert into public.role_permissions (school_id, role_id, permission_key)
    values
      (new.school_id, new.id, 'reports.read'),
      (new.school_id, new.id, 'reports.export'),
      (new.school_id, new.id, 'audit.read')
    on conflict do nothing;
  end if;
  return new;
end;
$$;

revoke all on function private.provision_school_admin_report_permissions()
  from public, anon, authenticated;

create trigger school_admin_report_permissions
  after insert on public.roles
  for each row execute function private.provision_school_admin_report_permissions();

insert into public.role_permissions (school_id, role_id, permission_key)
select role.school_id, role.id, permission.key
from public.roles as role
cross join public.permissions as permission
where role.is_system
  and role.key = 'school_admin'
  and permission.key in ('reports.read', 'reports.export', 'audit.read')
on conflict do nothing;

create or replace function public.report_student_directory(
  p_school_id uuid,
  p_search text default null,
  p_limit integer default 100,
  p_offset integer default 0
)
returns table (
  student_id uuid,
  student_number text,
  student_name text,
  sex text,
  status text,
  class_level_name text,
  class_stream_name text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (
    private.has_school_permission(p_school_id, 'school.manage')
    or private.has_school_permission(p_school_id, 'reports.read')
  ) then
    raise exception using errcode = '42501', message = 'Report access is required.';
  end if;

  return query
  select student.id,
    student.student_number,
    trim(concat_ws(' ', student.first_name, student.middle_name, student.last_name)),
    student.sex,
    student.status,
    level.name,
    stream.name
  from public.students as student
  left join lateral (
    select enrollment.class_level_id, enrollment.class_stream_id
    from public.enrollments as enrollment
    where enrollment.school_id = p_school_id
      and enrollment.student_id = student.id
      and enrollment.status = 'enrolled'
    order by enrollment.starts_on desc
    limit 1
  ) as enrollment on true
  left join public.class_levels as level
    on level.school_id = p_school_id and level.id = enrollment.class_level_id
  left join public.class_streams as stream
    on stream.school_id = p_school_id and stream.id = enrollment.class_stream_id
  where student.school_id = p_school_id
    and (
      p_search is null
      or btrim(p_search) = ''
      or student.student_number ilike '%' || btrim(p_search) || '%'
      or student.first_name ilike '%' || btrim(p_search) || '%'
      or student.last_name ilike '%' || btrim(p_search) || '%'
    )
  order by student.last_name, student.first_name
  limit greatest(1, least(coalesce(p_limit, 100), 500))
  offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

revoke all on function public.report_student_directory(uuid, text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.report_student_directory(uuid, text, integer, integer)
  to authenticated;

create or replace function public.report_fee_balances(
  p_school_id uuid,
  p_academic_year_id uuid default null,
  p_limit integer default 100,
  p_offset integer default 0
)
returns table (
  student_id uuid,
  student_number text,
  student_name text,
  currency_code text,
  invoiced numeric,
  adjustments numeric,
  paid numeric,
  balance numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (
    private.has_school_permission(p_school_id, 'school.manage')
    or private.has_school_permission(p_school_id, 'reports.read')
  ) then
    raise exception using errcode = '42501', message = 'Report access is required.';
  end if;

  return query
  with invoice_totals as (
    select invoice.school_id, invoice.student_id, invoice.currency_code,
      sum(invoice_item.amount) as invoiced
    from public.invoices as invoice
    join public.invoice_items as invoice_item
      on invoice_item.school_id = invoice.school_id
      and invoice_item.invoice_id = invoice.id
    where invoice.school_id = p_school_id
      and (p_academic_year_id is null or invoice.academic_year_id = p_academic_year_id)
    group by invoice.school_id, invoice.student_id, invoice.currency_code
  ),
  adjustment_totals as (
    select adjustment.school_id, invoice.student_id,
      sum(adjustment.amount * case when adjustment.adjustment_type = 'discount' then -1
                                   when adjustment.adjustment_type = 'credit' then -1
                                   else 1 end) as adjustments
    from public.adjustments as adjustment
    join public.invoices as invoice
      on invoice.school_id = adjustment.school_id and invoice.id = adjustment.invoice_id
    where adjustment.school_id = p_school_id
      and (p_academic_year_id is null or invoice.academic_year_id = p_academic_year_id)
    group by adjustment.school_id, invoice.student_id
  ),
  payment_totals as (
    select allocation.school_id, invoice.student_id,
      sum(allocation.amount) as paid
    from public.payment_allocations as allocation
    join public.payments as payment
      on payment.school_id = allocation.school_id
      and payment.id = allocation.payment_id
      and payment.status = 'posted'
    join public.invoices as invoice
      on invoice.school_id = allocation.school_id and invoice.id = allocation.invoice_id
    where allocation.school_id = p_school_id
      and (p_academic_year_id is null or invoice.academic_year_id = p_academic_year_id)
    group by allocation.school_id, invoice.student_id
  )
  select student.id, student.student_number,
    trim(concat_ws(' ', student.first_name, student.middle_name, student.last_name)),
    invoice.currency_code,
    invoice.invoiced,
    coalesce(adjustment.adjustments, 0),
    coalesce(payment.paid, 0),
    invoice.invoiced - coalesce(adjustment.adjustments, 0) - coalesce(payment.paid, 0)
  from invoice_totals as invoice
  join public.students as student
    on student.school_id = invoice.school_id and student.id = invoice.student_id
  left join adjustment_totals as adjustment
    on adjustment.school_id = invoice.school_id
    and adjustment.student_id = invoice.student_id
  left join payment_totals as payment
    on payment.school_id = invoice.school_id
    and payment.student_id = invoice.student_id
  order by student.last_name, student.first_name
  limit greatest(1, least(coalesce(p_limit, 100), 500))
  offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

revoke all on function public.report_fee_balances(uuid, uuid, integer, integer)
  from public, anon, authenticated;
grant execute on function public.report_fee_balances(uuid, uuid, integer, integer)
  to authenticated;

create or replace function public.report_academic_summary(
  p_school_id uuid,
  p_academic_year_id uuid,
  p_academic_term_id uuid,
  p_limit integer default 100,
  p_offset integer default 0
)
returns table (
  student_id uuid,
  student_number text,
  student_name text,
  subject_count bigint,
  published_assessments bigint,
  average_score numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (
    private.has_school_permission(p_school_id, 'school.manage')
    or private.has_school_permission(p_school_id, 'reports.read')
  ) then
    raise exception using errcode = '42501', message = 'Report access is required.';
  end if;

  return query
  select student.id, student.student_number,
    trim(concat_ws(' ', student.first_name, student.middle_name, student.last_name)),
    count(distinct offering.subject_id),
    count(distinct assessment.id),
    round(avg((
      assessment.maximum_score > 0
    )::int * mark.score / nullif(assessment.maximum_score, 0) * 100), 2)
  from public.students as student
  left join public.enrollments as enrollment
    on enrollment.school_id = student.school_id
    and enrollment.student_id = student.id
    and enrollment.academic_year_id = p_academic_year_id
    and enrollment.status = 'enrolled'
  left join public.class_subjects as offering
    on offering.school_id = student.school_id
    and offering.academic_year_id = p_academic_year_id
    and offering.class_level_id = enrollment.class_level_id
    and (offering.class_stream_id is null
      or offering.class_stream_id is not distinct from enrollment.class_stream_id)
  left join public.assessments as assessment
    on assessment.school_id = p_school_id
    and assessment.academic_year_id = p_academic_year_id
    and assessment.academic_term_id = p_academic_term_id
    and assessment.status = 'published'
    and assessment.class_subject_id = offering.id
  left join public.assessment_marks as mark
    on mark.school_id = assessment.school_id
    and mark.assessment_id = assessment.id
    and mark.student_id = student.id
  where student.school_id = p_school_id
    and enrollment.id is not null
  group by student.id, student.student_number, student.first_name,
    student.middle_name, student.last_name
  order by student.last_name, student.first_name
  limit greatest(1, least(coalesce(p_limit, 100), 500))
  offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

revoke all on function public.report_academic_summary(uuid, uuid, uuid, integer, integer)
  from public, anon, authenticated;
grant execute on function public.report_academic_summary(uuid, uuid, uuid, integer, integer)
  to authenticated;

create or replace function public.list_audit_reports(
  p_school_id uuid,
  p_limit integer default 100,
  p_offset integer default 0
)
returns table (
  source text,
  audit_id uuid,
  actor_user_id uuid,
  action text,
  entity_type text,
  entity_id uuid,
  metadata jsonb,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (
    private.has_school_permission(p_school_id, 'school.manage')
    or private.has_school_permission(p_school_id, 'audit.read')
  ) then
    raise exception using errcode = '42501', message = 'Audit report access is required.';
  end if;

  return query
  select 'school'::text, audit.id, audit.actor_user_id, audit.action,
    audit.entity_type, audit.entity_id, audit.metadata, audit.created_at
  from public.audit_logs as audit
  where audit.school_id = p_school_id
  union all
  select 'finance', audit.id, audit.actor_user_id, audit.action,
    audit.entity_type, audit.entity_id, audit.metadata, audit.created_at
  from public.finance_audit_history as audit
  where audit.school_id = p_school_id
  union all
  select 'assessment', audit.id, audit.actor_user_id, audit.action,
    audit.entity_type, audit.entity_id, audit.metadata, audit.created_at
  from public.assessment_audit_history as audit
  where audit.school_id = p_school_id
  union all
  select 'portal', audit.id, audit.actor_user_id, audit.action,
    audit.entity_type, audit.entity_id, audit.metadata, audit.created_at
  from public.portal_audit_history as audit
  where audit.school_id = p_school_id
  order by created_at desc
  limit greatest(1, least(coalesce(p_limit, 100), 500))
  offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

revoke all on function public.list_audit_reports(uuid, integer, integer)
  from public, anon, authenticated;
grant execute on function public.list_audit_reports(uuid, integer, integer)
  to authenticated;
