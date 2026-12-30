begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(20);

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  ('00000000-0000-0000-0000-000000000000', 'a1010101-0101-4101-8101-010101010101',
   'authenticated', 'authenticated', 'm7-admin@example.test', '', now(),
   '{"provider":"email","providers":["email"]}', '{"full_name":"M7 Admin"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'b2020202-0202-4202-8202-020202020202',
   'authenticated', 'authenticated', 'm7-teacher@example.test', '', now(),
   '{"provider":"email","providers":["email"]}', '{"full_name":"M7 Teacher"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'c3030303-0303-4303-8303-030303030303',
   'authenticated', 'authenticated', 'm7-unassigned@example.test', '', now(),
   '{"provider":"email","providers":["email"]}', '{"full_name":"M7 Unassigned"}', now(), now());

insert into public.schools (id, name, slug)
values ('d4040404-0404-4404-8404-040404040404', 'M7 School', 'm7-school');

insert into public.school_members (school_id, user_id, status) values
  ('d4040404-0404-4404-8404-040404040404', 'a1010101-0101-4101-8101-010101010101', 'active'),
  ('d4040404-0404-4404-8404-040404040404', 'b2020202-0202-4202-8202-020202020202', 'active'),
  ('d4040404-0404-4404-8404-040404040404', 'c3030303-0303-4303-8303-030303030303', 'active');

insert into public.roles (id, school_id, key, name, is_system) values
  ('e5050505-0505-4505-8505-050505050505', 'd4040404-0404-4404-8404-040404040404',
   'school_admin', 'School Administrator', true),
  ('e6060606-0606-4606-8606-060606060606', 'd4040404-0404-4404-8404-040404040404',
   'teacher', 'Teacher', true);

insert into public.user_role_assignments (school_id, user_id, role_id) values
  ('d4040404-0404-4404-8404-040404040404', 'a1010101-0101-4101-8101-010101010101',
   'e5050505-0505-4505-8505-050505050505'),
  ('d4040404-0404-4404-8404-040404040404', 'b2020202-0202-4202-8202-020202020202',
   'e6060606-0606-4606-8606-060606060606');

insert into public.academic_years (
  id, school_id, name, starts_on, ends_on, is_current
) values (
  'f7070707-0707-4707-8707-070707070707',
  'd4040404-0404-4404-8404-040404040404',
  '2026-2027', '2026-09-01', '2027-07-31', true
);

insert into public.class_levels (id, school_id, name, position)
values ('08080808-0808-4808-8808-080808080808',
  'd4040404-0404-4404-8404-040404040404', 'Primary 1', 1);

insert into public.class_streams (id, school_id, class_level_id, name)
values ('09090909-0909-4909-8909-090909090909',
  'd4040404-0404-4404-8404-040404040404',
  '08080808-0808-4808-8808-080808080808', 'A');

insert into public.subjects (id, school_id, code, name)
values ('1a1a1a1a-1a1a-4a1a-8a1a-1a1a1a1a1a1a',
  'd4040404-0404-4404-8404-040404040404', 'MATH', 'Mathematics');

insert into public.class_subjects (
  id, school_id, academic_year_id, class_level_id, class_stream_id, subject_id
) values (
  '1b1b1b1b-1b1b-4b1b-8b1b-1b1b1b1b1b1b',
  'd4040404-0404-4404-8404-040404040404',
  'f7070707-0707-4707-8707-070707070707',
  '08080808-0808-4808-8808-080808080808',
  '09090909-0909-4909-8909-090909090909',
  '1a1a1a1a-1a1a-4a1a-8a1a-1a1a1a1a1a1a'
);

insert into public.staff_profiles (
  id, school_id, user_id, first_name, last_name, employment_status
) values (
  '1c1c1c1c-1c1c-4c1c-8c1c-1c1c1c1c1c1c',
  'd4040404-0404-4404-8404-040404040404',
  'b2020202-0202-4202-8202-020202020202',
  'M7', 'Teacher', 'active'
);

insert into public.teacher_assignments (
  id, school_id, academic_year_id, class_subject_id, staff_profile_id
) values (
  '1d1d1d1d-1d1d-4d1d-8d1d-1d1d1d1d1d1d',
  'd4040404-0404-4404-8404-040404040404',
  'f7070707-0707-4707-8707-070707070707',
  '1b1b1b1b-1b1b-4b1b-8b1b-1b1b1b1b1b1b',
  '1c1c1c1c-1c1c-4c1c-8c1c-1c1c1c1c1c1c'
);

insert into public.applicants (
  id, school_id, first_name, last_name, guardian_name, status
) values (
  '1e1e1e1e-1e1e-4e1e-8e1e-1e1e1e1e1e1e',
  'd4040404-0404-4404-8404-040404040404',
  'Ada', 'Learner', 'Guardian', 'approved'
);

insert into public.students (
  id, school_id, applicant_id, student_number, first_name, last_name, sex, status
) values (
  '1f1f1f1f-1f1f-4f1f-8f1f-1f1f1f1f1f1f',
  'd4040404-0404-4404-8404-040404040404',
  '1e1e1e1e-1e1e-4e1e-8e1e-1e1e1e1e1e1e',
  'M7-001', 'Ada', 'Learner', 'female', 'active'
);

insert into public.enrollments (
  id, school_id, student_id, academic_year_id, class_level_id, class_stream_id, starts_on
) values (
  '20202020-2020-4020-8020-202020202020',
  'd4040404-0404-4404-8404-040404040404',
  '1f1f1f1f-1f1f-4f1f-8f1f-1f1f1f1f1f1f',
  'f7070707-0707-4707-8707-070707070707',
  '08080808-0808-4808-8808-080808080808',
  '09090909-0909-4909-8909-090909090909',
  '2026-09-01'
);

select ok(
  has_table_privilege('authenticated', 'public.attendance_sessions', 'select')
  and not has_table_privilege('authenticated', 'public.attendance_sessions', 'insert'),
  'attendance sessions are read-only to authenticated table DML'
);

select ok(
  has_function_privilege('authenticated', 'public.save_attendance_session(uuid,uuid,uuid,uuid,date,integer,jsonb,boolean)', 'execute')
  and has_function_privilege('authenticated', 'public.correct_attendance_record(uuid,text,text,text,integer)', 'execute')
  and has_function_privilege('authenticated', 'public.attendance_report(uuid,uuid,uuid,uuid,date,date)', 'execute'),
  'attendance RPC helpers are authenticated'
);

select ok(
  not has_function_privilege('anon', 'public.save_attendance_session(uuid,uuid,uuid,uuid,date,integer,jsonb,boolean)', 'execute')
  and not has_table_privilege('anon', 'public.attendance_sessions', 'select'),
  'attendance RPC and tables are denied to anon'
);

set local role authenticated;
set local "request.jwt.claim.sub" = 'b2020202-0202-4202-8202-020202020202';

select ok(
  public.has_school_permission('d4040404-0404-4404-8404-040404040404', 'attendance.entry')
  and public.has_school_permission('d4040404-0404-4404-8404-040404040404', 'attendance.read'),
  'teacher role receives attendance read and entry permissions'
);

select ok(
  private.has_assigned_attendance_class(
    'd4040404-0404-4404-8404-040404040404',
    'f7070707-0707-4707-8707-070707070707',
    '08080808-0808-4808-8808-080808080808',
    '09090909-0909-4909-8909-090909090909'
  ),
  'assigned teacher can access their own class'
);

select is(
  (select count(*) from public.enrollments
   where id = '20202020-2020-4020-8020-202020202020'),
  1::bigint,
  'assigned teacher can read active enrollment in their class'
);

select is(
  (select count(*) from public.students
   where id = '1f1f1f1f-1f1f-4f1f-8f1f-1f1f1f1f1f1f'),
  1::bigint,
  'assigned teacher can read learner identity for class attendance'
);

select ok(
  public.save_attendance_session(
    'd4040404-0404-4404-8404-040404040404',
    'f7070707-0707-4707-8707-070707070707',
    '08080808-0808-4808-8808-080808080808',
    '09090909-0909-4909-8909-090909090909',
    '2026-10-01', 1,
    '[{"student_id":"1f1f1f1f-1f1f-4f1f-8f1f-1f1f1f1f1f1f","status":"present","note":""}]'::jsonb,
    false
  ) is not null,
  'assigned teacher can save a draft attendance register'
);
select is(
  (select recorded_count from public.attendance_report(
    'd4040404-0404-4404-8404-040404040404',
    'f7070707-0707-4707-8707-070707070707',
    '08080808-0808-4808-8808-080808080808',
    '09090909-0909-4909-8909-090909090909',
    '2026-09-01', '2027-07-31'
  )),
  1::bigint,
  'assigned teacher can view attendance totals for their class'
);

select throws_ok(
  $$select public.save_attendance_session(
    'd4040404-0404-4404-8404-040404040404',
    'f7070707-0707-4707-8707-070707070707',
    '08080808-0808-4808-8808-080808080808',
    '09090909-0909-4909-8909-090909090909',
    '2026-10-01', 1,
    '[{"student_id":"1f1f1f1f-1f1f-4f1f-8f1f-1f1f1f1f1f1f","status":"absent","note":""}]'::jsonb,
    false
  )$$,
  'P0002',
  'Stale attendance write rejected.',
  'duplicate stale writes are rejected'
);

select throws_ok(
  $$select public.save_attendance_session(
    'd4040404-0404-4404-8404-040404040404',
    'f7070707-0707-4707-8707-070707070707',
    '08080808-0808-4808-8808-080808080808',
    '09090909-0909-4909-8909-090909090909',
    '2026-10-01', 2,
    '[{"student_id":"1f1f1f1f-1f1f-4f1f-8f1f-1f1f1f1f1f1f","status":"absent","note":""},
      {"student_id":"1f1f1f1f-1f1f-4f1f-8f1f-1f1f1f1f1f1f","status":"late","note":""}]'::jsonb,
    false
  )$$,
  '23505',
  'Duplicate student in attendance records.',
  'duplicate students in one payload are rejected'
);

set local "request.jwt.claim.sub" = 'c3030303-0303-4303-8303-030303030303';

select is(
  (select count(*) from public.enrollments
   where id = '20202020-2020-4020-8020-202020202020'),
  0::bigint,
  'unassigned member cannot read class enrollment'
);

select is(
  (select count(*) from public.students
   where id = '1f1f1f1f-1f1f-4f1f-8f1f-1f1f1f1f1f1f'),
  0::bigint,
  'unassigned member cannot read class learner identity'
);

select throws_ok(
  $$select public.save_attendance_session(
    'd4040404-0404-4404-8404-040404040404',
    'f7070707-0707-4707-8707-070707070707',
    '08080808-0808-4808-8808-080808080808',
    '09090909-0909-4909-8909-090909090909',
    '2026-10-02', 1,
    '[]'::jsonb, false
  )$$,
  '42501',
  'Attendance entry permission is required.',
  'unassigned members cannot enter attendance'
);

set local "request.jwt.claim.sub" = 'a1010101-0101-4101-8101-010101010101';
select is(
  (select count(*) from public.attendance_sessions
   where school_id = 'd4040404-0404-4404-8404-040404040404'),
  1::bigint,
  'unauthorized save does not create a session'
);

select ok(
  public.has_school_permission('d4040404-0404-4404-8404-040404040404', 'attendance.correct')
  and public.has_school_permission('d4040404-0404-4404-8404-040404040404', 'attendance.report'),
  'school administrator receives correction and reporting permissions'
);

select is(
  (select count(*) from public.attendance_report(
    'd4040404-0404-4404-8404-040404040404',
    'f7070707-0707-4707-8707-070707070707',
    '08080808-0808-4808-8808-080808080808',
    '09090909-0909-4909-8909-090909090909',
    '2026-09-01', '2027-07-31'
  )),
  1::bigint,
  'attendance report returns one enrolled learner'
);
select is(
  (select recorded_count from public.report_attendance_summary(
    'd4040404-0404-4404-8404-040404040404',
    'f7070707-0707-4707-8707-070707070707',
    null, null, null, null
  )),
  1::bigint,
  'school report includes attendance when class and date filters are blank'
);

select throws_ok(
  $$insert into public.attendance_sessions (
      school_id, academic_year_id, class_level_id, class_stream_id, attendance_date
    ) values (
      'd4040404-0404-4404-8404-040404040404',
      'f7070707-0707-4707-8707-070707070707',
      '08080808-0808-4808-8808-080808080808',
      '09090909-0909-4909-8909-090909090909',
      '2026-10-03'
    )$$,
  '42501',
  'permission denied for table attendance_sessions',
  'direct session inserts are blocked by table privileges'
);

select is(
  (select count(*) from public.attendance_records),
  1::bigint,
  'one attendance record exists after the teacher save'
);

select * from finish();
rollback;
