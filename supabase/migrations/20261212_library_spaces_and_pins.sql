begin;

-- Restrict discovery to task foreign keys referencing documents; retain all other FKs.
do $$
declare fk record;
begin
  for fk in select conname from pg_constraint
    where contype='f' and conrelid='public.tasks'::regclass
      and confrelid='public.documents'::regclass
  loop
    execute format('alter table public.tasks drop constraint %I',fk.conname);
  end loop;
end;
$$;
alter table public.tasks add constraint tasks_document_id_fkey
  foreign key(document_id) references public.documents(id);
alter table public.documents alter column program_id drop not null;

drop policy documents_insert on public.documents;
create policy documents_insert on public.documents for insert to authenticated
  with check(created_by=auth.uid() and case when program_id is null then
    exists(select 1 from public.profiles where id=auth.uid() and role in ('administrador','operador'))
    else private.can_edit(program_id) end);

create or replace function private.guard_library_item() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Se requiere una sesion'; end if;
  if TG_OP='UPDATE' then
    if new.id is distinct from old.id or new.created_by is distinct from old.created_by
      or new.created_at is distinct from old.created_at then
      raise exception 'La identidad, el creador y la fecha de creacion son inmutables';
    end if;
    if not private.is_admin() and auth.uid()<>old.created_by and
      (new.co_owner_ids is distinct from old.co_owner_ids or new.visibility is distinct from old.visibility
        or new.public_token is distinct from old.public_token or new.program_id is distinct from old.program_id) then
      raise exception 'Solo el creador o un administrador puede cambiar el acceso o el programa';
    end if;
    if new.program_id is distinct from old.program_id
      and not (TG_TABLE_NAME='documents' and new.program_id is null)
      and not private.can_edit(new.program_id) then
      raise exception 'No tenes permiso para mover el elemento a este programa';
    end if;
    if old.visibility='private' and new.visibility='public' then new.public_token=gen_random_uuid(); end if;
  end if;
  if exists(select 1 from unnest(new.co_owner_ids) u(id) where not exists(
    select 1 from public.profiles p where p.id=u.id and
      ((TG_TABLE_NAME='documents' and new.program_id is null) or p.role='administrador' or exists(
        select 1 from public.program_members m where m.user_id=p.id and m.program_id=new.program_id)))) then
    raise exception 'Los copropietarios deben tener acceso al programa';
  end if;
  if new.assignee_id is not null and not exists(select 1 from public.profiles p
    where p.id=new.assignee_id and ((TG_TABLE_NAME='documents' and new.program_id is null)
      or p.role='administrador' or exists(select 1 from public.program_members m
        where m.user_id=p.id and m.program_id=new.program_id))) then
    raise exception 'El responsable debe tener acceso al programa';
  end if;
  new.updated_at=now();
  return new;
end;
$$;

create function private.validate_task_document() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.document_id is null then return new; end if;
  if TG_OP='UPDATE' then
    if new.document_id is not distinct from old.document_id then return new; end if;
  end if;
  if not private.can_read_item('document',new.document_id) then
    raise exception 'Documento no disponible';
  end if;
  return new;
end;
$$;
revoke all on function private.validate_task_document() from public,anon,authenticated;
create trigger validate_task_document before insert or update on public.tasks
  for each row execute function private.validate_task_document();

create or replace function public.save_document_workspace(
  p_id uuid,p_title text,p_content text,p_program_id uuid,p_cover_style text,p_task_ids uuid[],
  p_kind text default 'document',p_url text default '',p_assignee_id uuid default null
) returns public.documents language plpgsql security definer set search_path = '' as $$
declare saved public.documents; target record;
begin
  if auth.uid() is null then raise exception 'Se requiere una sesion'; end if;
  if p_id is null then
    if not (case when p_program_id is null then exists(
      select 1 from public.profiles where id=auth.uid() and role in ('administrador','operador'))
      else private.can_edit(p_program_id) end) then
      raise exception 'Sin permiso para guardar el documento';
    end if;
    insert into public.documents(title,content,program_id,cover_style,created_by,kind,url,assignee_id)
      values(p_title,p_content,p_program_id,p_cover_style,auth.uid(),p_kind,p_url,p_assignee_id) returning * into saved;
  else
    select * into saved from public.documents where id=p_id for update;
    if not found or not private.can_edit_item('document',p_id) then raise exception 'Sin permiso para guardar el documento'; end if;
  end if;
  if exists(select 1 from unnest(coalesce(p_task_ids,'{}'::uuid[])) u(id)
    where not exists(select 1 from public.tasks where id=u.id and private.can_read_item('task',id))) then
    raise exception 'Tarea no disponible';
  end if;
  -- Hidden existing links are absent from the caller's picker and must survive saves.
  for target in select * from public.tasks
    where document_id=saved.id or id=any(coalesce(p_task_ids,'{}'::uuid[])) order by id for update
  loop
    if target.document_id is not distinct from saved.id
      and not private.can_read_item('task',target.id) then continue; end if;
    if (target.document_id is not distinct from saved.id) <>
      (target.id=any(coalesce(p_task_ids,'{}'::uuid[]))) then
      if not private.can_edit_item('task',target.id) then raise exception 'Sin permiso para cambiar el vinculo de la tarea'; end if;
      update public.tasks set document_id=case when target.id=any(coalesce(p_task_ids,'{}'::uuid[]))
        then saved.id else null end where id=target.id;
    end if;
  end loop;
  update public.documents set title=p_title,content=p_content,program_id=p_program_id,
    cover_style=p_cover_style,kind=p_kind,url=p_url,assignee_id=p_assignee_id
    where id=saved.id returning * into saved;
  return saved;
end;
$$;

create table public.document_pins(
  user_id uuid not null references public.profiles(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  created_at timestamp not null default now(),
  primary key(user_id,document_id)
);
alter table public.document_pins enable row level security;
revoke all on public.document_pins from public,anon,authenticated;
grant select,insert,delete on public.document_pins to authenticated;
create policy document_pins_read on public.document_pins for select to authenticated
  using(user_id=auth.uid() and private.can_read_item('document',document_id));
create policy document_pins_insert on public.document_pins for insert to authenticated
  with check(user_id=auth.uid() and private.can_read_item('document',document_id));
create policy document_pins_delete on public.document_pins for delete to authenticated
  using(user_id=auth.uid());

commit;
