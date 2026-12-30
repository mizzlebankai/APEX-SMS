begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(45);

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  ('00000000-0000-0000-0000-000000000000', 'a9090909-0909-4909-8909-090909090909',
   'authenticated', 'authenticated', 'm9-admin@example.test', '', now(),
   '{"provider":"email","providers":["email"]}', '{"full_name":"M9 Admin"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'b1010101-1010-4101-8101-101010101010',
   'authenticated', 'authenticated', 'm9-teacher@example.test', '', now(),
   '{"provider":"email","providers":["email"]}', '{"full_name":"M9 Teacher"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'c2020202-0202-4202-8202-020202020202',
   'authenticated', 'authenticated', 'm9-reviewer@example.test', '', now(),
   '{"provider":"email","providers":["email"]}', '{"full_name":"M9 Reviewer"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'd3030303-0303-4303-8303-030303030303',
   'authenticated', 'authenticated', 'm9-publisher@example.test', '', now(),
   '{"provider":"email","providers":["email"]}', '{"full_name":"M9 Publisher"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'e4040404-0404-4404-8404-040404040404',
   'authenticated', 'authenticated', 'm9-outsider@example.test', '', now(),
   '{"provider":"email","providers":["email"]}', '{"full_name":"M9 Outsider"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'f6060606-0606-4606-8606-060606060606',
   'authenticated', 'authenticated', 'm9-learner@example.test', '', now(),
   '{"provider":"email","providers":["email"]}', '{"full_name":"M9 Learner"}', now(), now());

insert into public.schools (id, name, slug)
values ('f5050505-0505-4505-8505-050505050505', 'M9 School', 'm9-school');

insert into public.school_members (school_id, user_id, status) values
  ('f5050505-0505-4505-8505-050505050505', 'a9090909-0909-4909-8909-090909090909', 'active'),
  ('f5050505-0505-4505-8505-050505050505', 'b1010101-1010-4101-8101-101010101010', 'active'),
  ('f5050505-0505-4505-8505-050505050505', 'c2020202-0202-4202-8202-020202020202', 'active'),
  ('f5050505-0505-4505-8505-050505050505', 'd3030303-0303-4303-8303-030303030303', 'active'),
  ('f5050505-0505-4505-8505-050505050505', 'e4040404-0404-4404-8404-040404040404', 'active');

insert into public.roles (id, school_id, key, name, is_system) values
  ('11111111-1111-4111-8111-111111111111', 'f5050505-0505-4505-8505-050505050505',
   'school_admin', 'School Administrator', true),
  ('22222222-2222-4222-8222-222222222222', 'f5050505-0505-4505-8505-050505050505',
   'teacher', 'Teacher', true),
  ('33333333-3333-4333-8333-333333333333', 'f5050505-0505-4505-8505-050505050505',
   'results_reviewer', 'Results Reviewer', false),
  ('44444444-4444-4444-8444-444444444444', 'f5050505-0505-4505-8505-050505050505',
   'results_publisher', 'Results Publisher', false);

insert into public.role_permissions (school_id, role_id, permission_key) values
  ('f5050505-0505-4505-8505-050505050505', '33333333-3333-4333-8333-333333333333', 'assessments.review'),
  ('f5050505-0505-4505-8505-050505050505', '44444444-4444-4444-8444-444444444444', 'assessments.publish'),
  ('f5050505-0505-4505-8505-050505050505', '44444444-4444-4444-8444-444444444444', 'assessments.report');

insert into public.user_role_assignments (school_id, user_id, role_id) values
  ('f5050505-0505-4505-8505-050505050505', 'a9090909-0909-4909-8909-090909090909', '11111111-1111-4111-8111-111111111111'),
  ('f5050505-0505-4505-8505-050505050505', 'b1010101-1010-4101-8101-101010101010', '22222222-2222-4222-8222-222222222222'),
  ('f5050505-0505-4505-8505-050505050505', 'c2020202-0202-4202-8202-020202020202', '33333333-3333-4333-8333-333333333333'),
  ('f5050505-0505-4505-8505-050505050505', 'd3030303-0303-4303-8303-030303030303', '44444444-4444-4444-8444-444444444444');

insert into public.academic_years (id, school_id, name, starts_on, ends_on, is_current)
values ('55555555-5555-4555-8555-555555555555',
  'f5050505-0505-4505-8505-050505050505', '2026-2027', '2026-09-01', '2027-07-31', true);
insert into public.academic_terms (id, school_id, academic_year_id, name, position, starts_on, ends_on)
values ('66666666-6666-4666-8666-666666666666',
  'f5050505-0505-4505-8505-050505050505', '55555555-5555-4555-8555-555555555555',
  'Term 1', 1, '2026-09-01', '2026-12-20');
insert into public.class_levels (id, school_id, name, position)
values ('77777777-7777-4777-8777-777777777777',
  'f5050505-0505-4505-8505-050505050505', 'Primary 1', 1);
insert into public.subjects (id, school_id, code, name, category)
values ('88888888-8888-4888-8888-888888888888',
  'f5050505-0505-4505-8505-050505050505', 'MATH', 'Mathematics', 'core');
insert into public.class_subjects (
  id, school_id, academic_year_id, class_level_id, class_stream_id, subject_id
) values ('99999999-9999-4999-8999-999999999999',
  'f5050505-0505-4505-8505-050505050505', '55555555-5555-4555-8555-555555555555',
  '77777777-7777-4777-8777-777777777777', null, '88888888-8888-4888-8888-888888888888');
insert into public.staff_profiles (id, school_id, user_id, first_name, last_name, employment_status)
values ('12121212-1212-4212-8212-121212121212',
  'f5050505-0505-4505-8505-050505050505', 'b1010101-1010-4101-8101-101010101010',
  'Teacher', 'One', 'active');
insert into public.teacher_assignments (
  id, school_id, academic_year_id, class_subject_id, staff_profile_id
) values ('13131313-1313-4313-8313-131313131313',
  'f5050505-0505-4505-8505-050505050505', '55555555-5555-4555-8555-555555555555',
  '99999999-9999-4999-8999-999999999999', '12121212-1212-4212-8212-121212121212');

insert into public.applicants (id, school_id, first_name, last_name, guardian_name, status) values
  ('14141414-1414-4414-8414-141414141414', 'f5050505-0505-4505-8505-050505050505',
   'Ada', 'Learner', 'Guardian', 'approved'),
  ('15151515-1515-4515-8515-151515151515', 'f5050505-0505-4505-8505-050505050505',
   'Ben', 'Learner', 'Guardian', 'approved');
insert into public.students (
  id, school_id, applicant_id, student_number, first_name, last_name, sex, status
) values
  ('16161616-1616-4616-8616-161616161616', 'f5050505-0505-4505-8505-050505050505',
   '14141414-1414-4414-8414-141414141414', 'M9-001', 'Ada', 'Learner', 'female', 'active'),
  ('17171717-1717-4717-8717-171717171717', 'f5050505-0505-4505-8505-050505050505',
   '15151515-1515-4515-8515-151515151515', 'M9-002', 'Ben', 'Learner', 'male', 'active');
insert into public.enrollments (
  school_id, student_id, academic_year_id, class_level_id, starts_on
) values
  ('f5050505-0505-4505-8505-050505050505', '16161616-1616-4616-8616-161616161616',
   '55555555-5555-4555-8555-555555555555', '77777777-7777-4777-8777-777777777777', '2026-09-01'),
  ('f5050505-0505-4505-8505-050505050505', '17171717-1717-4717-8717-171717171717',
   '55555555-5555-4555-8555-555555555555', '77777777-7777-4777-8777-777777777777', '2026-09-01');
insert into public.attendance_sessions (
  id, school_id, academic_year_id, class_level_id, attendance_date, status
) values
  ('26262626-2626-4626-8626-262626262626',
   'f5050505-0505-4505-8505-050505050505', '55555555-5555-4555-8555-555555555555',
   '77777777-7777-4777-8777-777777777777', '2026-09-02', 'finalized'),
  ('27272727-2727-4727-8727-272727272727',
   'f5050505-0505-4505-8505-050505050505', '55555555-5555-4555-8555-555555555555',
   '77777777-7777-4777-8777-777777777777', '2026-09-03', 'finalized'),
  ('28282828-2828-4828-8828-282828282828',
   'f5050505-0505-4505-8505-050505050505', '55555555-5555-4555-8555-555555555555',
   '77777777-7777-4777-8777-777777777777', '2026-09-04', 'draft');
insert into public.attendance_records (school_id, session_id, student_id, status)
values
  ('f5050505-0505-4505-8505-050505050505',
   '26262626-2626-4626-8626-262626262626',
   '16161616-1616-4616-8616-161616161616', 'present'),
  ('f5050505-0505-4505-8505-050505050505',
   '27272727-2727-4727-8727-272727272727',
   '16161616-1616-4616-8616-161616161616', 'late'),
  ('f5050505-0505-4505-8505-050505050505',
   '28282828-2828-4828-8828-282828282828',
   '16161616-1616-4616-8616-161616161616', 'absent');

insert into public.grading_schemes (id, school_id, name, maximum_score, is_default)
values ('18181818-1818-4818-8818-181818181818',
  'f5050505-0505-4505-8505-050505050505', 'M9 Scale', 100, true);
insert into public.grading_bands (
  id, school_id, grading_scheme_id, grade, label, minimum_score, position
) values
  ('19191919-1919-4919-8919-191919191919', 'f5050505-0505-4505-8505-050505050505',
   '18181818-1818-4818-8818-181818181818', 'F', 'Needs support', 0, 1),
  ('20202020-2020-4020-8020-202020202020', 'f5050505-0505-4505-8505-050505050505',
   '18181818-1818-4818-8818-181818181818', 'B', 'Good', 50, 2),
  ('21212121-2121-4121-8121-212121212121', 'f5050505-0505-4505-8505-050505050505',
   '18181818-1818-4818-8818-181818181818', 'A', 'Excellent', 80, 3);

insert into public.assessment_components (
  id, school_id, academic_year_id, academic_term_id, class_subject_id, name, weight, position
) values
  ('22222222-2222-4222-8222-222222222222', 'f5050505-0505-4505-8505-050505050505',
   '55555555-5555-4555-8555-555555555555', '66666666-6666-4666-8666-666666666666',
   '99999999-9999-4999-8999-999999999999', 'Class work', 60, 1),
  ('23232323-2323-4323-8323-232323232323', 'f5050505-0505-4505-8505-050505050505',
   '55555555-5555-4555-8555-555555555555', '66666666-6666-4666-8666-666666666666',
   '99999999-9999-4999-8999-999999999999', 'Examination', 40, 2);
insert into public.assessments (
  id, school_id, academic_year_id, academic_term_id, class_subject_id, component_id,
  title, assessment_type, maximum_score
) values
  ('24242424-2424-4424-8424-242424242424', 'f5050505-0505-4505-8505-050505050505',
   '55555555-5555-4555-8555-555555555555', '66666666-6666-4666-8666-666666666666',
   '99999999-9999-4999-8999-999999999999', '22222222-2222-4222-8222-222222222222',
   'Class test', 'continuous', 20),
  ('25252525-2525-4525-8525-252525252525', 'f5050505-0505-4505-8505-050505050505',
   '55555555-5555-4555-8555-555555555555', '66666666-6666-4666-8666-666666666666',
   '99999999-9999-4999-8999-999999999999', '23232323-2323-4323-8323-232323232323',
   'Term exam', 'examination', 40);

select ok(
  has_table_privilege('authenticated', 'public.assessment_components', 'select')
  and has_table_privilege('authenticated', 'public.assessment_marks', 'select')
  and not has_table_privilege('authenticated', 'public.assessment_marks', 'insert')
  and not has_table_privilege('authenticated', 'public.assessment_audit_history', 'update')
  and has_function_privilege('authenticated', 'public.save_assessment_marks(uuid,integer,jsonb)', 'execute')
  and has_function_privilege('authenticated', 'public.get_student_report_card(uuid,uuid,uuid,uuid)', 'execute')
  and has_function_privilege('authenticated', 'public.get_student_term_attendance(uuid,uuid,uuid,uuid)', 'execute')
  and has_function_privilege('authenticated', 'public.get_portal_learner_summary(uuid,uuid)', 'execute')
  and has_function_privilege('authenticated', 'public.list_student_report_periods(uuid,uuid)', 'execute')
  and not has_function_privilege('anon', 'public.publish_assessment(uuid)', 'execute'),
  'assessment data is readable only through RLS and mutations use authenticated RPCs'
);
select is(
  (select count(*) from public.role_permissions
   where school_id = 'f5050505-0505-4505-8505-050505050505'
     and role_id = '11111111-1111-4111-8111-111111111111'
     and permission_key like 'assessments.%'),
  6::bigint,
  'school administrators receive the complete assessment permission set'
);
select ok(
  (select count(*) = 1 from public.role_permissions
   where school_id = 'f5050505-0505-4505-8505-050505050505'
     and role_id = '22222222-2222-4222-8222-222222222222'
     and permission_key = 'assessments.enter'),
  'teachers receive mark-entry permission without school-wide result-read permission'
);

set local role authenticated;
set local "request.jwt.claim.sub" = 'a9090909-0909-4909-8909-090909090909';
select ok(
  public.has_school_permission('f5050505-0505-4505-8505-050505050505', 'assessments.manage')
  and public.has_school_permission('f5050505-0505-4505-8505-050505050505', 'assessments.review')
  and public.has_school_permission('f5050505-0505-4505-8505-050505050505', 'assessments.publish'),
  'school administrators can configure, review and publish results'
);
select is(
  (select count(*) from public.assessment_components
   where school_id = 'f5050505-0505-4505-8505-050505050505'),
  2::bigint,
  'assessment components are visible to authorized administrators'
);

set local "request.jwt.claim.sub" = 'b1010101-1010-4101-8101-101010101010';
select ok(
  public.has_school_permission('f5050505-0505-4505-8505-050505050505', 'assessments.enter')
  and not public.has_school_permission('f5050505-0505-4505-8505-050505050505', 'assessments.manage'),
  'teacher can enter marks but cannot manage assessment setup'
);
select is(
  (select count(*) from public.list_assessment_learners('24242424-2424-4424-8424-242424242424')),
  2::bigint,
  'assigned teacher can list active learners in the assigned class'
);
select throws_ok(
  $$select public.save_assessment_marks(
    '24242424-2424-4424-8424-242424242424', 1,
    '[{"student_id":"16161616-1616-4616-8616-161616161616","score":21}]'
  )$$,
  '22023',
  'Each score must be between zero and the assessment maximum.',
  'scores above the configured maximum are rejected'
);
select throws_ok(
  $$select public.save_assessment_marks(
    '24242424-2424-4424-8424-242424242424', 1,
    '[{"student_id":"16161616-1616-4616-8616-161616161616","score":10},{"student_id":"16161616-1616-4616-8616-161616161616","score":11}]'
  )$$,
  '23505',
  'Duplicate learner in assessment marks.',
  'duplicate learners in one mark batch are rejected'
);
select is(
  public.save_assessment_marks(
    '24242424-2424-4424-8424-242424242424', 1,
    '[{"student_id":"16161616-1616-4616-8616-161616161616","score":18}]'
  ),
  2,
  'partial score entry is saved with an incremented revision'
);
select throws_ok(
  $$select public.submit_assessment('24242424-2424-4424-8424-242424242424', 2)$$,
  '23514',
  'Enter a valid mark for every actively enrolled learner before submission.',
  'submission requires a mark for each enrolled learner'
);
select throws_ok(
  $$select public.save_assessment_marks(
    '24242424-2424-4424-8424-242424242424', 1,
    '[{"student_id":"17171717-1717-4717-8717-171717171717","score":12}]'
  )$$,
  'P0002',
  'Stale assessment write rejected.',
  'stale score writes are rejected'
);
select is(
  public.save_assessment_marks(
    '24242424-2424-4424-8424-242424242424', 2,
    '[{"student_id":"17171717-1717-4717-8717-171717171717","score":12}]'
  ),
  3,
  'second learner score is saved at the current revision'
);
select is(
  public.submit_assessment('24242424-2424-4424-8424-242424242424', 3),
  '24242424-2424-4424-8424-242424242424'::uuid,
  'complete marks can be submitted for review'
);
select is(
  (select status from public.assessments where id = '24242424-2424-4424-8424-242424242424'),
  'in_review',
  'submission moves assessment into the review queue'
);
select throws_ok(
  $$select public.review_assessment('24242424-2424-4424-8424-242424242424', 'approve', null)$$,
  '42501',
  'Assessment review permission is required.',
  'assigned teacher cannot approve submitted results'
);

set local "request.jwt.claim.sub" = 'e4040404-0404-4404-8404-040404040404';
select throws_ok(
  $$select count(*) from public.list_assessment_learners('24242424-2424-4424-8424-242424242424')$$,
  '42501',
  'Assessment access is required.',
  'unassigned school member cannot read a class score grid'
);

set local "request.jwt.claim.sub" = 'c2020202-0202-4202-8202-020202020202';
select is(
  public.review_assessment('24242424-2424-4424-8424-242424242424', 'approve', null),
  '24242424-2424-4424-8424-242424242424'::uuid,
  'reviewer can approve a submitted assessment'
);
select is(
  (select status from public.assessments where id = '24242424-2424-4424-8424-242424242424'),
  'approved',
  'approval is retained in the workflow state'
);

set local "request.jwt.claim.sub" = 'a9090909-0909-4909-8909-090909090909';
select throws_ok(
  $$update public.assessment_components set weight = 61
    where id = '22222222-2222-4222-8222-222222222222'$$,
  '23514',
  'Assessment components cannot change after marks are submitted for review.',
  'component weights are immutable after workflow review starts'
);

set local "request.jwt.claim.sub" = 'd3030303-0303-4303-8303-030303030303';
select throws_ok(
  $$select public.publish_assessment('24242424-2424-4424-8424-242424242424')$$,
  '23514',
  'All assessments for this subject and term must be approved before publication.',
  'publication waits until every assessment has approval'
);

set local "request.jwt.claim.sub" = 'b1010101-1010-4101-8101-101010101010';
select is(
  public.save_assessment_marks(
    '25252525-2525-4525-8525-252525252525', 1,
    '[{"student_id":"16161616-1616-4616-8616-161616161616","score":32},{"student_id":"17171717-1717-4717-8717-171717171717","score":24}]'
  ),
  2,
  'teacher records valid marks for the examination component'
);
select is(
  public.submit_assessment('25252525-2525-4525-8525-252525252525', 2),
  '25252525-2525-4525-8525-252525252525'::uuid,
  'complete examination marks can be submitted'
);
set local "request.jwt.claim.sub" = 'c2020202-0202-4202-8202-020202020202';
select is(
  public.review_assessment('25252525-2525-4525-8525-252525252525', 'approve', null),
  '25252525-2525-4525-8525-252525252525'::uuid,
  'reviewer can approve the examination marks'
);

set local "request.jwt.claim.sub" = 'd3030303-0303-4303-8303-030303030303';
select is(
  public.publish_assessment('24242424-2424-4424-8424-242424242424'),
  '24242424-2424-4424-8424-242424242424'::uuid,
  'approved assessment publishes after all component assessments are approved'
);
select is(
  (select count(*) from public.get_student_report_card(
    'f5050505-0505-4505-8505-050505050505',
    '55555555-5555-4555-8555-555555555555',
    '66666666-6666-4666-8666-666666666666',
    '16161616-1616-4616-8616-161616161616'
  )),
  0::bigint,
  'report card stays unavailable until every configured component is published'
);
select is(
  public.publish_assessment('25252525-2525-4525-8525-252525252525'),
  '25252525-2525-4525-8525-252525252525'::uuid,
  'approved examination can be published'
);
select is(
  (select score from public.get_student_report_card(
    'f5050505-0505-4505-8505-050505050505',
    '55555555-5555-4555-8555-555555555555',
    '66666666-6666-4666-8666-666666666666',
    '16161616-1616-4616-8616-161616161616'
  )),
  86::numeric,
  'report card computes the weighted subject total from configured components'
);
select is(
  (select grade from public.get_student_report_card(
    'f5050505-0505-4505-8505-050505050505',
    '55555555-5555-4555-8555-555555555555',
    '66666666-6666-4666-8666-666666666666',
    '16161616-1616-4616-8616-161616161616'
  )),
  'A',
  'report card integrates the school grading scale'
);
select is(
  (select score from public.get_student_report_card(
    'f5050505-0505-4505-8505-050505050505',
    '55555555-5555-4555-8555-555555555555',
    '66666666-6666-4666-8666-666666666666',
    '17171717-1717-4717-8717-171717171717'
  )),
  60::numeric,
  'report-card weighted score is calculated for each enrolled learner'
);
set local "request.jwt.claim.sub" = 'b1010101-1010-4101-8101-101010101010';
select is(
  (select count(*) from public.get_student_report_card(
    'f5050505-0505-4505-8505-050505050505',
    '55555555-5555-4555-8555-555555555555',
    '66666666-6666-4666-8666-666666666666',
    '16161616-1616-4616-8616-161616161616'
  )),
  1::bigint,
  'assigned teachers see report results only for their assigned class subject'
);
set local "request.jwt.claim.sub" = 'e4040404-0404-4404-8404-040404040404';
select throws_ok(
  $$select * from public.get_student_report_card(
    'f5050505-0505-4505-8505-050505050505',
    '55555555-5555-4555-8555-555555555555',
    '66666666-6666-4666-8666-666666666666',
    '16161616-1616-4616-8616-161616161616'
  )$$,
  '42501',
  'Published report-card access is required.',
  'unassigned members cannot read published report cards'
);
set local "request.jwt.claim.sub" = 'a9090909-0909-4909-8909-090909090909';
select ok(
  public.link_portal_user(
    'f5050505-0505-4505-8505-050505050505',
    'f6060606-0606-4606-8606-060606060606',
    'learner',
    '16161616-1616-4616-8616-161616161616',
    null
  ) is not null,
  'administrator can link a learner portal account for report access'
);
set local "request.jwt.claim.sub" = 'f6060606-0606-4606-8606-060606060606';
select is(
  (select count(*) from public.list_student_report_periods(
    'f5050505-0505-4505-8505-050505050505',
    '16161616-1616-4616-8616-161616161616'
  )),
  1::bigint,
  'linked learner can see enrolled report periods without school membership'
);
select is(
  (select score from public.get_student_report_card(
    'f5050505-0505-4505-8505-050505050505',
    '55555555-5555-4555-8555-555555555555',
    '66666666-6666-4666-8666-666666666666',
    '16161616-1616-4616-8616-161616161616'
  )),
  86::numeric,
  'linked learner can read their own published result'
);
select is(
  (select class_level_name from public.get_portal_learner_summary(
    'f5050505-0505-4505-8505-050505050505',
    '16161616-1616-4616-8616-161616161616'
  )),
  'Primary 1',
  'linked learner can view their class and school profile summary'
);
select is(
  (select jsonb_array_length(enrollment_history) from public.get_portal_learner_summary(
    'f5050505-0505-4505-8505-050505050505',
    '16161616-1616-4616-8616-161616161616'
  )),
  1,
  'linked learner can view their own enrolment history'
);
select throws_ok(
  $$select * from public.get_portal_learner_summary(
    'f5050505-0505-4505-8505-050505050505',
    '17171717-1717-4717-8717-171717171717'
  )$$,
  '42501',
  'Linked learner profile access is required.',
  'linked learner cannot view another learner profile'
);
select is(
  (select school_days from public.get_student_term_attendance(
    'f5050505-0505-4505-8505-050505050505',
    '55555555-5555-4555-8555-555555555555',
    '66666666-6666-4666-8666-666666666666',
    '16161616-1616-4616-8616-161616161616'
  )),
  2::bigint,
  'term report counts finalized attendance days and excludes drafts'
);
select is(
  (select late_count from public.get_student_term_attendance(
    'f5050505-0505-4505-8505-050505050505',
    '55555555-5555-4555-8555-555555555555',
    '66666666-6666-4666-8666-666666666666',
    '16161616-1616-4616-8616-161616161616'
  )),
  1::bigint,
  'term report separates late attendance records'
);
select is(
  (select absent_count from public.get_student_term_attendance(
    'f5050505-0505-4505-8505-050505050505',
    '55555555-5555-4555-8555-555555555555',
    '66666666-6666-4666-8666-666666666666',
    '16161616-1616-4616-8616-161616161616'
  )),
  0::bigint,
  'draft attendance records are excluded from term status totals'
);
select throws_ok(
  $$select * from public.get_student_term_attendance(
    'f5050505-0505-4505-8505-050505050505',
    '55555555-5555-4555-8555-555555555555',
    '66666666-6666-4666-8666-666666666666',
    '17171717-1717-4717-8717-171717171717'
  )$$,
  '42501',
  'Linked learner or attendance report access is required.',
  'linked learner cannot read another learner’s attendance report'
);
select throws_ok(
  $$select * from public.get_student_report_card(
    'f5050505-0505-4505-8505-050505050505',
    '55555555-5555-4555-8555-555555555555',
    '66666666-6666-4666-8666-666666666666',
    '17171717-1717-4717-8717-171717171717'
  )$$,
  '42501',
  'Published report-card access is required.',
  'linked learner cannot read another learner’s report card'
);
set local "request.jwt.claim.sub" = 'd3030303-0303-4303-8303-030303030303';
select ok(
  (select count(*) >= 8 from public.assessment_audit_history
   where school_id = 'f5050505-0505-4505-8505-050505050505'),
  'component creation, score entry and review/publication decisions are audited'
);
select throws_ok(
  $$update public.assessment_audit_history set action = 'tampered'
    where school_id = 'f5050505-0505-4505-8505-050505050505'$$,
  '42501',
  'permission denied for table assessment_audit_history',
  'assessment audit history cannot be changed by an authenticated client'
);

select * from finish();
rollback;
