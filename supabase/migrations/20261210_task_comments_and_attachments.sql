begin;

alter table public.tasks
  add column attachments jsonb not null default '[]'::jsonb
  constraint tasks_attachments_array check (jsonb_typeof(attachments) = 'array');

create table public.task_comments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  author_id uuid not null references public.profiles(id),
  body text not null check (length(trim(body)) between 1 and 10000),
  mentioned_user_ids uuid[] not null default '{}',
  created_at timestamptz not null default now()
);
create index task_comments_task_created on public.task_comments(task_id, created_at);
alter table public.task_comments enable row level security;
revoke all on public.task_comments from anon, authenticated;
grant select, insert on public.task_comments to authenticated;
create policy task_comments_read on public.task_comments for select to authenticated
  using (exists (select 1 from public.tasks t where t.id = task_id and private.can_read(t.program_id)));
create policy task_comments_insert on public.task_comments for insert to authenticated
  with check (author_id = auth.uid() and exists (
    select 1 from public.tasks t where t.id = task_id and private.can_read(t.program_id)
  ));

create function private.validate_task_comment() returns trigger
language plpgsql security definer set search_path = '' as $$
declare pid uuid;
begin
  select program_id into pid from public.tasks where id = new.task_id;
  if cardinality(new.mentioned_user_ids) > 100 then
    raise exception 'Too many mentioned users';
  end if;
  if exists (
    select 1 from unnest(new.mentioned_user_ids) as mentioned(id)
    where not exists (
      select 1 from public.profiles p where p.id = mentioned.id
      and (p.role = 'administrador' or exists (
        select 1 from public.program_members m where m.user_id = p.id and m.program_id = pid
      ))
    )
  ) then
    raise exception 'Mentioned users must have access to the task program';
  end if;
  new.mentioned_user_ids := array(
    select distinct id from unnest(new.mentioned_user_ids) as mentioned(id) order by id
  );
  return new;
end;
$$;
revoke all on function private.validate_task_comment() from public, anon, authenticated;
create trigger validate_task_comment before insert on public.task_comments
  for each row execute function private.validate_task_comment();

create function private.notify_task_comment() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications(user_id, task_id, title)
  select p.id, t.id, 'Te mencionaron en: ' || t.title
  from public.tasks t cross join public.profiles p
  where t.id = new.task_id and p.id = any(new.mentioned_user_ids)
    and p.id <> new.author_id
    and (p.role = 'administrador' or exists (
      select 1 from public.program_members m where m.user_id = p.id and m.program_id = t.program_id
    ));
  return new;
end;
$$;
revoke all on function private.notify_task_comment() from public, anon, authenticated;
create trigger notify_task_comment after insert on public.task_comments
  for each row execute function private.notify_task_comment();

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime' and not puballtables)
    and not exists (select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'task_comments') then
    alter publication supabase_realtime add table public.task_comments;
  end if;
end;
$$;

commit;
