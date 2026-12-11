begin;

alter table public.tasks
  add column if not exists completed_at timestamptz,
  add column if not exists completed_reels integer not null default 0 check (completed_reels >= 0),
  add column if not exists completed_segments integer not null default 0 check (completed_segments >= 0),
  add column if not exists archived_at timestamptz;

alter table public.tasks disable trigger validate_task;
alter table public.tasks disable trigger notify_task;
alter table public.tasks disable trigger guard_library_item;

update public.tasks
set completed_at = coalesce(completed_at, updated_at, created_at),
    completed_reels = case when task_type='REELS' and completed_reels=0 then 1 else completed_reels end,
    completed_segments = case when task_type='SEGMENTO' and completed_segments=0 then 1 else completed_segments end
where status='Finalizado' and completed_at is null;

alter table public.tasks enable trigger validate_task;
alter table public.tasks enable trigger notify_task;
alter table public.tasks enable trigger guard_library_item;

drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated
  using (auth.uid() is not null);

create or replace function public.get_profile_task_stats(p_user_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with assigned as (
    select * from public.tasks where assignee_id=p_user_id
  ), status_counts as (
    select coalesce(jsonb_object_agg(status, amount), '{}'::jsonb) value
    from (select status, count(*) amount from assigned where archived_at is null group by status) grouped
  )
  select case when auth.uid() is null then null else jsonb_build_object(
    'total_tasks', (select count(*) from assigned where archived_at is null),
    'archived_tasks', (select count(*) from assigned where archived_at is not null),
    'by_status', (select value from status_counts),
    'completed_today', (select count(*) from assigned where completed_at >= date_trunc('day', now())),
    'completed_week', (select count(*) from assigned where completed_at >= date_trunc('week', now())),
    'completed_month', (select count(*) from assigned where completed_at >= date_trunc('month', now())),
    'total_reels', (select coalesce(sum(completed_reels),0) from assigned where completed_at is not null),
    'total_segments', (select coalesce(sum(completed_segments),0) from assigned where completed_at is not null)
  ) end;
$$;

revoke all on function public.get_profile_task_stats(uuid) from public,anon;
grant execute on function public.get_profile_task_stats(uuid) to authenticated;

create index if not exists tasks_assignee_completed on public.tasks(assignee_id,completed_at desc);
create index if not exists tasks_archived on public.tasks(archived_at) where archived_at is not null;

commit;
