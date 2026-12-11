import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile, readdir} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';

test('library ownership, token sharing and atomic workspace operations', async t => {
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
  await pg.exec(await readFile(new URL('../supabase/schema.sql', import.meta.url), 'utf8'));
  const migrations = new URL('../supabase/migrations/', import.meta.url);
  for (const file of (await readdir(migrations)).filter(f => f.endsWith('.sql')).sort()) {
    await pg.exec(await readFile(new URL(file, migrations), 'utf8'));
  }
  const [creator, collaborator, assignee, member, outsider, admin] = [1,2,3,4,5,6].map(n =>
    `00000000-0000-0000-0000-${String(n).padStart(12,'0')}`);
  for (const id of [creator,collaborator,assignee,member,outsider,admin]) {
    await pg.query('insert into auth.users(id,email) values($1,$2)', [id, `${id}@secret.test`]);
  }
  await pg.query("update profiles set role='operador',full_name='Visible Creator' where id=$1", [creator]);
  await pg.query("update profiles set role='administrador' where id=$1", [admin]);
  const {rows:[program]} = await pg.query("insert into programs(name) values('Library') returning id");
  for (const id of [creator,collaborator,assignee,member]) {
    await pg.query('insert into program_members(program_id,user_id) values($1,$2)', [program.id,id]);
  }
  const login = async (id, role='authenticated') => {
    await pg.exec('reset role');
    await pg.query("select set_config('request.jwt.claim.sub',$1,false)", [id || '']);
    await pg.exec(`set role ${role}`);
  };
  const one = async (sql, args=[]) => (await pg.query(sql,args)).rows[0];
  const save = (id, tasks=[], kind='note', url='') => one(
    'select * from public.save_document_workspace($1,$2,$3,$4,$5,$6,$7,$8,$9)',
    [id,'Notebook','Private body',program.id,'violet',tasks,kind,url,assignee]);
  const share = (table,id,visibility) => one(`update ${table} set visibility=$2 where id=$1 returning public_token`, [id,visibility]);
  const publicItem = async (kind,token) => (await one('select public.get_public_item($1,$2) as item',[kind,token])).item;
  await login(creator);
  const doc = await save(null);
  const disposable = await save(null);
  const task = await one(`insert into tasks(program_id,title,created_by,assignee_id,document_id)
    values($1,'Task',$2,$3,$4) returning *`, [program.id,creator,assignee,doc.id]);
  assert.deepEqual(task.co_owner_ids, []);
  assert.equal(task.visibility,'private');
  for (const table of ['tasks','documents']) {
    const id = table==='tasks' ? task.id : doc.id;
    await pg.query(`update ${table} set co_owner_ids=$2 where id=$1`, [id,[collaborator]]);
    await assert.rejects(pg.query(`update ${table} set co_owner_ids=$2 where id=$1`, [id,[outsider]]), /acceso al programa/);
    await assert.rejects(pg.query(`update ${table} set co_owner_ids=$2 where id=$1`, [id,[null]]), /acceso al programa/);
    await assert.rejects(pg.query(`update ${table} set co_owner_ids=$2 where id=$1`,
      [id,['00000000-0000-0000-0000-000000000099']]), /acceso al programa/);
    await assert.rejects(pg.query(`update ${table} set created_by=$2 where id=$1`, [id,member]), /inmutables/);
    await assert.rejects(pg.query(`update ${table} set created_at=now()+interval '1 day' where id=$1`, [id]), /inmutables/);
  }
  await pg.exec('reset role');
  await pg.query("update profiles set role='usuario' where id=$1", [creator]);
  await login(creator);
  await pg.query("update tasks set title='Creator still edits' where id=$1", [task.id]);
  await pg.query("select delete_owned_item('document',$1)",[disposable.id]);
  await assert.rejects(save(null), /Sin permiso/);
  await login(collaborator);
  await pg.query("update tasks set description='Edited by coowner' where id=$1", [task.id]);
  await save(doc.id,[task.id]);
  for (const table of ['tasks','documents']) {
    const id = table==='tasks' ? task.id : doc.id;
    await assert.rejects(share(table,id,'public'), /Solo el creador/);
    await assert.rejects(pg.query(`update ${table} set public_token=gen_random_uuid() where id=$1`,[id]), /Solo el creador/);
    await assert.rejects(pg.query(`update ${table} set co_owner_ids=$2 where id=$1`,[id,[member]]), /Solo el creador/);
  }
  for (const user of [assignee,member,outsider]) {
    await login(user);
    assert.equal((await pg.query('select * from tasks')).rows.length,user===assignee ? 1 : 0);
    assert.equal((await pg.query('select * from documents')).rows.length,user===assignee ? 1 : 0);
    assert.equal((await pg.query("update tasks set title='Denied' returning id")).rows.length,0);
    assert.equal((await pg.query("update documents set title='Denied' returning id")).rows.length,0);
    await assert.rejects(pg.query("select delete_owned_item('task',$1)",[task.id]), /sin permiso/);
    await assert.rejects(pg.query("select delete_owned_item('document',$1)",[doc.id]), /sin permiso/);
    await assert.rejects(save(doc.id,[task.id]), /Sin permiso/);
  }
  await login(creator);
  const privatePath = `${program.id}/private-task.pdf`;
  const sharedPath = `${program.id}/program-logo.svg`;
  const orphanPath = `${program.id}/orphan-upload.pdf`;
  const deletablePath = `${program.id}/private-deletable.pdf`;
  const addAsset = (actor,path,taskId) => pg.query(`
    insert into assets(program_id,task_id,name,path,kind,created_by)
    values($1,$2,'Resource',$3,'Material',$4) returning id`,[program.id,taskId,path,actor]);
  // A creator demoted to usuario can still register resources on their own task.
  await addAsset(creator,privatePath,task.id);
  await assert.rejects(addAsset(creator,`${program.id}/not-program-editor`,null), /row-level security/);
  await login(collaborator);
  await addAsset(collaborator,deletablePath,task.id);
  await assert.rejects(addAsset(creator,`${program.id}/spoofed-author`,task.id), /row-level security/);
  await login(admin);
  await addAsset(admin,sharedPath,null);
  for (const path of [privatePath,sharedPath,orphanPath,deletablePath]) {
    await pg.query("insert into storage.objects(bucket_id,name) values('materials',$1)",[path]);
  }
  await pg.exec('reset role');
  await pg.query("insert into storage.objects(bucket_id,name) values('other',$1)",[privatePath]);
  for (const reader of [creator,collaborator,assignee,admin]) {
    await login(reader);
    assert.equal((await pg.query('select * from assets where path=$1',[privatePath])).rows.length,1);
    assert.equal((await pg.query("select * from storage.objects where bucket_id='materials' and name=$1",[privatePath])).rows.length,1);
    assert.equal((await pg.query("select * from storage.objects where bucket_id='other'")).rows.length,0);
    assert.equal((await pg.query('select * from storage.objects where name=$1',[orphanPath])).rows.length,0);
  }
  // A program editor must not mistake a hidden registered task file for an orphan.
  await pg.exec('reset role');
  await pg.query("update profiles set role='operador' where id=$1",[member]);
  await login(member);
  assert.equal((await pg.query('select * from assets where task_id=$1',[task.id])).rows.length,0);
  assert.equal((await pg.query('select * from storage.objects where name=$1',[privatePath])).rows.length,0);
  assert.equal((await one('select private.can_delete_material($1) as allowed',[privatePath])).allowed,false);
  assert.equal((await pg.query('delete from storage.objects where name=$1 returning name',[privatePath])).rows.length,0);
  await assert.rejects(addAsset(member,`${program.id}/unauthorized-task-file`,task.id), /row-level security/);
  assert.equal((await pg.query('select * from assets where path=$1',[sharedPath])).rows.length,1);
  assert.equal((await pg.query('select * from storage.objects where name=$1',[sharedPath])).rows.length,1);
  assert.equal((await one('select private.can_delete_material($1) as allowed',[orphanPath])).allowed,true);
  assert.equal((await pg.query('select * from storage.objects where name=$1',[orphanPath])).rows.length,0);
  await login(assignee);
  assert.equal((await one('select private.can_delete_material($1) as allowed',[privatePath])).allowed,false);
  assert.equal((await one('select private.can_delete_material($1) as allowed',[orphanPath])).allowed,false);
  assert.equal((await pg.query('delete from storage.objects where name=$1 returning name',[privatePath])).rows.length,0);
  await assert.rejects(addAsset(assignee,`${program.id}/assignee-file`,task.id), /row-level security/);
  for (const editor of [creator,collaborator]) {
    await login(editor);
    assert.equal((await one('select private.can_delete_material($1) as allowed',[privatePath])).allowed,true);
  }
  await login(collaborator);
  assert.equal((await pg.query('delete from storage.objects where name=$1 returning name',[deletablePath])).rows.length,1);
  await login(outsider);
  assert.equal((await pg.query('select * from assets')).rows.length,0);
  assert.equal((await pg.query('select * from storage.objects')).rows.length,0);
  await pg.exec('reset role');
  await pg.query("update profiles set role='usuario' where id=$1",[member]);
  await login(creator);
  const comment = (author, mentions=[]) => pg.query(`insert into task_comments(task_id,author_id,body,mentioned_user_ids)
    values($1,$2,'Review',$3) returning *`,[task.id,author,mentions]);
  const mentions = [creator,collaborator,assignee,admin,collaborator];
  const {rows:[createdComment]} = await comment(creator,mentions);
  assert.deepEqual(createdComment.mentioned_user_ids,[creator,collaborator,assignee,admin]);
  for (const invalid of [[member],[outsider],[null],['00000000-0000-0000-0000-000000000099']]) {
    await assert.rejects(comment(creator,invalid), /acceso a la tarea/);
  }
  await assert.rejects(comment(creator,Array(101).fill(collaborator)), /100 personas/);
  await assert.rejects(comment(member), /row-level security/);
  await pg.exec('reset role');
  assert.deepEqual((await pg.query("select user_id from notifications where title like 'Te mencionaron%' order by user_id")).rows,
    [collaborator,assignee,admin].map(user_id => ({user_id})));
  for (const reader of [creator,collaborator,assignee,admin]) {
    await login(reader);
    assert.equal((await pg.query('select * from task_comments')).rows.length,1);
  }
  await login(assignee);
  await comment(assignee);
  for (const nonreader of [member,outsider]) {
    await login(nonreader);
    assert.equal((await pg.query('select * from task_comments')).rows.length,0);
    await assert.rejects(comment(nonreader), /row-level security/);
  }
  // Ownership still grants comments and mentions after program membership is removed.
  await login(admin);
  await pg.query('delete from program_members where program_id=$1 and user_id=$2',[program.id,collaborator]);
  await login(collaborator);
  await comment(collaborator,[creator]);
  await login(creator);
  await comment(creator,[collaborator]);
  await login(admin);
  await pg.query('insert into program_members(program_id,user_id) values($1,$2)',[program.id,collaborator]);
  await login(creator);
  const attachments = [{name:'Brief.pdf',url:'https://example.test/brief.pdf'}];
  await pg.query('update tasks set attachments=$2 where id=$1',[task.id,JSON.stringify(attachments)]);
  const token = (await share('tasks',task.id,'public')).public_token;
  assert.notEqual(token,task.public_token);
  await login(member);
  assert.equal((await pg.query('select * from tasks')).rows.length,0);
  assert.equal((await publicItem('task',token)).title,'Creator still edits');
  await assert.rejects(comment(member,[member]), /acceso a la tarea|row-level security/);
  await login(null,'anon');
  await assert.rejects(pg.query('select * from tasks'), /permission denied/);
  await assert.rejects(pg.query('select * from documents'), /permission denied/);
  assert.equal(await publicItem('document',doc.public_token),null);
  assert.equal(await publicItem('invalid',token),null);
  assert.equal(await publicItem('task',creator),null);
  const projection = await publicItem('task',token);
  assert.equal(projection.creator_name,'Visible Creator');
  assert.equal(projection.type,'task');
  assert.equal(projection.body,'Edited by coowner');
  assert.equal('document' in projection,false);
  assert.deepEqual(projection.attachments,attachments);
  assert.deepEqual(Object.keys(projection).sort(), ['attachments','body','creator_name','links','priority','status','title','type']);
  assert.doesNotMatch(JSON.stringify(projection), /secret.test|co_owner|assignee|created_by|comments/);
  await login(creator);
  await share('tasks',task.id,'private');
  assert.equal(await publicItem('task',token),null);
  const next = (await share('tasks',task.id,'public')).public_token;
  assert.notEqual(next,token);
  assert.equal(await publicItem('task',token),null);
  const rotated = await one('update tasks set public_token=gen_random_uuid() where id=$1 returning public_token',[task.id]);
  assert.equal(await publicItem('task',next),null);
  const docToken = (await share('documents',doc.id,'public')).public_token;
  assert.equal((await publicItem('task',rotated.public_token)).document.title,'Notebook');
  assert.equal((await publicItem('document',docToken)).creator_name,'Visible Creator');
  const link = await save(doc.id,[task.id],'link','https://example.test/resource');
  assert.equal(link.kind,'link');
  assert.equal(link.url,'https://example.test/resource');
  await assert.rejects(save(doc.id,[task.id],'link','javascript:alert(1)'), /check constraint/);
  await assert.rejects(save(doc.id,[task.id],'bad'), /check constraint/);
  await assert.rejects(save(doc.id,[task.id],'link',`https://example.test/${'a'.repeat(8192)}`), /check constraint/);
  await assert.rejects(pg.query('update documents set assignee_id=$2 where id=$1',[doc.id,outsider]), /responsable/);
  // The document owner need not own unchanged tasks; changed links require task ownership.
  await login(admin);
  const other = await one(`insert into tasks(program_id,title,created_by,document_id)
    values($1,'Admin task',$2,$3) returning id`,[program.id,admin,doc.id]);
  await assert.rejects(pg.query('update tasks set created_by=$2 where id=$1',[task.id,admin]), /inmutables/);
  await pg.query('update tasks set co_owner_ids=$2 where id=$1',[other.id,[creator]]);
  await login(creator);
  await pg.query('update tasks set document_id=$2 where id=$1',[other.id,doc.id]);
  await login(admin);
  await pg.query("update tasks set co_owner_ids='{}' where id=$1",[other.id]);
  await login(creator);
  // An unreadable task cannot be explicitly selected; omitted hidden links survive.
  await assert.rejects(save(doc.id,[task.id,other.id]), /Tarea no disponible/);
  await save(doc.id,[task.id]);
  assert.equal((await one('select title from documents where id=$1',[doc.id])).title,'Notebook');
  await login(admin);
  assert.equal((await one('select document_id from tasks where id=$1',[other.id])).document_id,doc.id);
  await pg.query('update tasks set assignee_id=$2 where id=$1',[other.id,creator]);
  await login(creator);
  await assert.rejects(save(doc.id,[task.id]), /Sin permiso para cambiar el vinculo/);
  await save(doc.id,[task.id,other.id]);
  await login(collaborator);
  await pg.query("select delete_owned_item('document',$1)",[doc.id]);
  await login(admin);
  assert.equal((await one('select document_id from tasks where id=$1',[other.id])).document_id,null);
  assert.equal((await one('select document_id from tasks where id=$1',[task.id])).document_id,null);
  await pg.query(`insert into task_comments(task_id,author_id,body) values($1,$2,'Comment')`,[task.id,admin]);
  await pg.query(`insert into assets(program_id,task_id,name,path,kind,created_by)
    values($1,$2,'File',$3,'Material',$4)`,[program.id,task.id,`${program.id}/file`,admin]);
  await login(collaborator);
  const notificationCountBeforeDelete=(await pg.query('select * from notifications')).rows.length;
  await pg.query("select delete_owned_item('task',$1)",[task.id]);
  await login(admin);
  assert.equal((await pg.query('select * from task_comments')).rows.length,0);
  assert.equal((await pg.query('select * from assets where task_id=$1',[task.id])).rows.length,0);
  assert.equal((await pg.query('select * from notifications where task_id=$1',[task.id])).rows.length,0);
  await login(collaborator);
  assert.equal((await pg.query('select * from notifications')).rows.length,notificationCountBeforeDelete,'el historial de notificaciones se conserva al borrar una tarea');
  await login(admin);
  await pg.query("select delete_owned_item('task',$1)",[other.id]);
  await assert.rejects(pg.query("select delete_owned_item('bad',$1)",[other.id]), /Tipo de elemento no valido/);
});
