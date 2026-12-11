begin;

alter table public.notifications
  add column if not exists archived_at timestamptz;

alter table public.notifications
  drop constraint if exists notifications_task_id_fkey;

alter table public.notifications
  add constraint notifications_task_id_fkey foreign key (task_id)
  references public.tasks(id) on delete set null;

revoke update on public.notifications from authenticated;
grant update(read_at, archived_at) on public.notifications to authenticated;

commit;
