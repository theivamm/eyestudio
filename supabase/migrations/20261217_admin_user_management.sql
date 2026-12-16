-- EY! Streaming: permisos de gestión de usuarios para el super administrador.
-- Ejecutar en Supabase SQL Editor si el panel de superadmin no puede leer/crear/eliminar usuarios.

-- Política para que cualquier autenticado pueda leer perfiles
DROP POLICY IF EXISTS profiles_read ON public.profiles;
CREATE POLICY profiles_read ON public.profiles FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL);

-- Política para que el administrador pueda actualizar cualquier perfil (rol, etc.)
DROP POLICY IF EXISTS profiles_admin ON public.profiles;
CREATE POLICY profiles_admin ON public.profiles FOR UPDATE TO authenticated USING (private.is_admin()) WITH CHECK (private.is_admin());

-- Conceder permisos de actualización de rol a autenticados
GRANT UPDATE(role) ON public.profiles TO authenticated;

-- Asegurar función y trigger de creación de perfil (idempotente)
DROP FUNCTION IF EXISTS private.handle_new_user() CASCADE;
CREATE FUNCTION private.handle_new_user() RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $body$
BEGIN
  INSERT INTO public.profiles(id, email, full_name)
  VALUES (new.id, coalesce(new.email,''), coalesce(new.raw_user_meta_data->>'full_name',''));
  RETURN new;
END;
$body$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION private.handle_new_user();

COMMIT;
