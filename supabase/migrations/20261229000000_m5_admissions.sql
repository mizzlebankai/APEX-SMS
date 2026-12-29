insert into public.permissions (key, description) values
  ('admissions.manage', 'Capture applicants, make admission decisions, manage learners and placements.'),
  ('admissions.read', 'Read admissions, learner profiles, guardians and enrolment history.'),
  ('admissions.documents.read', 'Read restricted applicant and learner documents.'),
  ('admissions.medical.read', 'Read restricted learner medical information.')
on conflict (key) do nothing;

create or replace function private.provision_school_admin_admissions_permissions()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.is_system and new.key = 'school_admin' then
    insert into public.role_permissions (school_id, role_id, permission_key)
    values
      (new.school_id, new.id, 'admissions.manage'),
      (new.school_id, new.id, 'admissions.read'),
      (new.school_id, new.id, 'admissions.documents.read'),
      (new.school_id, new.id, 'admissions.medical.read')
    on conflict do nothing;
  end if;
  return new;
end;
$$;

revoke all on function private.provision_school_admin_admissions_permissions()
  from public, anon, authenticated;

create trigger school_admin_admissions_permissions
  after insert on public.roles
  for each row execute function private.provision_school_admin_admissions_permissions();

insert into public.role_permissions (school_id, role_id, permission_key)
select role.school_id, role.id, permission.key
from public.roles as role
cross join public.permissions as permission
where role.is_system
  and role.key = 'school_admin'
  and permission.key in (
    'admissions.manage',
    'admissions.read',
    'admissions.documents.read',
    'admissions.medical.read'
  )
on conflict do nothing;

create table public.applicants (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  first_name text not null check (length(btrim(first_name)) between 1 and 100),
  middle_name text check (middle_name is null or length(btrim(middle_name)) <= 100),
  last_name text not null check (length(btrim(last_name)) between 1 and 100),
  date_of_birth date check (date_of_birth is null or date_of_birth < current_date),
  sex text not null default 'unspecified'
    check (sex in ('female', 'male', 'other', 'unspecified')),
  previous_school text check (previous_school is null or length(btrim(previous_school)) <= 160),
  guardian_name text not null check (length(btrim(guardian_name)) between 1 and 160),
  guardian_email text check (guardian_email is null or length(btrim(guardian_email)) <= 320),
  guardian_phone text check (guardian_phone is null or length(btrim(guardian_phone)) <= 40),
  notes text check (notes is null or length(notes) <= 4000),
  status text not null default 'applied'
    check (status in ('applied', 'under_review', 'approved', 'declined', 'withdrawn')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id)
);

create index applicants_school_status_created_idx
  on public.applicants(school_id, status, created_at desc);
create index applicants_school_name_idx
  on public.applicants(school_id, lower(last_name), lower(first_name));

create table public.students (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  applicant_id uuid not null,
  student_number text not null check (length(btrim(student_number)) between 1 and 40),
  first_name text not null check (length(btrim(first_name)) between 1 and 100),
  middle_name text check (middle_name is null or length(btrim(middle_name)) <= 100),
  last_name text not null check (length(btrim(last_name)) between 1 and 100),
  date_of_birth date check (date_of_birth is null or date_of_birth < current_date),
  sex text not null check (sex in ('female', 'male', 'other', 'unspecified')),
  status text not null default 'active'
    check (status in ('active', 'inactive', 'graduated', 'withdrawn')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (school_id, applicant_id)
    references public.applicants(school_id, id) on delete restrict,
  unique (school_id, id),
  unique (school_id, applicant_id),
  unique (school_id, student_number)
);

create index students_school_status_name_idx
  on public.students(school_id, status, lower(last_name), lower(first_name));

create table public.guardians (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  full_name text not null check (length(btrim(full_name)) between 1 and 160),
  email text check (email is null or length(btrim(email)) <= 320),
  phone text check (phone is null or length(btrim(phone)) <= 40),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id)
);

create unique index guardians_school_email_idx
  on public.guardians(school_id, lower(email))
  where email is not null;
create index guardians_school_name_idx
  on public.guardians(school_id, lower(full_name));

create table public.student_guardians (
  school_id uuid not null,
  student_id uuid not null,
  guardian_id uuid not null,
  relationship text not null check (length(btrim(relationship)) between 1 and 60),
  is_primary boolean not null default false,
  authorized_pickup boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (school_id, student_id, guardian_id),
  foreign key (school_id, student_id)
    references public.students(school_id, id) on delete cascade,
  foreign key (school_id, guardian_id)
    references public.guardians(school_id, id) on delete cascade
);

create unique index student_guardians_single_primary_idx
  on public.student_guardians(school_id, student_id)
  where is_primary;
create index student_guardians_guardian_idx
  on public.student_guardians(school_id, guardian_id);

alter table public.class_streams
  add constraint class_streams_school_id_level_key
  unique (school_id, id, class_level_id);

create table public.enrollments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  student_id uuid not null,
  academic_year_id uuid not null,
  class_level_id uuid not null,
  class_stream_id uuid,
  status text not null default 'enrolled'
    check (status in ('enrolled', 'completed', 'withdrawn', 'transferred')),
  starts_on date not null,
  ends_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (school_id, student_id)
    references public.students(school_id, id) on delete cascade,
  foreign key (school_id, academic_year_id)
    references public.academic_years(school_id, id) on delete restrict,
  foreign key (school_id, class_level_id)
    references public.class_levels(school_id, id) on delete restrict,
  foreign key (school_id, class_stream_id, class_level_id)
    references public.class_streams(school_id, id, class_level_id) on delete restrict,
  unique (school_id, id),
  unique (school_id, student_id, academic_year_id),
  check (ends_on is null or ends_on >= starts_on)
);

create index enrollments_school_year_level_idx
  on public.enrollments(school_id, academic_year_id, class_level_id, status);
create index enrollments_student_history_idx
  on public.enrollments(school_id, student_id, starts_on desc);

create table public.student_documents (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  applicant_id uuid,
  student_id uuid,
  document_type text not null
    check (document_type in ('identity', 'birth_certificate', 'previous_school_report', 'photo', 'medical_record', 'other')),
  title text not null check (length(btrim(title)) between 1 and 160),
  status text not null default 'required'
    check (status in ('required', 'received', 'verified', 'rejected')),
  file_path text check (file_path is null or length(btrim(file_path)) <= 1024),
  notes text check (notes is null or length(notes) <= 2000),
  verified_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((applicant_id is not null)::integer + (student_id is not null)::integer = 1),
  foreign key (school_id, applicant_id)
    references public.applicants(school_id, id) on delete cascade,
  foreign key (school_id, student_id)
    references public.students(school_id, id) on delete cascade,
  unique (school_id, id)
);

create unique index student_documents_applicant_type_idx
  on public.student_documents(school_id, applicant_id, document_type)
  where applicant_id is not null;
create unique index student_documents_student_type_idx
  on public.student_documents(school_id, student_id, document_type)
  where student_id is not null;
create index student_documents_student_status_idx
  on public.student_documents(school_id, student_id, status)
  where student_id is not null;

create table public.student_medical_records (
  school_id uuid not null,
  student_id uuid not null,
  allergies text check (allergies is null or length(allergies) <= 4000),
  conditions text check (conditions is null or length(conditions) <= 4000),
  notes text check (notes is null or length(notes) <= 4000),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (school_id, student_id),
  foreign key (school_id, student_id)
    references public.students(school_id, id) on delete cascade
);

create index student_medical_records_updated_idx
  on public.student_medical_records(school_id, updated_at desc);

create trigger applicants_touch_updated_at
  before update on public.applicants
  for each row execute function private.touch_updated_at();
create trigger students_touch_updated_at
  before update on public.students
  for each row execute function private.touch_updated_at();
create trigger guardians_touch_updated_at
  before update on public.guardians
  for each row execute function private.touch_updated_at();
create trigger enrollments_touch_updated_at
  before update on public.enrollments
  for each row execute function private.touch_updated_at();
create trigger student_documents_touch_updated_at
  before update on public.student_documents
  for each row execute function private.touch_updated_at();

create table private.school_student_number_counters (
  school_id uuid primary key references public.schools(id) on delete cascade,
  last_issued bigint not null default 0 check (last_issued >= 0)
);
revoke all on private.school_student_number_counters from public, anon, authenticated;

create or replace function private.next_student_number(p_school_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_number bigint;
  v_slug text;
begin
  insert into private.school_student_number_counters (school_id, last_issued)
  values (p_school_id, 1)
  on conflict (school_id) do update
    set last_issued = private.school_student_number_counters.last_issued + 1
  returning last_issued into v_number;

  select upper(slug) into v_slug
  from public.schools
  where id = p_school_id;

  if v_slug is null then
    raise exception using errcode = 'P0002', message = 'The school was not found.';
  end if;

  return left(v_slug, 24) || '-' || lpad(v_number::text, 6, '0');
end;
$$;

revoke all on function private.next_student_number(uuid) from public, anon, authenticated;

create or replace function public.save_applicant(
  p_school_id uuid,
  p_applicant_id uuid,
  p_first_name text,
  p_middle_name text,
  p_last_name text,
  p_date_of_birth date,
  p_sex text,
  p_previous_school text,
  p_guardian_name text,
  p_guardian_email text,
  p_guardian_phone text,
  p_notes text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_id uuid := auth.uid();
  v_applicant_id uuid;
begin
  if v_actor_id is null then
    raise exception using errcode = '28000', message = 'Authentication is required.';
  end if;
  if not (
    private.has_school_permission(p_school_id, 'school.manage')
    or private.has_school_permission(p_school_id, 'admissions.manage')
  ) then
    raise exception using errcode = '42501', message = 'Admissions management permission is required.';
  end if;
  if p_applicant_id is not null then
    perform 1 from public.applicants
    where school_id = p_school_id and id = p_applicant_id
      and status in ('applied', 'under_review')
    for update;
    if not found then
      raise exception using errcode = 'P0002', message = 'The editable applicant was not found.';
    end if;
  end if;

  if p_applicant_id is null then
    insert into public.applicants (
      school_id, first_name, middle_name, last_name, date_of_birth, sex,
      previous_school, guardian_name, guardian_email, guardian_phone, notes, created_by
    ) values (
      p_school_id, btrim(p_first_name), nullif(btrim(p_middle_name), ''),
      btrim(p_last_name), p_date_of_birth, coalesce(p_sex, 'unspecified'),
      nullif(btrim(p_previous_school), ''), btrim(p_guardian_name),
      nullif(lower(btrim(p_guardian_email)), ''), nullif(btrim(p_guardian_phone), ''),
      nullif(btrim(p_notes), ''), v_actor_id
    )
    returning id into v_applicant_id;
  else
    update public.applicants
    set first_name = btrim(p_first_name),
        middle_name = nullif(btrim(p_middle_name), ''),
        last_name = btrim(p_last_name),
        date_of_birth = p_date_of_birth,
        sex = coalesce(p_sex, 'unspecified'),
        previous_school = nullif(btrim(p_previous_school), ''),
        guardian_name = btrim(p_guardian_name),
        guardian_email = nullif(lower(btrim(p_guardian_email)), ''),
        guardian_phone = nullif(btrim(p_guardian_phone), ''),
        notes = nullif(btrim(p_notes), '')
    where school_id = p_school_id and id = p_applicant_id
    returning id into v_applicant_id;
  end if;

  insert into public.audit_logs (
    school_id, actor_user_id, action, entity_type, entity_id, metadata
  ) values (
    p_school_id, v_actor_id,
    case when p_applicant_id is null then 'applicant.created' else 'applicant.updated' end,
    'applicant', v_applicant_id, '{}'::jsonb
  );
  return v_applicant_id;
end;
$$;

create or replace function public.set_applicant_status(
  p_school_id uuid,
  p_applicant_id uuid,
  p_status text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_id uuid := auth.uid();
begin
  if v_actor_id is null then
    raise exception using errcode = '28000', message = 'Authentication is required.';
  end if;
  if not (
    private.has_school_permission(p_school_id, 'school.manage')
    or private.has_school_permission(p_school_id, 'admissions.manage')
  ) then
    raise exception using errcode = '42501', message = 'Admissions management permission is required.';
  end if;
  if p_status not in ('under_review', 'declined', 'withdrawn') then
    raise exception using errcode = '22023', message = 'Use the admission approval workflow for approved applicants.';
  end if;

  update public.applicants
  set status = p_status
  where school_id = p_school_id
    and id = p_applicant_id
    and status in ('applied', 'under_review');
  if not found then
    raise exception using errcode = 'P0002', message = 'The applicant was not found or has a final decision.';
  end if;

  insert into public.audit_logs (
    school_id, actor_user_id, action, entity_type, entity_id, metadata
  ) values (
    p_school_id, v_actor_id, 'applicant.status_changed', 'applicant',
    p_applicant_id, jsonb_build_object('status', p_status)
  );
end;
$$;

create or replace function public.approve_applicant(
  p_school_id uuid,
  p_applicant_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_id uuid := auth.uid();
  v_applicant public.applicants%rowtype;
  v_student_id uuid;
  v_guardian_id uuid;
begin
  if v_actor_id is null then
    raise exception using errcode = '28000', message = 'Authentication is required.';
  end if;
  if not (
    private.has_school_permission(p_school_id, 'school.manage')
    or private.has_school_permission(p_school_id, 'admissions.manage')
  ) then
    raise exception using errcode = '42501', message = 'Admissions management permission is required.';
  end if;

  select * into v_applicant
  from public.applicants
  where school_id = p_school_id and id = p_applicant_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'The applicant was not found.';
  end if;
  if v_applicant.status not in ('applied', 'under_review') then
    raise exception using errcode = '23514', message = 'Only pending applicants can be approved.';
  end if;

  insert into public.students (
    school_id, applicant_id, student_number, first_name, middle_name,
    last_name, date_of_birth, sex
  ) values (
    p_school_id, v_applicant.id, private.next_student_number(p_school_id),
    v_applicant.first_name, v_applicant.middle_name, v_applicant.last_name,
    v_applicant.date_of_birth, v_applicant.sex
  )
  returning id into v_student_id;

  insert into public.guardians (school_id, full_name, email, phone)
  values (
    p_school_id, v_applicant.guardian_name,
    v_applicant.guardian_email, v_applicant.guardian_phone
  )
  on conflict (school_id, (lower(email))) where email is not null
  do update set full_name = excluded.full_name, phone = excluded.phone
  returning id into v_guardian_id;

  insert into public.student_guardians (
    school_id, student_id, guardian_id, relationship, is_primary
  ) values (
    p_school_id, v_student_id, v_guardian_id, 'Guardian', true
  )
  on conflict (school_id, student_id, guardian_id)
  do update set is_primary = true;

  update public.student_documents
  set applicant_id = null, student_id = v_student_id
  where school_id = p_school_id and applicant_id = p_applicant_id;

  update public.applicants
  set status = 'approved'
  where school_id = p_school_id and id = p_applicant_id;

  insert into public.audit_logs (
    school_id, actor_user_id, action, entity_type, entity_id, metadata
  ) values (
    p_school_id, v_actor_id, 'applicant.approved', 'student', v_student_id,
    jsonb_build_object('applicant_id', p_applicant_id)
  );
  return v_student_id;
end;
$$;

create or replace function public.save_student_profile(
  p_school_id uuid,
  p_student_id uuid,
  p_first_name text,
  p_middle_name text,
  p_last_name text,
  p_date_of_birth date,
  p_sex text,
  p_status text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_id uuid := auth.uid();
begin
  if v_actor_id is null then
    raise exception using errcode = '28000', message = 'Authentication is required.';
  end if;
  if not (
    private.has_school_permission(p_school_id, 'school.manage')
    or private.has_school_permission(p_school_id, 'admissions.manage')
  ) then
    raise exception using errcode = '42501', message = 'Admissions management permission is required.';
  end if;
  if p_status not in ('active', 'inactive', 'graduated', 'withdrawn') then
    raise exception using errcode = '22023', message = 'Invalid student status.';
  end if;

  update public.students
  set first_name = btrim(p_first_name),
      middle_name = nullif(btrim(p_middle_name), ''),
      last_name = btrim(p_last_name),
      date_of_birth = p_date_of_birth,
      sex = coalesce(p_sex, 'unspecified'),
      status = p_status
  where school_id = p_school_id and id = p_student_id;
  if not found then
    raise exception using errcode = 'P0002', message = 'The student was not found.';
  end if;

  insert into public.audit_logs (
    school_id, actor_user_id, action, entity_type, entity_id, metadata
  ) values (
    p_school_id, v_actor_id, 'student.profile_updated', 'student',
    p_student_id, jsonb_build_object('status', p_status)
  );
end;
$$;

create or replace function public.save_student_document(
  p_school_id uuid,
  p_document_id uuid,
  p_applicant_id uuid,
  p_student_id uuid,
  p_document_type text,
  p_title text,
  p_status text,
  p_file_path text,
  p_notes text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_id uuid := auth.uid();
  v_document_id uuid;
begin
  if v_actor_id is null then
    raise exception using errcode = '28000', message = 'Authentication is required.';
  end if;
  if not (
    private.has_school_permission(p_school_id, 'school.manage')
    or private.has_school_permission(p_school_id, 'admissions.manage')
  ) then
    raise exception using errcode = '42501', message = 'Admissions management permission is required.';
  end if;
  if (p_applicant_id is null) = (p_student_id is null) then
    raise exception using errcode = '22023', message = 'Choose exactly one applicant or student.';
  end if;
  if p_status not in ('required', 'received', 'verified', 'rejected') then
    raise exception using errcode = '22023', message = 'Invalid document status.';
  end if;

  if p_document_id is null then
    insert into public.student_documents (
      school_id, applicant_id, student_id, document_type, title, status, file_path, notes,
      verified_by
    ) values (
      p_school_id, p_applicant_id, p_student_id, p_document_type, btrim(p_title),
      p_status, nullif(btrim(p_file_path), ''), nullif(btrim(p_notes), ''),
      case when p_status = 'verified' then v_actor_id end
    )
    returning id into v_document_id;
  else
    update public.student_documents
    set document_type = p_document_type,
        title = btrim(p_title),
        status = p_status,
        file_path = nullif(btrim(p_file_path), ''),
        notes = nullif(btrim(p_notes), ''),
        verified_by = case when p_status = 'verified' then v_actor_id else null end
    where school_id = p_school_id and id = p_document_id
      and applicant_id is not distinct from p_applicant_id
      and student_id is not distinct from p_student_id
    returning id into v_document_id;
    if not found then
      raise exception using errcode = 'P0002', message = 'The document was not found for that applicant or student.';
    end if;
  end if;

  insert into public.audit_logs (
    school_id, actor_user_id, action, entity_type, entity_id, metadata
  ) values (
    p_school_id, v_actor_id,
    case when p_document_id is null then 'student_document.created' else 'student_document.updated' end,
    'student_document', v_document_id,
    jsonb_build_object('status', p_status, 'document_type', p_document_type)
  );
  return v_document_id;
end;
$$;

create or replace function public.save_guardian_link(
  p_school_id uuid,
  p_student_id uuid,
  p_guardian_id uuid,
  p_full_name text,
  p_email text,
  p_phone text,
  p_relationship text,
  p_is_primary boolean,
  p_authorized_pickup boolean
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_id uuid := auth.uid();
  v_guardian_id uuid;
begin
  if v_actor_id is null then
    raise exception using errcode = '28000', message = 'Authentication is required.';
  end if;
  if not (
    private.has_school_permission(p_school_id, 'school.manage')
    or private.has_school_permission(p_school_id, 'admissions.manage')
  ) then
    raise exception using errcode = '42501', message = 'Admissions management permission is required.';
  end if;
  perform 1 from public.students
  where school_id = p_school_id and id = p_student_id;
  if not found then
    raise exception using errcode = 'P0002', message = 'The student was not found.';
  end if;

  if p_guardian_id is null then
    insert into public.guardians (school_id, full_name, email, phone)
    values (
      p_school_id, btrim(p_full_name), nullif(lower(btrim(p_email)), ''),
      nullif(btrim(p_phone), '')
    )
    on conflict (school_id, (lower(email))) where email is not null
    do update set full_name = excluded.full_name, phone = excluded.phone
    returning id into v_guardian_id;
  else
    update public.guardians
    set full_name = btrim(p_full_name),
        email = nullif(lower(btrim(p_email)), ''),
        phone = nullif(btrim(p_phone), '')
    where school_id = p_school_id and id = p_guardian_id
    returning id into v_guardian_id;
    if not found then
      raise exception using errcode = 'P0002', message = 'The guardian was not found for this school.';
    end if;
  end if;

  if coalesce(p_is_primary, false) then
    update public.student_guardians
    set is_primary = false
    where school_id = p_school_id and student_id = p_student_id and is_primary;
  end if;
  insert into public.student_guardians (
    school_id, student_id, guardian_id, relationship, is_primary, authorized_pickup
  ) values (
    p_school_id, p_student_id, v_guardian_id, btrim(p_relationship),
    coalesce(p_is_primary, false), coalesce(p_authorized_pickup, false)
  )
  on conflict (school_id, student_id, guardian_id) do update
    set relationship = excluded.relationship,
        is_primary = excluded.is_primary,
        authorized_pickup = excluded.authorized_pickup;

  insert into public.audit_logs (
    school_id, actor_user_id, action, entity_type, entity_id, metadata
  ) values (
    p_school_id, v_actor_id, 'student.guardian_linked', 'student',
    p_student_id, jsonb_build_object('guardian_id', v_guardian_id)
  );
  return v_guardian_id;
end;
$$;

create or replace function public.unlink_student_guardian(
  p_school_id uuid,
  p_student_id uuid,
  p_guardian_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_id uuid := auth.uid();
begin
  if v_actor_id is null then
    raise exception using errcode = '28000', message = 'Authentication is required.';
  end if;
  if not (
    private.has_school_permission(p_school_id, 'school.manage')
    or private.has_school_permission(p_school_id, 'admissions.manage')
  ) then
    raise exception using errcode = '42501', message = 'Admissions management permission is required.';
  end if;
  delete from public.student_guardians
  where school_id = p_school_id
    and student_id = p_student_id
    and guardian_id = p_guardian_id;
  if not found then
    raise exception using errcode = 'P0002', message = 'The guardian link was not found.';
  end if;
  insert into public.audit_logs (
    school_id, actor_user_id, action, entity_type, entity_id, metadata
  ) values (
    p_school_id, v_actor_id, 'student.guardian_unlinked', 'student',
    p_student_id, jsonb_build_object('guardian_id', p_guardian_id)
  );
end;
$$;

create or replace function public.save_enrollment(
  p_school_id uuid,
  p_enrollment_id uuid,
  p_student_id uuid,
  p_academic_year_id uuid,
  p_class_level_id uuid,
  p_class_stream_id uuid,
  p_status text,
  p_starts_on date,
  p_ends_on date
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_id uuid := auth.uid();
  v_enrollment_id uuid;
begin
  if v_actor_id is null then
    raise exception using errcode = '28000', message = 'Authentication is required.';
  end if;
  if not (
    private.has_school_permission(p_school_id, 'school.manage')
    or private.has_school_permission(p_school_id, 'admissions.manage')
  ) then
    raise exception using errcode = '42501', message = 'Admissions management permission is required.';
  end if;
  if p_status not in ('enrolled', 'completed', 'withdrawn', 'transferred') then
    raise exception using errcode = '22023', message = 'Invalid enrolment status.';
  end if;
  if p_ends_on is not null and p_ends_on < p_starts_on then
    raise exception using errcode = '22023', message = 'The enrolment end date cannot be before its start date.';
  end if;
  if p_class_stream_id is not null and not exists (
    select 1 from public.class_streams
    where school_id = p_school_id
      and id = p_class_stream_id
      and class_level_id = p_class_level_id
  ) then
    raise exception using errcode = '23503', message = 'The selected stream does not belong to this class level.';
  end if;
  if not exists (
    select 1 from public.class_levels
    where school_id = p_school_id and id = p_class_level_id and is_active
  ) then
    raise exception using errcode = '23503', message = 'The selected class level is not active in this school.';
  end if;

  if p_enrollment_id is null then
    insert into public.enrollments (
      school_id, student_id, academic_year_id, class_level_id, class_stream_id,
      status, starts_on, ends_on
    ) values (
      p_school_id, p_student_id, p_academic_year_id, p_class_level_id, p_class_stream_id,
      p_status, p_starts_on, p_ends_on
    )
    returning id into v_enrollment_id;
  else
    update public.enrollments
    set student_id = p_student_id,
        academic_year_id = p_academic_year_id,
        class_level_id = p_class_level_id,
        class_stream_id = p_class_stream_id,
        status = p_status,
        starts_on = p_starts_on,
        ends_on = p_ends_on
    where school_id = p_school_id and id = p_enrollment_id
    returning id into v_enrollment_id;
    if not found then
      raise exception using errcode = 'P0002', message = 'The enrolment was not found.';
    end if;
  end if;

  insert into public.audit_logs (
    school_id, actor_user_id, action, entity_type, entity_id, metadata
  ) values (
    p_school_id, v_actor_id,
    case when p_enrollment_id is null then 'student.enrolled' else 'student.enrollment_updated' end,
    'enrollment', v_enrollment_id,
    jsonb_build_object('academic_year_id', p_academic_year_id, 'class_level_id', p_class_level_id)
  );
  return v_enrollment_id;
end;
$$;

create or replace function public.save_student_medical_record(
  p_school_id uuid,
  p_student_id uuid,
  p_allergies text,
  p_conditions text,
  p_notes text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_id uuid := auth.uid();
begin
  if v_actor_id is null then
    raise exception using errcode = '28000', message = 'Authentication is required.';
  end if;
  if not (
    private.has_school_permission(p_school_id, 'school.manage')
    or private.has_school_permission(p_school_id, 'admissions.manage')
  ) then
    raise exception using errcode = '42501', message = 'Admissions management permission is required.';
  end if;
  insert into public.student_medical_records (
    school_id, student_id, allergies, conditions, notes, updated_by
  ) values (
    p_school_id, p_student_id, nullif(btrim(p_allergies), ''),
    nullif(btrim(p_conditions), ''), nullif(btrim(p_notes), ''), v_actor_id
  )
  on conflict (school_id, student_id) do update
    set allergies = excluded.allergies,
        conditions = excluded.conditions,
        notes = excluded.notes,
        updated_by = excluded.updated_by,
        updated_at = now();

  insert into public.audit_logs (
    school_id, actor_user_id, action, entity_type, entity_id
  ) values (
    p_school_id, v_actor_id, 'student.medical_record_updated', 'student', p_student_id
  );
end;
$$;

revoke all on function public.save_applicant(uuid, uuid, text, text, text, date, text, text, text, text, text, text)
  from public, anon, authenticated;
revoke all on function public.set_applicant_status(uuid, uuid, text)
  from public, anon, authenticated;
revoke all on function public.approve_applicant(uuid, uuid)
  from public, anon, authenticated;
revoke all on function public.save_student_profile(uuid, uuid, text, text, text, date, text, text)
  from public, anon, authenticated;
revoke all on function public.save_student_document(uuid, uuid, uuid, uuid, text, text, text, text, text)
  from public, anon, authenticated;
revoke all on function public.save_guardian_link(uuid, uuid, uuid, text, text, text, text, boolean, boolean)
  from public, anon, authenticated;
revoke all on function public.unlink_student_guardian(uuid, uuid, uuid)
  from public, anon, authenticated;
revoke all on function public.save_enrollment(uuid, uuid, uuid, uuid, uuid, uuid, text, date, date)
  from public, anon, authenticated;
revoke all on function public.save_student_medical_record(uuid, uuid, text, text, text)
  from public, anon, authenticated;

grant execute on function public.save_applicant(uuid, uuid, text, text, text, date, text, text, text, text, text, text)
  to authenticated;
grant execute on function public.set_applicant_status(uuid, uuid, text)
  to authenticated;
grant execute on function public.approve_applicant(uuid, uuid)
  to authenticated;
grant execute on function public.save_student_profile(uuid, uuid, text, text, text, date, text, text)
  to authenticated;
grant execute on function public.save_student_document(uuid, uuid, uuid, uuid, text, text, text, text, text)
  to authenticated;
grant execute on function public.save_guardian_link(uuid, uuid, uuid, text, text, text, text, boolean, boolean)
  to authenticated;
grant execute on function public.unlink_student_guardian(uuid, uuid, uuid)
  to authenticated;
grant execute on function public.save_enrollment(uuid, uuid, uuid, uuid, uuid, uuid, text, date, date)
  to authenticated;
grant execute on function public.save_student_medical_record(uuid, uuid, text, text, text)
  to authenticated;

alter table public.applicants enable row level security;
alter table public.applicants force row level security;
alter table public.students enable row level security;
alter table public.students force row level security;
alter table public.guardians enable row level security;
alter table public.guardians force row level security;
alter table public.student_guardians enable row level security;
alter table public.student_guardians force row level security;
alter table public.enrollments enable row level security;
alter table public.enrollments force row level security;
alter table public.student_documents enable row level security;
alter table public.student_documents force row level security;
alter table public.student_medical_records enable row level security;
alter table public.student_medical_records force row level security;

create policy applicants_read_admissions
  on public.applicants for select to authenticated
  using (
    private.has_school_permission(school_id, 'school.manage')
    or private.has_school_permission(school_id, 'admissions.read')
    or private.has_school_permission(school_id, 'admissions.manage')
  );
create policy students_read_admissions
  on public.students for select to authenticated
  using (
    private.has_school_permission(school_id, 'school.manage')
    or private.has_school_permission(school_id, 'admissions.read')
    or private.has_school_permission(school_id, 'admissions.manage')
  );
create policy guardians_read_admissions
  on public.guardians for select to authenticated
  using (
    private.has_school_permission(school_id, 'school.manage')
    or private.has_school_permission(school_id, 'admissions.read')
    or private.has_school_permission(school_id, 'admissions.manage')
  );
create policy student_guardians_read_admissions
  on public.student_guardians for select to authenticated
  using (
    private.has_school_permission(school_id, 'school.manage')
    or private.has_school_permission(school_id, 'admissions.read')
    or private.has_school_permission(school_id, 'admissions.manage')
  );
create policy enrollments_read_admissions
  on public.enrollments for select to authenticated
  using (
    private.has_school_permission(school_id, 'school.manage')
    or private.has_school_permission(school_id, 'admissions.read')
    or private.has_school_permission(school_id, 'admissions.manage')
  );
create policy student_documents_read_restricted
  on public.student_documents for select to authenticated
  using (
    private.has_school_permission(school_id, 'school.manage')
    or private.has_school_permission(school_id, 'admissions.documents.read')
    or private.has_school_permission(school_id, 'admissions.manage')
  );
create policy student_medical_records_read_restricted
  on public.student_medical_records for select to authenticated
  using (
    private.has_school_permission(school_id, 'school.manage')
    or private.has_school_permission(school_id, 'admissions.medical.read')
    or private.has_school_permission(school_id, 'admissions.manage')
  );

revoke all on public.applicants, public.students, public.guardians,
  public.student_guardians, public.enrollments, public.student_documents,
  public.student_medical_records
  from public, anon, authenticated;

grant select on public.applicants, public.students, public.guardians,
  public.student_guardians, public.enrollments, public.student_documents,
  public.student_medical_records to authenticated;

grant all on public.applicants, public.students, public.guardians,
  public.student_guardians, public.enrollments, public.student_documents,
  public.student_medical_records to service_role;
