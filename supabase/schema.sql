-- EY! Streaming: esquema inicial. Ejecutar una vez en un proyecto Supabase vacío.
-- No incluye datos de demostración ni concede acceso automático a programas.
begin;
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;
create table public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 email text not null, full_name text not null default '', avatar_key text check(avatar_key is null or avatar_key in ('3ddd_01.png','3ddd_05.png','3ddd_04.png','no_comments_12.png','no_comments_13.png','upstream_01.png','upstream_09.png','upstream_10.png','upstream_11.png','upstream_12.png','teamwork_01.png','cranks.png')),
 role text not null default 'usuario' check(role in ('administrador','operador','usuario')),
 created_at timestamptz not null default now()
);
create table public.programs (
 id uuid primary key default gen_random_uuid(), name text not null check(length(trim(name)) between 1 and 100),
 description text not null default '', color text not null default '#b9a3ee' check(color ~ '^#[a-fA-F0-9]{6}$'),
 brand_notes text not null default '', created_at timestamptz not null default now()
);
create table public.program_members (
 id uuid primary key default gen_random_uuid(), program_id uuid not null references public.programs(id) on delete cascade,
 user_id uuid not null references public.profiles(id) on delete cascade, unique(program_id,user_id)
);
create table public.documents (
 id uuid primary key default gen_random_uuid(), program_id uuid not null references public.programs(id) on delete cascade,
 title text not null check(length(trim(title)) between 1 and 180),content text not null default '',
 created_by uuid not null references public.profiles(id),created_at timestamptz not null default now(),updated_at timestamptz not null default now(), unique(id,program_id)
);
create table public.tasks (
 id uuid primary key default gen_random_uuid(), program_id uuid not null references public.programs(id) on delete cascade,
 title text not null check(length(trim(title)) between 1 and 180),description text not null default '',
 status text not null default 'Pendiente' check(status in ('Pendiente','En progreso','En revisión','Completada')),
 priority text not null default 'Media' check(priority in ('Baja','Media','Alta')),
 assignee_id uuid references public.profiles(id),document_id uuid, due_at timestamptz,links text[] not null default '{}',
 kanban_order double precision not null default (extract(epoch from clock_timestamp())),completed_at timestamptz,
 completed_reels integer not null default 0 check(completed_reels>=0),completed_segments integer not null default 0 check(completed_segments>=0),archived_at timestamptz,
 created_by uuid not null references public.profiles(id),created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
 unique(id,program_id),foreign key(document_id,program_id) references public.documents(id,program_id)
);
create table public.assets (
 id uuid primary key default gen_random_uuid(),program_id uuid not null references public.programs(id) on delete cascade,
 task_id uuid,name text not null,path text not null unique,kind text not null check(kind in ('Material','Logo','Media kit','Referencia')),
 created_by uuid not null references public.profiles(id), created_at timestamptz not null default now(),
 foreign key(task_id,program_id) references public.tasks(id,program_id) on delete cascade,
 check(split_part(path,'/',1)=program_id::text)
);
create table public.notifications (
 id uuid primary key default gen_random_uuid(),user_id uuid not null references public.profiles(id) on delete cascade,
 task_id uuid references public.tasks(id) on delete set null,title text not null,read_at timestamptz,archived_at timestamptz,created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
alter table public.programs enable row level security;
alter table public.program_members enable row level security;
alter table public.documents enable row level security;
alter table public.tasks enable row level security;
alter table public.assets enable row level security;
alter table public.notifications enable row level security;
-- Private authorization helpers avoid policy recursion. They only expose boolean decisions
-- for the authenticated caller; role membership cannot be written by that caller.
create function private.is_admin() returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(select 1 from public.profiles where id=auth.uid() and role='administrador');
$$;
create function private.can_read(pid uuid) returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and (private.is_admin() or exists(select 1 from public.program_members where program_id=pid and user_id=auth.uid()));
$$;
create function private.can_edit(pid uuid) returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and (private.is_admin() or (private.can_read(pid) and exists(select 1 from public.profiles where id=auth.uid() and role='operador')));
$$;
create function private.can_see_profile(uid uuid) returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and (auth.uid()=uid or private.is_admin() or exists(select 1 from public.program_members a join public.program_members b on a.program_id=b.program_id where a.user_id=auth.uid() and b.user_id=uid));
$$;
revoke all on function private.is_admin(),private.can_read(uuid),private.can_edit(uuid),private.can_see_profile(uuid) from public;
grant execute on function private.is_admin(),private.can_read(uuid),private.can_edit(uuid),private.can_see_profile(uuid) to authenticated;
create policy profiles_read on public.profiles for select to authenticated using(auth.uid() is not null);
create policy profiles_admin on public.profiles for update to authenticated using(private.is_admin()) with check(private.is_admin());
create policy programs_read on public.programs for select to authenticated using(private.can_read(id));
create policy programs_insert on public.programs for insert to authenticated with check(private.is_admin());
create policy programs_update on public.programs for update to authenticated using(private.can_edit(id)) with check(private.can_edit(id));
create policy members_read on public.program_members for select to authenticated using(private.can_read(program_id));
create policy members_admin on public.program_members for all to authenticated using(private.is_admin()) with check(private.is_admin());
create policy documents_read on public.documents for select to authenticated using(private.can_read(program_id));
create policy documents_insert on public.documents for insert to authenticated with check(private.can_edit(program_id) and created_by=auth.uid());
create policy documents_update on public.documents for update to authenticated using(private.can_edit(program_id)) with check(private.can_edit(program_id));
create policy tasks_read on public.tasks for select to authenticated using(private.can_read(program_id));
create policy tasks_insert on public.tasks for insert to authenticated with check(private.can_edit(program_id) and created_by=auth.uid());
create policy tasks_update on public.tasks for update to authenticated using(private.can_edit(program_id)) with check(private.can_edit(program_id));
create policy assets_read on public.assets for select to authenticated using(private.can_read(program_id));
create policy assets_insert on public.assets for insert to authenticated with check(private.can_edit(program_id) and created_by=auth.uid());
create policy notifications_read on public.notifications for select to authenticated using(user_id=auth.uid() and (task_id is null or exists(select 1 from public.tasks t where t.id=task_id)));
create policy notifications_update on public.notifications for update to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
revoke all on public.profiles,public.programs,public.program_members,public.documents,public.tasks,public.assets,public.notifications from anon,authenticated;
grant select on public.profiles,public.programs,public.program_members,public.documents,public.tasks,public.assets,public.notifications to authenticated;
grant insert on public.programs,public.program_members,public.documents,public.tasks,public.assets to authenticated;
grant update on public.programs,public.documents,public.tasks to authenticated;
grant update(role) on public.profiles to authenticated;
grant update(read_at,archived_at) on public.notifications to authenticated;
grant delete on public.program_members to authenticated;
-- Trigger only: creates a minimum-privilege profile for an Auth user.
create function private.handle_new_user() returns trigger language plpgsql security definer set search_path='' as $$
 begin
 insert into public.profiles(id,email,full_name) values(new.id,coalesce(new.email,''),coalesce(new.raw_user_meta_data->>'full_name',''));
 return new;
 end;
$$;
revoke all on function private.handle_new_user() from public;
create trigger on_auth_user_created after insert on auth.users for each row execute function private.handle_new_user();
create function public.set_profile_avatar(p_avatar_key text) returns public.profiles language plpgsql security definer set search_path='' as $$
 declare updated public.profiles;
 begin
 if auth.uid() is null then raise exception 'Se requiere una sesión'; end if;
 update public.profiles set avatar_key=p_avatar_key where id=auth.uid() returning * into updated;
 if updated.id is null then raise exception 'Perfil no encontrado'; end if;
 return updated;
 end;
$$;
revoke all on function public.set_profile_avatar(text) from public;
grant execute on function public.set_profile_avatar(text) to authenticated;
create function public.get_profile_task_stats(p_user_id uuid) returns jsonb language sql stable security definer set search_path='' as $$
 with assigned as (select * from public.tasks where assignee_id=p_user_id),
 status_counts as (select coalesce(jsonb_object_agg(status,amount),'{}'::jsonb) value from (select status,count(*) amount from assigned where archived_at is null group by status) grouped)
 select case when auth.uid() is null then null else jsonb_build_object(
  'total_tasks',(select count(*) from assigned where archived_at is null),
  'archived_tasks',(select count(*) from assigned where archived_at is not null),
  'by_status',(select value from status_counts),
  'completed_today',(select count(*) from assigned where completed_at>=date_trunc('day',now())),
  'completed_week',(select count(*) from assigned where completed_at>=date_trunc('week',now())),
  'completed_month',(select count(*) from assigned where completed_at>=date_trunc('month',now())),
  'total_reels',(select coalesce(sum(completed_reels),0) from assigned where completed_at is not null),
  'total_segments',(select coalesce(sum(completed_segments),0) from assigned where completed_at is not null)
 ) end;
$$;
revoke all on function public.get_profile_task_stats(uuid) from public,anon;
grant execute on function public.get_profile_task_stats(uuid) to authenticated;
create function private.validate_task() returns trigger language plpgsql security definer set search_path='' as $$
 begin
 if auth.uid() is null then raise exception 'Se requiere una sesión'; end if;
 if new.assignee_id is not null and not exists(select 1 from public.profiles p where p.id=new.assignee_id and (p.role='administrador' or exists(select 1 from public.program_members m where m.user_id=p.id and m.program_id=new.program_id))) then
 raise exception 'El responsable debe tener acceso al programa'; end if;
 new.updated_at=now();return new;
 end;
$$;
revoke all on function private.validate_task() from public;
create trigger validate_task before insert or update on public.tasks for each row execute function private.validate_task();
create function private.notify_task() returns trigger language plpgsql security definer set search_path='' as $$
 begin
 if auth.uid() is null then raise exception 'Se requiere una sesión'; end if;
 if new.assignee_id is not null then
 if TG_OP='INSERT' then
 insert into public.notifications(user_id,task_id,title) values(new.assignee_id,new.id,'Te asignaron: '||new.title);
 elsif new.assignee_id is distinct from old.assignee_id or new.status is distinct from old.status then
 insert into public.notifications(user_id,task_id,title) values(new.assignee_id,new.id,new.title||' · '||new.status);
 end if;end if;return new;
 end;
$$;
revoke all on function private.notify_task() from public;
create trigger notify_task after insert or update on public.tasks for each row execute function private.notify_task();
create index tasks_program_due on public.tasks(program_id,due_at);
create index tasks_assignee on public.tasks(assignee_id);
create index members_user on public.program_members(user_id);
create index documents_program on public.documents(program_id);
create index assets_program on public.assets(program_id);
create index notifications_user on public.notifications(user_id,created_at desc);
insert into storage.buckets(id,name,public,file_size_limit) values('materials','materials',false,20971520);
create policy materials_read on storage.objects for select to authenticated using(bucket_id='materials' and exists(select 1 from public.programs p where p.id::text=split_part(storage.objects.name,'/',1) and private.can_read(p.id)));
create policy materials_insert on storage.objects for insert to authenticated with check(bucket_id='materials' and exists(select 1 from public.programs p where p.id::text=split_part(storage.objects.name,'/',1) and private.can_edit(p.id)));
create policy materials_delete on storage.objects for delete to authenticated using(bucket_id='materials' and exists(select 1 from public.programs p where p.id::text=split_part(storage.objects.name,'/',1) and private.can_edit(p.id)));
commit;
-- Optional: enable Realtime for tasks, notifications and documents in the dashboard.
-- The client also refreshes each minute when Realtime is not enabled.


