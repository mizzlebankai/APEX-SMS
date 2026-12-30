begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(12);

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  ('00000000-0000-0000-0000-000000000000','11000000-0000-4000-8000-000000000001','authenticated','authenticated','m11-admin@example.test','',now(),'{"provider":"email","providers":["email"]}','{"full_name":"M11 Admin"}',now(),now()),
  ('00000000-0000-0000-0000-000000000000','22000000-0000-4000-8000-000000000002','authenticated','authenticated','m11-outsider@example.test','',now(),'{"provider":"email","providers":["email"]}','{"full_name":"M11 Outsider"}',now(),now());

insert into public.schools(id,name,slug)
values
  ('33000000-0000-4000-8000-000000000003','M11 School','m11-school'),
  ('44000000-0000-4000-8000-000000000004','M11 Other School','m11-other-school');

insert into public.school_members(school_id,user_id,status) values
  ('33000000-0000-4000-8000-000000000003','11000000-0000-4000-8000-000000000001','active'),
  ('44000000-0000-4000-8000-000000000004','22000000-0000-4000-8000-000000000002','active');

insert into public.roles(id,school_id,key,name,is_system) values
  ('55000000-0000-4000-8000-000000000005','33000000-0000-4000-8000-000000000003','school_admin','School Administrator',true);
insert into public.user_role_assignments(school_id,user_id,role_id) values
  ('33000000-0000-4000-8000-000000000003','11000000-0000-4000-8000-000000000001','55000000-0000-4000-8000-000000000005');

insert into public.applicants(id,school_id,first_name,last_name,guardian_name,status)
values('66000000-0000-4000-8000-000000000006','33000000-0000-4000-8000-000000000003','M11','Learner','Guardian','approved');
insert into public.students(id,school_id,applicant_id,student_number,first_name,last_name,sex,status)
values('77000000-0000-4000-8000-000000000007','33000000-0000-4000-8000-000000000003','66000000-0000-4000-8000-000000000006','M11-001','M11','Learner','female','active');

insert into public.academic_years(id,school_id,name,starts_on,ends_on,is_current)
values('88000000-0000-4000-8000-000000000008','33000000-0000-4000-8000-000000000003','2026-2027','2026-09-01','2027-07-31',true);
insert into public.class_levels(id,school_id,name,position)
values('99000000-0000-4000-8000-000000000009','33000000-0000-4000-8000-000000000003','Primary 1',1);
insert into public.enrollments(school_id,student_id,academic_year_id,class_level_id,status,starts_on)
values('33000000-0000-4000-8000-000000000003','77000000-0000-4000-8000-000000000007','88000000-0000-4000-8000-000000000008','99000000-0000-4000-8000-000000000009','enrolled','2026-09-01');

select ok(has_function_privilege('authenticated','public.report_student_directory(uuid,text,integer,integer)','execute'),'authenticated users can invoke the student report');
select ok(has_function_privilege('authenticated','public.report_fee_balances(uuid,uuid,integer,integer)','execute'),'authenticated users can invoke the fee report');
select ok(has_function_privilege('authenticated','public.report_academic_summary(uuid,uuid,uuid,integer,integer)','execute'),'authenticated users can invoke the academic report');
select ok(has_function_privilege('authenticated','public.list_audit_reports(uuid,integer,integer)','execute'),'authenticated users can invoke the audit report');
select is((select count(*) from public.permissions where key in ('reports.read','reports.export')),2::bigint,'M11 report permissions are registered');
select is((select count(*) from public.role_permissions where school_id='33000000-0000-4000-8000-000000000003' and permission_key in ('reports.read','reports.export','audit.read')),3::bigint,'school administrator receives M11 report permissions');

set local role authenticated;
set local "request.jwt.claim.sub"='11000000-0000-4000-8000-000000000001';

select is((select count(*) from public.report_student_directory('33000000-0000-4000-8000-000000000003','M11',100,0)),1::bigint,'admin sees matching student report');
select is((select count(*) from public.report_student_directory('33000000-0000-4000-8000-000000000003','No Match',100,0)),0::bigint,'student search supports pagination-ready filtering');
select is((select count(*) from public.report_fee_balances('33000000-0000-4000-8000-000000000003','88000000-0000-4000-8000-000000000008',100,0)),0::bigint,'fee report safely handles no invoices');
select is((select count(*) from public.list_audit_reports('33000000-0000-4000-8000-000000000003',100,0)),0::bigint,'audit report returns no cross-module records in the empty fixture');

set local "request.jwt.claim.sub"='22000000-0000-4000-8000-000000000002';
select throws_ok(
  $$select * from public.report_student_directory('33000000-0000-4000-8000-000000000003',null,100,0)$$,
  '42501',
  'Report access is required.',
  'cross-school outsider cannot read student report'
);
select throws_ok(
  $$select * from public.list_audit_reports('33000000-0000-4000-8000-000000000003',100,0)$$,
  '42501',
  'Audit report access is required.',
  'cross-school outsider cannot read audit report'
);

select * from finish();
rollback;
