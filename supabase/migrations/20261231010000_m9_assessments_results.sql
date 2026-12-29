insert into public.permissions (key, description) values
  ('assessments.read', 'Read assessment setup, marks and approved results.'),
  ('assessments.manage', 'Configure assessment components and assessments.'),
  ('assessments.enter', 'Enter and submit marks for assigned classes.'),
  ('assessments.review', 'Review and approve submitted marks.'),
  ('assessments.publish', 'Publish approved assessment results.'),
  ('assessments.report', 'View published learner report cards.')
on conflict (key) do nothing;

create or replace function private.provision_school_admin_assessment_permissions()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.is_system and new.key = 'school_admin' then
    insert into public.role_permissions (school_id, role_id, permission_key)
    values
      (new.school_id, new.id, 'assessments.read'),
      (new.school_id, new.id, 'assessments.manage'),
      (new.school_id, new.id, 'assessments.enter'),
      (new.school_id, new.id, 'assessments.review'),
      (new.school_id, new.id, 'assessments.publish'),
      (new.school_id, new.id, 'assessments.report')
    on conflict do nothing;
  elsif new.is_system and new.key = 'teacher' then
    insert into public.role_permissions (school_id, role_id, permission_key)
    values
      (new.school_id, new.id, 'assessments.read'),
      (new.school_id, new.id, 'assessments.enter')
    on conflict do nothing;
  end if;
  return new;
end;
$$;

revoke all on function private.provision_school_admin_assessment_permissions()
  from public, anon, authenticated;

create trigger school_admin_assessment_permissions
  after insert on public.roles
  for each row execute function private.provision_school_admin_assessment_permissions();

insert into public.role_permissions (school_id, role_id, permission_key)
select role.school_id, role.id, permission.key
from public.roles as role
cross join public.permissions as permission
where role.is_system
  and (
    (role.key = 'school_admin' and permission.key like 'assessments.%')
    or (role.key = 'teacher' and permission.key = 'assessments.enter')
  )
on conflict do nothing;

alter table public.academic_terms
  add constraint academic_terms_school_year_id_key
  unique (school_id, academic_year_id, id);

create table public.assessment_components (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  academic_year_id uuid not null,
  academic_term_id uuid not null,
  class_subject_id uuid not null,
  name text not null check (length(btrim(name)) between 1 and 100),
  weight numeric(5, 2) not null check (weight > 0 and weight <= 100),
  position integer not null default 1 check (position > 0),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (school_id, academic_year_id, class_subject_id)
    references public.class_subjects(school_id, academic_year_id, id) on delete cascade,
  foreign key (school_id, academic_year_id, academic_term_id)
    references public.academic_terms(school_id, academic_year_id, id) on delete cascade,
  unique (school_id, id),
  unique (school_id, academic_year_id, academic_term_id, class_subject_id, id),
  unique (school_id, academic_year_id, academic_term_id, class_subject_id, position)
);

create unique index assessment_components_name_idx
  on public.assessment_components(
    school_id, academic_year_id, academic_term_id, class_subject_id, lower(name)
  );

create table public.assessments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  academic_year_id uuid not null,
  academic_term_id uuid not null,
  class_subject_id uuid not null,
  component_id uuid not null,
  title text not null check (length(btrim(title)) between 1 and 160),
  assessment_type text not null default 'continuous'
    check (assessment_type in ('continuous', 'examination')),
  maximum_score numeric(8, 2) not null check (maximum_score > 0),
  status text not null default 'draft'
    check (status in ('draft', 'in_review', 'approved', 'published')),
  revision integer not null default 1 check (revision > 0),
  created_by uuid references auth.users(id) on delete set null,
  submitted_by uuid references auth.users(id) on delete set null,
  submitted_at timestamptz,
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  published_by uuid references auth.users(id) on delete set null,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (school_id, academic_year_id, class_subject_id)
    references public.class_subjects(school_id, academic_year_id, id) on delete restrict,
  foreign key (school_id, academic_year_id, academic_term_id)
    references public.academic_terms(school_id, academic_year_id, id) on delete restrict,
  foreign key (
    school_id, academic_year_id, academic_term_id, class_subject_id, component_id
  ) references public.assessment_components(
    school_id, academic_year_id, academic_term_id, class_subject_id, id
  ) on delete restrict,
  unique (school_id, id),
  unique (school_id, academic_year_id, academic_term_id, class_subject_id, id)
);

create index assessments_scope_status_idx
  on public.assessments(
    school_id, academic_year_id, academic_term_id, class_subject_id, status
  );

create table public.assessment_marks (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  assessment_id uuid not null,
  student_id uuid not null,
  score numeric(8, 2) not null check (score >= 0),
  note text check (note is null or length(note) <= 1000),
  recorded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (school_id, assessment_id)
    references public.assessments(school_id, id) on delete cascade,
  foreign key (school_id, student_id)
    references public.students(school_id, id) on delete cascade,
  unique (school_id, assessment_id, student_id),
  unique (school_id, id)
);

create index assessment_marks_student_idx
  on public.assessment_marks(school_id, student_id, assessment_id);

create table public.assessment_audit_history (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  actor_user_id uuid references auth.users(id) on delete set null,
  action text not null check (length(btrim(action)) between 1 and 100),
  entity_type text not null check (length(btrim(entity_type)) between 1 and 80),
  entity_id uuid not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index assessment_audit_history_school_created_idx
  on public.assessment_audit_history(school_id, created_at desc);
create index assessment_audit_history_entity_idx
  on public.assessment_audit_history(school_id, entity_type, entity_id, created_at desc);

create or replace function private.touch_assessment_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger assessment_components_touch_updated_at
  before update on public.assessment_components
  for each row execute function private.touch_assessment_updated_at();
create trigger assessments_touch_updated_at
  before update on public.assessments
  for each row execute function private.touch_assessment_updated_at();
create trigger assessment_marks_touch_updated_at
  before update on public.assessment_marks
  for each row execute function private.touch_assessment_updated_at();

create or replace function private.protect_assessment_component()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (
    select 1
    from public.assessments as assessment
    where assessment.school_id = old.school_id
      and assessment.component_id = old.id
      and assessment.status <> 'draft'
  ) then
    raise exception using errcode = '23514',
      message = 'Assessment components cannot change after marks are submitted for review.';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger assessment_components_protect_workflow
  before update or delete on public.assessment_components
  for each row execute function private.protect_assessment_component();

create or replace function private.write_assessment_audit(
  p_school_id uuid,
  p_action text,
  p_entity_type text,
  p_entity_id uuid,
  p_metadata jsonb default '{}'::jsonb
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.assessment_audit_history (
    school_id, actor_user_id, action, entity_type, entity_id, metadata
  ) values (
    p_school_id, auth.uid(), p_action, p_entity_type, p_entity_id,
    coalesce(p_metadata, '{}'::jsonb)
  );
$$;

create or replace function private.audit_assessment_setup_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row jsonb;
  v_school_id uuid;
  v_entity_id uuid;
  v_action text;
begin
  if tg_op = 'DELETE' then
    v_row := to_jsonb(old);
    v_school_id := old.school_id;
    v_entity_id := old.id;
    v_action := tg_table_name || '.deleted';
  else
    v_row := to_jsonb(new);
    v_school_id := new.school_id;
    v_entity_id := new.id;
    v_action := tg_table_name || case when tg_op = 'INSERT' then '.created' else '.updated' end;
  end if;

  perform private.write_assessment_audit(
    v_school_id, v_action, tg_table_name, v_entity_id,
    jsonb_build_object('record', v_row)
  );
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger assessment_components_audit
  after insert or update or delete on public.assessment_components
  for each row execute function private.audit_assessment_setup_change();
create trigger assessments_audit
  after insert on public.assessments
  for each row execute function private.audit_assessment_setup_change();

create or replace function private.can_read_assessment_scope(
  p_school_id uuid,
  p_class_subject_id uuid,
  p_academic_year_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    private.has_school_permission(p_school_id, 'school.manage')
    or private.has_school_permission(p_school_id, 'assessments.read')
    or private.has_school_permission(p_school_id, 'assessments.manage')
    or private.has_school_permission(p_school_id, 'assessments.review')
    or private.has_school_permission(p_school_id, 'assessments.publish')
    or private.has_school_permission(p_school_id, 'assessments.report')
    or private.has_assigned_teaching_access(
      p_school_id, p_class_subject_id, p_academic_year_id
    );
$$;

create or replace function private.can_enter_assessment_scope(
  p_school_id uuid,
  p_class_subject_id uuid,
  p_academic_year_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    private.has_school_permission(p_school_id, 'school.manage')
    or private.has_school_permission(p_school_id, 'assessments.manage')
    or private.has_assigned_teaching_access(
      p_school_id, p_class_subject_id, p_academic_year_id
    );
$$;

revoke all on function private.touch_assessment_updated_at()
  from public, anon, authenticated;
revoke all on function private.protect_assessment_component()
  from public, anon, authenticated;
revoke all on function private.write_assessment_audit(uuid, text, text, uuid, jsonb)
  from public, anon, authenticated;
revoke all on function private.audit_assessment_setup_change()
  from public, anon, authenticated;
revoke all on function private.can_read_assessment_scope(uuid, uuid, uuid)
  from public, anon, authenticated;
revoke all on function private.can_enter_assessment_scope(uuid, uuid, uuid)
  from public, anon, authenticated;
grant execute on function private.can_read_assessment_scope(uuid, uuid, uuid)
  to authenticated;
grant execute on function private.can_enter_assessment_scope(uuid, uuid, uuid)
  to authenticated;

create or replace function public.list_assessment_learners(p_assessment_id uuid)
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
  v_assessment public.assessments%rowtype;
begin
  select * into v_assessment
  from public.assessments
  where id = p_assessment_id;

  if not found or not private.can_read_assessment_scope(
    v_assessment.school_id, v_assessment.class_subject_id, v_assessment.academic_year_id
  ) then
    raise exception using errcode = '42501', message = 'Assessment access is required.';
  end if;

  return query
  select student.id, student.student_number, student.first_name, student.last_name
  from public.enrollments as enrollment
  join public.students as student
    on student.school_id = enrollment.school_id
    and student.id = enrollment.student_id
  join public.class_subjects as offering
    on offering.school_id = v_assessment.school_id
    and offering.academic_year_id = v_assessment.academic_year_id
    and offering.id = v_assessment.class_subject_id
  where enrollment.school_id = v_assessment.school_id
    and enrollment.academic_year_id = v_assessment.academic_year_id
    and enrollment.class_level_id = offering.class_level_id
    and (
      offering.class_stream_id is null
      or enrollment.class_stream_id is not distinct from offering.class_stream_id
    )
    and enrollment.status = 'enrolled'
    and student.status = 'active'
  order by student.last_name, student.first_name, student.student_number;
end;
$$;

create or replace function public.save_assessment_marks(
  p_assessment_id uuid,
  p_expected_revision integer,
  p_marks jsonb
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_assessment public.assessments%rowtype;
  v_mark record;
  v_student_count integer := 0;
  v_seen_student_ids uuid[] := '{}'::uuid[];
begin
  if auth.uid() is null then
    raise exception using errcode = '28000', message = 'Authentication is required.';
  end if;
  if jsonb_typeof(p_marks) is distinct from 'array' then
    raise exception using errcode = '22023', message = 'Marks must be provided as an array.';
  end if;

  select * into v_assessment
  from public.assessments
  where id = p_assessment_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Assessment was not found.';
  end if;
  if not private.can_enter_assessment_scope(
    v_assessment.school_id, v_assessment.class_subject_id, v_assessment.academic_year_id
  ) then
    raise exception using errcode = '42501', message = 'Assessment entry permission is required.';
  end if;
  if v_assessment.status <> 'draft' then
    raise exception using errcode = '23514', message = 'Submitted assessment marks are read-only.';
  end if;
  if v_assessment.revision <> p_expected_revision then
    raise exception using errcode = 'P0002', message = 'Stale assessment write rejected.';
  end if;

  for v_mark in
    select * from jsonb_to_recordset(p_marks) as marks(student_id uuid, score numeric, note text)
  loop
    if v_mark.student_id is null or v_mark.score is null
       or v_mark.score < 0 or v_mark.score > v_assessment.maximum_score then
      raise exception using errcode = '22023',
        message = 'Each score must be between zero and the assessment maximum.';
    end if;
    if v_mark.student_id = any(v_seen_student_ids) then
      raise exception using errcode = '23505', message = 'Duplicate learner in assessment marks.';
    end if;
    v_seen_student_ids := array_append(v_seen_student_ids, v_mark.student_id);

    if not exists (
      select 1
      from public.enrollments as enrollment
      join public.students as student
        on student.school_id = enrollment.school_id
        and student.id = enrollment.student_id
      join public.class_subjects as offering
        on offering.school_id = v_assessment.school_id
        and offering.academic_year_id = v_assessment.academic_year_id
        and offering.id = v_assessment.class_subject_id
      where enrollment.school_id = v_assessment.school_id
        and enrollment.academic_year_id = v_assessment.academic_year_id
        and enrollment.class_level_id = offering.class_level_id
        and (
          offering.class_stream_id is null
          or enrollment.class_stream_id is not distinct from offering.class_stream_id
        )
        and enrollment.student_id = v_mark.student_id
        and enrollment.status = 'enrolled'
        and student.status = 'active'
    ) then
      raise exception using errcode = '23514',
        message = 'Learner is not actively enrolled in the assessment class.';
    end if;

    insert into public.assessment_marks (
      school_id, assessment_id, student_id, score, note, recorded_by
    ) values (
      v_assessment.school_id, v_assessment.id, v_mark.student_id, v_mark.score,
      nullif(v_mark.note, ''), auth.uid()
    )
    on conflict (school_id, assessment_id, student_id)
    do update set
      score = excluded.score,
      note = excluded.note,
      recorded_by = excluded.recorded_by,
      updated_at = now();
    v_student_count := v_student_count + 1;
  end loop;

  update public.assessments
  set revision = revision + 1,
      updated_at = now()
  where id = v_assessment.id
  returning revision into v_assessment.revision;

  perform private.write_assessment_audit(
    v_assessment.school_id, 'marks.saved', 'assessment', v_assessment.id,
    jsonb_build_object('updated_learner_count', v_student_count, 'revision', v_assessment.revision)
  );
  return v_assessment.revision;
end;
$$;

create or replace function public.submit_assessment(
  p_assessment_id uuid,
  p_expected_revision integer
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_assessment public.assessments%rowtype;
  v_expected_count integer;
  v_actual_count integer;
begin
  if auth.uid() is null then
    raise exception using errcode = '28000', message = 'Authentication is required.';
  end if;
  select * into v_assessment
  from public.assessments
  where id = p_assessment_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Assessment was not found.';
  end if;
  if not private.can_enter_assessment_scope(
    v_assessment.school_id, v_assessment.class_subject_id, v_assessment.academic_year_id
  ) then
    raise exception using errcode = '42501', message = 'Assessment entry permission is required.';
  end if;
  if v_assessment.status <> 'draft' then
    raise exception using errcode = '23514', message = 'Only draft assessments can be submitted.';
  end if;
  if v_assessment.revision <> p_expected_revision then
    raise exception using errcode = 'P0002', message = 'Stale assessment write rejected.';
  end if;

  select count(*) into v_expected_count
  from public.enrollments as enrollment
  join public.students as student
    on student.school_id = enrollment.school_id and student.id = enrollment.student_id
  join public.class_subjects as offering
    on offering.school_id = v_assessment.school_id
    and offering.academic_year_id = v_assessment.academic_year_id
    and offering.id = v_assessment.class_subject_id
  where enrollment.school_id = v_assessment.school_id
    and enrollment.academic_year_id = v_assessment.academic_year_id
    and enrollment.class_level_id = offering.class_level_id
    and (
      offering.class_stream_id is null
      or enrollment.class_stream_id is not distinct from offering.class_stream_id
    )
    and enrollment.status = 'enrolled'
    and student.status = 'active';
  select count(*) into v_actual_count
  from public.assessment_marks
  where school_id = v_assessment.school_id
    and assessment_id = v_assessment.id;

  if v_expected_count = 0 or v_expected_count <> v_actual_count then
    raise exception using errcode = '23514',
      message = 'Enter a valid mark for every actively enrolled learner before submission.';
  end if;

  update public.assessments
  set status = 'in_review',
      submitted_by = auth.uid(),
      submitted_at = now(),
      revision = revision + 1,
      updated_at = now()
  where id = v_assessment.id
  returning revision into v_assessment.revision;
  perform private.write_assessment_audit(
    v_assessment.school_id, 'assessment.submitted', 'assessment', v_assessment.id,
    jsonb_build_object('revision', v_assessment.revision, 'learner_count', v_expected_count)
  );
  return v_assessment.id;
end;
$$;

create or replace function public.review_assessment(
  p_assessment_id uuid,
  p_decision text,
  p_reason text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_assessment public.assessments%rowtype;
  v_action text;
begin
  if auth.uid() is null then
    raise exception using errcode = '28000', message = 'Authentication is required.';
  end if;
  select * into v_assessment
  from public.assessments
  where id = p_assessment_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Assessment was not found.';
  end if;
  if not (
    private.has_school_permission(v_assessment.school_id, 'school.manage')
    or private.has_school_permission(v_assessment.school_id, 'assessments.review')
  ) then
    raise exception using errcode = '42501', message = 'Assessment review permission is required.';
  end if;
  if v_assessment.status <> 'in_review' then
    raise exception using errcode = '23514', message = 'Only submitted assessments can be reviewed.';
  end if;
  if p_decision = 'approve' and v_assessment.submitted_by = auth.uid() then
    raise exception using errcode = '42501',
      message = 'A different reviewer must approve submitted marks.';
  end if;
  if p_decision is null or p_decision not in ('approve', 'return')
     or (p_decision = 'return' and length(btrim(coalesce(p_reason, ''))) = 0)
     or length(coalesce(p_reason, '')) > 2000 then
    raise exception using errcode = '22023',
      message = 'Choose approve or return; a return decision requires a reason.';
  end if;

  if p_decision = 'approve' then
    update public.assessments
    set status = 'approved',
        approved_by = auth.uid(),
        approved_at = now(),
        revision = revision + 1,
        updated_at = now()
    where id = v_assessment.id;
    v_action := 'assessment.approved';
  else
    update public.assessments
    set status = 'draft',
        submitted_by = null,
        submitted_at = null,
        approved_by = null,
        approved_at = null,
        revision = revision + 1,
        updated_at = now()
    where id = v_assessment.id;
    v_action := 'assessment.returned';
  end if;

  perform private.write_assessment_audit(
    v_assessment.school_id, v_action, 'assessment', v_assessment.id,
    jsonb_build_object('reason', nullif(btrim(p_reason), ''))
  );
  return v_assessment.id;
end;
$$;

create or replace function public.publish_assessment(p_assessment_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_assessment public.assessments%rowtype;
  v_component_count integer;
  v_assessed_component_count integer;
  v_weight_total numeric;
begin
  if auth.uid() is null then
    raise exception using errcode = '28000', message = 'Authentication is required.';
  end if;
  select * into v_assessment
  from public.assessments
  where id = p_assessment_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Assessment was not found.';
  end if;
  if not (
    private.has_school_permission(v_assessment.school_id, 'school.manage')
    or private.has_school_permission(v_assessment.school_id, 'assessments.publish')
  ) then
    raise exception using errcode = '42501', message = 'Assessment publication permission is required.';
  end if;
  if v_assessment.status <> 'approved' then
    raise exception using errcode = '23514', message = 'Only an approved assessment can be published.';
  end if;

  select count(*), coalesce(sum(component.weight), 0)
  into v_component_count, v_weight_total
  from public.assessment_components as component
  where component.school_id = v_assessment.school_id
    and component.academic_year_id = v_assessment.academic_year_id
    and component.academic_term_id = v_assessment.academic_term_id
    and component.class_subject_id = v_assessment.class_subject_id;
  if v_component_count = 0 or v_weight_total <> 100 then
    raise exception using errcode = '23514',
      message = 'Assessment component weights must total exactly 100 before publication.';
  end if;
  select count(distinct component.id) into v_assessed_component_count
  from public.assessment_components as component
  where component.school_id = v_assessment.school_id
    and component.academic_year_id = v_assessment.academic_year_id
    and component.academic_term_id = v_assessment.academic_term_id
    and component.class_subject_id = v_assessment.class_subject_id
    and exists (
      select 1 from public.assessments as assessment
      where assessment.school_id = component.school_id
        and assessment.component_id = component.id
    );
  if v_assessed_component_count <> v_component_count then
    raise exception using errcode = '23514',
      message = 'Every weighted component must include at least one assessment.';
  end if;
  if exists (
    select 1 from public.assessments as assessment
    where assessment.school_id = v_assessment.school_id
      and assessment.academic_year_id = v_assessment.academic_year_id
      and assessment.academic_term_id = v_assessment.academic_term_id
      and assessment.class_subject_id = v_assessment.class_subject_id
      and assessment.status not in ('approved', 'published')
  ) then
    raise exception using errcode = '23514',
      message = 'All assessments for this subject and term must be approved before publication.';
  end if;

  update public.assessments
  set status = 'published',
      published_by = auth.uid(),
      published_at = now(),
      revision = revision + 1,
      updated_at = now()
  where id = v_assessment.id;
  perform private.write_assessment_audit(
    v_assessment.school_id, 'assessment.published', 'assessment', v_assessment.id,
    jsonb_build_object('approved_by', v_assessment.approved_by)
  );
  return v_assessment.id;
end;
$$;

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
begin
  if auth.uid() is null then
    raise exception using errcode = '28000', message = 'Authentication is required.';
  end if;
  if not (
    private.has_school_permission(p_school_id, 'school.manage')
    or private.has_school_permission(p_school_id, 'assessments.read')
    or private.has_school_permission(p_school_id, 'assessments.manage')
    or private.has_school_permission(p_school_id, 'assessments.review')
    or private.has_school_permission(p_school_id, 'assessments.publish')
    or private.has_school_permission(p_school_id, 'assessments.report')
    or exists (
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
    )
  ) then
    raise exception using errcode = '42501', message = 'Published report-card access is required.';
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

alter table public.assessment_components enable row level security;
alter table public.assessment_components force row level security;
alter table public.assessments enable row level security;
alter table public.assessments force row level security;
alter table public.assessment_marks enable row level security;
alter table public.assessment_marks force row level security;
alter table public.assessment_audit_history enable row level security;
alter table public.assessment_audit_history force row level security;

create policy assessment_components_read
  on public.assessment_components for select to authenticated
  using (private.can_read_assessment_scope(school_id, class_subject_id, academic_year_id));
create policy assessment_components_manage
  on public.assessment_components for all to authenticated
  using (
    private.has_school_permission(school_id, 'school.manage')
    or private.has_school_permission(school_id, 'assessments.manage')
  )
  with check (
    private.has_school_permission(school_id, 'school.manage')
    or private.has_school_permission(school_id, 'assessments.manage')
  );

create policy assessments_read
  on public.assessments for select to authenticated
  using (private.can_read_assessment_scope(school_id, class_subject_id, academic_year_id));
create policy assessments_create
  on public.assessments for insert to authenticated
  with check (
    status = 'draft'
    and (
      private.can_enter_assessment_scope(school_id, class_subject_id, academic_year_id)
    )
  );

create policy assessment_marks_read
  on public.assessment_marks for select to authenticated
  using (exists (
    select 1 from public.assessments as assessment
    where assessment.school_id = assessment_marks.school_id
      and assessment.id = assessment_marks.assessment_id
      and private.can_read_assessment_scope(
        assessment.school_id, assessment.class_subject_id, assessment.academic_year_id
      )
  ));

create policy assessment_audit_history_read
  on public.assessment_audit_history for select to authenticated
  using (
    private.has_school_permission(school_id, 'school.manage')
    or private.has_school_permission(school_id, 'assessments.read')
    or private.has_school_permission(school_id, 'assessments.manage')
    or private.has_school_permission(school_id, 'assessments.review')
    or private.has_school_permission(school_id, 'assessments.publish')
  );

create or replace function private.prevent_assessment_history_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception using errcode = '23514', message = 'Assessment audit history is immutable.';
end;
$$;

create trigger assessment_audit_history_immutable
  before update or delete on public.assessment_audit_history
  for each row execute function private.prevent_assessment_history_mutation();

revoke all on function private.prevent_assessment_history_mutation()
  from public, anon, authenticated;

revoke all on public.assessment_components, public.assessments,
  public.assessment_marks, public.assessment_audit_history
  from public, anon, authenticated;
grant select, insert, update, delete on public.assessment_components to authenticated;
grant select, insert on public.assessments to authenticated;
grant select on public.assessment_marks, public.assessment_audit_history to authenticated;
grant all on public.assessment_components, public.assessments,
  public.assessment_marks, public.assessment_audit_history to service_role;

revoke all on function public.list_assessment_learners(uuid)
  from public, anon, authenticated;
grant execute on function public.list_assessment_learners(uuid) to authenticated;
revoke all on function public.save_assessment_marks(uuid, integer, jsonb)
  from public, anon, authenticated;
grant execute on function public.save_assessment_marks(uuid, integer, jsonb) to authenticated;
revoke all on function public.submit_assessment(uuid, integer)
  from public, anon, authenticated;
grant execute on function public.submit_assessment(uuid, integer) to authenticated;
revoke all on function public.review_assessment(uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.review_assessment(uuid, text, text) to authenticated;
revoke all on function public.publish_assessment(uuid)
  from public, anon, authenticated;
grant execute on function public.publish_assessment(uuid) to authenticated;
revoke all on function public.get_student_report_card(uuid, uuid, uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.get_student_report_card(uuid, uuid, uuid, uuid)
  to authenticated;
