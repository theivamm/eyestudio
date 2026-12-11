-- Task fields for editorial workflow
alter table public.tasks add column if not exists task_type text;
alter table public.tasks add column if not exists cover_url text;

-- Allow editorial workflow statuses (safe if constraint exists with this name; otherwise ignored)
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.tasks'::regclass and contype='c' and pg_get_constraintdef(oid) ilike '%status%'
  loop
    execute format('alter table public.tasks drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.tasks
  add constraint tasks_status_check check (status in ('Tarea solicitada','En proceso','Revisión','Finalizado','Ajustes','Pendiente','En progreso','En revisión','Completada'));

-- Ensure core programs exist (idempotent by name)
insert into public.programs (name, description, color)
select v.name, v.description, v.color
from (values
  ('DANANN', 'Programa DANANN', '#d8c7ff'),
  ('WPLAY', 'Programa WPLAY', '#cfe0ff'),
  ('PXLV', 'Programa PXLV', '#ffd9e8'),
  ('CHARLAS', 'Programa CHARLAS', '#d7f0d9'),
  ('CÁPSULAS ÁLVARO', 'Cápsulas de Álvaro', '#ffe7c2'),
  ('TARANTÓPOLIS', 'Programa TARANTÓPOLIS', '#ffd6cc'),
  ('Economía P/Arg', 'Economía para Argentina', '#d6efe8'),
  ('OLMEDO', 'Programa OLMEDO', '#e5def8')
) as v(name, description, color)
where not exists (select 1 from public.programs p where lower(p.name)=lower(v.name));
