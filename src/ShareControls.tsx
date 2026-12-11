import { useEffect, useId, useRef, useState } from 'react';
import { confirmAction } from './AppDialog';
import { Avatar } from './Avatar';
import './share-controls.css';

export interface ShareControlsProps {
  item: any;
  kind: 'task' | 'document';
  profiles: any[];
  currentUserId: string;
  isAdmin: boolean;
  onChange: (values: { co_owner_ids: string[]; visibility: 'private' | 'public' }) => Promise<void>;
  onDelete: () => Promise<void>;
}

export function ShareControls(props: ShareControlsProps) {
  return <ShareControlsDraft key={`${props.kind}:${props.item?.id || 'new'}`} {...props}/>;
}

function ShareControlsDraft({ item, kind, profiles, currentUserId, isAdmin, onChange, onDelete }: ShareControlsProps) {
  const savedOwners: string[] = Array.isArray(item?.co_owner_ids) ? item.co_owner_ids : [];
  const savedVisibility = item?.visibility === 'public' ? 'public' : 'private';
  const canManage = !!currentUserId && (isAdmin || item?.created_by === currentUserId);
  const canDelete = !!currentUserId && (canManage || savedOwners.includes(currentUserId));
  const creator = profiles.find(p => p.id === item?.created_by);
  const name = (p: any) => String(p?.full_name || p?.email || 'Usuario no disponible');
  const [open, setOpen] = useState(false);
  const [owners, setOwners] = useState<string[]>(savedOwners);
  const [visibility, setVisibility] = useState<'private' | 'public'>(savedVisibility);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [position, setPosition] = useState({ top: 0, left: 0, maxHeight: 400 });
  const root = useRef<HTMLDivElement>(null), trigger = useRef<HTMLButtonElement>(null), panel = useRef<HTMLDivElement>(null);
  const pending = useRef(false);
  const id = useId();
  const publicLink = item?.id && savedVisibility === 'public' && item.public_token
    ? `${window.location.origin}${window.location.pathname}#/public/${kind}/${item.public_token}` : '';
  const candidates = profiles.filter(p => p.id !== item?.created_by &&
    (savedOwners.includes(p.id) || !item?.program_id || p.role==='administrador' || (Array.isArray(p.program_ids) && p.program_ids.includes(item.program_id))));
  function close() { setOpen(false); trigger.current?.focus(); }
  useEffect(() => {
    if (!open) return;
    function place() {
      const rect = trigger.current?.getBoundingClientRect();
      if (!rect) return;
      const width = Math.min(360, window.innerWidth - 24);
      const below = window.innerHeight - rect.bottom - 20;
      const above = rect.top - 20;
      const height = Math.min(panel.current?.scrollHeight || 400, Math.max(below, above));
      setPosition({ left: Math.max(12, Math.min(rect.right - width, window.innerWidth - width - 12)),
        top: below >= height ? rect.bottom + 8 : Math.max(12, rect.top - height - 8), maxHeight: Math.max(100, Math.max(below, above)) });
    }
    function outside(event: MouseEvent) {
      if (!pending.current && event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    }
    function escape(event: KeyboardEvent) {
      // Consume Escape before the enclosing native dialog receives its cancel action.
      if (event.key !== 'Escape' || pending.current || !(event.target instanceof Element) ||
        event.target.closest('dialog') !== root.current?.closest('dialog')) return;
      event.preventDefault(); event.stopPropagation(); close();
    }
    place(); panel.current?.focus();
    document.addEventListener('mousedown', outside);
    document.addEventListener('keydown', escape, true);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      document.removeEventListener('mousedown', outside);
      document.removeEventListener('keydown', escape, true);
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open]);
  async function save() {
    if (!item?.id || !canManage || pending.current) return;
    pending.current = true; setBusy(true); setError(''); setFeedback('');
    try { await onChange({ co_owner_ids: [...owners], visibility }); setFeedback('Configuración guardada.'); }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo guardar la configuración.'); }
    finally { pending.current = false; setBusy(false); }
  }
  async function remove() {
    if (!item?.id || !canDelete || pending.current) return;
    pending.current = true; setBusy(true); setError(''); setFeedback('');
    try {
      if (await confirmAction('¿Eliminar este elemento? Esta acción no se puede deshacer.',{title:'Eliminar elemento',confirmLabel:'Eliminar',cancelLabel:'Cancelar'})) await onDelete();
    } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo eliminar el elemento.'); }
    finally { pending.current = false; setBusy(false); }
  }
  async function copy() {
    if (!publicLink || pending.current) return;
    pending.current = true; setBusy(true); setError(''); setFeedback('');
    try { await navigator.clipboard.writeText(publicLink); setFeedback('Enlace copiado.'); }
    catch { setError('No se pudo copiar el enlace. Podés seleccionarlo y copiarlo manualmente.'); }
    finally { pending.current = false; setBusy(false); }
  }
  return <div className="share-controls" ref={root}>
    <span className="share-creator"><Avatar id={creator?.id || item?.created_by} name={name(creator)} avatar={creator?.avatar_key} size={28}/>Creado por: <strong>{name(creator)}</strong></span>
    <span className={`share-pill share-pill-${savedVisibility}`}>{savedVisibility === 'public' ? 'Público' : 'Privado'}</span>
    <button type="button" ref={trigger} disabled={!item?.id || busy} aria-expanded={open} aria-controls={open ? id : undefined} aria-haspopup="dialog" onClick={() => {
      if (open) { close(); return; }
      setOwners([...savedOwners]); setVisibility(savedVisibility); setError(''); setFeedback(''); setOpen(true);
    }}>Compartir</button>
    {canDelete && <button type="button" className="share-delete" disabled={!item?.id || busy} onClick={remove}>{busy ? 'Procesando...' : 'Eliminar'}</button>}
    {!item?.id && <small>Guardá primero para compartir o eliminar.</small>}
    {open && <div ref={panel} id={id} className="share-popover" role="dialog" aria-modal="false" aria-labelledby={`${id}-title`} aria-busy={busy} tabIndex={-1} style={position}>
      <header><h2 id={`${id}-title`}>Compartir {kind === 'task' ? 'tarea' : 'elemento de Biblioteca'}</h2><button type="button" aria-label="Cerrar configuración de uso compartido" disabled={busy} onClick={close}>Cerrar</button></header>
      <p>Los colaboradores pueden editar y eliminar el elemento. Solo el creador o un administrador puede cambiar esta configuración. La asignación de un responsable no otorga permisos de edición.</p>
      <fieldset disabled={!canManage || busy}><legend>Personas con acceso compartido</legend>
        <div className="share-members">{candidates.map(p => <label key={p.id}><input type="checkbox" checked={owners.includes(p.id)} onChange={e => setOwners(previous => e.target.checked ? [...previous, p.id] : previous.filter(value => value !== p.id))}/><Avatar id={p.id} name={name(p)} avatar={p.avatar_key} size={28}/><span>{name(p)}</span></label>)}</div>
        {!candidates.length && <p>No hay integrantes disponibles en este espacio.</p>}
        {savedOwners.filter(value => !profiles.some(p => p.id === value)).map(value => <label key={value}><input type="checkbox" checked={owners.includes(value)} onChange={e => setOwners(previous => e.target.checked ? [...previous, value] : previous.filter(v => v !== value))}/>Usuario no disponible</label>)}
        <label className="share-public"><input type="checkbox" checked={visibility === 'public'} onChange={e => { setVisibility(e.target.checked ? 'public' : 'private'); setFeedback(''); }}/>Acceso público de solo lectura</label>
      </fieldset>
      <p>Los cambios se aplican al guardar. Cualquier persona con el enlace público podrá ver el elemento.</p>
      {publicLink ? <div className="share-link"><label htmlFor={`${id}-link`}>Enlace público guardado</label><input id={`${id}-link`} value={publicLink} readOnly onFocus={e => e.target.select()}/><button type="button" disabled={busy} onClick={copy}>Copiar enlace</button></div> : visibility === 'public' && <p>Guardá los cambios para generar el enlace público. Se mostrará cuando se reciba el elemento actualizado.</p>}
      {canManage && <button type="button" className="share-save" disabled={busy} onClick={save}>{busy ? 'Procesando...' : 'Guardar cambios'}</button>}
      {feedback && <p role="status">{feedback}</p>}
      {error && <p className="share-error" role="alert">{error}</p>}
    </div>}
    {!open && error && <p className="share-error" role="alert">{error}</p>}
  </div>;
}
