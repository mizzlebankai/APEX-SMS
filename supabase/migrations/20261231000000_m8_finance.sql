insert into public.permissions (key, description) values
  ('finance.read', 'Read fee schedules, invoices, payments, receipts and balances.'),
  ('finance.manage', 'Manage fees, issue invoices, record payments and allocate receipts.'),
  ('finance.adjust', 'Post discounts and other invoice adjustments with a reason.'),
  ('finance.reverse', 'Reverse posted payments with a reason.')
on conflict (key) do nothing;

create or replace function private.provision_school_admin_finance_permissions()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.is_system and new.key = 'school_admin' then
    insert into public.role_permissions (school_id, role_id, permission_key)
    values
      (new.school_id, new.id, 'finance.read'),
      (new.school_id, new.id, 'finance.manage'),
      (new.school_id, new.id, 'finance.adjust'),
      (new.school_id, new.id, 'finance.reverse')
    on conflict do nothing;
  elsif new.is_system and new.key = 'bursar' then
    insert into public.role_permissions (school_id, role_id, permission_key)
    values
      (new.school_id, new.id, 'finance.read'),
      (new.school_id, new.id, 'finance.manage'),
      (new.school_id, new.id, 'finance.adjust'),
      (new.school_id, new.id, 'finance.reverse')
    on conflict do nothing;
  end if;
  return new;
end;
$$;

revoke all on function private.provision_school_admin_finance_permissions()
  from public, anon, authenticated;

create trigger school_admin_finance_permissions
  after insert on public.roles
  for each row execute function private.provision_school_admin_finance_permissions();

insert into public.role_permissions (school_id, role_id, permission_key)
select role.school_id, role.id, permission.key
from public.roles as role
cross join public.permissions as permission
where role.is_system
  and role.key in ('school_admin', 'bursar')
  and permission.key like 'finance.%'
on conflict do nothing;

create table public.fee_items (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  code text not null check (length(btrim(code)) between 1 and 40),
  name text not null check (length(btrim(name)) between 1 and 120),
  description text check (description is null or length(description) <= 2000),
  currency_code text not null check (currency_code ~ '^[A-Z]{3}$'),
  is_active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id)
);

create unique index fee_items_school_code_idx
  on public.fee_items(school_id, lower(code));
create index fee_items_school_active_name_idx
  on public.fee_items(school_id, is_active, lower(name));

create table public.fee_structures (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  academic_year_id uuid not null,
  class_level_id uuid not null,
  class_stream_id uuid,
  fee_item_id uuid not null,
  amount numeric(12, 2) not null check (amount > 0),
  due_date date,
  is_active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (school_id, academic_year_id)
    references public.academic_years(school_id, id) on delete restrict,
  foreign key (school_id, class_level_id)
    references public.class_levels(school_id, id) on delete restrict,
  foreign key (school_id, class_stream_id, class_level_id)
    references public.class_streams(school_id, id, class_level_id) on delete restrict,
  foreign key (school_id, fee_item_id)
    references public.fee_items(school_id, id) on delete restrict,
  unique (school_id, id)
);

create unique index fee_structures_level_item_idx
  on public.fee_structures(school_id, academic_year_id, class_level_id, fee_item_id)
  where class_stream_id is null;
create unique index fee_structures_stream_item_idx
  on public.fee_structures(
    school_id, academic_year_id, class_level_id, class_stream_id, fee_item_id
  )
  where class_stream_id is not null;
create index fee_structures_school_year_class_idx
  on public.fee_structures(school_id, academic_year_id, class_level_id, is_active);

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  invoice_number text not null check (length(btrim(invoice_number)) between 1 and 40),
  student_id uuid not null,
  academic_year_id uuid not null,
  class_level_id uuid not null,
  class_stream_id uuid,
  currency_code text not null check (currency_code ~ '^[A-Z]{3}$'),
  due_date date,
  status text not null default 'issued' check (status in ('issued')),
  issued_by uuid references auth.users(id) on delete set null,
  issued_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  foreign key (school_id, student_id)
    references public.students(school_id, id) on delete restrict,
  foreign key (school_id, academic_year_id)
    references public.academic_years(school_id, id) on delete restrict,
  foreign key (school_id, class_level_id)
    references public.class_levels(school_id, id) on delete restrict,
  foreign key (school_id, class_stream_id, class_level_id)
    references public.class_streams(school_id, id, class_level_id) on delete restrict,
  unique (school_id, id),
  unique (school_id, invoice_number)
);

create index invoices_school_student_year_idx
  on public.invoices(school_id, student_id, academic_year_id, issued_at desc);
create index invoices_school_due_idx
  on public.invoices(school_id, due_date, issued_at desc);

create table public.invoice_items (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  invoice_id uuid not null,
  academic_year_id uuid not null,
  student_id uuid not null,
  fee_structure_id uuid not null,
  description text not null check (length(btrim(description)) between 1 and 200),
  amount numeric(12, 2) not null check (amount > 0),
  created_at timestamptz not null default now(),
  foreign key (school_id, invoice_id)
    references public.invoices(school_id, id) on delete restrict,
  foreign key (school_id, academic_year_id)
    references public.academic_years(school_id, id) on delete restrict,
  foreign key (school_id, student_id)
    references public.students(school_id, id) on delete restrict,
  foreign key (school_id, fee_structure_id)
    references public.fee_structures(school_id, id) on delete restrict,
  unique (school_id, academic_year_id, student_id, fee_structure_id)
);

create index invoice_items_invoice_idx
  on public.invoice_items(school_id, invoice_id);

create table private.finance_reference_counters (
  school_id uuid primary key references public.schools(id) on delete cascade,
  invoice_last_issued bigint not null default 0 check (invoice_last_issued >= 0),
  payment_last_issued bigint not null default 0 check (payment_last_issued >= 0),
  receipt_last_issued bigint not null default 0 check (receipt_last_issued >= 0)
);

revoke all on private.finance_reference_counters from public, anon, authenticated;

create or replace function private.next_finance_reference(
  p_school_id uuid,
  p_reference_type text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_number bigint;
  v_prefix text;
begin
  if p_reference_type = 'invoice' then
    insert into private.finance_reference_counters (school_id, invoice_last_issued)
    values (p_school_id, 1)
    on conflict (school_id) do update
      set invoice_last_issued = private.finance_reference_counters.invoice_last_issued + 1
    returning invoice_last_issued into v_number;
    v_prefix := 'INV-';
  elsif p_reference_type = 'payment' then
    insert into private.finance_reference_counters (school_id, payment_last_issued)
    values (p_school_id, 1)
    on conflict (school_id) do update
      set payment_last_issued = private.finance_reference_counters.payment_last_issued + 1
    returning payment_last_issued into v_number;
    v_prefix := 'PAY-';
  elsif p_reference_type = 'receipt' then
    insert into private.finance_reference_counters (school_id, receipt_last_issued)
    values (p_school_id, 1)
    on conflict (school_id) do update
      set receipt_last_issued = private.finance_reference_counters.receipt_last_issued + 1
    returning receipt_last_issued into v_number;
    v_prefix := 'RCT-';
  else
    raise exception using errcode = '22023', message = 'Unsupported finance reference type.';
  end if;

  return v_prefix || lpad(v_number::text, greatest(8, length(v_number::text)), '0');
end;
$$;

revoke all on function private.next_finance_reference(uuid, text)
  from public, anon, authenticated;

create or replace function public.list_finance_learners(p_school_id uuid)
returns table (
  student_id uuid,
  student_number text,
  student_name text,
  student_status text,
  academic_year_id uuid,
  class_level_id uuid,
  class_stream_id uuid,
  enrollment_status text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (
    private.has_school_permission(p_school_id, 'school.manage')
    or private.has_school_permission(p_school_id, 'finance.read')
    or private.has_school_permission(p_school_id, 'finance.manage')
    or private.has_school_permission(p_school_id, 'finance.adjust')
    or private.has_school_permission(p_school_id, 'finance.reverse')
  ) then
    raise exception using errcode = '42501', message = 'Finance read permission is required.';
  end if;

  return query
  select
    student.id,
    student.student_number,
    trim(concat_ws(' ', student.first_name, student.middle_name, student.last_name)),
    student.status,
    enrollment.academic_year_id,
    enrollment.class_level_id,
    enrollment.class_stream_id,
    enrollment.status
  from public.students as student
  left join public.enrollments as enrollment
    on enrollment.school_id = student.school_id and enrollment.student_id = student.id
  where student.school_id = p_school_id
  order by lower(student.last_name), lower(student.first_name), student.student_number;
end;
$$;

revoke all on function public.list_finance_learners(uuid)
  from public, anon, authenticated;
grant execute on function public.list_finance_learners(uuid) to authenticated;

create table public.finance_audit_history (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  actor_user_id uuid references auth.users(id) on delete set null,
  action text not null check (length(btrim(action)) between 1 and 100),
  entity_type text not null check (length(btrim(entity_type)) between 1 and 80),
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index finance_audit_history_school_created_idx
  on public.finance_audit_history(school_id, created_at desc);
create index finance_audit_history_entity_idx
  on public.finance_audit_history(school_id, entity_type, entity_id, created_at desc);

create or replace function private.write_finance_audit(
  p_school_id uuid,
  p_action text,
  p_entity_type text,
  p_entity_id uuid,
  p_metadata jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.finance_audit_history (
    school_id, actor_user_id, action, entity_type, entity_id, metadata
  ) values (
    p_school_id, (select auth.uid()), p_action, p_entity_type, p_entity_id,
    coalesce(p_metadata, '{}'::jsonb)
  );
end;
$$;

revoke all on function private.write_finance_audit(uuid, text, text, uuid, jsonb)
  from public, anon, authenticated;

create or replace function private.audit_fee_catalog_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.write_finance_audit(
      new.school_id, tg_table_name || '.created', tg_table_name,
      new.id, to_jsonb(new) - 'created_by'
    );
    return new;
  end if;

  perform private.write_finance_audit(
    new.school_id, tg_table_name || '.updated', tg_table_name,
    new.id, jsonb_build_object('before', to_jsonb(old), 'after', to_jsonb(new))
  );
  return new;
end;
$$;

revoke all on function private.audit_fee_catalog_change()
  from public, anon, authenticated;

create trigger fee_items_audit
  after insert or update on public.fee_items
  for each row execute function private.audit_fee_catalog_change();
create trigger fee_structures_audit
  after insert or update on public.fee_structures
  for each row execute function private.audit_fee_catalog_change();

create table public.adjustments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  invoice_id uuid not null,
  adjustment_type text not null check (adjustment_type in ('discount', 'credit', 'debit')),
  amount numeric(12, 2) not null check (amount > 0),
  reason text not null check (length(btrim(reason)) between 1 and 2000),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (school_id, invoice_id)
    references public.invoices(school_id, id) on delete restrict,
  unique (school_id, id)
);

create index adjustments_invoice_idx
  on public.adjustments(school_id, invoice_id, created_at desc);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  payment_number text not null check (length(btrim(payment_number)) between 1 and 40),
  student_id uuid not null,
  amount numeric(12, 2) not null check (amount > 0),
  currency_code text not null check (currency_code ~ '^[A-Z]{3}$'),
  method text not null check (method in ('cash', 'bank', 'cheque', 'mobile_money')),
  external_reference text check (
    external_reference is null or length(btrim(external_reference)) between 1 and 200
  ),
  payer_name text check (payer_name is null or length(btrim(payer_name)) <= 160),
  status text not null default 'posted' check (status in ('posted', 'reversed')),
  received_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null,
  reversed_by uuid references auth.users(id) on delete set null,
  reversed_at timestamptz,
  reversal_reason text,
  created_at timestamptz not null default now(),
  foreign key (school_id, student_id)
    references public.students(school_id, id) on delete restrict,
  unique (school_id, id),
  unique (school_id, payment_number),
  check (
    (status = 'posted' and reversed_by is null and reversed_at is null and reversal_reason is null)
    or (
      status = 'reversed' and reversed_by is not null and reversed_at is not null
      and length(btrim(coalesce(reversal_reason, ''))) between 1 and 2000
    )
  )
);

create unique index payments_external_reference_idx
  on public.payments(school_id, lower(external_reference))
  where external_reference is not null;
create index payments_school_student_received_idx
  on public.payments(school_id, student_id, received_at desc);

create table public.payment_allocations (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  payment_id uuid not null,
  invoice_id uuid not null,
  amount numeric(12, 2) not null check (amount > 0),
  allocated_by uuid references auth.users(id) on delete set null,
  allocated_at timestamptz not null default now(),
  foreign key (school_id, payment_id)
    references public.payments(school_id, id) on delete restrict,
  foreign key (school_id, invoice_id)
    references public.invoices(school_id, id) on delete restrict,
  unique (school_id, id)
);

create index payment_allocations_payment_idx
  on public.payment_allocations(school_id, payment_id, allocated_at);
create index payment_allocations_invoice_idx
  on public.payment_allocations(school_id, invoice_id, allocated_at);

create table public.receipts (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  payment_id uuid not null,
  receipt_number text not null check (length(btrim(receipt_number)) between 1 and 40),
  payer_name text,
  amount numeric(12, 2) not null check (amount > 0),
  currency_code text not null check (currency_code ~ '^[A-Z]{3}$'),
  issued_by uuid references auth.users(id) on delete set null,
  issued_at timestamptz not null default now(),
  foreign key (school_id, payment_id)
    references public.payments(school_id, id) on delete restrict,
  unique (school_id, id),
  unique (school_id, payment_id),
  unique (school_id, receipt_number)
);

create index receipts_school_issued_idx
  on public.receipts(school_id, issued_at desc);

create table public.payment_reversals (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  payment_id uuid not null,
  reason text not null check (length(btrim(reason)) between 1 and 2000),
  reversed_by uuid references auth.users(id) on delete set null,
  reversed_at timestamptz not null default now(),
  foreign key (school_id, payment_id)
    references public.payments(school_id, id) on delete restrict,
  unique (school_id, id),
  unique (school_id, payment_id)
);

create or replace function private.prevent_finance_record_mutation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  raise exception using errcode = '23514', message = 'Financial history records are immutable.';
end;
$$;

revoke all on function private.prevent_finance_record_mutation()
  from public, anon, authenticated;

create trigger invoice_items_immutable
  before update or delete on public.invoice_items
  for each row execute function private.prevent_finance_record_mutation();
create trigger adjustments_immutable
  before update or delete on public.adjustments
  for each row execute function private.prevent_finance_record_mutation();
create trigger payment_allocations_immutable
  before update or delete on public.payment_allocations
  for each row execute function private.prevent_finance_record_mutation();
create trigger receipts_immutable
  before update or delete on public.receipts
  for each row execute function private.prevent_finance_record_mutation();
create trigger payment_reversals_immutable
  before update or delete on public.payment_reversals
  for each row execute function private.prevent_finance_record_mutation();
create trigger finance_audit_history_immutable
  before update or delete on public.finance_audit_history
  for each row execute function private.prevent_finance_record_mutation();

create or replace function private.protect_invoice_reference()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    raise exception using errcode = '23514', message = 'Issued invoices cannot be deleted.';
  end if;
  if row(
    new.school_id, new.invoice_number, new.student_id, new.academic_year_id,
    new.class_level_id, new.class_stream_id, new.currency_code, new.issued_at
  ) is distinct from row(
    old.school_id, old.invoice_number, old.student_id, old.academic_year_id,
    old.class_level_id, old.class_stream_id, old.currency_code, old.issued_at
  ) then
    raise exception using errcode = '23514', message = 'Issued invoice references are immutable.';
  end if;
  raise exception using errcode = '23514', message = 'Issued invoices are immutable.';
end;
$$;

revoke all on function private.protect_invoice_reference()
  from public, anon, authenticated;

create trigger invoices_immutable
  before update or delete on public.invoices
  for each row execute function private.protect_invoice_reference();

create or replace function private.protect_payment_reference()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    raise exception using errcode = '23514', message = 'Posted payments cannot be deleted.';
  end if;
  if row(
    new.school_id, new.payment_number, new.student_id, new.amount,
    new.currency_code, new.method, new.external_reference, new.payer_name,
    new.received_at, new.created_by
  ) is distinct from row(
    old.school_id, old.payment_number, old.student_id, old.amount,
    old.currency_code, old.method, old.external_reference, old.payer_name,
    old.received_at, old.created_by
  ) then
    raise exception using errcode = '23514', message = 'Posted payment references are immutable.';
  end if;
  if old.status <> 'posted' or new.status <> 'reversed'
    or new.reversed_by is null or new.reversed_at is null
    or length(btrim(coalesce(new.reversal_reason, ''))) < 1 then
    raise exception using errcode = '23514', message = 'Payments can only be changed by the controlled reversal workflow.';
  end if;
  return new;
end;
$$;

revoke all on function private.protect_payment_reference()
  from public, anon, authenticated;

create trigger payments_protect_reference
  before update or delete on public.payments
  for each row execute function private.protect_payment_reference();

create trigger fee_items_touch_updated_at
  before update on public.fee_items
  for each row execute function private.touch_updated_at();
create trigger fee_structures_touch_updated_at
  before update on public.fee_structures
  for each row execute function private.touch_updated_at();

create or replace view public.finance_invoice_balances
with (security_invoker = true)
as
select
  invoice.school_id,
  invoice.id as invoice_id,
  invoice.invoice_number,
  invoice.student_id,
  invoice.academic_year_id,
  invoice.class_level_id,
  invoice.class_stream_id,
  invoice.currency_code,
  invoice.due_date,
  invoice.status,
  invoice.issued_at,
  coalesce(items.amount, 0) + coalesce(adjustments.amount, 0) as amount_due,
  coalesce(allocations.amount, 0) as amount_paid,
  coalesce(items.amount, 0) + coalesce(adjustments.amount, 0)
    - coalesce(allocations.amount, 0) as balance
from public.invoices as invoice
left join lateral (
  select sum(item.amount) as amount
  from public.invoice_items as item
  where item.school_id = invoice.school_id and item.invoice_id = invoice.id
) as items on true
left join lateral (
  select sum(
    case when adjustment.adjustment_type = 'debit'
      then adjustment.amount else -adjustment.amount end
  ) as amount
  from public.adjustments as adjustment
  where adjustment.school_id = invoice.school_id and adjustment.invoice_id = invoice.id
) as adjustments on true
left join lateral (
  select sum(allocation.amount) as amount
  from public.payment_allocations as allocation
  join public.payments as payment
    on payment.school_id = allocation.school_id and payment.id = allocation.payment_id
  where allocation.school_id = invoice.school_id
    and allocation.invoice_id = invoice.id
    and payment.status = 'posted'
) as allocations on true;

create or replace function private.apply_fee_payment_allocations(
  p_school_id uuid,
  p_payment_id uuid,
  p_allocations jsonb
)
returns numeric
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.payments%rowtype;
  v_invoice public.invoices%rowtype;
  v_entry jsonb;
  v_invoice_id uuid;
  v_amount numeric(12, 2);
  v_unallocated numeric(12, 2);
  v_balance numeric(12, 2);
  v_total_allocated numeric(12, 2) := 0;
  v_invoice_ids uuid[] := '{}'::uuid[];
begin
  if p_allocations is null or jsonb_typeof(p_allocations) <> 'array' then
    raise exception using errcode = '22023', message = 'Payment allocations must be a JSON array.';
  end if;

  select * into v_payment
  from public.payments as payment
  where payment.school_id = p_school_id and payment.id = p_payment_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Payment not found.';
  end if;
  if v_payment.status <> 'posted' then
    raise exception using errcode = '23514', message = 'Reversed payments cannot be allocated.';
  end if;

  for v_entry in select value from jsonb_array_elements(p_allocations)
  loop
    begin
      v_invoice_id := nullif(v_entry ->> 'invoice_id', '')::uuid;
      v_amount := nullif(v_entry ->> 'amount', '')::numeric;
    exception when invalid_text_representation or numeric_value_out_of_range then
      raise exception using errcode = '22023', message = 'Invalid payment allocation.';
    end;
    if v_invoice_id is null or v_amount is null or v_amount <= 0 then
      raise exception using errcode = '22023', message = 'Each allocation requires an invoice and a positive amount.';
    end if;
    if v_invoice_id = any(v_invoice_ids) then
      raise exception using errcode = '23505', message = 'Duplicate invoice in payment allocations.';
    end if;
    v_invoice_ids := array_append(v_invoice_ids, v_invoice_id);
  end loop;

  perform invoice.id
  from public.invoices as invoice
  where invoice.school_id = p_school_id and invoice.id = any(v_invoice_ids)
  order by invoice.id
  for update;
  if cardinality(v_invoice_ids) <> (
    select count(*) from public.invoices as invoice
    where invoice.school_id = p_school_id and invoice.id = any(v_invoice_ids)
  ) then
    raise exception using errcode = 'P0002', message = 'Invoice not found for this school.';
  end if;

  select v_payment.amount - coalesce(sum(allocation.amount), 0)
  into v_unallocated
  from public.payment_allocations as allocation
  where allocation.school_id = p_school_id and allocation.payment_id = p_payment_id;
  v_unallocated := coalesce(v_unallocated, v_payment.amount);

  for v_entry in select value from jsonb_array_elements(p_allocations)
  loop
    v_invoice_id := (v_entry ->> 'invoice_id')::uuid;
    v_amount := (v_entry ->> 'amount')::numeric(12, 2);

    select * into v_invoice
    from public.invoices as invoice
    where invoice.school_id = p_school_id and invoice.id = v_invoice_id;
    if v_invoice.student_id <> v_payment.student_id then
      raise exception using errcode = '23514', message = 'Payment and invoice must belong to the same learner.';
    end if;
    if v_invoice.currency_code <> v_payment.currency_code then
      raise exception using errcode = '23514', message = 'Payment and invoice currencies must match.';
    end if;
    if v_amount > v_unallocated then
      raise exception using errcode = '23514', message = 'Payment allocation exceeds the unallocated payment amount.';
    end if;

    select balance into v_balance
    from public.finance_invoice_balances
    where school_id = p_school_id and invoice_id = v_invoice_id;
    if v_balance is null or v_balance <= 0 then
      raise exception using errcode = '23514', message = 'Invoice has no outstanding balance.';
    end if;
    if v_amount > v_balance then
      raise exception using errcode = '23514', message = 'Payment allocation exceeds invoice balance.';
    end if;

    insert into public.payment_allocations (
      school_id, payment_id, invoice_id, amount, allocated_by
    ) values (
      p_school_id, p_payment_id, v_invoice_id, v_amount, (select auth.uid())
    );
    v_unallocated := v_unallocated - v_amount;
    v_total_allocated := v_total_allocated + v_amount;
  end loop;

  return v_total_allocated;
end;
$$;

revoke all on function private.apply_fee_payment_allocations(uuid, uuid, jsonb)
  from public, anon, authenticated;

create or replace function public.issue_fee_invoices(
  p_school_id uuid,
  p_academic_year_id uuid,
  p_class_level_id uuid,
  p_class_stream_id uuid,
  p_due_date date,
  p_fee_structure_ids uuid[],
  p_student_ids uuid[] default null
)
returns table (
  invoice_id uuid,
  invoice_number text,
  student_id uuid,
  total_amount numeric
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_student record;
  v_invoice_id uuid;
  v_invoice_number text;
  v_total_amount numeric(12, 2);
  v_currency_code text;
  v_default_due_date date;
  v_structure_count integer;
  v_currency_count integer;
begin
  if not (
    private.has_school_permission(p_school_id, 'school.manage')
    or private.has_school_permission(p_school_id, 'finance.manage')
  ) then
    raise exception using errcode = '42501', message = 'Finance management permission is required.';
  end if;
  if p_fee_structure_ids is null or cardinality(p_fee_structure_ids) = 0
    or cardinality(p_fee_structure_ids) <> (
      select count(distinct selected.id) from unnest(p_fee_structure_ids) as selected(id)
    ) then
    raise exception using errcode = '22023', message = 'Select one or more distinct fee structures.';
  end if;
  if p_student_ids is not null and (
    cardinality(p_student_ids) = 0
    or cardinality(p_student_ids) <> (
      select count(distinct selected.id) from unnest(p_student_ids) as selected(id)
    )
  ) then
    raise exception using errcode = '22023', message = 'Selected learners must be distinct.';
  end if;
  if not exists (
    select 1 from public.class_levels as level
    where level.school_id = p_school_id and level.id = p_class_level_id
  ) or not exists (
    select 1 from public.academic_years as year
    where year.school_id = p_school_id and year.id = p_academic_year_id
  ) then
    raise exception using errcode = '23503', message = 'Class and academic year must belong to this school.';
  end if;
  if p_class_stream_id is not null and not exists (
    select 1 from public.class_streams as stream
    where stream.school_id = p_school_id
      and stream.id = p_class_stream_id
      and stream.class_level_id = p_class_level_id
  ) then
    raise exception using errcode = '23503', message = 'Class stream must belong to the selected class.';
  end if;

  select count(*), count(distinct item.currency_code), min(item.currency_code),
    sum(structure.amount), min(structure.due_date)
  into v_structure_count, v_currency_count, v_currency_code, v_total_amount,
    v_default_due_date
  from public.fee_structures as structure
  join public.fee_items as item
    on item.school_id = structure.school_id and item.id = structure.fee_item_id
  where structure.school_id = p_school_id
    and structure.id = any(p_fee_structure_ids)
    and structure.academic_year_id = p_academic_year_id
    and structure.class_level_id = p_class_level_id
    and (
      structure.class_stream_id is null
      or structure.class_stream_id = p_class_stream_id
    )
    and structure.is_active and item.is_active;
  if v_structure_count <> cardinality(p_fee_structure_ids) then
    raise exception using errcode = '23514', message = 'Selected fee structures must be active and match the class, stream and year.';
  end if;
  if v_currency_count <> 1 then
    raise exception using errcode = '23514', message = 'All fee structures on an invoice must use the same currency.';
  end if;

  if p_student_ids is not null and exists (
    select 1
    from unnest(p_student_ids) as selected(student_id)
    where not exists (
      select 1
      from public.enrollments as enrollment
      join public.students as student
        on student.school_id = enrollment.school_id and student.id = enrollment.student_id
      where enrollment.school_id = p_school_id
        and enrollment.student_id = selected.student_id
        and enrollment.academic_year_id = p_academic_year_id
        and enrollment.class_level_id = p_class_level_id
        and (
          p_class_stream_id is null
          or enrollment.class_stream_id = p_class_stream_id
        )
        and enrollment.status = 'enrolled'
        and student.status = 'active'
    )
  ) then
    raise exception using errcode = '23514', message = 'Every selected learner must be actively enrolled in the selected class.';
  end if;

  for v_student in
    select student.id as student_id, enrollment.class_stream_id
    from public.students as student
    join public.enrollments as enrollment
      on enrollment.school_id = student.school_id
      and enrollment.student_id = student.id
    where student.school_id = p_school_id
      and student.status = 'active'
      and enrollment.academic_year_id = p_academic_year_id
      and enrollment.class_level_id = p_class_level_id
      and (
        p_class_stream_id is null
        or enrollment.class_stream_id = p_class_stream_id
      )
      and enrollment.status = 'enrolled'
      and (p_student_ids is null or student.id = any(p_student_ids))
    order by student.id
  loop
    v_invoice_number := private.next_finance_reference(p_school_id, 'invoice');
    insert into public.invoices (
      school_id, invoice_number, student_id, academic_year_id,
      class_level_id, class_stream_id, currency_code, due_date, issued_by
    ) values (
      p_school_id, v_invoice_number, v_student.student_id, p_academic_year_id,
      p_class_level_id, v_student.class_stream_id, v_currency_code,
      coalesce(p_due_date, v_default_due_date), (select auth.uid())
    )
    returning id into v_invoice_id;

    insert into public.invoice_items (
      school_id, invoice_id, academic_year_id, student_id, fee_structure_id,
      description, amount
    )
    select
      p_school_id, v_invoice_id, p_academic_year_id, v_student.student_id,
      structure.id, item.name, structure.amount
    from public.fee_structures as structure
    join public.fee_items as item
      on item.school_id = structure.school_id and item.id = structure.fee_item_id
    where structure.school_id = p_school_id
      and structure.id = any(p_fee_structure_ids)
      and structure.academic_year_id = p_academic_year_id
      and structure.class_level_id = p_class_level_id
      and (
        structure.class_stream_id is null
        or structure.class_stream_id = p_class_stream_id
      )
      and structure.is_active and item.is_active
    order by structure.id;

    perform private.write_finance_audit(
      p_school_id, 'invoice.issued', 'invoice', v_invoice_id,
      jsonb_build_object(
        'invoice_number', v_invoice_number,
        'student_id', v_student.student_id,
        'academic_year_id', p_academic_year_id,
        'amount', v_total_amount,
        'currency_code', v_currency_code
      )
    );

    invoice_id := v_invoice_id;
    invoice_number := v_invoice_number;
    student_id := v_student.student_id;
    total_amount := v_total_amount;
    return next;
  end loop;

  if not found then
    raise exception using errcode = 'P0002', message = 'No active learners are enrolled in the selected class.';
  end if;
end;
$$;

create or replace function public.post_fee_adjustment(
  p_school_id uuid,
  p_invoice_id uuid,
  p_adjustment_type text,
  p_amount numeric,
  p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invoice public.invoices%rowtype;
  v_balance numeric(12, 2);
  v_adjustment_id uuid;
begin
  if not (
    private.has_school_permission(p_school_id, 'school.manage')
    or private.has_school_permission(p_school_id, 'finance.adjust')
    or private.has_school_permission(p_school_id, 'finance.manage')
  ) then
    raise exception using errcode = '42501', message = 'Finance adjustment permission is required.';
  end if;
  if p_adjustment_type is null
    or p_adjustment_type not in ('discount', 'credit', 'debit')
    or p_amount is null or p_amount <= 0
    or length(btrim(coalesce(p_reason, ''))) < 1 then
    raise exception using errcode = '22023', message = 'A valid adjustment type, positive amount and reason are required.';
  end if;

  select * into v_invoice
  from public.invoices as invoice
  where invoice.school_id = p_school_id and invoice.id = p_invoice_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Invoice not found.';
  end if;

  select balance into v_balance
  from public.finance_invoice_balances
  where school_id = p_school_id and invoice_id = p_invoice_id;
  if p_adjustment_type in ('discount', 'credit') and p_amount > v_balance then
    raise exception using errcode = '23514', message = 'Discount or credit cannot exceed the outstanding invoice balance.';
  end if;

  insert into public.adjustments (
    school_id, invoice_id, adjustment_type, amount, reason, created_by
  ) values (
    p_school_id, p_invoice_id, p_adjustment_type, p_amount,
    btrim(p_reason), (select auth.uid())
  )
  returning id into v_adjustment_id;

  perform private.write_finance_audit(
    p_school_id, 'invoice.adjusted', 'invoice', p_invoice_id,
    jsonb_build_object(
      'adjustment_id', v_adjustment_id,
      'adjustment_type', p_adjustment_type,
      'amount', p_amount,
      'reason', btrim(p_reason)
    )
  );
  return v_adjustment_id;
end;
$$;

create or replace function public.record_fee_payment(
  p_school_id uuid,
  p_student_id uuid,
  p_amount numeric,
  p_currency_code text,
  p_method text,
  p_external_reference text default null,
  p_received_at timestamptz default now(),
  p_payer_name text default null,
  p_allocations jsonb default '[]'::jsonb
)
returns table (payment_id uuid, payment_number text, receipt_number text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment_id uuid;
  v_payment_number text;
  v_receipt_number text;
  v_payer_name text;
  v_currency_code text;
begin
  if not (
    private.has_school_permission(p_school_id, 'school.manage')
    or private.has_school_permission(p_school_id, 'finance.manage')
  ) then
    raise exception using errcode = '42501', message = 'Finance management permission is required.';
  end if;
  if p_amount is null or p_amount <= 0
    or p_currency_code is null or p_currency_code !~ '^[A-Z]{3}$'
    or p_method is null or p_method not in ('cash', 'bank', 'cheque', 'mobile_money') then
    raise exception using errcode = '22023', message = 'Payment amount, currency or method is invalid.';
  end if;
  if p_method <> 'cash' and length(btrim(coalesce(p_external_reference, ''))) = 0 then
    raise exception using errcode = '22023', message = 'A transaction reference is required for non-cash payments.';
  end if;
  if not exists (
    select 1 from public.students as student
    where student.school_id = p_school_id and student.id = p_student_id
  ) then
    raise exception using errcode = 'P0002', message = 'Learner not found for this school.';
  end if;

  v_currency_code := p_currency_code;
  v_payer_name := nullif(btrim(p_payer_name), '');
  v_payment_number := private.next_finance_reference(p_school_id, 'payment');
  v_receipt_number := private.next_finance_reference(p_school_id, 'receipt');
  insert into public.payments (
    school_id, payment_number, student_id, amount, currency_code, method,
    external_reference, payer_name, received_at, created_by
  ) values (
    p_school_id, v_payment_number, p_student_id, p_amount,
    v_currency_code, p_method, nullif(btrim(p_external_reference), ''),
    v_payer_name, coalesce(p_received_at, now()), (select auth.uid())
  )
  returning id into v_payment_id;

  insert into public.receipts (
    school_id, payment_id, receipt_number, payer_name, amount,
    currency_code, issued_by
  ) values (
    p_school_id, v_payment_id, v_receipt_number, v_payer_name,
    p_amount, v_currency_code, (select auth.uid())
  );

  perform private.apply_fee_payment_allocations(
    p_school_id, v_payment_id, coalesce(p_allocations, '[]'::jsonb)
  );

  perform private.write_finance_audit(
    p_school_id, 'payment.recorded', 'payment', v_payment_id,
    jsonb_build_object(
      'payment_number', v_payment_number,
      'receipt_number', v_receipt_number,
      'student_id', p_student_id,
      'amount', p_amount,
      'currency_code', v_currency_code,
      'method', p_method,
      'external_reference', nullif(btrim(p_external_reference), '')
    )
  );

  payment_id := v_payment_id;
  payment_number := v_payment_number;
  receipt_number := v_receipt_number;
  return next;
end;
$$;

create or replace function public.allocate_fee_payment(
  p_payment_id uuid,
  p_allocations jsonb
)
returns numeric
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school_id uuid;
  v_total_allocated numeric(12, 2);
begin
  select payment.school_id into v_school_id
  from public.payments as payment
  where payment.id = p_payment_id;
  if not found then
    raise exception using errcode = 'P0002', message = 'Payment not found.';
  end if;
  if not (
    private.has_school_permission(v_school_id, 'school.manage')
    or private.has_school_permission(v_school_id, 'finance.manage')
  ) then
    raise exception using errcode = '42501', message = 'Finance management permission is required.';
  end if;

  v_total_allocated := private.apply_fee_payment_allocations(
    v_school_id, p_payment_id, p_allocations
  );
  perform private.write_finance_audit(
    v_school_id, 'payment.allocated', 'payment', p_payment_id,
    jsonb_build_object('amount', v_total_allocated)
  );
  return v_total_allocated;
end;
$$;

create or replace function public.reverse_fee_payment(
  p_payment_id uuid,
  p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.payments%rowtype;
  v_reversal_id uuid;
begin
  select * into v_payment
  from public.payments as payment
  where payment.id = p_payment_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Payment not found.';
  end if;
  if not (
    private.has_school_permission(v_payment.school_id, 'school.manage')
    or private.has_school_permission(v_payment.school_id, 'finance.reverse')
  ) then
    raise exception using errcode = '42501', message = 'Finance reversal permission is required.';
  end if;
  if length(btrim(coalesce(p_reason, ''))) < 1 then
    raise exception using errcode = '22023', message = 'A reversal reason is required.';
  end if;
  if v_payment.status <> 'posted' then
    raise exception using errcode = '23514', message = 'Only posted payments can be reversed.';
  end if;

  insert into public.payment_reversals (
    school_id, payment_id, reason, reversed_by
  ) values (
    v_payment.school_id, p_payment_id, btrim(p_reason), (select auth.uid())
  )
  returning id into v_reversal_id;

  update public.payments
  set status = 'reversed',
      reversed_by = (select auth.uid()),
      reversed_at = now(),
      reversal_reason = btrim(p_reason)
  where school_id = v_payment.school_id and id = p_payment_id;

  perform private.write_finance_audit(
    v_payment.school_id, 'payment.reversed', 'payment', p_payment_id,
    jsonb_build_object(
      'payment_number', v_payment.payment_number,
      'amount', v_payment.amount,
      'reason', btrim(p_reason),
      'reversal_id', v_reversal_id
    )
  );
  return v_reversal_id;
end;
$$;

alter table public.fee_items enable row level security;
alter table public.fee_items force row level security;
alter table public.fee_structures enable row level security;
alter table public.fee_structures force row level security;
alter table public.invoices enable row level security;
alter table public.invoices force row level security;
alter table public.invoice_items enable row level security;
alter table public.invoice_items force row level security;
alter table public.adjustments enable row level security;
alter table public.adjustments force row level security;
alter table public.payments enable row level security;
alter table public.payments force row level security;
alter table public.payment_allocations enable row level security;
alter table public.payment_allocations force row level security;
alter table public.receipts enable row level security;
alter table public.receipts force row level security;
alter table public.payment_reversals enable row level security;
alter table public.payment_reversals force row level security;
alter table public.finance_audit_history enable row level security;
alter table public.finance_audit_history force row level security;

create policy fee_items_read
  on public.fee_items for select to authenticated
  using (
    private.has_school_permission(school_id, 'school.manage')
    or private.has_school_permission(school_id, 'finance.read')
    or private.has_school_permission(school_id, 'finance.manage')
    or private.has_school_permission(school_id, 'finance.adjust')
    or private.has_school_permission(school_id, 'finance.reverse')
  );
create policy fee_items_manage
  on public.fee_items for all to authenticated
  using (
    private.has_school_permission(school_id, 'school.manage')
    or private.has_school_permission(school_id, 'finance.manage')
  )
  with check (
    private.has_school_permission(school_id, 'school.manage')
    or private.has_school_permission(school_id, 'finance.manage')
  );
create policy fee_structures_read
  on public.fee_structures for select to authenticated
  using (
    private.has_school_permission(school_id, 'school.manage')
    or private.has_school_permission(school_id, 'finance.read')
    or private.has_school_permission(school_id, 'finance.manage')
    or private.has_school_permission(school_id, 'finance.adjust')
    or private.has_school_permission(school_id, 'finance.reverse')
  );
create policy fee_structures_manage
  on public.fee_structures for all to authenticated
  using (
    private.has_school_permission(school_id, 'school.manage')
    or private.has_school_permission(school_id, 'finance.manage')
  )
  with check (
    private.has_school_permission(school_id, 'school.manage')
    or private.has_school_permission(school_id, 'finance.manage')
  );

create policy invoices_read
  on public.invoices for select to authenticated
  using (
    private.has_school_permission(school_id, 'school.manage')
    or private.has_school_permission(school_id, 'finance.read')
    or private.has_school_permission(school_id, 'finance.manage')
    or private.has_school_permission(school_id, 'finance.adjust')
    or private.has_school_permission(school_id, 'finance.reverse')
  );
create policy invoice_items_read
  on public.invoice_items for select to authenticated
  using (
    private.has_school_permission(school_id, 'school.manage')
    or private.has_school_permission(school_id, 'finance.read')
    or private.has_school_permission(school_id, 'finance.manage')
    or private.has_school_permission(school_id, 'finance.adjust')
    or private.has_school_permission(school_id, 'finance.reverse')
  );
create policy adjustments_read
  on public.adjustments for select to authenticated
  using (
    private.has_school_permission(school_id, 'school.manage')
    or private.has_school_permission(school_id, 'finance.read')
    or private.has_school_permission(school_id, 'finance.manage')
    or private.has_school_permission(school_id, 'finance.adjust')
    or private.has_school_permission(school_id, 'finance.reverse')
  );
create policy payments_read
  on public.payments for select to authenticated
  using (
    private.has_school_permission(school_id, 'school.manage')
    or private.has_school_permission(school_id, 'finance.read')
    or private.has_school_permission(school_id, 'finance.manage')
    or private.has_school_permission(school_id, 'finance.adjust')
    or private.has_school_permission(school_id, 'finance.reverse')
  );
create policy payment_allocations_read
  on public.payment_allocations for select to authenticated
  using (
    private.has_school_permission(school_id, 'school.manage')
    or private.has_school_permission(school_id, 'finance.read')
    or private.has_school_permission(school_id, 'finance.manage')
    or private.has_school_permission(school_id, 'finance.adjust')
    or private.has_school_permission(school_id, 'finance.reverse')
  );
create policy receipts_read
  on public.receipts for select to authenticated
  using (
    private.has_school_permission(school_id, 'school.manage')
    or private.has_school_permission(school_id, 'finance.read')
    or private.has_school_permission(school_id, 'finance.manage')
    or private.has_school_permission(school_id, 'finance.adjust')
    or private.has_school_permission(school_id, 'finance.reverse')
  );
create policy payment_reversals_read
  on public.payment_reversals for select to authenticated
  using (
    private.has_school_permission(school_id, 'school.manage')
    or private.has_school_permission(school_id, 'finance.read')
    or private.has_school_permission(school_id, 'finance.manage')
    or private.has_school_permission(school_id, 'finance.adjust')
    or private.has_school_permission(school_id, 'finance.reverse')
  );
create policy finance_audit_history_read
  on public.finance_audit_history for select to authenticated
  using (
    private.has_school_permission(school_id, 'school.manage')
    or private.has_school_permission(school_id, 'finance.read')
    or private.has_school_permission(school_id, 'finance.manage')
    or private.has_school_permission(school_id, 'finance.adjust')
    or private.has_school_permission(school_id, 'finance.reverse')
  );

revoke all on public.fee_items, public.fee_structures, public.invoices,
  public.invoice_items, public.adjustments, public.payments,
  public.payment_allocations, public.receipts, public.payment_reversals,
  public.finance_audit_history from public, anon, authenticated;
grant select, insert, update on public.fee_items, public.fee_structures to authenticated;
grant select on public.invoices, public.invoice_items, public.adjustments,
  public.payments, public.payment_allocations, public.receipts,
  public.payment_reversals, public.finance_audit_history,
  public.finance_invoice_balances to authenticated;
grant all on public.fee_items, public.fee_structures, public.invoices,
  public.invoice_items, public.adjustments, public.payments,
  public.payment_allocations, public.receipts, public.payment_reversals,
  public.finance_audit_history to service_role;

revoke all on function public.issue_fee_invoices(
  uuid, uuid, uuid, uuid, date, uuid[], uuid[]
) from public, anon, authenticated;
grant execute on function public.issue_fee_invoices(
  uuid, uuid, uuid, uuid, date, uuid[], uuid[]
) to authenticated;

revoke all on function public.post_fee_adjustment(uuid, uuid, text, numeric, text)
  from public, anon, authenticated;
grant execute on function public.post_fee_adjustment(uuid, uuid, text, numeric, text)
  to authenticated;

revoke all on function public.record_fee_payment(
  uuid, uuid, numeric, text, text, text, timestamptz, text, jsonb
) from public, anon, authenticated;
grant execute on function public.record_fee_payment(
  uuid, uuid, numeric, text, text, text, timestamptz, text, jsonb
) to authenticated;

revoke all on function public.allocate_fee_payment(uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.allocate_fee_payment(uuid, jsonb)
  to authenticated;

revoke all on function public.reverse_fee_payment(uuid, text)
  from public, anon, authenticated;
grant execute on function public.reverse_fee_payment(uuid, text)
  to authenticated;
