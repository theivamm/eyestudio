import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';

test('task status migration works without auth and is idempotent', async (t) => {
  const pg = new PGlite();
  t.after(() => pg.close());
  await pg.exec(`
    create role anon; create role authenticated;
    create schema auth; create schema storage;
    create table auth.users(id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    grant usage on schema auth, storage to authenticated;
    create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint);
    create table storage.objects(id uuid default gen_random_uuid(), bucket_id text, name text);
    alter table storage.objects enable row level security;
    grant select, insert, delete on storage.objects to authenticated;
  `);
  await pg.exec(await readFile(new URL('../supabase/schema.sql', import.meta.url), 'utf8'));
  const author = '00000000-0000-0000-0000-000000000001';
  const assignee = '00000000-0000-0000-0000-000000000002';
  await pg.query('insert into auth.users(id,email) values($1,$2),($3,$4)',
    [author, 'author@example.test', assignee, 'assignee@example.test']);
  await pg.exec("update profiles set role = 'administrador'");
  const {rows: [program]} = await pg.query("insert into programs(name) values('Migration') returning id");
  await pg.query("select set_config('request.jwt.claim.sub',$1,false)", [author]);
  const statuses = [
    ['Pendiente', 'Tarea solicitada'],
    ['En progreso', 'En proceso'],
    ['En revisi\u00f3n', 'Revisi\u00f3n'],
    ['Completada', 'Finalizado'],
  ];
  const expected = [];
  for (const [oldStatus, newStatus] of statuses) {
    const {rows: [task]} = await pg.query(`
      insert into tasks(program_id,title,status,assignee_id,created_by)
      values($1,$2,$3,$4,$5) returning id,assignee_id`,
    [program.id, oldStatus, oldStatus, assignee, author]);
    expected.push({...task, status: newStatus});
  }
  expected.sort((a, b) => a.id.localeCompare(b.id));
  const notifications = (await pg.query('select * from notifications order by id')).rows;
  assert.equal(notifications.length, 4, 'seed assignments exercise the notification trigger');
  await pg.exec("reset role; select set_config('request.jwt.claim.sub','',false)");
  assert.equal((await pg.query('select auth.uid() as uid')).rows[0].uid, null);

  const migration = await readFile(
    new URL('../supabase/migrations/20261209_editorial_task_statuses.sql', import.meta.url), 'utf8');
  for (let run = 1; run <= 2; run++) {
    await pg.exec(migration);
    assert.deepEqual((await pg.query('select id,assignee_id,status from tasks order by id')).rows,
      expected, `run ${run} converts statuses and preserves assignments`);
    assert.deepEqual((await pg.query('select * from notifications order by id')).rows,
      notifications, `run ${run} produces no migration notifications`);
    assert.deepEqual((await pg.query(`
      select tgname,tgenabled from pg_trigger
      where tgrelid = 'public.tasks'::regclass and tgname in ('validate_task','notify_task')
      order by tgname`)).rows, [
      {tgname: 'notify_task', tgenabled: 'O'},
      {tgname: 'validate_task', tgenabled: 'O'},
    ], `run ${run} restores both application triggers`);
    // Keep the schema-owner role so RLS cannot hide a disabled validation trigger.
    await assert.rejects(pg.query("update tasks set title = 'Unauthenticated' where id=$1",
      [expected[0].id]), /Se requiere una sesi\u00f3n/);
  }
});
