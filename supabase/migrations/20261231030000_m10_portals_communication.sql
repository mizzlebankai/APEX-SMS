insert into public.permissions (key, description) values
  ('portals.read', 'Read parent and learner portal records and announcements.'),
  ('portals.manage', 'Link portal users to learners and guardians and manage announcements.'),
  ('portals.publish', 'Publish and schedule portal announcements.'),
  ('notifications.manage', 'Manage notification records and provider delivery hooks.')
on conflict (key) do nothing;

create or replace function private.provision_school_admin_portal_permissions()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.is_system and new.key = 'school_admin' then
    insert into public.role_permissions (school_id, role_id, permission_key)
    values
      (new.school_id, new.id, 'portals.read'),
      (new.school_id, new.id, 'portals.manage'),
      (new.school_id, new.id, 'portals.publish'),
      (new.school_id, new.id, 'notifications.manage')
    on conflict do nothing;
  end if;
  return new;
end;
$$;

revoke all on function private.provision_school_admin_portal_permissions()
  from public, anon, authenticated;

create trigger school_admin_portal_permissions
  after insert on public.roles
  for each row execute function private.provision_school_admin_portal_permissions();

insert into public.role_permissions (school_id, role_id, permission_key)
select role.school_id, role.id, permission.key
from public.roles as role
cross join public.permissions as permission
where role.is_system
  and role.key = 'school_admin'
  and permission.key in ('portals.read', 'portals.manage', 'portals.publish', 'notifications.manage')
on conflict do nothing;

create table public.guardian_user_links (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  guardian_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  is_primary boolean not null default true,
  linked_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (school_id, guardian_id, user_id),
  foreign key (school_id, guardian_id)
    references public.guardians(school_id, id) on delete cascade
);

create table public.learner_user_links (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null,
  student_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  is_primary boolean not null default true,
  linked_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (school_id, student_id, user_id),
  foreign key (school_id, student_id)
    references public.students(school_id, id) on delete cascade
);

create table public.portal_announcements (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 160),
  body text not null check (length(btrim(body)) between 1 and 8000),
  audience_type text not null check (audience_type in ('school','class_level','class_stream','learner','guardian')),
  audience_class_level_id uuid,
  audience_class_stream_id uuid,
  audience_student_id uuid,
  audience_guardian_id uuid,
  status text not null default 'draft' check (status in ('draft','scheduled','published','cancelled','archived')),
  publish_at timestamptz,
  expires_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  published_by uuid references auth.users(id) on delete set null,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (expires_at is null or publish_at is null or expires_at > publish_at),
  check (
    (audience_type = 'school')
    or (audience_type = 'class_level' and audience_class_level_id is not null)
    or (audience_type = 'class_stream' and audience_class_stream_id is not null)
    or (audience_type = 'learner' and audience_student_id is not null)
    or (audience_type = 'guardian' and audience_guardian_id is not null)
  )
);

create index portal_announcements_school_status_idx
  on public.portal_announcements(school_id, status, publish_at desc);
create index portal_announcements_audience_idx
  on public.portal_announcements(school_id, audience_type, audience_student_id, audience_guardian_id);

create table public.notification_records (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  recipient_user_id uuid not null references auth.users(id) on delete cascade,
  student_id uuid,
  announcement_id uuid references public.portal_announcements(id) on delete set null,
  kind text not null check (kind in ('announcement','portal','system','reminder')),
  title text not null check (length(btrim(title)) between 1 and 160),
  body text not null check (length(btrim(body)) between 1 and 8000),
  channel text not null default 'in_app' check (channel in ('in_app','email','sms','push','webhook')),
  status text not null default 'pending' check (status in ('pending','queued','sent','failed','cancelled','read')),
  provider_name text check (provider_name is null or length(btrim(provider_name)) between 1 and 100),
  provider_message_id text,
  provider_payload jsonb not null default '{}'::jsonb,
  queued_at timestamptz,
  sent_at timestamptz,
  read_at timestamptz,
  failed_at timestamptz,
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (school_id, student_id)
    references public.students(school_id, id) on delete cascade
);

create index notification_records_recipient_idx
  on public.notification_records(recipient_user_id, school_id, status, created_at desc);
create index notification_records_provider_idx
  on public.notification_records(provider_name, provider_message_id);
create unique index notification_records_announcement_recipient_idx
  on public.notification_records(school_id, recipient_user_id, announcement_id, channel)
  where announcement_id is not null;

create table public.portal_audit_history (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  actor_user_id uuid references auth.users(id) on delete set null,
  action text not null check (length(btrim(action)) between 1 and 100),
  entity_type text not null check (length(btrim(entity_type)) between 1 and 80),
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index portal_audit_history_school_created_idx
  on public.portal_audit_history(school_id, created_at desc);

create or replace function private.write_portal_audit(
  p_school_id uuid,
  p_action text,
  p_entity_type text,
  p_entity_id uuid,
  p_metadata jsonb default '{}'::jsonb
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.portal_audit_history(
    school_id, actor_user_id, action, entity_type, entity_id, metadata
  ) values (
    p_school_id, auth.uid(), p_action, p_entity_type, p_entity_id,
    coalesce(p_metadata, '{}'::jsonb)
  );
$$;

create or replace function private.audit_portal_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school_id uuid;
  v_entity_id uuid;
  v_action text;
begin
  if tg_op = 'DELETE' then
    v_school_id := old.school_id;
    v_entity_id := old.id;
  else
    v_school_id := new.school_id;
    v_entity_id := new.id;
  end if;
  v_action := tg_table_name || '.' || lower(tg_op);
  perform private.write_portal_audit(
    v_school_id, v_action, tg_table_name, v_entity_id,
    jsonb_build_object('record', case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end)
  );
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

create trigger guardian_user_links_audit
  after insert or update or delete on public.guardian_user_links
  for each row execute function private.audit_portal_change();
create trigger learner_user_links_audit
  after insert or update or delete on public.learner_user_links
  for each row execute function private.audit_portal_change();
create trigger portal_announcements_audit
  after insert or update or delete on public.portal_announcements
  for each row execute function private.audit_portal_change();
create trigger notification_records_audit
  after insert or update or delete on public.notification_records
  for each row execute function private.audit_portal_change();

create trigger portal_announcements_touch_updated_at
  before update on public.portal_announcements
  for each row execute function private.touch_updated_at();
create trigger notification_records_touch_updated_at
  before update on public.notification_records
  for each row execute function private.touch_updated_at();

create or replace function private.is_linked_to_student(p_school_id uuid, p_student_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.learner_user_links as learner_link
    where learner_link.school_id = p_school_id
      and learner_link.student_id = p_student_id
      and learner_link.user_id = auth.uid()
  ) or exists (
    select 1
    from public.student_guardians as student_guardian
    join public.guardian_user_links as guardian_link
      on guardian_link.school_id = student_guardian.school_id
      and guardian_link.guardian_id = student_guardian.guardian_id
    where student_guardian.school_id = p_school_id
      and student_guardian.student_id = p_student_id
      and guardian_link.user_id = auth.uid()
  );
$$;

revoke all on function private.is_linked_to_student(uuid, uuid)
  from public, anon, authenticated;
grant execute on function private.is_linked_to_student(uuid, uuid) to authenticated;

create or replace function private.is_announcement_visible(p_announcement public.portal_announcements)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_announcement.status in ('published','archived')
    and (p_announcement.publish_at is null or p_announcement.publish_at <= now())
    and (p_announcement.expires_at is null or p_announcement.expires_at > now())
    and (
      p_announcement.audience_type = 'school'
      or (
        p_announcement.audience_type = 'learner'
        and private.is_linked_to_student(p_announcement.school_id, p_announcement.audience_student_id)
      )
      or (
        p_announcement.audience_type = 'guardian'
        and exists (
          select 1 from public.guardian_user_links as link
          where link.school_id = p_announcement.school_id
            and link.guardian_id = p_announcement.audience_guardian_id
            and link.user_id = auth.uid()
        )
      )
      or (
        p_announcement.audience_type in ('class_level','class_stream')
        and exists (
          select 1
          from public.learner_user_links as learner_link
          join public.enrollments as enrollment
            on enrollment.school_id = learner_link.school_id
            and enrollment.student_id = learner_link.student_id
            and enrollment.status = 'enrolled'
          where learner_link.school_id = p_announcement.school_id
            and learner_link.user_id = auth.uid()
            and (
              p_announcement.audience_type = 'class_level'
              and enrollment.class_level_id = p_announcement.audience_class_level_id
              or p_announcement.audience_type = 'class_stream'
              and enrollment.class_stream_id = p_announcement.audience_class_stream_id
            )
        )
        or exists (
          select 1
          from public.guardian_user_links as guardian_link
          join public.student_guardians as student_guardian
            on student_guardian.school_id = guardian_link.school_id
            and student_guardian.guardian_id = guardian_link.guardian_id
          join public.enrollments as enrollment
            on enrollment.school_id = student_guardian.school_id
            and enrollment.student_id = student_guardian.student_id
            and enrollment.status = 'enrolled'
          where guardian_link.school_id = p_announcement.school_id
            and guardian_link.user_id = auth.uid()
            and (
              p_announcement.audience_type = 'class_level'
              and enrollment.class_level_id = p_announcement.audience_class_level_id
              or p_announcement.audience_type = 'class_stream'
              and enrollment.class_stream_id = p_announcement.audience_class_stream_id
            )
        )
      )
    );
$$;

revoke all on function private.is_announcement_visible(public.portal_announcements)
  from public, anon, authenticated;
grant execute on function private.is_announcement_visible(public.portal_announcements) to authenticated;

create or replace function public.list_portal_context()
returns table (
  school_id uuid,
  school_name text,
  relationship text,
  student_id uuid,
  student_number text,
  student_first_name text,
  student_last_name text,
  guardian_id uuid,
  guardian_name text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception using errcode = '28000', message = 'Authentication is required.';
  end if;
  return query
  select distinct school.id, school.name,
    'learner'::text, student.id, student.student_number,
    student.first_name, student.last_name, null::uuid, null::text
  from public.learner_user_links as link
  join public.schools as school on school.id = link.school_id
  join public.students as student
    on student.school_id = link.school_id and student.id = link.student_id
  where link.user_id = auth.uid()
  union
  select distinct school.id, school.name,
    'guardian'::text, student.id, student.student_number,
    student.first_name, student.last_name, guardian.id, guardian.full_name
  from public.guardian_user_links as link
  join public.schools as school on school.id = link.school_id
  join public.student_guardians as student_guardian
    on student_guardian.school_id = link.school_id
    and student_guardian.guardian_id = link.guardian_id
  join public.students as student
    on student.school_id = student_guardian.school_id
    and student.id = student_guardian.student_id
  join public.guardians as guardian
    on guardian.school_id = link.school_id and guardian.id = link.guardian_id
  where link.user_id = auth.uid()
  order by 2, 4;
end;
$$;

revoke all on function public.list_portal_context() from public, anon, authenticated;
grant execute on function public.list_portal_context() to authenticated;

create or replace function public.save_portal_announcement(
  p_school_id uuid,
  p_title text,
  p_body text,
  p_audience_type text,
  p_audience_class_level_id uuid default null,
  p_audience_class_stream_id uuid default null,
  p_audience_student_id uuid default null,
  p_audience_guardian_id uuid default null,
  p_publish_at timestamptz default null,
  p_expires_at timestamptz default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if auth.uid() is null then raise exception using errcode='28000', message='Authentication is required.'; end if;
  if not (
    private.has_school_permission(p_school_id,'school.manage')
    or private.has_school_permission(p_school_id,'portals.manage')
  ) then raise exception using errcode='42501', message='Announcement management permission is required.'; end if;
  insert into public.portal_announcements(
    school_id,title,body,audience_type,audience_class_level_id,audience_class_stream_id,
    audience_student_id,audience_guardian_id,status,publish_at,expires_at,created_by
  ) values (
    p_school_id,btrim(p_title),btrim(p_body),p_audience_type,p_audience_class_level_id,
    p_audience_class_stream_id,p_audience_student_id,p_audience_guardian_id,
    case when p_publish_at is not null and p_publish_at > now() then 'scheduled' else 'draft' end,
    p_publish_at,p_expires_at,auth.uid()
  ) returning id into v_id;
  return v_id;
end;
$$;

revoke all on function public.save_portal_announcement(uuid,text,text,text,uuid,uuid,uuid,uuid,timestamptz,timestamptz)
  from public, anon, authenticated;
grant execute on function public.save_portal_announcement(uuid,text,text,text,uuid,uuid,uuid,uuid,timestamptz,timestamptz)
  to authenticated;

create or replace function public.publish_portal_announcement(p_announcement_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school_id uuid;
  v_title text;
  v_body text;
  v_audience_type text;
  v_level_id uuid;
  v_stream_id uuid;
  v_student_id uuid;
  v_guardian_id uuid;
  v_count integer := 0;
begin
  if auth.uid() is null then raise exception using errcode='28000', message='Authentication is required.'; end if;
  select a.school_id,a.title,a.body,a.audience_type,a.audience_class_level_id,
         a.audience_class_stream_id,a.audience_student_id,a.audience_guardian_id
    into v_school_id,v_title,v_body,v_audience_type,v_level_id,v_stream_id,v_student_id,v_guardian_id
  from public.portal_announcements as a where a.id=p_announcement_id for update;
  if v_school_id is null then raise exception using errcode='P0002', message='Announcement not found.'; end if;
  if not (
    private.has_school_permission(v_school_id,'school.manage')
    or private.has_school_permission(v_school_id,'portals.publish')
  ) then raise exception using errcode='42501', message='Announcement publishing permission is required.'; end if;

  update public.portal_announcements
  set status='published', published_by=auth.uid(), published_at=now(),
      publish_at=coalesce(publish_at,now())
  where id=p_announcement_id;

  with recipients as (
    select distinct link.user_id, null::uuid as student_id
    from public.learner_user_links as link
    where v_audience_type='school' and link.school_id=v_school_id
    union
    select distinct link.user_id, null::uuid
    from public.guardian_user_links as link
    where v_audience_type='school' and link.school_id=v_school_id
    union
    select distinct link.user_id, link.student_id
    from public.learner_user_links as link
    join public.enrollments as enrollment
      on enrollment.school_id=link.school_id and enrollment.student_id=link.student_id
      and enrollment.status='enrolled'
    where v_audience_type='class_level'
      and link.school_id=v_school_id
      and enrollment.class_level_id=v_level_id
    union
    select distinct link.user_id, student_guardian.student_id
    from public.guardian_user_links as link
    join public.student_guardians as student_guardian
      on student_guardian.school_id=link.school_id and student_guardian.guardian_id=link.guardian_id
    join public.enrollments as enrollment
      on enrollment.school_id=student_guardian.school_id
      and enrollment.student_id=student_guardian.student_id
      and enrollment.status='enrolled'
    where v_audience_type='class_level'
      and link.school_id=v_school_id
      and enrollment.class_level_id=v_level_id
    union
    select distinct link.user_id, link.student_id
    from public.learner_user_links as link
    join public.enrollments as enrollment
      on enrollment.school_id=link.school_id and enrollment.student_id=link.student_id
      and enrollment.status='enrolled'
    where v_audience_type='class_stream'
      and link.school_id=v_school_id
      and enrollment.class_stream_id=v_stream_id
    union
    select distinct link.user_id, student_guardian.student_id
    from public.guardian_user_links as link
    join public.student_guardians as student_guardian
      on student_guardian.school_id=link.school_id and student_guardian.guardian_id=link.guardian_id
    join public.enrollments as enrollment
      on enrollment.school_id=student_guardian.school_id
      and enrollment.student_id=student_guardian.student_id
      and enrollment.status='enrolled'
    where v_audience_type='class_stream'
      and link.school_id=v_school_id
      and enrollment.class_stream_id=v_stream_id
    union
    select link.user_id, link.student_id
    from public.learner_user_links as link
    where v_audience_type='learner' and link.school_id=v_school_id
      and link.student_id=v_student_id
    union
    select link.user_id, student_guardian.student_id
    from public.guardian_user_links as link
    join public.student_guardians as student_guardian
      on student_guardian.school_id=link.school_id and student_guardian.guardian_id=link.guardian_id
    where v_audience_type='learner' and link.school_id=v_school_id
      and student_guardian.student_id=v_student_id
    union
    select link.user_id, null::uuid
    from public.guardian_user_links as link
    where v_audience_type='guardian' and link.school_id=v_school_id
      and link.guardian_id=v_guardian_id
  )
  insert into public.notification_records(
    school_id,recipient_user_id,student_id,announcement_id,kind,title,body,channel,status,queued_at
  )
  select v_school_id,user_id,student_id,p_announcement_id,'announcement',v_title,v_body,'in_app','pending',now()
  from recipients
  on conflict do nothing;
  get diagnostics v_count = row_count;
  perform private.write_portal_audit(
    v_school_id,'portal_announcement.published','portal_announcements',p_announcement_id,
    jsonb_build_object('notification_count',v_count,'audience_type',v_audience_type)
  );
  return v_count;
end;
$$;

revoke all on function public.publish_portal_announcement(uuid) from public, anon, authenticated;
grant execute on function public.publish_portal_announcement(uuid) to authenticated;

create or replace function public.list_portal_announcements(p_school_id uuid default null)
returns table (
  id uuid,
  school_id uuid,
  title text,
  body text,
  audience_type text,
  audience_class_level_id uuid,
  audience_class_stream_id uuid,
  audience_student_id uuid,
  audience_guardian_id uuid,
  status text,
  publish_at timestamptz,
  expires_at timestamptz,
  published_at timestamptz,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception using errcode='28000', message='Authentication is required.'; end if;
  return query
  select a.id,a.school_id,a.title,a.body,a.audience_type,a.audience_class_level_id,
         a.audience_class_stream_id,a.audience_student_id,a.audience_guardian_id,
         a.status,a.publish_at,a.expires_at,a.published_at,a.created_at
  from public.portal_announcements as a
  where (p_school_id is null or a.school_id=p_school_id)
    and (
      private.has_school_permission(a.school_id,'school.manage')
      or private.has_school_permission(a.school_id,'portals.read')
      or private.is_announcement_visible(a)
    )
  order by coalesce(a.publish_at,a.created_at) desc;
end;
$$;

revoke all on function public.list_portal_announcements(uuid) from public, anon, authenticated;
grant execute on function public.list_portal_announcements(uuid) to authenticated;

create or replace function public.list_my_notifications(p_school_id uuid default null)
returns table (
  id uuid,
  school_id uuid,
  announcement_id uuid,
  student_id uuid,
  kind text,
  title text,
  body text,
  channel text,
  status text,
  sent_at timestamptz,
  read_at timestamptz,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select n.id,n.school_id,n.announcement_id,n.student_id,n.kind,n.title,n.body,n.channel,n.status,
         n.sent_at,n.read_at,n.created_at
  from public.notification_records as n
  where n.recipient_user_id=auth.uid()
    and (p_school_id is null or n.school_id=p_school_id)
  order by n.created_at desc;
$$;

revoke all on function public.list_my_notifications(uuid) from public, anon, authenticated;
grant execute on function public.list_my_notifications(uuid) to authenticated;

create or replace function public.mark_notification_read(p_notification_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.notification_records
  set status='read', read_at=coalesce(read_at,now())
  where id=p_notification_id and recipient_user_id=auth.uid();
  return found;
end;
$$;

revoke all on function public.mark_notification_read(uuid) from public, anon, authenticated;
grant execute on function public.mark_notification_read(uuid) to authenticated;

create or replace function public.link_portal_user(
  p_school_id uuid,
  p_user_id uuid,
  p_link_type text,
  p_student_id uuid default null,
  p_guardian_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare v_id uuid;
begin
  if not (
    private.has_school_permission(p_school_id,'school.manage')
    or private.has_school_permission(p_school_id,'portals.manage')
  ) then raise exception using errcode='42501', message='Portal linking permission is required.'; end if;
  if p_link_type='learner' then
    insert into public.learner_user_links(school_id,student_id,user_id,linked_by)
    values(p_school_id,p_student_id,p_user_id,auth.uid()) returning id into v_id;
  elsif p_link_type='guardian' then
    insert into public.guardian_user_links(school_id,guardian_id,user_id,linked_by)
    values(p_school_id,p_guardian_id,p_user_id,auth.uid()) returning id into v_id;
  else
    raise exception using errcode='22023', message='Link type must be learner or guardian.';
  end if;
  return v_id;
end;
$$;

revoke all on function public.link_portal_user(uuid,uuid,text,uuid,uuid) from public, anon, authenticated;
grant execute on function public.link_portal_user(uuid,uuid,text,uuid,uuid) to authenticated;

create or replace function public.queue_notification_provider(
  p_notification_id uuid,
  p_provider_name text,
  p_provider_message_id text default null,
  p_provider_payload jsonb default '{}'::jsonb
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare v_school_id uuid;
begin
  select school_id into v_school_id from public.notification_records where id=p_notification_id;
  if v_school_id is null then return false; end if;
  if not (
    private.has_school_permission(v_school_id,'school.manage')
    or private.has_school_permission(v_school_id,'notifications.manage')
  ) then raise exception using errcode='42501', message='Notification management permission is required.'; end if;
  update public.notification_records
  set provider_name=p_provider_name, provider_message_id=p_provider_message_id,
      provider_payload=coalesce(p_provider_payload,'{}'::jsonb),
      status='queued', queued_at=coalesce(queued_at,now())
  where id=p_notification_id;
  return found;
end;
$$;

revoke all on function public.queue_notification_provider(uuid,text,text,jsonb) from public, anon, authenticated;
grant execute on function public.queue_notification_provider(uuid,text,text,jsonb) to authenticated;

alter table public.guardian_user_links enable row level security;
alter table public.guardian_user_links force row level security;
alter table public.learner_user_links enable row level security;
alter table public.learner_user_links force row level security;
alter table public.portal_announcements enable row level security;
alter table public.portal_announcements force row level security;
alter table public.notification_records enable row level security;
alter table public.notification_records force row level security;
alter table public.portal_audit_history enable row level security;
alter table public.portal_audit_history force row level security;

create policy guardian_user_links_read
  on public.guardian_user_links for select to authenticated
  using (
    user_id=auth.uid()
    or private.has_school_permission(school_id,'school.manage')
    or private.has_school_permission(school_id,'portals.manage')
  );
create policy learner_user_links_read
  on public.learner_user_links for select to authenticated
  using (
    user_id=auth.uid()
    or private.has_school_permission(school_id,'school.manage')
    or private.has_school_permission(school_id,'portals.manage')
  );
create policy portal_announcements_read
  on public.portal_announcements for select to authenticated
  using (
    private.has_school_permission(school_id,'school.manage')
    or private.has_school_permission(school_id,'portals.read')
    or private.is_announcement_visible(portal_announcements)
  );
create policy notification_records_read
  on public.notification_records for select to authenticated
  using (
    recipient_user_id=auth.uid()
    or private.has_school_permission(school_id,'school.manage')
    or private.has_school_permission(school_id,'notifications.manage')
  );
create policy portal_audit_history_read
  on public.portal_audit_history for select to authenticated
  using (
    private.has_school_permission(school_id,'school.manage')
    or private.has_school_permission(school_id,'audit.read')
  );

revoke all on public.guardian_user_links, public.learner_user_links,
  public.portal_announcements, public.notification_records, public.portal_audit_history
  from public, anon, authenticated;

grant select on public.guardian_user_links, public.learner_user_links,
  public.portal_announcements, public.notification_records, public.portal_audit_history
  to authenticated;

grant all on public.guardian_user_links, public.learner_user_links,
  public.portal_announcements, public.notification_records, public.portal_audit_history
  to service_role;
