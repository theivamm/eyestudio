import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';

test('document workspace saves content and task links atomically', async (t) => {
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
  for (const file of ['schema.sql', 'migrations/20261208_document_workspace.sql']) {
    await pg.exec(await readFile(new URL(`../supabase/${file}`, import.meta.url), 'utf8'));
  }
  const author = '00000000-0000-0000-0000-000000000001';
  const editor = '00000000-0000-0000-0000-000000000002';
  await pg.query('insert into auth.users(id,email) values($1,$2),($3,$4)',
    [author, 'author@example.test', editor, 'editor@example.test']);
  await pg.exec("update profiles set role = 'administrador'");
  const {rows: programs} = await pg.query("insert into programs(name) values('A'),('B') returning id");
  const a = programs[0].id;
  const b = programs[1].id;
  await pg.query("select set_config('request.jwt.claim.sub',$1,false)", [author]);
  const {rows: tasks} = await pg.query(`
    insert into tasks(program_id,title,created_by) values($1,'First',$3),($1,'Second',$3),($2,'Other program',$3)
    returning id`, [a, b, author]);
  const login = async (id) => {
    await pg.exec('reset role');
    await pg.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
    await pg.exec('set role authenticated');
  };
  const save = async (id, title, content, taskIds) => (await pg.query(
    'select * from save_document_workspace($1,$2,$3,$4,$5,$6::uuid[])',
    [id, title, content, a, 'paper', taskIds])).rows[0];
  const links = async () => (await pg.query('select id, document_id from tasks order by id')).rows;

  await login(author);
  const doc = await save(null, 'Created', '<p>Original</p>', [tasks[0].id, tasks[1].id]);
  assert.equal(doc.created_by, author);
  assert.equal(doc.content, '<p>Original</p>');
  assert.equal(doc.cover_style, 'paper');
  assert.deepEqual((await links()).filter(row => row.document_id === doc.id).map(row => row.id).sort(),
    [tasks[0].id, tasks[1].id].sort());

  await login(editor);
  const updated = await save(doc.id, 'Updated', '<p>Edited</p>', [tasks[1].id]);
  assert.equal(updated.created_by, author, 'updates preserve the original author');
  assert.equal(updated.title, 'Updated');
  assert.equal(updated.content, '<p>Edited</p>');
  const beforeLinks = await links();
  assert.equal(beforeLinks.find(row => row.id === tasks[0].id).document_id, null);
  assert.equal(beforeLinks.find(row => row.id === tasks[1].id).document_id, doc.id);

  await assert.rejects(save(doc.id, 'Must roll back', '<p>Must not persist</p>',
    [tasks[0].id, tasks[2].id]), /No se pudieron vincular todas las tareas/);
  assert.deepEqual((await pg.query('select * from documents where id=$1', [doc.id])).rows[0], updated,
    'failed linking rolls back all document changes');
  assert.deepEqual(await links(), beforeLinks, 'failed linking restores previous task links');

  await save(doc.id, 'Unlinked', '<p>Final</p>', []);
  assert.ok((await links()).every(row => row.document_id === null), 'empty selection unlinks all tasks');
});
