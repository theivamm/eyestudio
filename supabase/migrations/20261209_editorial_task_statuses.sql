begin;

alter table public.tasks drop constraint if exists tasks_status_check;
alter table public.tasks alter column status set default 'Tarea solicitada';

-- SQL Editor has no Auth session. Suspend only these application triggers
-- during the data conversion, without changing their normal validation rules.
-- This transaction holds the table lock until both triggers are restored.
alter table public.tasks disable trigger validate_task;
alter table public.tasks disable trigger notify_task;

update public.tasks set status = case status
  when 'Pendiente' then 'Tarea solicitada'
  when 'En progreso' then 'En proceso'
  when 'En revisión' then 'Revisión'
  when 'Completada' then 'Finalizado'
  else status
end
where status in ('Pendiente','En progreso','En revisión','Completada');

alter table public.tasks enable trigger validate_task;
alter table public.tasks enable trigger notify_task;

alter table public.tasks add constraint tasks_status_check
  check (status in ('Tarea solicitada','En proceso','Revisión','Finalizado','Ajustes'));

commit;
