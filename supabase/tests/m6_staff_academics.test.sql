begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(22);

select ok(
  has_function_privilege('authenticated', 'public.has_teaching_assignment(uuid)', 'execute')
  and has_function_privilege('authenticated', 'public.list_staff_accounts(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.has_teaching_assignment(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.list_staff_accounts(uuid)', 'execute')
  and not has_table_privilege('anon', 'public.staff_profiles', 'select'),
  'M6 helpers are authenticated-only and staff tables are not exposed to anon'
);

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   'authenticated', 'authenticated', 'm6-admin@example.test', '', now(),
   '{"provider":"email","providers":["email"]}', '{"full_name":"M6 Admin"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
   'authenticated', 'authenticated', 'm6-teacher-a@example.test', '', now(),
   '{"provider":"email","providers":["email"]}', '{"full_name":"M6 Teacher A"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
   'authenticated', 'authenticated', 'm6-teacher-b@example.test', '', now(),
   '{"provider":"email","providers":["email"]}', '{"full_name":"M6 Teacher B"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
   'authenticated', 'authenticated', 'm6-unassigned@example.test', '', now(),
   '{"provider":"email","providers":["email"]}', '{"full_name":"M6 Unassigned"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
   'authenticated', 'authenticated', 'm6-other-admin@example.test', '', now(),
   '{"provider":"email","providers":["email"]}', '{"full_name":"M6 Other Admin"}', now(), now());

insert into public.schools (id, name, slug) values
  ('11111111-1111-4111-8111-111111111111', 'M6 School A', 'm6-school-a'),
  ('22222222-2222-4222-8222-222222222222', 'M6 School B', 'm6-school-b');

insert into public.school_members (school_id, user_id, status) values
  ('11111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'active'),
  ('11111111-1111-4111-8111-111111111111', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'active'),
  ('11111111-1111-4111-8111-111111111111', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'active'),
  ('11111111-1111-4111-8111-111111111111', 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'active'),
  ('22222222-2222-4222-8222-222222222222', 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'active');

insert into public.roles (id, school_id, key, name, is_system) values
  ('33333333-3333-4333-8333-333333333333', '11111111-1111-4111-8111-111111111111',
   'school_admin', 'School Administrator', true),
  ('44444444-4444-4444-8444-444444444444', '11111111-1111-4111-8111-111111111111',
   'teacher', 'Teacher', true),
  ('77777777-7777-4777-8777-777777777777', '22222222-2222-4222-8222-222222222222',
   'school_admin', 'School Administrator', true);

insert into public.user_role_assignments (school_id, user_id, role_id) values
  ('11111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   '33333333-3333-4333-8333-333333333333'),
  ('11111111-1111-4111-8111-111111111111', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
   '44444444-4444-4444-8444-444444444444'),
  ('11111111-1111-4111-8111-111111111111', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
   '44444444-4444-4444-8444-444444444444'),
  ('11111111-1111-4111-8111-111111111111', 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
   '44444444-4444-4444-8444-444444444444'),
  ('22222222-2222-4222-8222-222222222222', 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
   '77777777-7777-4777-8777-777777777777');

select is(
  (select count(*) from public.role_permissions as assignment
    join public.roles as role
      on role.school_id = assignment.school_id and role.id = assignment.role_id
    where role.school_id = '11111111-1111-4111-8111-111111111111'
      and role.key = 'school_admin'
      and assignment.permission_key in (
        'staff.read', 'staff.manage', 'academics.read', 'academics.manage',
        'timetable.read', 'timetable.manage'
      )),
  6::bigint,
  'school administrators receive all M6 permissions'
);

insert into public.academic_years (id, school_id, name, starts_on, ends_on, is_current)
values ('88888888-8888-4888-8888-888888888888',
  '11111111-1111-4111-8111-111111111111', '2026-2027', '2026-09-01', '2027-07-31', true);

insert into public.class_levels (id, school_id, name, position) values
  ('99999999-9999-4999-8999-999999999999',
   '11111111-1111-4111-8111-111111111111', 'Primary 1', 1),
  ('12121212-1212-4212-8212-121212121212',
   '11111111-1111-4111-8111-111111111111', 'Primary 2', 2);

insert into public.class_streams (id, school_id, class_level_id, name)
values ('13131313-1313-4313-8313-131313131313',
  '11111111-1111-4111-8111-111111111111', '99999999-9999-4999-8999-999999999999', 'A');

insert into public.staff_profiles (
  id, school_id, user_id, employee_number, first_name, last_name, employment_status
) values
  ('17171717-1717-4717-8717-171717171717',
   '22222222-2222-4222-8222-222222222222', 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
   'T-004', 'Other', 'School', 'active');

insert into public.subjects (id, school_id, code, name, category)
values ('21212121-2121-4121-8121-212121212121',
  '22222222-2222-4222-8222-222222222222', 'MATH', 'Mathematics', 'core');

set local role authenticated;
set local "request.jwt.claim.sub" = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

select ok(
  public.has_school_permission('11111111-1111-4111-8111-111111111111', 'staff.manage')
  and public.has_school_permission('11111111-1111-4111-8111-111111111111', 'academics.manage')
  and public.has_school_permission('11111111-1111-4111-8111-111111111111', 'timetable.manage'),
  'school administrators can manage staff, academics and timetables'
);

insert into public.staff_profiles (
  id, school_id, user_id, employee_number, first_name, last_name, employment_status
) values
  ('14141414-1414-4414-8414-141414141414',
   '11111111-1111-4111-8111-111111111111', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
   'T-001', 'Teacher', 'One', 'active'),
  ('15151515-1515-4515-8515-151515151515',
   '11111111-1111-4111-8111-111111111111', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
   'T-002', 'Teacher', 'Two', 'active'),
  ('16161616-1616-4616-8616-161616161616',
   '11111111-1111-4111-8111-111111111111', null,
   'T-003', 'Teacher', 'Three', 'on_leave');

insert into public.subjects (id, school_id, code, name, category) values
  ('18181818-1818-4818-8818-181818181818',
   '11111111-1111-4111-8111-111111111111', 'MATH', 'Mathematics', 'core'),
  ('19191919-1919-4919-8919-191919191919',
   '11111111-1111-4111-8111-111111111111', 'ENG', 'English Language', 'core'),
  ('20202020-2020-4020-8020-202020202020',
   '11111111-1111-4111-8111-111111111111', 'SCI', 'Integrated Science', 'core');

insert into public.class_subjects (
  id, school_id, academic_year_id, class_level_id, class_stream_id, subject_id, periods_per_week
) values
  ('22222222-2222-4222-8222-222222222221',
   '11111111-1111-4111-8111-111111111111', '88888888-8888-4888-8888-888888888888',
   '99999999-9999-4999-8999-999999999999', '13131313-1313-4313-8313-131313131313',
   '18181818-1818-4818-8818-181818181818', 5),
  ('22222222-2222-4222-8222-222222222223',
   '11111111-1111-4111-8111-111111111111', '88888888-8888-4888-8888-888888888888',
   '99999999-9999-4999-8999-999999999999', '13131313-1313-4313-8313-131313131313',
   '19191919-1919-4919-8919-191919191919', 4),
  ('22222222-2222-4222-8222-222222222224',
   '11111111-1111-4111-8111-111111111111', '88888888-8888-4888-8888-888888888888',
   '12121212-1212-4212-8212-121212121212', null,
   '20202020-2020-4020-8020-202020202020', 3);

select throws_ok(
  $$insert into public.class_subjects (
      school_id, academic_year_id, class_level_id, class_stream_id, subject_id
    ) values (
      '11111111-1111-4111-8111-111111111111',
      '88888888-8888-4888-8888-888888888888',
      '12121212-1212-4212-8212-121212121212',
      '13131313-1313-4313-8313-131313131313',
      '18181818-1818-4818-8818-181818181818'
    )$$,
  '23503',
  'insert or update on table "class_subjects" violates foreign key constraint "class_subjects_stream_level_fkey"',
  'a class stream cannot be assigned to a different class level'
);

insert into public.teacher_assignments (
  id, school_id, academic_year_id, class_subject_id, staff_profile_id
) values
  ('23232323-2323-4323-8323-232323232321',
   '11111111-1111-4111-8111-111111111111', '88888888-8888-4888-8888-888888888888',
   '22222222-2222-4222-8222-222222222221', '14141414-1414-4414-8414-141414141414'),
  ('23232323-2323-4323-8323-232323232322',
   '11111111-1111-4111-8111-111111111111', '88888888-8888-4888-8888-888888888888',
   '22222222-2222-4222-8222-222222222224', '14141414-1414-4414-8414-141414141414'),
  ('23232323-2323-4323-8323-232323232323',
   '11111111-1111-4111-8111-111111111111', '88888888-8888-4888-8888-888888888888',
   '22222222-2222-4222-8222-222222222223', '15151515-1515-4515-8515-151515151515');

select throws_ok(
  $$insert into public.teacher_assignments (
      school_id, academic_year_id, class_subject_id, staff_profile_id
    ) values (
      '11111111-1111-4111-8111-111111111111',
      '88888888-8888-4888-8888-888888888888',
      '22222222-2222-4222-8222-222222222224',
      '16161616-1616-4616-8616-161616161616'
    )$$,
  '23514',
  'Only active staff can receive active teaching assignments.',
  'staff on leave cannot receive active teaching assignments'
);

insert into public.timetable_periods (
  id, school_id, academic_year_id, weekday, period_number, name, starts_at, ends_at
) values ('24242424-2424-4424-8424-242424242424',
  '11111111-1111-4111-8111-111111111111', '88888888-8888-4888-8888-888888888888',
  1, 1, 'Period 1', '08:00', '08:40');

select throws_ok(
  $$insert into public.timetable_periods (
      school_id, academic_year_id, weekday, period_number, name, starts_at, ends_at
    ) values (
      '11111111-1111-4111-8111-111111111111',
      '88888888-8888-4888-8888-888888888888',
      1, 2, 'Overlapping period', '08:20', '09:00'
    )$$,
  '23514',
  'Timetable periods cannot overlap on the same weekday.',
  'period times cannot overlap within the same school day'
);

insert into public.timetable_entries (
  id, school_id, academic_year_id, timetable_period_id, teacher_assignment_id
) values ('25252525-2525-4525-8525-252525252525',
  '11111111-1111-4111-8111-111111111111', '88888888-8888-4888-8888-888888888888',
  '24242424-2424-4424-8424-242424242424', '23232323-2323-4323-8323-232323232321');

select throws_ok(
  $$insert into public.timetable_entries (
      school_id, academic_year_id, timetable_period_id, teacher_assignment_id
    ) values (
      '11111111-1111-4111-8111-111111111111',
      '88888888-8888-4888-8888-888888888888',
      '24242424-2424-4424-8424-242424242424',
      '23232323-2323-4323-8323-232323232322'
    )$$,
  '23505',
  'A teacher cannot be scheduled for two lessons in the same period.',
  'a teacher cannot be double-booked'
);

select throws_ok(
  $$insert into public.timetable_entries (
      school_id, academic_year_id, timetable_period_id, teacher_assignment_id
    ) values (
      '11111111-1111-4111-8111-111111111111',
      '88888888-8888-4888-8888-888888888888',
      '24242424-2424-4424-8424-242424242424',
      '23232323-2323-4323-8323-232323232323'
    )$$,
  '23505',
  'A class or stream cannot be scheduled for two lessons in the same period.',
  'a class stream cannot be double-booked'
);

select is(
  (select count(*) from public.staff_profiles
    where school_id = '22222222-2222-4222-8222-222222222222'),
  0::bigint,
  'staff profiles remain isolated between schools'
);

set local "request.jwt.claim.sub" = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

select ok(
  public.has_teaching_assignment('11111111-1111-4111-8111-111111111111')
  and not public.has_teaching_assignment('22222222-2222-4222-8222-222222222222'),
  'a teacher is recognized only for their assigned school'
);

select is(
  (select count(*) from public.staff_profiles
    where school_id = '11111111-1111-4111-8111-111111111111'),
  1::bigint,
  'teachers can read only their own staff profile'
);
select is(
  (select count(*) from public.class_subjects
    where school_id = '11111111-1111-4111-8111-111111111111'),
  2::bigint,
  'teachers can read only class-subject offerings assigned to them'
);
select is(
  (select count(*) from public.subjects
    where school_id = '11111111-1111-4111-8111-111111111111'),
  2::bigint,
  'teachers can read only subjects in their teaching assignments'
);
select is(
  (select count(*) from public.teacher_assignments
    where school_id = '11111111-1111-4111-8111-111111111111'),
  2::bigint,
  'teachers can read only their own teaching assignments'
);
select is(
  (select count(*) from public.timetable_entries
    where school_id = '11111111-1111-4111-8111-111111111111'),
  1::bigint,
  'teachers can read the timetable lesson for their assignment'
);
select throws_ok(
  $$select public.list_staff_accounts('11111111-1111-4111-8111-111111111111')$$,
  '42501',
  'Staff management permission is required.',
  'teachers cannot list staff account details'
);
select throws_ok(
  $$insert into public.staff_profiles (
      school_id, first_name, last_name
    ) values (
      '11111111-1111-4111-8111-111111111111', 'Unauthorized', 'Edit'
    )$$,
  '42501',
  'new row violates row-level security policy for table "staff_profiles"',
  'teachers cannot modify staff profiles'
);

set local "request.jwt.claim.sub" = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

select ok(
  not public.has_teaching_assignment('11111111-1111-4111-8111-111111111111'),
  'members without a linked teaching assignment receive no teaching access'
);
select is(
  (select count(*) from public.class_subjects),
  0::bigint,
  'members without academic permissions cannot read class subjects'
);

set local "request.jwt.claim.sub" = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
select lives_ok(
  $$select public.manage_school_person(
      '11111111-1111-4111-8111-111111111111',
      'staff',
      '14141414-1414-4414-8414-141414141414',
      'archive',
      'Teacher One'
    )$$,
  'school administrator can archive a staff profile with teaching history'
);
select is(
  (select employment_status from public.staff_profiles
    where id = '14141414-1414-4414-8414-141414141414'),
  'terminated',
  'staff archive terminates the profile without deleting the teaching history'
);
select ok(
  (select status = 'suspended' from public.school_members
    where school_id = '11111111-1111-4111-8111-111111111111'
      and user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')
  and not exists (
    select 1 from public.teacher_assignments
    where school_id = '11111111-1111-4111-8111-111111111111'
      and staff_profile_id = '14141414-1414-4414-8414-141414141414'
      and status = 'active'
  ),
  'staff archive suspends school access and deactivates teaching assignments'
);

select * from finish();
rollback;
