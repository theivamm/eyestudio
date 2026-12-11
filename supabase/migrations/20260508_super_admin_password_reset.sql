-- Super admin password reset support (operational)
-- This project uses the server endpoint /api/admin/users/:id/password with a Supabase service role key.
-- No schema changes are required for that flow.
-- Ensure the super admin Auth user exists for: mauroivanmedel@gmail.com
-- Optional: mark profile role as administrador if present.
begin;
update public.profiles
set role = 'administrador'
where lower(email) = lower('mauroivanmedel@gmail.com');
commit;
