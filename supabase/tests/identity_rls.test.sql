begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(16);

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
set local "request.jwt.claim.sub" = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

select is(
  (select count(*) from public.schools),
  1::bigint,
  'a member sees only their own school'
);
select is(
  (select count(*) from public.schools where id = '22222222-2222-4222-8222-222222222222'),
  0::bigint,
  'a member cannot read another school'
);
update public.schools
set name = 'Compromised'
where id = '22222222-2222-4222-8222-222222222222';

reset role;
select is(
  (select name from public.schools where id = '22222222-2222-4222-8222-222222222222'),
  'School B',
  'a member cannot update another school'
);
set local role authenticated;
select is(
  (select count(*) from public.roles where school_id = '22222222-2222-4222-8222-222222222222'),
  0::bigint,
  'a member cannot read another school roles'
);
select ok(
  private.has_school_permission('11111111-1111-4111-8111-111111111111', 'members.manage'),
  'the system school administrator has school-scoped permissions'
);
select is(
  (select count(*) from public.audit_logs where school_id = '11111111-1111-4111-8111-111111111111'),
  1::bigint,
  'a school administrator can read that school audit history'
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
  0::bigint,
  'platform provisioning does not grant the platform administrator school data access'
);

set local "request.jwt.claim.sub" = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
select is(
  (select count(*) from public.schools where slug = 'created-school'),
  1::bigint,
  'the selected school administrator can access the new school'
);
select ok(
  private.has_school_permission(
    (select id from public.schools where slug = 'created-school'),
    'members.manage'
  ),
  'the selected school administrator receives school administrator permissions'
);

set local "request.jwt.claim.sub" = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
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

reset role;
select * from finish();
rollback;
