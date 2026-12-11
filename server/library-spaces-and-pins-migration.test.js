import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile, readdir} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';

test('Tema libre, readable cross-program links and personal pins', async t => {
  const pg = new PGlite();
  t.after(() => pg.close());
  await pg.exec(`
    create role anon; create role authenticated;
    create schema auth; create schema storage;
    create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}');
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
    $$;
    grant usage on schema auth,storage to authenticated,anon;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint);
    create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text);
    alter table storage.objects enable row level security;
    grant select,insert,delete on storage.objects to authenticated;
  `);
  await pg.exec(await readFile(new URL('../supabase/schema.sql',import.meta.url),'utf8'));
  const migrations = new URL('../supabase/migrations/',import.meta.url);
  for (const file of (await readdir(migrations)).filter(f => f.endsWith('.sql')).sort()) {
    await pg.exec(await readFile(new URL(file,migrations),'utf8'));
  }
  const [operator,other,reader,admin] = [11,12,13,14].map(n => `00000000-0000-0000-0000-${String(n).padStart(12,'0')}`);
  for (const id of [operator,other,reader,admin]) {
    await pg.query('insert into auth.users(id,email) values($1,$2)',[id,`${id}@test.local`]);
  }
  await pg.query("update profiles set role='operador' where id=$1",[operator]);
  await pg.query("update profiles set role='administrador' where id=$1",[admin]);
  const one = async (sql,args=[]) => (await pg.query(sql,args)).rows[0];
  const a = await one("insert into programs(name) values('A') returning id");
  const b = await one("insert into programs(name) values('B') returning id");
  for (const p of [a,b]) await pg.query('insert into program_members(program_id,user_id) values($1,$2)',[p.id,operator]);
  const login = async (id,role='authenticated') => {
    await pg.exec('reset role');
    await pg.query("select set_config('request.jwt.claim.sub',$1,false)",[id || '']);
    await pg.exec(`set role ${role}`);
  };
  const save = (id=null,program=null,tasks=[],assignee=null) => one(
    'select * from save_document_workspace($1,$2,$3,$4,$5,$6,$7,$8,$9)',
    [id,'Space','Body',program,'violet',tasks,'note','',assignee]);
  await login(operator);
  assert.equal((await pg.query('select id from profiles where id=$1',[other])).rows.length,1,'los perfiles del equipo son públicos para usuarios autenticados');
  const doc = await save(null,null,[],reader);
  await pg.query('update documents set co_owner_ids=$2 where id=$1',[doc.id,[other]]);
  await assert.rejects(pg.query('update documents set co_owner_ids=$2 where id=$1',[doc.id,[null]]),/copropietarios/);
  await assert.rejects(save(null,null,[], '00000000-0000-0000-0000-000000000099'),/responsable/);
  const programDoc = await save(null,a.id);
  const task = await one('insert into tasks(title,program_id,created_by,document_id) values($1,$2,$3,$4) returning *',
    ['Cross',b.id,operator,programDoc.id]);
  await save(doc.id,null,[task.id],reader);
  assert.equal((await one('select document_id from tasks where id=$1',[task.id])).document_id,doc.id);
  await assert.rejects(pg.query('insert into tasks(title,created_by) values($1,$2)',['No program',operator]),/not-null|row-level security/);
  await login(other);
  await assert.rejects(save(),/Sin permiso/);
  await assert.rejects(pg.query('insert into documents(title,created_by) values($1,$2)',['Denied',other]),/row-level security/);
  await assert.rejects(pg.query('update documents set visibility=$2 where id=$1',[doc.id,'public']),/Solo el creador/);
  await login(admin);
  const hidden = await save();
  const hiddenTask = await one('insert into tasks(title,program_id,created_by,document_id) values($1,$2,$3,$4) returning id',
    ['Hidden',a.id,admin,doc.id]);
  await login(operator);
  await assert.rejects(pg.query('update tasks set document_id=$2 where id=$1',[task.id,hidden.id]),/Documento no disponible/);
  await assert.rejects(save(doc.id,null,[hiddenTask.id]),/Tarea no disponible/);
  await assert.rejects(save(doc.id,null,['00000000-0000-0000-0000-000000000099']),/Tarea no disponible/);
  await save(doc.id,null,[task.id],reader);
  await login(admin);
  assert.equal((await one('select document_id from tasks where id=$1',[hiddenTask.id])).document_id,doc.id);
  await login(reader);
  const before = await one('select * from documents where id=$1',[doc.id]);
  await pg.query('insert into document_pins(user_id,document_id) values($1,$2)',[reader,doc.id]);
  assert.deepEqual(await one('select * from documents where id=$1',[doc.id]),before);
  await assert.rejects(pg.query('insert into document_pins(user_id,document_id) values($1,$2)',[operator,doc.id]),/row-level security/);
  await assert.rejects(pg.query('insert into document_pins(user_id,document_id) values($1,$2)',[reader,hidden.id]),/row-level security/);
  await assert.rejects(pg.query('update document_pins set created_at=now()'),/permission denied/);
  await login(operator);
  assert.equal((await pg.query('select * from document_pins')).rows.length,0);
  assert.equal((await pg.query('delete from document_pins returning *')).rows.length,0);
  await pg.query('update documents set assignee_id=null where id=$1',[doc.id]);
  await login(reader);
  assert.equal((await pg.query('select * from document_pins')).rows.length,0);
  assert.equal((await pg.query('select * from documents where id=$1',[doc.id])).rows.length,0);
  await login(admin);
  await pg.query('select delete_owned_item($1,$2)',['document',doc.id]);
  assert.equal((await pg.query('select * from document_pins')).rows.length,0);
  await login(null,'anon');
  await assert.rejects(pg.query('select * from document_pins'),/permission denied/);
});
