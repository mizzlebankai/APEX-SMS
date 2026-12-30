begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(25);

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  ('00000000-0000-0000-0000-000000000000','a1010101-1010-4101-8101-101010101010','authenticated','authenticated','m10-admin@example.test','',now(),'{"provider":"email","providers":["email"]}','{"full_name":"M10 Admin"}',now(),now()),
  ('00000000-0000-0000-0000-000000000000','b2020202-2020-4202-8202-202020202020','authenticated','authenticated','m10-parent@example.test','',now(),'{"provider":"email","providers":["email"]}','{"full_name":"M10 Parent"}',now(),now()),
  ('00000000-0000-0000-0000-000000000000','c3030303-3030-4303-8303-303030303030','authenticated','authenticated','m10-learner@example.test','',now(),'{"provider":"email","providers":["email"]}','{"full_name":"M10 Learner"}',now(),now()),
  ('00000000-0000-0000-0000-000000000000','d4040404-4040-4404-8404-404040404040','authenticated','authenticated','m10-outsider@example.test','',now(),'{"provider":"email","providers":["email"]}','{"full_name":"M10 Outsider"}',now(),now());

insert into public.schools(id,name,slug)
values('e5050505-5050-4505-8505-505050505050','M10 School','m10-school');

insert into public.school_members(school_id,user_id,status) values
  ('e5050505-5050-4505-8505-505050505050','a1010101-1010-4101-8101-101010101010','active'),
  ('e5050505-5050-4505-8505-505050505050','b2020202-2020-4202-8202-202020202020','active'),
  ('e5050505-5050-4505-8505-505050505050','c3030303-3030-4303-8303-303030303030','active'),
  ('e5050505-5050-4505-8505-505050505050','d4040404-4040-4404-8404-404040404040','active');

insert into public.roles(id,school_id,key,name,is_system) values
  ('f6060606-6060-4606-8606-606060606060','e5050505-5050-4505-8505-505050505050','school_admin','School Administrator',true);
insert into public.user_role_assignments(school_id,user_id,role_id) values
  ('e5050505-5050-4505-8505-505050505050','a1010101-1010-4101-8101-101010101010','f6060606-6060-4606-8606-606060606060');

insert into public.applicants(id,school_id,first_name,last_name,guardian_name,status)
values('a7070707-7070-4707-8707-707070707070','e5050505-5050-4505-8505-505050505050','Ada','Learner','Guardian','approved');
insert into public.students(id,school_id,applicant_id,student_number,first_name,last_name,sex,status)
values('a8080808-8080-4808-8808-808080808080','e5050505-5050-4505-8505-505050505050','a7070707-7070-4707-8707-707070707070','M10-001','Ada','Learner','female','active');
insert into public.guardians(id,school_id,full_name,email)
values('a9090909-9090-4909-8909-909090909090','e5050505-5050-4505-8505-505050505050','Guardian One','guardian@example.test');
insert into public.student_guardians(school_id,student_id,guardian_id,relationship,is_primary)
values('e5050505-5050-4505-8505-505050505050','a8080808-8080-4808-8808-808080808080','a9090909-9090-4909-8909-909090909090','parent',true);

insert into public.academic_years(id,school_id,name,starts_on,ends_on,is_current)
values('b1111111-1111-4111-8111-111111111111','e5050505-5050-4505-8505-505050505050','2026-2027','2026-09-01','2027-07-31',true);
insert into public.class_levels(id,school_id,name,position)
values('b2222222-2222-4222-8222-222222222222','e5050505-5050-4505-8505-505050505050','Primary 1',1);
insert into public.enrollments(school_id,student_id,academic_year_id,class_level_id,status,starts_on)
values('e5050505-5050-4505-8505-505050505050','a8080808-8080-4808-8808-808080808080','b1111111-1111-4111-8111-111111111111','b2222222-2222-4222-8222-222222222222','enrolled','2026-09-01');

select ok(has_table_privilege('authenticated','public.portal_announcements','select'),'authenticated users can read announcements');
select ok(has_table_privilege('authenticated','public.notification_records','select'),'authenticated users can read notification records');
select ok(not has_table_privilege('authenticated','public.portal_announcements','insert'),'authenticated users cannot directly create announcements');
select ok(not has_table_privilege('authenticated','public.notification_records','update'),'authenticated users cannot directly change notifications');
select ok(has_function_privilege('authenticated','public.save_portal_announcement(uuid,text,text,text,uuid,uuid,uuid,uuid,timestamptz,timestamptz)','execute'),'authenticated users can save announcements through the RPC');
select ok(has_function_privilege('authenticated','public.publish_portal_announcement(uuid)','execute'),'authenticated users can publish announcements through the RPC');
select ok(has_function_privilege('authenticated','public.link_portal_user(uuid,uuid,text,uuid,uuid)','execute'),'authenticated users can link portal accounts through the RPC');
select ok(has_function_privilege('authenticated','public.queue_notification_provider(uuid,text,text,jsonb)','execute'),'authenticated users can queue provider notifications through the RPC');

select is((select count(*) from public.role_permissions where school_id='e5050505-5050-4505-8505-505050505050' and role_id='f6060606-6060-4606-8606-606060606060' and permission_key in ('portals.read','portals.manage','portals.publish','notifications.manage')),4::bigint,'school administrator receives M10 portal permissions');

set local role authenticated;
set local "request.jwt.claim.sub"='a1010101-1010-4101-8101-101010101010';
select ok(public.has_school_permission('e5050505-5050-4505-8505-505050505050','portals.manage'),'school administrator can manage portal context');
select ok(public.link_portal_user('e5050505-5050-4505-8505-505050505050','b2020202-2020-4202-8202-202020202020','guardian','a8080808-8080-4808-8808-808080808080','a9090909-9090-4909-8909-909090909090') is not null,'school administrator can link a guardian');
select ok(public.link_portal_user('e5050505-5050-4505-8505-505050505050','c3030303-3030-4303-8303-303030303030','learner','a8080808-8080-4808-8808-808080808080',null) is not null,'school administrator can link a learner');

select is((select count(*) from public.guardian_user_links),1::bigint,'guardian link is stored');
select is((select count(*) from public.learner_user_links),1::bigint,'learner link is stored');

select ok(public.save_portal_announcement(
  'e5050505-5050-4505-8505-505050505050','School notice','Portal test','school',
  null,null,null,null,now(),now()+interval '1 day'
) is not null,'school administrator can save an announcement');

select is(public.publish_portal_announcement(
  (select id from public.portal_announcements where title='School notice')
),2,'publishing to the whole school creates linked learner and guardian notification records');

select is((select count(*) from public.notification_records where announcement_id=(select id from public.portal_announcements where title='School notice')),2::bigint,'announcement audience creates one record per linked account');

set local "request.jwt.claim.sub"='b2020202-2020-4202-8202-202020202020';
select is((select count(*) from public.list_my_notifications()),1::bigint,'guardian sees own notification only');
select is((select count(*) from public.list_portal_context()),1::bigint,'guardian receives linked learner context');

set local "request.jwt.claim.sub"='c3030303-3030-4303-8303-303030303030';
select is((select count(*) from public.list_my_notifications()),1::bigint,'learner sees own notification only');
select is((select count(*) from public.list_portal_context()),1::bigint,'learner receives linked learner context');

set local "request.jwt.claim.sub"='a1010101-1010-4101-8101-101010101010';
select lives_ok(
  $$select public.manage_school_person(
      'e5050505-5050-4505-8505-505050505050',
      'student',
      'a8080808-8080-4808-8808-808080808080',
      'archive',
      'Ada Learner'
    )$$,
  'school administrator can archive a learner with portal links'
);
set local "request.jwt.claim.sub"='c3030303-3030-4303-8303-303030303030';
select is((select count(*) from public.list_portal_context()),0::bigint,'archived learners no longer appear in learner portal context');

set local "request.jwt.claim.sub"='d4040404-4040-4404-8404-404040404040';
select is((select count(*) from public.list_my_notifications()),0::bigint,'unlinked outsider cannot see notification records');
select is((select count(*) from public.list_portal_context()),0::bigint,'unlinked outsider cannot see portal context');

select finish();
rollback;
