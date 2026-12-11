import { useEffect, useId, useRef, useState } from 'react';
import type {ReactNode} from 'react';
import { AlignLeft, Archive, ArchiveRestore, CalendarDays, Check, Circle, ExternalLink, FileText, Flag, Image, Link, MessageSquare, Paperclip, Plus, Radio, Send, Trash2, UserRound, Video, X } from 'lucide-react';
import { DocumentMenu, SelectionEditor } from './Documents';
import { Avatar } from './Avatar';
import './task-editor.css';
import {confirmAction} from './AppDialog';

export type TaskValues = {
  title: string; description: string; program_id: string; status: string; priority: string;
  task_type: string; assignee_id: string | null; document_id: string | null;
  due_at: string | null; cover_url: string | null; attachments: { name: string; url: string }[];
};
export interface TaskEditorProps {
  task: any; programs: any[]; profiles: any[]; documents: any[]; comments: any[]; assets: any[];
  editable: boolean; busy: boolean; currentUserId: string;
  accessControls?:ReactNode;
  commentsError?: string;
  onSave: (values: TaskValues) => Promise<void>; onClose: () => void;
  onOpenDocument: (doc: any) => void; onDownloadAsset: (asset: any) => void;
  onPostComment: (body: string, mentions: string[]) => Promise<void>;
  onArchive?: () => Promise<void>;
}
const statuses = ['Tarea solicitada', 'En proceso', 'Revisión', 'Finalizado', 'Ajustes'];
const displayName = (p: any) => String(p?.full_name || p?.display_name || p?.email || 'Integrante');
function safeURL(value: string) {
  try { const url = new URL(value); return ['http:', 'https:'].includes(url.protocol) ? url.href : ''; } catch { return ''; }
}
function localDate(value: unknown) {
  const d = new Date(String(value || ''));
  if (isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
function initialValues(task: any): TaskValues {
  return {
    title: task.title || '', description: task.description || '', program_id: task.program_id || '',
    status: task.status || statuses[0], priority: task.priority || 'Media', task_type: task.task_type || 'REELS',
    assignee_id: task.assignee_id || null, document_id: task.document_id || null,
    due_at: task.due_at || null, cover_url: task.cover_url || null,
    attachments: Array.isArray(task.attachments) && task.attachments.length ? task.attachments.map((a: any) => ({ name: String(a.name || ''), url: String(a.url || '') }))
      : (task.links || []).map((a: any) => typeof a === 'string' ? { name: a, url: a } : { name: String(a.name || a.title || ''), url: String(a.url || '') }),
  };
}

export function TaskEditor(props: TaskEditorProps) {
  // A different task gets an independent draft; background refreshes never overwrite edits.
  return <TaskEditorDraft key={props.task?.id || 'new'} {...props} />;
}
function TaskEditorDraft({ task = {}, programs, profiles, documents, comments, assets, editable, busy, currentUserId, accessControls, commentsError: loadCommentsError, onSave, onClose, onOpenDocument, onDownloadAsset, onPostComment, onArchive }: TaskEditorProps) {
  const [values, setValues] = useState(() => initialValues(task));
  const [baseline, setBaseline] = useState(() => JSON.stringify(initialValues(task)));
  const [due, setDue] = useState(() => localDate(task.due_at));
  const [savedDue, setSavedDue] = useState(due);
  const [saving, setSaving] = useState(false), [posting, setPosting] = useState(false);
  const [error, setError] = useState(''), [commentError, setCommentError] = useState('');
  const [body, setBody] = useState('');
  const [mentions, setMentions] = useState<{ id: string; token: string }[]>([]);
  const [mentionAt, setMentionAt] = useState<{ start: number; end: number; query: string } | null>(null);
  const [brokenCover, setBrokenCover] = useState('');
  const dialog = useRef<HTMLDialogElement>(null), composer = useRef<HTMLTextAreaElement>(null);
  const titleId = useId(), mentionId = useId();
  const dirty = JSON.stringify(values) !== baseline || due !== savedDue;
  const locked = busy || saving;
  const disabled = !editable || locked;
  const close = async () => {
    if (locked || posting) return;
    if ((dirty || body.trim()) && !await confirmAction('Hay cambios sin guardar. ¿Querés descartarlos y cerrar?')) return;
    onClose();
  };
  useEffect(() => {
    const el = dialog.current;
    const previous = document.activeElement as HTMLElement | null;
    el?.showModal();
    return () => { el?.close(); previous?.focus(); };
  }, []);
  useEffect(() => {
    const guard = (event: BeforeUnloadEvent) => { if (dirty || body.trim()) { event.preventDefault(); event.returnValue = ''; } };
    window.addEventListener('beforeunload', guard);
    return () => window.removeEventListener('beforeunload', guard);
  }, [dirty, body]);
  function update<K extends keyof TaskValues>(key: K, value: TaskValues[K]) { setValues(v => ({ ...v, [key]: value })); }
  function eligible(p: any, programId = values.program_id) {
    const role = String(p.role || '').toLowerCase();
    if (['administrador', 'admin'].includes(role)) return true;
    if (!['operador', 'editor'].includes(role) || !programId) return false;
    const memberships = p.program_ids || p.programs || p.program_members || [];
    return p.program_id === programId || memberships.some((m: any) => (typeof m === 'string' ? m : m.program_id || m.id) === programId);
  }
  const availableDocs = documents;
  const selectedDoc = availableDocs.find(d => d.id === values.document_id);
  const cover = safeURL(values.cover_url || '');
  const taskComments = comments.filter(c => task.id && c.task_id === task.id).slice().sort((a, b) => String(a.created_at || '').localeCompare(String(b.created_at || '')));
  const candidates = mentionAt ? profiles.filter(p => (p.role==='administrador'||p.id===task.created_by||p.id===task.assignee_id||(task.co_owner_ids||[]).includes(p.id))&&displayName(p).toLocaleLowerCase().includes(mentionAt.query.toLocaleLowerCase())).slice(0, 6) : [];
  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (disabled) return;
    setError('');
    if (!values.title.trim() || !programs.some(p => p.id === values.program_id)) { setError('Completá el título y seleccioná un programa.'); return; }
    if (values.cover_url?.trim() && !cover) { setError('La portada debe tener una URL HTTP o HTTPS válida.'); return; }
    if (values.attachments.some(a => !a.name.trim() || !safeURL(a.url))) { setError('Cada enlace necesita un nombre y una URL HTTP o HTTPS válida.'); return; }
    if (values.document_id && !selectedDoc && values.document_id!==task.document_id) { setError('Seleccioná un elemento de Biblioteca al que tengas acceso.'); return; }
    if (values.assignee_id && !profiles.some(p => p.id === values.assignee_id && eligible(p))) { setError('Seleccioná un responsable con acceso al programa.'); return; }
    const date = due ? new Date(due) : null;
    if (date && isNaN(date.getTime())) { setError('Revisá la fecha de publicación.'); return; }
    const payload = { ...values, title: values.title.trim(), due_at: date?.toISOString() || null, cover_url: values.cover_url?.trim() || null, attachments: values.attachments.map(a => ({ name: a.name.trim(), url: safeURL(a.url) })) };
    setSaving(true);
    try { await onSave(payload); setValues(payload); setBaseline(JSON.stringify(payload)); setSavedDue(due); }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo guardar la tarea.'); }
    finally { setSaving(false); }
  }
  async function post(event: React.FormEvent) {
    event.preventDefault();
    if (!task.id || !currentUserId || posting || locked || !body.trim()) return;
    setPosting(true); setCommentError('');
    // Only explicitly picked mentions whose complete token remains are sent.
    const ids = [...new Set(mentions.filter(m => {
      let offset = body.indexOf(m.token);
      while (offset !== -1) {
        const end = offset + m.token.length;
        if ((offset === 0 || /\s/.test(body[offset - 1])) && (end === body.length || /[\s.,!?;:()]/.test(body[end]))) return true;
        offset = body.indexOf(m.token, offset + 1);
      }
      return false;
    }).map(m => m.id))];
    try { await onPostComment(body.trim(), ids); setBody(''); setMentions([]); setMentionAt(null); }
    catch (e) { setCommentError(e instanceof Error ? e.message : 'No se pudo publicar el comentario.'); }
    finally { setPosting(false); }
  }
  return <dialog ref={dialog} className="te-dialog" aria-labelledby={titleId} onCancel={e => { e.preventDefault(); close(); }}>
    <header className="te-top"><div><span className="te-brand">EY!</span><span>Estudio</span><span className="te-slash">/</span><span>Tareas</span><span className="te-slash">/</span><strong>{task.id ? 'Detalle' : 'Nueva tarea'}</strong></div><button type="button" className="te-icon" aria-label="Cerrar tarea" onClick={close} disabled={locked || posting}><X size={20}/></button></header>
    <div className="te-layout">
      <form className="te-form" onSubmit={save}>
        <div className="te-details">
          <div className="te-kicker"><Video size={15}/> PRODUCCIÓN <span>{editable ? 'Espacio de trabajo' : 'Solo lectura'}</span></div>
          <h1 id={titleId} className="te-sr">{task.id ? 'Detalle de la tarea' : 'Nueva tarea'}</h1>
          <input className="te-title" aria-label="Título de la tarea" placeholder="Dale un título a esta idea…" value={values.title} onChange={e => update('title', e.target.value)} required maxLength={180} disabled={disabled} autoFocus={editable}/>
          {accessControls&&<div className="te-access">{accessControls}</div>}
          <div className="te-properties">
            <div className="te-property"><span><Circle size={16}/>Estado</span><fieldset className="te-pills" disabled={disabled}><legend className="te-sr">Estado</legend>{statuses.map((s, i) => <label className={`te-pill te-status-${i}`} key={s}><input type="radio" name="te-status" value={s} checked={values.status === s} onChange={() => update('status', s)}/><span><i/>{s}</span></label>)}</fieldset></div>
            <div className="te-assignment-row">
            <div className="te-property te-program-field"><span><Radio size={16}/>Programa</span><DocumentMenu label="Programa" value={values.program_id} disabled={disabled} options={[{ value: '', label: 'Seleccionar programa', icon: <Circle size={14}/> }, ...programs.map(p => ({ value: p.id, label: p.name, icon: <span className="te-program-dot" style={{background:p.color||'var(--accent)'}}/> }))]} onSelect={id => { setValues(v => ({ ...v, program_id: id, assignee_id: profiles.some(p => p.id === v.assignee_id && eligible(p, id)) ? v.assignee_id : null })); }}/></div>
            <div className="te-property te-assignee-field"><span><UserRound size={16}/>Responsable</span><DocumentMenu label="Responsable" value={values.assignee_id || ''} disabled={disabled} options={[{ value: '', label: 'Sin asignar', icon: <UserRound size={16}/> }, ...profiles.filter(p => eligible(p)).map(p => ({ value: p.id, label: displayName(p), icon: <Avatar id={p.id} name={displayName(p)} avatar={p.avatar_key} size={28}/> }))]} onSelect={id => update('assignee_id', id || null)}/>{values.assignee_id && !profiles.some(p => p.id === values.assignee_id && eligible(p)) && <p className="te-hint te-property-warning">Responsable sin acceso disponible</p>}</div>
            </div>
            <div className="te-property"><span><CalendarDays size={16}/>Inicio</span><span className="te-start-date">{task.created_at ? new Date(task.created_at).toLocaleDateString('es-AR') : 'Se guarda automáticamente al crear la tarea'}</span></div>
            <div className="te-property"><span><CalendarDays size={16}/>Publicación</span><div className="te-date-time"><input aria-label="Fecha de publicación" type="date" value={due.slice(0, 10)} disabled={disabled} onChange={e => setDue(e.target.value ? `${e.target.value}T${due.slice(11, 16) || '12:00'}` : '')}/><input aria-label="Hora de publicación" type="time" value={due.slice(11, 16)} disabled={disabled || !due.slice(0, 10)} onChange={e => setDue(`${due.slice(0, 10)}T${e.target.value || '12:00'}`)}/></div></div>
            <div className="te-property"><span><Flag size={16}/>Prioridad</span><fieldset className="te-pills" disabled={disabled}><legend className="te-sr">Prioridad</legend>{['Baja', 'Media', 'Alta'].map(p => <label className={`te-pill te-priority-${p}`} key={p}><input type="radio" name="te-priority" checked={values.priority === p} onChange={() => update('priority', p)}/><span><Flag size={13}/>{p}</span></label>)}</fieldset></div>
            <div className="te-property"><span><Video size={16}/>Formato</span><fieldset className="te-pills" disabled={disabled}><legend className="te-sr">Formato</legend>{['REELS', 'SEGMENTO'].map(t => <label className="te-pill te-format" key={t}><input type="radio" name="te-type" checked={values.task_type === t} onChange={() => update('task_type', t)}/><span>{t}</span></label>)}</fieldset></div>
          </div>
          <section className="te-section"><h2><AlignLeft size={18}/>Descripción y guion</h2><div className="te-rich"><SelectionEditor value={values.description} onChange={(html: string) => update('description', html)} editable={!disabled} placeholder="Contá el objetivo, escribí el guion o sumá referencias…"/></div></section>
          <section className="te-section"><h2><FileText size={18}/>Biblioteca vinculada</h2><div className="te-document"><DocumentMenu label="Elemento de Biblioteca" value={values.document_id || ''} disabled={disabled} options={[{ value: '', label: 'Sin elemento vinculado', icon: <Circle size={14}/> }, ...availableDocs.map(d => ({ value: d.id, label: d.title+(d.program_id?'':' · Tema libre'), icon: <FileText size={14}/> })), ...(!selectedDoc&&values.document_id?[{value:values.document_id,label:'Elemento vinculado sin acceso',icon:<FileText size={14}/>}]:[])]} onSelect={id => update('document_id', id || null)}/>{selectedDoc && <button type="button" className="te-button" onClick={async () => { if ((!dirty&&!body.trim())||await confirmAction('Hay cambios o un comentario sin guardar. ¿Querés descartarlos y abrir el elemento?')) onOpenDocument(selectedDoc); }}><ExternalLink size={15}/>Abrir</button>}</div><p className="te-hint">Podés vincular documentos, enlaces o notas de cualquier espacio al que tengas acceso, incluido Tema libre.</p></section>
          <section className="te-section"><h2><Paperclip size={18}/>Recursos y materiales <span className="te-count">{values.attachments.length + assets.filter(a => task.id && a.task_id === task.id).length}</span></h2>
            <label className="te-label">URL de portada<input type="url" placeholder="https://…" value={values.cover_url || ''} disabled={disabled} onChange={e => update('cover_url', e.target.value || null)}/></label>
            {cover && <a className="te-cover" href={cover} target="_blank" rel="noopener noreferrer">{brokenCover !== cover && <img src={cover} alt="Portada de la tarea" referrerPolicy="no-referrer" onError={() => setBrokenCover(cover)}/>}<span><Image size={15}/>Abrir portada<ExternalLink size={13}/></span></a>}
            <div className="te-resource-heading"><h3>Enlaces del equipo</h3>{!disabled && <button type="button" className="te-text-button" onClick={() => update('attachments', [...values.attachments, { name: '', url: '' }])}><Plus size={15}/>Agregar enlace</button>}</div>
            {values.attachments.map((a, i) => <div className="te-link-row" key={i}><Link size={16}/><div><input aria-label={`Nombre del enlace ${i + 1}`} placeholder="Nombre del recurso" value={a.name} required disabled={disabled} onChange={e => update('attachments', values.attachments.map((item, n) => n === i ? { ...item, name: e.target.value } : item))}/><input aria-label={`URL del enlace ${i + 1}`} type="url" placeholder="https://…" value={a.url} required disabled={disabled} onChange={e => update('attachments', values.attachments.map((item, n) => n === i ? { ...item, url: e.target.value } : item))}/></div>{safeURL(a.url) && <a className="te-icon" aria-label={`Abrir ${a.name || 'enlace'}`} href={safeURL(a.url)} target="_blank" rel="noopener noreferrer"><ExternalLink size={16}/></a>}{!disabled && <button type="button" className="te-icon" aria-label={`Eliminar enlace ${i + 1}`} onClick={() => update('attachments', values.attachments.filter((_, n) => n !== i))}><Trash2 size={16}/></button>}</div>)}
            {!values.attachments.length && <p className="te-hint">Sumá enlaces con nombre a las referencias y materiales de esta tarea.</p>}
            <h3>Archivos adjuntos</h3><div className="te-assets">{assets.filter(a => task.id && a.task_id === task.id).map(a => <button className="te-asset" type="button" key={a.id} onClick={() => onDownloadAsset(a)}><Paperclip size={18}/><span>{a.name || 'Archivo adjunto'}</span><ExternalLink size={14}/></button>)}</div>
            {!assets.some(a => task.id && a.task_id === task.id) && <p className="te-hint">{task.id ? 'Todavía no hay archivos adjuntos.' : 'Guardá la tarea para vincular materiales.'}</p>}
          </section>
          {task.created_at && <p className="te-hint">Creada el {new Date(task.created_at).toLocaleString('es-AR')}</p>}
        </div>
        <footer className="te-footer"><div aria-live="polite">{error ? <span className="te-error" role="alert">{error}</span> : dirty ? 'Cambios sin guardar' : <span><Check size={14}/>{editable ? 'Todos los cambios guardados' : 'Vista de solo lectura'}</span>}</div>{onArchive&&<button type="button" className="te-button te-archive" disabled={locked||posting} onClick={async()=>{if(dirty){setError('Guardá o descartá los cambios antes de archivar.');return}setSaving(true);setError('');try{await onArchive()}catch(e){setError(e instanceof Error?e.message:'No se pudo actualizar el archivo.')}finally{setSaving(false)}}}>{task.archived_at?<ArchiveRestore size={15}/>:<Archive size={15}/>}{task.archived_at?'Restaurar':'Archivar'}</button>}<button type="button" className="te-button" onClick={close} disabled={locked || posting}>{editable ? 'Cancelar' : 'Cerrar'}</button>{editable && <button type="submit" className="te-button te-primary" disabled={locked}>{locked ? 'Guardando…' : task.id ? 'Guardar cambios' : 'Crear tarea'}</button>}</footer>
      </form>
      <aside className="te-comments" aria-label="Comentarios de la tarea"><header><h2><MessageSquare size={18}/>Comentarios <span className="te-count">{taskComments.length}</span></h2><p>Las ideas se construyen en equipo.</p>{loadCommentsError&&<p className="te-error" role="alert">{loadCommentsError}</p>}</header>
        <div className="te-thread" role="log" aria-label="Historial de comentarios">{!taskComments.length && <div className="te-empty"><MessageSquare size={30}/><strong>La conversación empieza acá</strong><p>Compartí avances, consultas y devoluciones con el equipo.</p></div>}{taskComments.map(c => { const author = profiles.find(p => p.id === (c.author_id || c.user_id)); const name = displayName(author); return <article className="te-comment" key={c.id}><Avatar id={author?.id || c.author_id || c.user_id} name={name} avatar={author?.avatar_key} size={32}/><div><div className="te-comment-meta"><strong>{name}</strong>{c.created_at && <time dateTime={c.created_at}>{new Date(c.created_at).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' })}</time>}</div><p>{String(c.body || c.content || '')}</p></div></article>; })}</div>
        <form className="te-composer" onSubmit={post}><label htmlFor={`${mentionId}-body`}>Tu comentario</label><textarea id={`${mentionId}-body`} ref={composer} value={body} disabled={!task.id || !currentUserId || posting || locked} placeholder="Compartí un avance… Usá @ para mencionar" rows={4} onChange={e => { setBody(e.target.value); const end = e.target.selectionStart; const match = /(?:^|\s)@([^@\n]*)$/.exec(e.target.value.slice(0, end)); setMentionAt(match ? { start: end - match[1].length - 1, end, query: match[1] } : null); }} onClick={() => setMentionAt(null)} onKeyDown={e => { if (e.key === 'Escape' && mentionAt) { e.preventDefault(); e.stopPropagation(); setMentionAt(null); } }}/>
          {mentionAt && <div className="te-mentions" aria-label="Personas para mencionar">{candidates.map(p => <button type="button" key={p.id} onClick={() => { const token = `@${displayName(p)}`; const next = body.slice(0, mentionAt.start) + token + ' ' + body.slice(mentionAt.end); const caret = mentionAt.start + token.length + 1; setBody(next); setMentions(m => [...m, { id: p.id, token }]); setMentionAt(null); requestAnimationFrame(() => { composer.current?.focus(); composer.current?.setSelectionRange(caret, caret); }); }}><Avatar id={p.id} name={displayName(p)} avatar={p.avatar_key} size={28}/>{displayName(p)}</button>)}{!candidates.length && <p>No se encontraron personas.</p>}</div>}
          <div className="te-composer-foot"><small>{!task.id ? 'Guardá la tarea antes de publicar comentarios.' : !currentUserId ? 'Iniciá sesión para comentar.' : 'Los comentarios se publican por separado.'}</small><button type="submit" className="te-button te-primary" disabled={!task.id || !currentUserId || posting || locked || !body.trim()}><Send size={15}/>{posting ? 'Enviando…' : 'Enviar'}</button></div>{commentError && <p className="te-error" role="alert">{commentError}</p>}</form>
      </aside>
    </div>
  </dialog>;
}
