begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(32);

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  ('00000000-0000-0000-0000-000000000000', 'a8080808-0808-4808-8808-080808080808',
   'authenticated', 'authenticated', 'm8-admin@example.test', '', now(),
   '{"provider":"email","providers":["email"]}', '{"full_name":"M8 Admin"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'b9090909-0909-4909-8909-090909090909',
   'authenticated', 'authenticated', 'm8-finance@example.test', '', now(),
   '{"provider":"email","providers":["email"]}', '{"full_name":"M8 Finance"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'c1010101-0101-4101-8101-010101010101',
   'authenticated', 'authenticated', 'm8-reader@example.test', '', now(),
   '{"provider":"email","providers":["email"]}', '{"full_name":"M8 Reader"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', 'd2020202-0202-4202-8202-020202020202',
   'authenticated', 'authenticated', 'm8-unassigned@example.test', '', now(),
   '{"provider":"email","providers":["email"]}', '{"full_name":"M8 Unassigned"}', now(), now());

insert into public.schools (id, name, slug)
values ('e3030303-0303-4303-8303-030303030303', 'M8 School', 'm8-school');

insert into public.school_members (school_id, user_id, status) values
  ('e3030303-0303-4303-8303-030303030303', 'a8080808-0808-4808-8808-080808080808', 'active'),
  ('e3030303-0303-4303-8303-030303030303', 'b9090909-0909-4909-8909-090909090909', 'active'),
  ('e3030303-0303-4303-8303-030303030303', 'c1010101-0101-4101-8101-010101010101', 'active'),
  ('e3030303-0303-4303-8303-030303030303', 'd2020202-0202-4202-8202-020202020202', 'active');

insert into public.roles (id, school_id, key, name, is_system) values
  ('f4040404-0404-4404-8404-040404040404', 'e3030303-0303-4303-8303-030303030303',
   'school_admin', 'School Administrator', true),
  ('f5050505-0505-4505-8505-050505050505', 'e3030303-0303-4303-8303-030303030303',
   'finance_manager', 'Finance Manager', false),
  ('f6060606-0606-4606-8606-060606060606', 'e3030303-0303-4303-8303-030303030303',
   'finance_reader', 'Finance Reader', false);

insert into public.role_permissions (school_id, role_id, permission_key) values
  ('e3030303-0303-4303-8303-030303030303', 'f5050505-0505-4505-8505-050505050505', 'finance.read'),
  ('e3030303-0303-4303-8303-030303030303', 'f5050505-0505-4505-8505-050505050505', 'finance.manage'),
  ('e3030303-0303-4303-8303-030303030303', 'f5050505-0505-4505-8505-050505050505', 'finance.adjust'),
  ('e3030303-0303-4303-8303-030303030303', 'f5050505-0505-4505-8505-050505050505', 'finance.reverse'),
  ('e3030303-0303-4303-8303-030303030303', 'f6060606-0606-4606-8606-060606060606', 'finance.read');

insert into public.user_role_assignments (school_id, user_id, role_id) values
  ('e3030303-0303-4303-8303-030303030303', 'a8080808-0808-4808-8808-080808080808', 'f4040404-0404-4404-8404-040404040404'),
  ('e3030303-0303-4303-8303-030303030303', 'b9090909-0909-4909-8909-090909090909', 'f5050505-0505-4505-8505-050505050505'),
  ('e3030303-0303-4303-8303-030303030303', 'c1010101-0101-4101-8101-010101010101', 'f6060606-0606-4606-8606-060606060606');

insert into public.academic_years (id, school_id, name, starts_on, ends_on, is_current)
values (
  '07070707-0707-4707-8707-070707070707',
  'e3030303-0303-4303-8303-030303030303', '2026-2027',
  '2026-09-01', '2027-07-31', true
);
insert into public.class_levels (id, school_id, name, position)
values (
  '08080808-0808-4808-8808-080808080808',
  'e3030303-0303-4303-8303-030303030303', 'Primary 1', 1
);
insert into public.class_streams (id, school_id, class_level_id, name, position)
values
  ('09090909-0909-4909-8909-090909090909',
   'e3030303-0303-4303-8303-030303030303',
   '08080808-0808-4808-8808-080808080808', 'A', 1),
  ('10101010-1010-4010-8010-101010101010',
   'e3030303-0303-4303-8303-030303030303',
   '08080808-0808-4808-8808-080808080808', 'B', 2);

insert into public.applicants (id, school_id, first_name, last_name, guardian_name, status)
values
  ('11111111-1111-4111-8111-111111111111',
   'e3030303-0303-4303-8303-030303030303', 'Ada', 'Learner', 'Guardian', 'approved'),
  ('12121212-1212-4212-8212-121212121212',
   'e3030303-0303-4303-8303-030303030303', 'Ben', 'Learner', 'Guardian', 'approved');
insert into public.students (
  id, school_id, applicant_id, student_number, first_name, last_name, sex, status
) values
  ('13131313-1313-4313-8313-131313131313',
   'e3030303-0303-4303-8303-030303030303',
   '11111111-1111-4111-8111-111111111111', 'M8-001', 'Ada', 'Learner', 'female', 'active'),
  ('14141414-1414-4414-8414-141414141414',
   'e3030303-0303-4303-8303-030303030303',
   '12121212-1212-4212-8212-121212121212', 'M8-002', 'Ben', 'Learner', 'male', 'active');
insert into public.enrollments (
  school_id, student_id, academic_year_id, class_level_id, class_stream_id, starts_on
) values
  ('e3030303-0303-4303-8303-030303030303',
   '13131313-1313-4313-8313-131313131313',
   '07070707-0707-4707-8707-070707070707',
   '08080808-0808-4808-8808-080808080808',
   '09090909-0909-4909-8909-090909090909', '2026-09-01'),
  ('e3030303-0303-4303-8303-030303030303',
   '14141414-1414-4414-8414-141414141414',
   '07070707-0707-4707-8707-070707070707',
   '08080808-0808-4808-8808-080808080808',
   '10101010-1010-4010-8010-101010101010', '2026-09-01');

select ok(
  has_table_privilege('authenticated', 'public.fee_items', 'select')
  and has_table_privilege('authenticated', 'public.fee_items', 'insert')
  and not has_table_privilege('authenticated', 'public.invoices', 'insert')
  and not has_table_privilege('authenticated', 'public.payments', 'update')
  and not has_table_privilege('authenticated', 'public.receipts', 'update'),
  'catalog writes are limited and financial ledgers are read-only to clients'
);
select ok(
  has_function_privilege('authenticated', 'public.issue_fee_invoices(uuid,uuid,uuid,uuid,date,uuid[],uuid[])', 'execute')
  and has_function_privilege('authenticated', 'public.record_fee_payment(uuid,uuid,numeric,text,text,text,timestamp with time zone,text,jsonb)', 'execute')
  and has_function_privilege('authenticated', 'public.allocate_fee_payment(uuid,jsonb)', 'execute')
  and has_function_privilege('authenticated', 'public.reverse_fee_payment(uuid,text)', 'execute'),
  'finance write workflows are exposed only through RPCs'
);
select ok(
  not has_function_privilege('anon', 'public.issue_fee_invoices(uuid,uuid,uuid,uuid,date,uuid[],uuid[])', 'execute')
  and not has_function_privilege('anon', 'public.record_fee_payment(uuid,uuid,numeric,text,text,text,timestamp with time zone,text,jsonb)', 'execute'),
  'anonymous users cannot invoke finance workflows'
);

set local role authenticated;
set local "request.jwt.claim.sub" = 'a8080808-0808-4808-8808-080808080808';
select ok(
  public.has_school_permission('e3030303-0303-4303-8303-030303030303', 'finance.read')
  and public.has_school_permission('e3030303-0303-4303-8303-030303030303', 'finance.manage')
  and public.has_school_permission('e3030303-0303-4303-8303-030303030303', 'finance.adjust')
  and public.has_school_permission('e3030303-0303-4303-8303-030303030303', 'finance.reverse'),
  'school administrators receive all finance permissions'
);

set local "request.jwt.claim.sub" = 'b9090909-0909-4909-8909-090909090909';
insert into public.fee_items (id, school_id, code, name, currency_code, created_by)
values (
  '15151515-1515-4515-8515-151515151515',
  'e3030303-0303-4303-8303-030303030303',
  'TUITION', 'Tuition', 'GHS', 'b9090909-0909-4909-8909-090909090909'
);
insert into public.fee_structures (
  id, school_id, academic_year_id, class_level_id, fee_item_id, amount, due_date, created_by
) values (
  '16161616-1616-4616-8616-161616161616',
  'e3030303-0303-4303-8303-030303030303',
  '07070707-0707-4707-8707-070707070707',
  '08080808-0808-4808-8808-080808080808',
  '15151515-1515-4515-8515-151515151515',
  100, '2027-01-15', 'b9090909-0909-4909-8909-090909090909'
);
select ok(
  public.has_school_permission('e3030303-0303-4303-8303-030303030303', 'finance.manage')
  and public.has_school_permission('e3030303-0303-4303-8303-030303030303', 'finance.reverse'),
  'finance manager receives assigned finance permissions'
);
select is(
  (select count(*) from public.list_finance_learners('e3030303-0303-4303-8303-030303030303')),
  2::bigint,
  'finance learner lookup returns names and enrollments without exposing full student profiles'
);
select is(
  (select count(*) from public.issue_fee_invoices(
    'e3030303-0303-4303-8303-030303030303',
    '07070707-0707-4707-8707-070707070707',
    '08080808-0808-4808-8808-080808080808',
    null, '2027-01-15',
    array['16161616-1616-4616-8616-161616161616']::uuid[], null
  )),
  2::bigint,
  'group invoice issuance covers enrolled learners across streams'
);
select is(
  (select count(*) from public.invoices where school_id = 'e3030303-0303-4303-8303-030303030303'),
  2::bigint,
  'one immutable invoice is issued per learner'
);
select ok(
  (select invoice_number like 'INV-%' from public.invoices
   where school_id = 'e3030303-0303-4303-8303-030303030303'
     and student_id = '13131313-1313-4313-8313-131313131313')
  and (select class_stream_id = '09090909-0909-4909-8909-090909090909'
       from public.invoices where student_id = '13131313-1313-4313-8313-131313131313'),
  'invoice references are generated and preserve the learner stream'
);
select is(
  (select amount_due from public.finance_invoice_balances
   where student_id = '13131313-1313-4313-8313-131313131313'),
  100::numeric,
  'invoice charges are snapshotted from the fee structure'
);
select ok(
  public.post_fee_adjustment(
    'e3030303-0303-4303-8303-030303030303',
    (select id from public.invoices where student_id = '13131313-1313-4313-8313-131313131313'),
    'discount', 10, 'Sibling discount'
  ) is not null,
  'discounts are recorded with an audit reason'
);
select is(
  (select balance from public.finance_invoice_balances
   where student_id = '13131313-1313-4313-8313-131313131313'),
  90::numeric,
  'discount reduces the amount due transactionally'
);
select is(
  (select count(*) from public.record_fee_payment(
    'e3030303-0303-4303-8303-030303030303',
    '13131313-1313-4313-8313-131313131313',
    40, 'GHS', 'mobile_money', 'MM-REF-001', now(), 'Ada Guardian',
    jsonb_build_array(jsonb_build_object(
      'invoice_id', (select id from public.invoices where student_id = '13131313-1313-4313-8313-131313131313'),
      'amount', 30
    ))
  )),
  1::bigint,
  'Mobile Money recording creates a payment, receipt and partial allocation atomically'
);
select ok(
  (select receipt_number like 'RCT-%' and amount = 40 and payer_name = 'Ada Guardian'
   from public.receipts
   where payment_id = (
     select id from public.payments
     where external_reference = 'MM-REF-001'
   )),
  'receipt reference and payer details are snapshotted'
);
select is(
  (select balance from public.finance_invoice_balances
   where student_id = '13131313-1313-4313-8313-131313131313'),
  60::numeric,
  'partial payment leaves the correct outstanding balance'
);
select is(
  public.allocate_fee_payment(
    (select id from public.payments where external_reference = 'MM-REF-001'),
    jsonb_build_array(jsonb_build_object(
      'invoice_id', (select id from public.invoices where student_id = '13131313-1313-4313-8313-131313131313'),
      'amount', 10
    ))
  ),
  10::numeric,
  'a posted payment can be allocated transactionally more than once'
);
select is(
  (select balance from public.finance_invoice_balances
   where student_id = '13131313-1313-4313-8313-131313131313'),
  50::numeric,
  'additional allocation updates the learner balance'
);
select throws_ok(
  $$select public.allocate_fee_payment(
    (select id from public.payments where external_reference = 'MM-REF-001'),
    jsonb_build_array(jsonb_build_object(
      'invoice_id', (select id from public.invoices where student_id = '13131313-1313-4313-8313-131313131313'),
      'amount', 1
    ))
  )$$,
  '23514',
  'Payment allocation exceeds the unallocated payment amount.',
  'allocation cannot exceed the remaining payment'
);
select throws_ok(
  $$select public.post_fee_adjustment(
    'e3030303-0303-4303-8303-030303030303',
    (select id from public.invoices where student_id = '13131313-1313-4313-8313-131313131313'),
    'discount', 51, 'Over-discount'
  )$$,
  '23514',
  'Discount or credit cannot exceed the outstanding invoice balance.',
  'discount cannot make an invoice balance negative'
);
select ok(
  (select count(*) = 2 from public.finance_audit_history
   where school_id = 'e3030303-0303-4303-8303-030303030303'
     and action = 'invoice.issued'),
  'each generated invoice has an audit history entry'
);
select ok(
  not has_table_privilege('authenticated', 'public.finance_audit_history', 'update')
  and not has_table_privilege('authenticated', 'public.payment_allocations', 'delete'),
  'audit and allocation histories cannot be changed directly'
);

set local "request.jwt.claim.sub" = 'c1010101-0101-4101-8101-010101010101';
select ok(
  public.has_school_permission('e3030303-0303-4303-8303-030303030303', 'finance.read')
  and not public.has_school_permission('e3030303-0303-4303-8303-030303030303', 'finance.manage'),
  'finance reader has read-only access'
);
select is(
  (select count(*) from public.invoices
   where school_id = 'e3030303-0303-4303-8303-030303030303'),
  2::bigint,
  'finance reader can see school invoices'
);
select throws_ok(
  $$select public.issue_fee_invoices(
    'e3030303-0303-4303-8303-030303030303',
    '07070707-0707-4707-8707-070707070707',
    '08080808-0808-4808-8808-080808080808',
    null, null, array['16161616-1616-4616-8616-161616161616']::uuid[], null
  )$$,
  '42501',
  'Finance management permission is required.',
  'finance reader cannot issue invoices'
);
select throws_ok(
  $$select public.reverse_fee_payment(
    (select id from public.payments where external_reference = 'MM-REF-001'),
    'Unauthorized reversal'
  )$$,
  '42501',
  'Finance reversal permission is required.',
  'finance reader cannot reverse a payment'
);

set local "request.jwt.claim.sub" = 'd2020202-0202-4202-8202-020202020202';
select is(
  (select count(*) from public.invoices
   where school_id = 'e3030303-0303-4303-8303-030303030303'),
  0::bigint,
  'school members without finance permissions cannot read financial records'
);

set local "request.jwt.claim.sub" = 'b9090909-0909-4909-8909-090909090909';
select ok(
  public.reverse_fee_payment(
    (select id from public.payments where external_reference = 'MM-REF-001'),
    'Duplicate bank reconciliation'
  ) is not null,
  'authorized reversal records a reason and preserves the payment reference'
);
select is(
  (select balance from public.finance_invoice_balances
   where student_id = '13131313-1313-4313-8313-131313131313'),
  90::numeric,
  'reversal restores the balance without deleting allocations'
);
select is(
  (select count(*) from public.payment_allocations
   where payment_id = (select id from public.payments where external_reference = 'MM-REF-001')),
  2::bigint,
  'original allocations remain in immutable history after reversal'
);
select is(
  (select count(*) from public.receipts
   where payment_id = (select id from public.payments where external_reference = 'MM-REF-001')),
  1::bigint,
  'original receipt remains available after reversal'
);
select throws_ok(
  $$select public.reverse_fee_payment(
    (select id from public.payments where external_reference = 'MM-REF-001'),
    'Second reversal'
  )$$,
  '23514',
  'Only posted payments can be reversed.',
  'a payment cannot be reversed twice'
);
select ok(
  (select status = 'reversed' and reversal_reason = 'Duplicate bank reconciliation'
   from public.payments where external_reference = 'MM-REF-001')
  and exists (
    select 1 from public.payment_reversals
    where payment_id = (select id from public.payments where external_reference = 'MM-REF-001')
  ),
  'reversal status and immutable reversal history are linked'
);

select * from finish();
rollback;
