begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(29);

select ok(
  has_function_privilege('authenticated', 'public.approve_applicant(uuid, uuid)', 'execute')
  and not has_function_privilege('anon', 'public.approve_applicant(uuid, uuid)', 'execute')
  and not has_table_privilege('authenticated', 'public.applicants', 'insert')
  and not has_table_privilege('authenticated', 'public.students', 'update'),
  'admission mutations are restricted to authenticated, permission-checked RPCs'
);

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   'authenticated', 'authenticated', 'm5-admin@example.test', '', now(),
   '{"provider":"email","providers":["email"]}', '{"full_name":"M5 Admin"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
   'authenticated', 'authenticated', 'm5-reader@example.test', '', now(),
   '{"provider":"email","providers":["email"]}', '{"full_name":"M5 Reader"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
   'authenticated', 'authenticated', 'm5-teacher@example.test', '', now(),
   '{"provider":"email","providers":["email"]}', '{"full_name":"M5 Teacher"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
   'authenticated', 'authenticated', 'm5-other-admin@example.test', '', now(),
   '{"provider":"email","providers":["email"]}', '{"full_name":"Other School Admin"}', now(), now());

insert into public.schools (id, name, slug) values
  ('11111111-1111-4111-8111-111111111111', 'M5 School A', 'm5-school-a'),
  ('22222222-2222-4222-8222-222222222222', 'M5 School B', 'm5-school-b');

insert into public.school_members (school_id, user_id, status) values
  ('11111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'active'),
  ('11111111-1111-4111-8111-111111111111', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'active'),
  ('11111111-1111-4111-8111-111111111111', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'active'),
  ('22222222-2222-4222-8222-222222222222', 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'active');

insert into public.roles (id, school_id, key, name, is_system) values
  ('33333333-3333-4333-8333-333333333333', '11111111-1111-4111-8111-111111111111',
   'school_admin', 'School Administrator', true),
  ('44444444-4444-4444-8444-444444444444', '11111111-1111-4111-8111-111111111111',
   'admissions_reader', 'Admissions Reader', false),
  ('55555555-5555-4555-8555-555555555555', '11111111-1111-4111-8111-111111111111',
   'teacher', 'Teacher', true),
  ('66666666-6666-4666-8666-666666666666', '22222222-2222-4222-8222-222222222222',
   'school_admin', 'School Administrator', true);

insert into public.role_permissions (school_id, role_id, permission_key)
values (
  '11111111-1111-4111-8111-111111111111',
  '44444444-4444-4444-8444-444444444444',
  'admissions.read'
);

insert into public.user_role_assignments (school_id, user_id, role_id) values
  ('11111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   '33333333-3333-4333-8333-333333333333'),
  ('11111111-1111-4111-8111-111111111111', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
   '44444444-4444-4444-8444-444444444444'),
  ('11111111-1111-4111-8111-111111111111', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
   '55555555-5555-4555-8555-555555555555'),
  ('22222222-2222-4222-8222-222222222222', 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
   '66666666-6666-4666-8666-666666666666');

insert into public.academic_years (
  school_id, name, starts_on, ends_on, is_current
) values (
  '11111111-1111-4111-8111-111111111111',
  '2026-2027', '2026-09-01', '2027-07-31', true
);

insert into public.class_levels (school_id, name, position)
values ('11111111-1111-4111-8111-111111111111', 'Primary 1', 1);

insert into public.class_streams (school_id, class_level_id, name)
select school_id, id, 'A'
from public.class_levels
where school_id = '11111111-1111-4111-8111-111111111111';

select ok(
  (select count(*) = 4
    from public.role_permissions as assignment
    join public.roles as role
      on role.school_id = assignment.school_id and role.id = assignment.role_id
    where role.school_id = '11111111-1111-4111-8111-111111111111'
      and role.key = 'school_admin'
      and assignment.permission_key like 'admissions.%'),
  'the system school administrator is provisioned with admissions permissions'
);

set local role authenticated;
set local "request.jwt.claim.sub" = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

select ok(
  public.has_school_permission('11111111-1111-4111-8111-111111111111', 'admissions.manage'),
  'a school administrator can manage admissions'
);

select ok(
  set_config(
  'test.applicant_id',
  public.save_applicant(
    '11111111-1111-4111-8111-111111111111', null,
    'Ama', 'Akua', 'Mensah', '2015-04-12', 'female', 'Previous School',
    'Abena Mensah', 'abena@example.test', '0240000000', 'Application notes'
  )::text,
  true
  ) is not null,
  'an authorized administrator can create an applicant'
);

select lives_ok(
  $$select public.save_student_document(
      '11111111-1111-4111-8111-111111111111',
      null,
      current_setting('test.applicant_id')::uuid,
      null,
      'birth_certificate',
      'Birth certificate',
      'received',
      null,
      null
    )$$,
  'an administrator can add a restricted applicant document'
);

select ok(
  set_config(
  'test.student_id',
  public.approve_applicant(
    '11111111-1111-4111-8111-111111111111',
    current_setting('test.applicant_id')::uuid
  )::text,
  true
  ) is not null,
  'approval returns the new student id'
);
select is(
  (select student_number
    from public.students
    where id = current_setting('test.student_id')::uuid),
  'M5-SCHOOL-A-000001',
  'approval atomically creates a student and assigns the next school-specific number'
);
select is(
  (select status from public.applicants where id = current_setting('test.applicant_id')::uuid),
  'approved',
  'approval records a final applicant decision'
);
select is(
  (select count(*) from public.student_guardians
    where student_id = current_setting('test.student_id')::uuid and is_primary),
  1::bigint,
  'approval creates and links the primary guardian'
);
select is(
  (select count(*) from public.student_documents
    where student_id = current_setting('test.student_id')::uuid
      and applicant_id is null and status = 'received'),
  1::bigint,
  'applicant documents are retained and moved to the student record'
);
select ok(
  set_config(
  'test.enrollment_id',
  public.save_enrollment(
    '11111111-1111-4111-8111-111111111111',
    null,
    current_setting('test.student_id')::uuid,
    (select id from public.academic_years where school_id = '11111111-1111-4111-8111-111111111111'),
    (select id from public.class_levels where school_id = '11111111-1111-4111-8111-111111111111'),
    (select id from public.class_streams where school_id = '11111111-1111-4111-8111-111111111111'),
    'enrolled',
    '2026-09-01',
    null
  )::text,
  true
  ) is not null,
  'a learner can be placed in a class'
);

select throws_ok(
  $$select public.save_enrollment(
      '11111111-1111-4111-8111-111111111111',
      null,
      current_setting('test.student_id')::uuid,
      (select id from public.academic_years where school_id = '11111111-1111-4111-8111-111111111111'),
      (select id from public.class_levels where school_id = '11111111-1111-4111-8111-111111111111'),
      null,
      'enrolled',
      '2026-09-01',
      null
    )$$,
  '23505',
  'duplicate key value violates unique constraint "enrollments_school_id_student_id_academic_year_id_key"',
  'a student cannot receive duplicate enrolments for the same academic year'
);

select lives_ok(
  $$select public.save_student_medical_record(
      '11111111-1111-4111-8111-111111111111',
      current_setting('test.student_id')::uuid,
      'Peanuts', null, 'Restricted medical notes'
    )$$,
  'an admissions administrator can save a restricted medical record'
);
select is(
  (select count(*) from public.student_medical_records
    where student_id = current_setting('test.student_id')::uuid),
  1::bigint,
  'the administrator can read restricted medical data'
);
select is(
  (select count(*) from public.student_documents
    where student_id = current_setting('test.student_id')::uuid),
  1::bigint,
  'the administrator can read restricted documents'
);
select throws_ok(
  $$select public.approve_applicant(
      '11111111-1111-4111-8111-111111111111',
      current_setting('test.applicant_id')::uuid
    )$$,
  '23514',
  'Only pending applicants can be approved.',
  'an approved applicant cannot be converted into a second student'
);
select throws_ok(
  $$select public.save_applicant(
      '22222222-2222-4222-8222-222222222222', null,
      'Cross', null, 'School', null, 'unspecified', null,
      'Guardian', null, null, null
    )$$,
  '42501',
  'Admissions management permission is required.',
  'a school administrator cannot create an applicant in another school'
);
select lives_ok(
  $$select public.manage_school_person(
      '11111111-1111-4111-8111-111111111111',
      'student',
      current_setting('test.student_id')::uuid,
      'archive',
      'Ama Akua Mensah'
    )$$,
  'a school administrator can archive a student while preserving records'
);
select is(
  (select status from public.students where id = current_setting('test.student_id')::uuid),
  'withdrawn',
  'student archive withdraws the learner'
);
select is(
  (select status from public.enrollments where id = current_setting('test.enrollment_id')::uuid),
  'withdrawn',
  'student archive closes the active class enrolment'
);

set local "request.jwt.claim.sub" = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
select ok(
  public.has_school_permission('11111111-1111-4111-8111-111111111111', 'admissions.read')
  and not public.has_school_permission('11111111-1111-4111-8111-111111111111', 'admissions.manage'),
  'an admissions reader can view records without write access'
);
select is(
  (select count(*) from public.applicants
    where id = current_setting('test.applicant_id')::uuid),
  1::bigint,
  'an admissions reader can see the school applicant'
);
select is(
  (select count(*) from public.student_documents
    where student_id = current_setting('test.student_id')::uuid),
  0::bigint,
  'admissions read access does not expose restricted student documents'
);
select is(
  (select count(*) from public.student_medical_records
    where student_id = current_setting('test.student_id')::uuid),
  0::bigint,
  'admissions read access does not expose restricted medical records'
);
select is(
  (select count(*) from public.students
    where school_id = '22222222-2222-4222-8222-222222222222'),
  0::bigint,
  'admissions readers cannot read another school student records'
);
select throws_ok(
  $$select public.approve_applicant(
      '11111111-1111-4111-8111-111111111111',
      current_setting('test.applicant_id')::uuid
    )$$,
  '42501',
  'Admissions management permission is required.',
  'an admissions reader cannot approve applicants'
);

set local "request.jwt.claim.sub" = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
select throws_ok(
  $$select public.manage_school_person(
      '11111111-1111-4111-8111-111111111111',
      'student',
      current_setting('test.student_id')::uuid,
      'delete',
      'Ama Akua Mensah'
    )$$,
  '42501',
  'School administrator permission is required.',
  'a non-administrator cannot archive or delete students'
);
select is(
  (select count(*) from public.applicants),
  0::bigint,
  'a member without admissions permissions cannot read applicants'
);

set local "request.jwt.claim.sub" = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
select is(
  (select count(*) from public.students),
  0::bigint,
  'a school administrator cannot read another school learner records'
);

select * from finish();
rollback;
