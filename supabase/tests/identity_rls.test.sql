begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(62);

select ok(
  has_function_privilege('authenticated', 'public.create_school(text, text, uuid)', 'execute')
  and not has_function_privilege('anon', 'public.create_school(text, text, uuid)', 'execute'),
  'school provisioning is only executable by authenticated users'
);

insert into auth.users (
  instance_id,
  id,
  aud,
  role,
  email,
  encrypted_password,
  email_confirmed_at,
  raw_app_meta_data,
  raw_user_meta_data,
  created_at,
  updated_at
) values
  (
    '00000000-0000-0000-0000-000000000000',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'authenticated',
    'authenticated',
    'school-a@example.test',
    '',
    now(),
    '{"provider":"email","providers":["email"]}',
    '{"full_name":"School A Admin"}',
    now(),
    now()
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    'authenticated',
    'authenticated',
    'school-b@example.test',
    '',
    now(),
    '{"provider":"email","providers":["email"]}',
    '{"full_name":"School B Admin"}',
    now(),
    now()
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    'authenticated',
    'authenticated',
    'school-c-admin@example.test',
    '',
    now(),
    '{"provider":"email","providers":["email"]}',
    '{"full_name":"School C Admin"}',
    now(),
    now()
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
    'authenticated',
    'authenticated',
    'invited-user@example.test',
    '',
    now(),
    '{"provider":"email","providers":["email"]}',
    '{"full_name":"Invited User"}',
    now(),
    now()
  );

insert into public.platform_admins (user_id)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');

insert into public.schools (id, name, slug) values
  ('11111111-1111-4111-8111-111111111111', 'School A', 'school-a'),
  ('22222222-2222-4222-8222-222222222222', 'School B', 'school-b');

insert into public.school_members (school_id, user_id, status) values
  (
    '11111111-1111-4111-8111-111111111111',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'active'
  ),
  (
    '22222222-2222-4222-8222-222222222222',
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    'active'
  );

insert into public.school_members (school_id, user_id, status)
values (
  '11111111-1111-4111-8111-111111111111',
  'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  'active'
);

insert into public.roles (id, school_id, key, name, is_system) values
  (
    '33333333-3333-4333-8333-333333333333',
    '11111111-1111-4111-8111-111111111111',
    'school_admin',
    'School Administrator',
    true
  ),
  (
    '44444444-4444-4444-8444-444444444444',
    '22222222-2222-4222-8222-222222222222',
    'school_admin',
    'School Administrator',
    true
  ),
  (
    '55555555-5555-4555-8555-555555555555',
    '11111111-1111-4111-8111-111111111111',
    'teacher',
    'Teacher',
    true
  );

insert into public.user_role_assignments (school_id, user_id, role_id) values
  (
    '11111111-1111-4111-8111-111111111111',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    '33333333-3333-4333-8333-333333333333'
  ),
  (
    '22222222-2222-4222-8222-222222222222',
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    '44444444-4444-4444-8444-444444444444'
  ),
  (
    '11111111-1111-4111-8111-111111111111',
    'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    '55555555-5555-4555-8555-555555555555'
  );

insert into public.audit_logs (school_id, actor_user_id, action, entity_type)
values (
  '11111111-1111-4111-8111-111111111111',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'student.updated',
  'student'
);

set local role authenticated;
set local "request.jwt.claim.sub" = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

select is(
  (select count(*) from public.schools),
  1::bigint,
  'a member sees only their own school'
);
select is(
  (select count(*) from public.schools where id = '11111111-1111-4111-8111-111111111111'),
  0::bigint,
  'a member cannot read another school'
);
update public.schools
set name = 'Compromised'
where id = '11111111-1111-4111-8111-111111111111';

reset role;
select is(
  (select name from public.schools where id = '11111111-1111-4111-8111-111111111111'),
  'School A',
  'a member cannot update another school'
);
set local role authenticated;
select is(
  (select count(*) from public.roles where school_id = '11111111-1111-4111-8111-111111111111'),
  0::bigint,
  'a member cannot read another school roles'
);
select ok(
  private.has_school_permission('22222222-2222-4222-8222-222222222222', 'members.manage'),
  'the system school administrator has school-scoped permissions'
);
set local "request.jwt.claim.sub" = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
select ok(public.is_platform_admin(), 'the authenticated platform administrator can confirm their own status');
select ok(
  public.has_school_permission('11111111-1111-4111-8111-111111111111', 'school.manage'),
  'the authenticated school administrator can confirm their own school permission'
);
select lives_ok(
  $$update public.schools
    set address = 'Olistar Road'
    where id = '11111111-1111-4111-8111-111111111111'$$,
  'a school administrator can update school profile details'
);
select is(
  (select count(*) from public.audit_logs where school_id = '11111111-1111-4111-8111-111111111111'),
  1::bigint,
  'a school administrator can read that school audit history'
);
select lives_ok(
  $$insert into public.academic_years (school_id, name, starts_on, ends_on, is_current)
    values (
      '11111111-1111-4111-8111-111111111111',
      '2026-2027',
      '2026-09-01',
      '2027-07-31',
      true
    )$$,
  'a school administrator can configure an academic year'
);
select lives_ok(
  $$insert into public.academic_terms (
      school_id, academic_year_id, name, position, starts_on, ends_on
    ) values
      (
        '11111111-1111-4111-8111-111111111111',
        (select id from public.academic_years where school_id = '11111111-1111-4111-8111-111111111111'),
        'First Term',
        1,
        '2026-09-01',
        '2026-12-15'
      ),
      (
        '11111111-1111-4111-8111-111111111111',
        (select id from public.academic_years where school_id = '11111111-1111-4111-8111-111111111111'),
        'Second Term',
        2,
        '2027-01-05',
        '2027-04-10'
      ),
      (
        '11111111-1111-4111-8111-111111111111',
        (select id from public.academic_years where school_id = '11111111-1111-4111-8111-111111111111'),
        'Third Term',
        3,
        '2027-04-20',
        '2027-07-31'
      )$$,
  'a school administrator can configure three named terms'
);
select is(
  (select count(*) from public.academic_terms where school_id = '11111111-1111-4111-8111-111111111111'),
  3::bigint,
  'academic terms are stored for their school'
);
select throws_ok(
  $$insert into public.academic_terms (
      school_id, academic_year_id, name, position, starts_on, ends_on
    ) values (
      '11111111-1111-4111-8111-111111111111',
      (select id from public.academic_years where school_id = '11111111-1111-4111-8111-111111111111'),
      'Overlapping Term',
      1,
      '2026-10-01',
      '2026-10-31'
    )$$,
  '23514',
  'Academic terms cannot overlap.',
  'overlapping academic terms are rejected'
);
select throws_ok(
  $$insert into public.academic_terms (
      school_id, academic_year_id, name, position, starts_on, ends_on
    ) values (
      '11111111-1111-4111-8111-111111111111',
      (select id from public.academic_years where school_id = '11111111-1111-4111-8111-111111111111'),
      'Out of Range',
      1,
      '2026-08-01',
      '2026-08-31'
    )$$,
  '23514',
  'Academic terms must fall within their academic year.',
  'academic terms cannot exceed their school year dates'
);
select lives_ok(
  $$select public.save_academic_year(
      '11111111-1111-4111-8111-111111111111',
      null,
      '2027-2028',
      '2027-09-01',
      '2028-07-31',
      false,
      '[
        {"position":1,"name":"First Term","starts_on":"2027-09-01","ends_on":"2027-12-15"},
        {"position":2,"name":"Second Term","starts_on":"2028-01-05","ends_on":"2028-04-10"},
        {"position":3,"name":"Third Term","starts_on":"2028-04-20","ends_on":"2028-07-31"}
      ]'::jsonb
    )$$,
  'a school administrator can save an academic year and its three terms atomically'
);
select is(
  (
    select count(*)::bigint
    from public.academic_terms as term
    join public.academic_years as year
      on year.school_id = term.school_id
      and year.id = term.academic_year_id
    where year.school_id = '11111111-1111-4111-8111-111111111111'
      and year.name = '2027-2028'
  ),
  3::bigint,
  'saving an academic year stores all three term definitions'
);
select throws_ok(
  $$select public.save_academic_year(
      '11111111-1111-4111-8111-111111111111',
      null,
      'Invalid year',
      '2027-09-01',
      '2028-07-31',
      false,
      '[
        {"position":1,"name":"First Term","starts_on":"2027-09-01","ends_on":"2027-12-15"},
        {"position":2,"name":"Overlapping Term","starts_on":"2027-12-15","ends_on":"2028-04-10"},
        {"position":3,"name":"Third Term","starts_on":"2028-04-20","ends_on":"2028-07-31"}
      ]'::jsonb
    )$$,
  '22023',
  'Academic terms must not overlap.',
  'academic year saving rejects overlapping terms'
);
select is(
  (
    select count(*)::bigint
    from public.academic_years
    where school_id = '11111111-1111-4111-8111-111111111111'
      and name = 'Invalid year'
  ),
  0::bigint,
  'an invalid academic year is not partially saved'
);

set local "request.jwt.claim.sub" = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
select ok(
  not private.has_school_permission('11111111-1111-4111-8111-111111111111', 'school.manage'),
  'a teacher has no school-management permission by default'
);
select is(
  (select count(*) from public.audit_logs where school_id = '11111111-1111-4111-8111-111111111111'),
  0::bigint,
  'a teacher cannot read school audit history by default'
);
select throws_ok(
  $$insert into public.class_levels (school_id, name, position)
    values ('11111111-1111-4111-8111-111111111111', 'Unauthorized level', 99)$$,
  '42501',
  'new row violates row-level security policy for table "class_levels"',
  'a teacher cannot configure school class levels'
);
select throws_ok(
  $$select public.assign_school_member(
      '11111111-1111-4111-8111-111111111111',
      'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      'teacher',
      'active'
    )$$,
  '42501',
  'School member management permission is required.',
  'a teacher cannot assign school roles'
);
update public.schools
set address = 'Unauthorized address'
where id = '11111111-1111-4111-8111-111111111111';
select is(
  (select address from public.schools where id = '11111111-1111-4111-8111-111111111111'),
  'Olistar Road'::text,
  'a teacher cannot update school profile details'
);

reset role;
set local "request.jwt.claim.sub" = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set local role authenticated;
select lives_ok(
  $$insert into public.class_levels (school_id, name, position) values
      ('11111111-1111-4111-8111-111111111111', 'KG1', 1),
      ('11111111-1111-4111-8111-111111111111', 'KG2', 2),
      ('11111111-1111-4111-8111-111111111111', 'Primary 1', 3)$$,
  'a school administrator can configure class levels'
);
select lives_ok(
  $$insert into public.class_streams (school_id, class_level_id, name, position)
    values (
      '11111111-1111-4111-8111-111111111111',
      (select id from public.class_levels
        where school_id = '11111111-1111-4111-8111-111111111111' and name = 'Primary 1'),
      'A',
      1
    )$$,
  'a school administrator can configure an optional class stream'
);
select lives_ok(
  $$insert into public.grading_schemes (id, school_id, name, maximum_score, is_default)
    values (
      '77777777-7777-4777-8777-777777777777',
      '11111111-1111-4111-8111-111111111111',
      'School assessment scale',
      100,
      true
    )$$,
  'a school administrator can configure a grading scheme'
);
select lives_ok(
  $$insert into public.grading_bands (
      school_id, grading_scheme_id, grade, label, minimum_score, position
    ) values
      ('11111111-1111-4111-8111-111111111111', '77777777-7777-4777-8777-777777777777', 'A', 'Excellent', 80, 3),
      ('11111111-1111-4111-8111-111111111111', '77777777-7777-4777-8777-777777777777', 'B', 'Good', 60, 2),
      ('11111111-1111-4111-8111-111111111111', '77777777-7777-4777-8777-777777777777', 'C', 'Developing', 0, 1)$$,
  'a school administrator can configure editable grading bands'
);
select throws_ok(
  $$insert into public.grading_bands (
      school_id, grading_scheme_id, grade, label, minimum_score, position
    ) values (
      '11111111-1111-4111-8111-111111111111',
      '77777777-7777-4777-8777-777777777777',
      'X',
      'Invalid',
      101,
      4
    )$$,
  '23514',
  'Grade thresholds cannot exceed the scheme maximum score.',
  'grading thresholds cannot exceed the configured maximum score'
);
select is(
  (select count(*) from public.grading_bands where school_id = '11111111-1111-4111-8111-111111111111'),
  3::bigint,
  'only valid grading bands are stored'
);
select throws_ok(
  $$insert into public.grading_bands (
      school_id, grading_scheme_id, grade, label, minimum_score, position
    ) values (
      '11111111-1111-4111-8111-111111111111',
      '77777777-7777-4777-8777-777777777777',
      'X',
      'Invalid starting point',
      1,
      1
    )$$,
  '23514',
  'The first grade threshold must start at zero.',
  'grading scales must cover scores from zero'
);
select lives_ok(
  $$insert into public.grading_schemes (id, school_id, name, maximum_score, is_default)
    values (
      '88888888-8888-4888-8888-888888888888',
      '11111111-1111-4111-8111-111111111111',
      'Alternative scale',
      20,
      false
    )$$,
  'a school administrator can configure more than one grading scheme'
);
select lives_ok(
  $$select public.set_default_grading_scheme(
      '11111111-1111-4111-8111-111111111111',
      '88888888-8888-4888-8888-888888888888'
    )$$,
  'a school administrator can change the default grading scheme'
);
select is(
  (
    select count(*)::bigint
    from public.grading_schemes
    where school_id = '11111111-1111-4111-8111-111111111111'
      and is_default
  ),
  1::bigint,
  'a school has exactly one selected default grading scheme'
);
select is(
  (
    select name
    from public.grading_schemes
    where school_id = '11111111-1111-4111-8111-111111111111'
      and is_default
  ),
  'Alternative scale',
  'the selected grading scheme is recorded as default'
);
select lives_ok(
  $$select public.assign_school_member(
      '11111111-1111-4111-8111-111111111111',
      'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      'teacher',
      'active'
    )$$,
  'a school administrator can assign a member role'
);
select is(
  (
    select count(*) from public.user_role_assignments
    where school_id = '11111111-1111-4111-8111-111111111111'
      and user_id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
  ),
  1::bigint,
  'member role assignment replaces prior school roles atomically'
);
select is(
  (
    select count(*) from public.audit_logs
    where school_id = '11111111-1111-4111-8111-111111111111'
      and actor_user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
      and action = 'member.role_assigned'
  ),
  1::bigint,
  'member role assignment writes an audit event'
);
reset role;
update auth.users
set email_confirmed_at = null
where id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
set local role authenticated;
select throws_ok(
  $$select public.assign_school_member(
      '11111111-1111-4111-8111-111111111111',
      'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
      'teacher',
      'active'
    )$$,
  '22023',
  'The user must confirm their email before becoming an active school member.',
  'unconfirmed users cannot receive active school membership'
);
select lives_ok(
  $$select public.assign_school_member(
      '11111111-1111-4111-8111-111111111111',
      'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
      'teacher',
      'invited'
    )$$,
  'a school administrator can invite an existing auth identity'
);
select is(
  (
    select status from public.school_members
    where school_id = '11111111-1111-4111-8111-111111111111'
      and user_id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'
  ),
  'invited',
  'new invitees remain inactive until their email is confirmed'
);
select throws_ok(
  $$select public.set_school_member_status(
      '11111111-1111-4111-8111-111111111111',
      'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
      'active'
    )$$,
  '22023',
  'The user must confirm their email before becoming an active school member.',
  'unconfirmed invitees cannot be activated manually'
);
reset role;
select lives_ok(
  $$update auth.users
    set email_confirmed_at = now()
    where id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'$$,
  'confirming an invited auth identity activates its school memberships'
);
select is(
  (
    select status from public.school_members
    where school_id = '11111111-1111-4111-8111-111111111111'
      and user_id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'
  ),
  'active',
  'confirmed invitees become active school members'
);
select is(
  (
    select count(*) from public.audit_logs
    where school_id = '11111111-1111-4111-8111-111111111111'
      and actor_user_id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'
      and action = 'member.activated'
  ),
  1::bigint,
  'email confirmation activation is audited'
);

reset role;
insert into public.roles (id, school_id, key, name, is_system)
values (
  '66666666-6666-4666-8666-666666666666',
  '11111111-1111-4111-8111-111111111111',
  'school_manager',
  'School Manager',
  false
);
insert into public.user_role_assignments (school_id, user_id, role_id)
values (
  '11111111-1111-4111-8111-111111111111',
  'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  '66666666-6666-4666-8666-666666666666'
);
insert into public.role_permissions (school_id, role_id, permission_key)
values (
  '11111111-1111-4111-8111-111111111111',
  '66666666-6666-4666-8666-666666666666',
  'school.manage'
);
set local role authenticated;
select ok(
  private.has_school_permission('11111111-1111-4111-8111-111111111111', 'school.manage'),
  'an explicitly granted custom-role permission is honored'
);
select throws_ok(
  $$select public.set_school_member_status(
      '11111111-1111-4111-8111-111111111111',
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      'suspended'
    )$$,
  '23514',
  'A school must retain at least one active school administrator.',
  'a school manager cannot suspend the last active school administrator'
);

set local "request.jwt.claim.sub" = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
select lives_ok(
  $$select public.create_school('Created School', 'created-school', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc')$$,
  'a platform administrator can provision a school for its selected administrator'
);
reset role;
select is(
  (
    select count(*)::bigint
    from public.audit_logs
    where school_id = (select id from public.schools where slug = 'created-school')
      and actor_user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
      and action = 'school.created'
      and entity_type = 'school'
  ),
  1::bigint,
  'school provisioning writes an audit event for the platform administrator'
);
set local role authenticated;
select is(
  (select count(*) from public.schools where slug = 'created-school'),
  1::bigint,
  'platform administrators can read schools after provisioning'
);
reset role;
select is(
  (
    select count(*) from public.school_members
    where school_id = (select id from public.schools where slug = 'created-school')
      and user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
  ),
  0::bigint,
  'provisioning does not add the platform administrator as a school member'
);

set local role authenticated;
set local "request.jwt.claim.sub" = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
select is(
  (select count(*) from public.schools where slug = 'created-school'),
  1::bigint,
  'the selected school administrator can access the new school'
);
select is(
  (
    select count(*) from public.class_levels
    where school_id = (select id from public.schools where slug = 'created-school')
  ),
  11::bigint,
  'a new school receives the editable Ghana-standard starter class levels'
);
select ok(
  private.has_school_permission(
    (select id from public.schools where slug = 'created-school'),
    'members.manage'
  ),
  'the selected school administrator receives school administrator permissions'
);

reset role;
update auth.users
set email_confirmed_at = null
where id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
set local "request.jwt.claim.sub" = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set local role authenticated;
select lives_ok(
  $$select public.create_school(
      'Invited Admin School',
      'invited-admin-school',
      'dddddddd-dddd-4ddd-8ddd-dddddddddddd'
    )$$,
  'a platform administrator can provision a school for an unconfirmed invitee'
);
reset role;
select is(
  (
    select status
    from public.school_members
    where school_id = (select id from public.schools where slug = 'invited-admin-school')
      and user_id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'
  ),
  'invited',
  'an unconfirmed initial administrator remains inactive'
);
select lives_ok(
  $$update auth.users
    set email_confirmed_at = now()
    where id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'$$,
  'confirmation activates the initial administrator membership'
);
select is(
  (
    select status
    from public.school_members
    where school_id = (select id from public.schools where slug = 'invited-admin-school')
      and user_id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'
  ),
  'active',
  'the initial administrator becomes active after email confirmation'
);

set local "request.jwt.claim.sub" = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
set local role authenticated;
select throws_ok(
  $$select public.create_school('Unauthorized School', 'unauthorized-school', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')$$,
  '42501',
  'Only a platform administrator can create a school.',
  'school provisioning is restricted to platform administrators'
);
select is(
  (select count(*) from public.schools),
  1::bigint,
  'a second school member sees only their own school'
);
select is(
  (select count(*) from public.academic_years where school_id = '11111111-1111-4111-8111-111111111111'),
  0::bigint,
  'a second school member cannot read another school academic years'
);
select is(
  (select count(*) from public.class_levels where school_id = '11111111-1111-4111-8111-111111111111'),
  0::bigint,
  'a second school member cannot read another school class levels'
);

reset role;
select * from finish();
rollback;
