begin;

alter table public.documents add column if not exists cover_style text not null default '';

-- Save content and task relationships atomically, under existing RLS policies.
create or replace function public.save_document_workspace(
  p_id uuid,
  p_title text,
  p_content text,
  p_program_id uuid,
  p_cover_style text,
  p_task_ids uuid[]
) returns public.documents
language plpgsql security invoker set search_path = '' as $$
declare
  saved public.documents;
  linked_count integer;
begin
  if auth.uid() is null then raise exception 'Iniciá sesión para guardar.'; end if;
  if p_program_id is null or btrim(p_title) = '' then
    raise exception 'El título y el programa son obligatorios.';
  end if;

  if p_id is not null then
    -- Unlink first so a program change cannot violate the composite foreign key.
    update public.tasks set document_id = null where document_id = p_id;
    update public.documents
      set title = p_title, content = p_content, program_id = p_program_id,
          cover_style = p_cover_style, updated_at = now()
      where id = p_id returning * into saved;
    if not found then raise exception 'Documento no disponible o sin permiso de edición.'; end if;
  else
    insert into public.documents(title, content, program_id, cover_style, created_by)
      values(p_title, p_content, p_program_id, p_cover_style, auth.uid())
      returning * into saved;
  end if;

  update public.tasks set document_id = saved.id
    where id = any(coalesce(p_task_ids, '{}'::uuid[])) and program_id = p_program_id;
  get diagnostics linked_count = row_count;
  if linked_count <> (select count(distinct id) from unnest(coalesce(p_task_ids, '{}'::uuid[])) as ids(id)) then
    raise exception 'No se pudieron vincular todas las tareas. Revisá el programa y los permisos.';
  end if;
  return saved;
end;
$$;

revoke all on function public.save_document_workspace(uuid,text,text,uuid,text,uuid[]) from public;
grant execute on function public.save_document_workspace(uuid,text,text,uuid,text,uuid[]) to authenticated;

commit;
