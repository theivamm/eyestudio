begin;

alter table public.tasks
  add column if not exists kanban_order double precision;

-- The SQL Editor has no Auth session. Suspend application guards only while
-- existing rows receive their initial order; the transaction restores them.
alter table public.tasks disable trigger validate_task;
alter table public.tasks disable trigger notify_task;
alter table public.tasks disable trigger guard_library_item;

with ordered as (
  select id, row_number() over (partition by status order by created_at, id) * 1024 as position
  from public.tasks
)
update public.tasks
set kanban_order = ordered.position
from ordered
where public.tasks.id = ordered.id
  and public.tasks.kanban_order is null;

alter table public.tasks enable trigger validate_task;
alter table public.tasks enable trigger notify_task;
alter table public.tasks enable trigger guard_library_item;

alter table public.tasks
  alter column kanban_order set default (extract(epoch from clock_timestamp())),
  alter column kanban_order set not null;

commit;
