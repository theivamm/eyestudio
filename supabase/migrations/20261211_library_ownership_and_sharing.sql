begin;

alter table public.tasks
  add column co_owner_ids uuid[] not null default '{}',
  add column visibility text not null default 'private' check (visibility in ('private','public')),
  add column public_token uuid not null default gen_random_uuid() unique;
alter table public.documents
  add column co_owner_ids uuid[] not null default '{}',
  add column visibility text not null default 'private' check (visibility in ('private','public')),
  add column public_token uuid not null default gen_random_uuid() unique,
  add column kind text not null default 'document' check (kind in ('document','link','note')),
  add column url text not null default '' check (length(url) <= 8192),
  add column assignee_id uuid references public.profiles(id),
  add constraint documents_link_url check (kind <> 'link' or url ~* '^https?://[^[:space:]/?#]+[^[:space:]]*$');

create function private.can_edit_item(p_kind text, p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and (private.is_admin() or
    exists(select 1 from public.tasks where p_kind='task' and id=p_id
      and (created_by=auth.uid() or auth.uid()=any(co_owner_ids))) or
    exists(select 1 from public.documents where p_kind='document' and id=p_id
      and (created_by=auth.uid() or auth.uid()=any(co_owner_ids))));
$$;
create function private.can_read_item(p_kind text, p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and (private.can_edit_item(p_kind,p_id) or
    exists(select 1 from public.tasks where p_kind='task' and id=p_id and assignee_id=auth.uid()) or
    exists(select 1 from public.documents where p_kind='document' and id=p_id and assignee_id=auth.uid()));
$$;
revoke all on function private.can_edit_item(text,uuid), private.can_read_item(text,uuid) from public,anon;
grant execute on function private.can_edit_item(text,uuid), private.can_read_item(text,uuid) to authenticated;

drop policy assets_read on public.assets;
drop policy assets_insert on public.assets;
create policy assets_read on public.assets for select to authenticated
  using(case when task_id is null then private.can_read(program_id)
    else private.can_read_item('task',task_id) end);
create policy assets_insert on public.assets for insert to authenticated
  with check(created_by=auth.uid() and case when task_id is null then private.can_edit(program_id)
    else private.can_edit_item('task',task_id) end);

-- Resolve paths outside asset RLS so hidden registrations cannot look like orphan uploads.
create function private.can_read_material(p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and exists(select 1 from public.assets a where a.path=p_path
    and case when a.task_id is null then private.can_read(a.program_id)
      else private.can_read_item('task',a.task_id) end);
$$;
create function private.can_delete_material(p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and case
    when exists(select 1 from public.assets where path=p_path) then
      exists(select 1 from public.assets a where a.path=p_path
        and case when a.task_id is null then private.can_edit(a.program_id)
          else private.can_edit_item('task',a.task_id) end)
    else exists(select 1 from public.programs p
      where p.id::text=split_part(p_path,'/',1) and private.can_edit(p.id))
    end;
$$;
revoke all on function private.can_read_material(text),private.can_delete_material(text) from public,anon;
grant execute on function private.can_read_material(text),private.can_delete_material(text) to authenticated;
drop policy materials_read on storage.objects;
drop policy materials_delete on storage.objects;
create policy materials_read on storage.objects for select to authenticated
  using(bucket_id='materials' and private.can_read_material(name));
create policy materials_delete on storage.objects for delete to authenticated
  using(bucket_id='materials' and private.can_delete_material(name));

drop policy task_comments_read on public.task_comments;
drop policy task_comments_insert on public.task_comments;
create policy task_comments_read on public.task_comments for select to authenticated
  using(private.can_read_item('task',task_id));
create policy task_comments_insert on public.task_comments for insert to authenticated
  with check(auth.uid() is not null and author_id=auth.uid() and private.can_read_item('task',task_id));

create or replace function private.validate_task_comment() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if cardinality(new.mentioned_user_ids)>100 then
    raise exception 'No se pueden mencionar mas de 100 personas';
  end if;
  if exists(select 1 from unnest(new.mentioned_user_ids) u(id) where not exists(
    select 1 from public.profiles p join public.tasks t on t.id=new.task_id
    where p.id=u.id and (p.role='administrador' or p.id=t.created_by
      or p.id=any(t.co_owner_ids) or p.id=t.assignee_id))) then
    raise exception 'Las personas mencionadas deben tener acceso a la tarea';
  end if;
  new.mentioned_user_ids=array(select distinct id from unnest(new.mentioned_user_ids) u(id) order by id);
  return new;
end;
$$;

create or replace function private.notify_task_comment() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications(user_id,task_id,title)
  select p.id,t.id,'Te mencionaron en: ' || t.title
  from public.tasks t cross join public.profiles p
  where t.id=new.task_id and p.id=any(new.mentioned_user_ids) and p.id<>new.author_id
    and (p.role='administrador' or p.id=t.created_by or p.id=any(t.co_owner_ids) or p.id=t.assignee_id);
  return new;
end;
$$;

create or replace function private.can_see_profile(uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and (auth.uid()=uid or private.is_admin() or
    exists(select 1 from public.program_members a join public.program_members b using(program_id)
      where a.user_id=auth.uid() and b.user_id=uid) or
    exists(select 1 from public.tasks t where private.can_read_item('task',t.id)
      and (t.created_by=uid or uid=any(t.co_owner_ids) or t.assignee_id=uid)) or
    exists(select 1 from public.documents d where private.can_read_item('document',d.id)
      and (d.created_by=uid or uid=any(d.co_owner_ids) or d.assignee_id=uid)));
$$;

drop policy tasks_read on public.tasks;
drop policy tasks_update on public.tasks;
drop policy documents_read on public.documents;
drop policy documents_update on public.documents;
create policy tasks_read on public.tasks for select to authenticated
  using(created_by=auth.uid() or auth.uid()=any(co_owner_ids) or assignee_id=auth.uid() or private.is_admin());
create policy tasks_update on public.tasks for update to authenticated
  using(private.can_edit_item('task',id)) with check(private.can_edit_item('task',id));
create policy documents_read on public.documents for select to authenticated
  using(created_by=auth.uid() or auth.uid()=any(co_owner_ids) or assignee_id=auth.uid() or private.is_admin());
create policy documents_update on public.documents for update to authenticated
  using(private.can_edit_item('document',id)) with check(private.can_edit_item('document',id));

create function private.guard_library_item() returns trigger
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
    if new.program_id is distinct from old.program_id and not private.can_edit(new.program_id) then
      raise exception 'No tenes permiso para mover el elemento a este programa';
    end if;
    if old.visibility='private' and new.visibility='public' then new.public_token=gen_random_uuid(); end if;
  end if;
  if exists(select 1 from unnest(new.co_owner_ids) u(id) where not exists(
    select 1 from public.profiles p where p.id=u.id and (p.role='administrador' or exists(
      select 1 from public.program_members m where m.user_id=p.id and m.program_id=new.program_id)))) then
    raise exception 'Los copropietarios deben tener acceso al programa';
  end if;
  if new.assignee_id is not null and not exists(select 1 from public.profiles p
    where p.id=new.assignee_id and (p.role='administrador' or exists(select 1 from public.program_members m
      where m.user_id=p.id and m.program_id=new.program_id))) then
    raise exception 'El responsable debe tener acceso al programa';
  end if;
  new.updated_at=now();
  return new;
end;
$$;
revoke all on function private.guard_library_item() from public,anon,authenticated;
create trigger guard_library_item before insert or update on public.tasks
  for each row execute function private.guard_library_item();
create trigger guard_library_item before insert or update on public.documents
  for each row execute function private.guard_library_item();

-- No table DELETE grant: the RPC is the single atomic deletion path.
revoke delete on public.tasks,public.documents from authenticated,anon;
create function public.delete_owned_item(p_kind text,p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_kind not in ('task','document') or p_kind is null then raise exception 'Tipo de elemento no valido'; end if;
  if p_kind='task' then
    perform 1 from public.tasks where id=p_id for update;
  else
    perform 1 from public.documents where id=p_id for update;
  end if;
  if not found or not private.can_edit_item(p_kind,p_id) then raise exception 'Elemento no disponible o sin permiso'; end if;
  if p_kind='task' then
    delete from public.tasks where id=p_id;
  else
    update public.tasks set document_id=null where document_id=p_id;
    delete from public.documents where id=p_id;
  end if;
end;
$$;
revoke all on function public.delete_owned_item(text,uuid) from public,anon;
grant execute on function public.delete_owned_item(text,uuid) to authenticated;

drop function public.save_document_workspace(uuid,text,text,uuid,text,uuid[]);
create function public.save_document_workspace(
  p_id uuid,p_title text,p_content text,p_program_id uuid,p_cover_style text,p_task_ids uuid[],
  p_kind text default 'document',p_url text default '',p_assignee_id uuid default null
) returns public.documents language plpgsql security definer set search_path = '' as $$
declare saved public.documents; target record;
begin
  if auth.uid() is null then raise exception 'Se requiere una sesion'; end if;
  if p_id is null then
    if not private.can_edit(p_program_id) then raise exception 'Sin permiso para guardar el documento'; end if;
    insert into public.documents(title,content,program_id,cover_style,created_by,kind,url,assignee_id)
      values(p_title,p_content,p_program_id,p_cover_style,auth.uid(),p_kind,p_url,p_assignee_id) returning * into saved;
  else
    select * into saved from public.documents where id=p_id for update;
    if not found or not private.can_edit_item('document',p_id) then raise exception 'Sin permiso para guardar el documento'; end if;
  end if;
  -- Hidden existing links are not represented in the caller's task picker.
  for target in select * from public.tasks
    where document_id=saved.id or id=any(coalesce(p_task_ids,'{}'::uuid[])) order by id for update
  loop
    if target.document_id is not distinct from saved.id
      and not private.can_read_item('task',target.id) then continue; end if;
    if target.id=any(coalesce(p_task_ids,'{}'::uuid[])) and target.program_id<>p_program_id then
      raise exception 'La tarea debe pertenecer al mismo programa';
    end if;
    if (target.document_id is not distinct from saved.id) <>
      (target.id=any(coalesce(p_task_ids,'{}'::uuid[]))) then
      if not private.can_edit_item('task',target.id) then raise exception 'Sin permiso para cambiar el vinculo de la tarea'; end if;
      update public.tasks set document_id=case when target.id=any(coalesce(p_task_ids,'{}'::uuid[]))
        then saved.id else null end where id=target.id;
    end if;
  end loop;
  if exists(select 1 from unnest(coalesce(p_task_ids,'{}'::uuid[])) u(id)
    where not exists(select 1 from public.tasks where id=u.id and program_id=p_program_id)) then
    raise exception 'Tarea no disponible';
  end if;
  update public.documents set title=p_title,content=p_content,program_id=p_program_id,
    cover_style=p_cover_style,kind=p_kind,url=p_url,assignee_id=p_assignee_id
    where id=saved.id returning * into saved;
  return saved;
end;
$$;
revoke all on function public.save_document_workspace(uuid,text,text,uuid,text,uuid[],text,text,uuid) from public,anon;
grant execute on function public.save_document_workspace(uuid,text,text,uuid,text,uuid[],text,text,uuid) to authenticated;

create function public.get_public_item(p_kind text,p_token uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case p_kind
    when 'task' then (select jsonb_strip_nulls(jsonb_build_object(
      'type','task','title',t.title,'body',t.description,'cover',t.cover_url,
      'status',t.status,'priority',t.priority,'due_at',t.due_at,'task_type',t.task_type,
      'links',t.links,'attachments',t.attachments,'creator_name',p.full_name,
      'document',(select jsonb_build_object('type','document','kind',d.kind,'title',d.title,
        'body',d.content,'cover',d.cover_style,'url',d.url,'creator_name',dp.full_name)
        from public.documents d join public.profiles dp on dp.id=d.created_by
        where d.id=t.document_id and d.visibility='public')))
      from public.tasks t join public.profiles p on p.id=t.created_by
      where t.public_token=p_token and t.visibility='public')
    when 'document' then (select jsonb_build_object('type','document','kind',d.kind,
      'title',d.title,'body',d.content,'cover',d.cover_style,'url',d.url,'creator_name',p.full_name)
      from public.documents d join public.profiles p on p.id=d.created_by
      where d.public_token=p_token and d.visibility='public')
    else null end;
$$;
revoke all on function public.get_public_item(text,uuid) from public;
grant execute on function public.get_public_item(text,uuid) to anon,authenticated;

commit;
