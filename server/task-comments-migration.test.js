import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';

test('task comments enforce access, validate mentions and notify distinct recipients', async (t) => {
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
  for (const file of ['schema.sql', 'migrations/20260508_task_fields_and_programs.sql',
    'migrations/20261210_task_comments_and_attachments.sql']) {
    await pg.exec(await readFile(new URL(`../supabase/${file}`, import.meta.url), 'utf8'));
  }
  const [author, member, admin, outsider] = [1, 2, 3, 4].map(n =>
    `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`);
  for (const id of [author, member, admin, outsider]) {
    await pg.query('insert into auth.users(id,email) values($1,$2)', [id, `${id}@example.test`]);
  }
  await pg.query("update profiles set role='administrador' where id=$1", [admin]);
  const {rows: [program]} = await pg.query("insert into programs(name) values('Comments') returning id");
  await pg.query('insert into program_members(program_id,user_id) values($1,$2),($1,$3)',
    [program.id, author, member]);
  await pg.query("select set_config('request.jwt.claim.sub',$1,false)", [admin]);
  const {rows: [task]} = await pg.query(`insert into tasks(program_id,title,created_by)
    values($1,'Editorial task',$2) returning id,attachments`, [program.id, admin]);
  assert.deepEqual(task.attachments, []);
  const login = async (id) => {
    await pg.exec('reset role');
    await pg.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
    await pg.exec('set role authenticated');
  };
  const comment = (writer, mentions = [], body = 'Please review') => pg.query(`
    insert into task_comments(task_id,author_id,body,mentioned_user_ids)
    values($1,$2,$3,$4) returning *`, [task.id, writer, body, mentions]);
  await login(author);
  assert.equal((await pg.query('select private.can_edit($1) as allowed', [program.id])).rows[0].allowed, false);
  const {rows: [created]} = await comment(author, [author, member, member, admin]);
  assert.deepEqual(created.mentioned_user_ids, [author, member, admin]);
  assert.ok(created.id && created.created_at);
  await assert.rejects(comment(member), /row-level security/);
  await assert.rejects(comment(author, [outsider]), /must have access/);
  await assert.rejects(comment(author, [null]), /must have access/);
  await assert.rejects(comment(author, ['00000000-0000-0000-0000-000000000099']), /must have access/);
  await assert.rejects(comment(author, Array(101).fill(member)), /Too many/);
  await assert.rejects(comment(author, [], '   '), /check constraint/);
  await assert.rejects(comment(author, [], 'x'.repeat(10001)), /check constraint/);
  await pg.exec('reset role');
  assert.deepEqual((await pg.query('select user_id,task_id,title from notifications order by user_id')).rows,
    [member, admin].map(user_id => ({user_id, task_id: task.id, title: 'Te mencionaron en: Editorial task'})));
  await login(member);
  assert.equal((await pg.query('select * from task_comments')).rows.length, 1);
  await comment(member);
  await assert.rejects(pg.query("update task_comments set body='Changed'"), /permission denied/);
  await assert.rejects(pg.query('delete from task_comments'), /permission denied/);
  await login(outsider);
  assert.equal((await pg.query('select * from task_comments')).rows.length, 0);
  await assert.rejects(comment(outsider), /row-level security/);
  await login(admin);
  assert.equal((await pg.query('select * from task_comments')).rows.length, 2);
  await comment(admin);
  const attachments = [{name: 'Brief.pdf', url: 'https://example.test/brief.pdf'}];
  await pg.query('update tasks set attachments=$1 where id=$2', [JSON.stringify(attachments), task.id]);
  assert.deepEqual((await pg.query('select attachments from tasks where id=$1', [task.id])).rows[0].attachments,
    attachments);
  for (const invalid of ['{}', 'null', '"file"', '1']) {
    await assert.rejects(pg.query('update tasks set attachments=$1 where id=$2', [invalid, task.id]), /check constraint/);
  }
  await assert.rejects(pg.query('update tasks set attachments=null where id=$1', [task.id]), /not-null constraint/);
  await pg.exec('reset role; set role anon');
  await assert.rejects(pg.query('select * from task_comments'), /permission denied/);
});
