begin;

alter table public.profiles
  add column if not exists avatar_key text;

alter table public.profiles
  drop constraint if exists profiles_avatar_key_check;

alter table public.profiles
  add constraint profiles_avatar_key_check check (
    avatar_key is null or avatar_key in (
      '3ddd_01.png', '3ddd_05.png', '3ddd_04.png',
      'no_comments_12.png', 'no_comments_13.png',
      'upstream_01.png', 'upstream_09.png', 'upstream_10.png',
      'upstream_11.png', 'upstream_12.png', 'teamwork_01.png', 'cranks.png'
    )
  );

create or replace function public.set_profile_avatar(p_avatar_key text)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  updated public.profiles;
begin
  if auth.uid() is null then
    raise exception 'Se requiere una sesión';
  end if;

  update public.profiles
  set avatar_key = p_avatar_key
  where id = auth.uid()
  returning * into updated;

  if updated.id is null then
    raise exception 'Perfil no encontrado';
  end if;

  return updated;
end;
$$;

revoke all on function public.set_profile_avatar(text) from public;
grant execute on function public.set_profile_avatar(text) to authenticated;

commit;
