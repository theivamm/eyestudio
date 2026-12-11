import { useEffect, useId, useRef, useState } from 'react';
import type { CSSProperties, ClipboardEvent, ReactNode } from 'react';
import { AlignLeft, AlignCenter, AlignRight, AlignJustify, ChevronDown, Check, LayoutGrid, List, Clock, ArrowDownAZ, Type, Heading1, Heading2, Heading3, Quote, FileText, Link, StickyNote, Pin, PinOff, ExternalLink } from 'lucide-react';
import DOMPurify from 'dompurify';
import { confirmAction, requestValue } from './AppDialog';
import { Avatar } from './Avatar';
import './documents.css';

export interface DocumentLibraryProps {
  documents: any[];
  tasks: any[];
  programs: any[];
  userId: string;
  editable: boolean;
  profiles?: any[];
  pinnedIds?: string[];
  onTogglePin?: (item: any) => Promise<void>;
  onOpen: (document: any) => void;
  onCreate: (kind?: 'document' | 'link' | 'note') => void;
}
export interface DocumentEditorProps {
  document: any;
  tasks: any[];
  programs: any[];
  editable: boolean;
  busy: boolean;
  profiles?: any[];
  accessControls?: ReactNode;
  onSave: (values: { title: string; content: string; program_id: string | null; cover_style: string; kind: string; url: string; assignee_id: string | null }, linkedTaskIds: string[]) => Promise<void>;
  onClose: () => void;
  onOpenTask: (task: any) => void;
}

const colors = ['#c4b5fd', '#ddd6fe', '#a5b4fc', '#93c5fd', '#7dd3fc', '#67e8f9', '#99f6e4', '#86efac', '#bef264', '#fde68a', '#fcd34d', '#fdba74', '#fca5a5', '#fda4af', '#f9a8d4', '#f0abfc', '#d6d3d1', '#cbd5e1', '#94a3b8', '#64748b'];
const covers = [...colors, 'pattern:dots', 'pattern:lines', 'pattern:grid', 'pattern:gradient'];
function coverCSS(value: unknown): CSSProperties {
  if (!value) return {};
  if (typeof value === 'string' && /^#[\da-f]{6}$/i.test(value)) return { background: value };
  const patterns: Record<string, CSSProperties> = {
    'pattern:dots': { backgroundColor: '#ddd6fe', backgroundImage: 'radial-gradient(#a78bfa 1.5px, transparent 1.5px)', backgroundSize: '16px 16px' },
    'pattern:lines': { background: 'repeating-linear-gradient(135deg,#ddd6fe,#ddd6fe 12px,#c4b5fd 12px,#c4b5fd 14px)' },
    'pattern:grid': { backgroundColor: '#dbeafe', backgroundImage: 'linear-gradient(#bfdbfe 1px,transparent 1px),linear-gradient(90deg,#bfdbfe 1px,transparent 1px)', backgroundSize: '24px 24px' },
    'pattern:gradient': { background: 'linear-gradient(120deg,#c4b5fd,#fbcfe8,#fde68a)' },
  };
  return patterns[String(value)] || { background: '#ddd6fe' };
}

// Keep useful document markup, but never retain arbitrary CSS, embeds or attributes.
function cleanHTML(html: string): string {
  const safe = DOMPurify.sanitize(html, {
    ALLOWED_TAGS: ['p', 'div', 'span', 'br', 'b', 'strong', 'i', 'em', 'u', 's', 'strike', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'pre', 'code', 'ul', 'ol', 'li', 'a', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'hr', 'sub', 'sup', 'font'],
    ALLOWED_ATTR: ['href', 'title', 'style', 'colspan', 'rowspan', 'start', 'color', 'align', 'face', 'size'],
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
  });
  const template = window.document.createElement('template');
  template.innerHTML = safe;
  template.content.querySelectorAll<HTMLElement>('*').forEach(el => {
    if (el.tagName === 'FONT') {
      const face = el.getAttribute('face') || '';
      const size = el.getAttribute('size') || '';
      const color = el.getAttribute('color') || '';
      if (/^[\w\s,'"-]{1,200}$/.test(face)) el.style.fontFamily ||= face;
      if (/^[1-7]$/.test(size)) el.style.fontSize ||= ['10px', '13px', '16px', '18px', '24px', '32px', '48px'][Number(size) - 1];
      if (/^(#[\da-f]{3,8}|[a-z]{1,30})$/i.test(color)) el.style.color ||= color;
    }
    const style = el.style;
    const kept: [string, string][] = [];
    for (const name of ['color', 'background-color', 'font-weight', 'font-style', 'text-decoration', 'text-decoration-color', 'text-align', 'font-size', 'font-family', 'line-height']) {
      const value = style.getPropertyValue(name);
      if (!value || /url|var\(|expression|[<>\\@;{}]/i.test(value)) continue;
      if (name === 'font-family' && !/^[\w\s,'"-]{1,200}$/.test(value)) continue;
      if (name === 'font-size' && !/^(?:\d+(?:\.\d+)?(?:px|pt|em|rem|%)|xx-small|x-small|small|medium|large|x-large|xx-large|smaller|larger)$/i.test(value)) continue;
      if (name === 'line-height' && !/^(?:normal|\d+(?:\.\d+)?(?:px|pt|em|rem|%)?)$/i.test(value)) continue;
      kept.push([name, value]);
    }
    el.removeAttribute('style');
    kept.forEach(([name, value]) => el.style.setProperty(name, value));
    if (el.tagName === 'FONT') {
      const span = window.document.createElement('span');
      span.style.cssText = el.style.cssText;
      span.append(...Array.from(el.childNodes));
      el.replaceWith(span);
    }
    if (el.tagName === 'A') {
      const href = el.getAttribute('href') || '';
      if (!/^(https?:\/\/|mailto:|tel:|#)/i.test(href)) el.removeAttribute('href');
      el.setAttribute('rel', 'noopener noreferrer');
    }
  });
  return template.innerHTML;
}
function initialHTML(value: unknown): string {
  const text = typeof value === 'string' ? value : '';
  if (/<\/?(?:p|div|span|br|strong|b|em|i|u|h[1-6]|ul|ol|li|table|blockquote|pre|a|font)\b[^>]*>/i.test(text)) return cleanHTML(text);
  const node = window.document.createElement('div');
  node.textContent = text;
  return node.innerHTML.replace(/\r?\n/g, '<br>');
}
const programName = (programs: any[], id: unknown) => programs.find(p => p.id === id)?.name || 'Tema libre';
const kindOptions = [{ value: 'document' as const, label: 'Documento', icon: <FileText size={16}/> }, { value: 'link' as const, label: 'Enlace', icon: <Link size={16}/> }, { value: 'note' as const, label: 'Nota', icon: <StickyNote size={16}/> }];
const creatorName = (profiles: any[], id: unknown) => { const profile = profiles.find(p => p.id === id); return profile?.full_name || profile?.email || 'Creador no disponible'; };
function safeURL(value: unknown): string {
  if (typeof value !== 'string') return '';
  try { const url = new URL(value.trim()); return ['https:', 'http:'].includes(url.protocol) ? url.href : ''; } catch { return ''; }
}
function createdDate(value: unknown): string {
  const date = new Date(typeof value === 'string' ? value : '');
  return Number.isNaN(date.getTime()) ? 'Sin fecha' : date.toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function DocumentMenu({ label, value, options, onSelect, disabled = false }: { label: string; value?: string; options: { value: string; label: string; icon?: ReactNode; style?: CSSProperties }[]; onSelect: (value: string) => void; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const selected = options.find(option => option.value === value);
  function focusItem(index: number) {
    const items = root.current?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]');
    if (items?.length) items[(index + items.length) % items.length].focus();
  }
  useEffect(() => {
    if (!open) return;
    focusItem(Math.max(0, options.findIndex(option => option.value === value)));
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    window.document.addEventListener('pointerdown', outside);
    return () => window.document.removeEventListener('pointerdown', outside);
  }, [open]);
  return <div className="docs-menu" ref={root} onMouseDown={e => e.stopPropagation()} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOpen(false); }} onKeyDown={e => {
    if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); setOpen(false); trigger.current?.focus(); }
    if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
      e.preventDefault();
      if (!open) { setOpen(true); return; }
      const items = Array.from(root.current!.querySelectorAll('[role="menuitemradio"]'));
      const index = items.indexOf(window.document.activeElement!);
      focusItem(e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : index + (e.key === 'ArrowUp' ? -1 : 1));
    }
  }}>
    <button ref={trigger} type="button" disabled={disabled} aria-label={label} aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}>{selected?.icon}{selected?.label || label}<ChevronDown size={14}/></button>
    {open && <div id={id} role="menu" aria-label={label} className="docs-menu-options">{options.map(option => <button type="button" role="menuitemradio" aria-checked={value === option.value} tabIndex={-1} key={option.value} style={option.style} onClick={() => { setOpen(false); trigger.current?.focus(); onSelect(option.value); }}>{option.icon}<span>{option.label}</span>{value === option.value && <Check size={14}/>}</button>)}</div>}
  </div>;
}

function plainPreview(content: unknown) {
  const node = window.document.createElement('div');
  node.innerHTML = DOMPurify.sanitize(typeof content === 'string' ? content : '');
  node.querySelectorAll('p,div,br,li,h1,h2,h3').forEach(el => el.append(' '));
  return (node.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 180);
}

export function DocumentLibrary({ documents, tasks, programs, userId, editable, profiles = [], pinnedIds = [], onTogglePin, onOpen, onCreate }: DocumentLibraryProps) {
  const [pinBusy, setPinBusy] = useState<Record<string, boolean>>({});
  const [pinErrors, setPinErrors] = useState<Record<string, string>>({});
  const pendingPins = useRef(new Set<string>());
  async function togglePin(item: any) {
    const id = String(item.id);
    if (!onTogglePin || pendingPins.current.has(id)) return;
    pendingPins.current.add(id);
    setPinBusy(current => ({ ...current, [id]: true }));
    setPinErrors(current => ({ ...current, [id]: '' }));
    try { await onTogglePin(item); }
    catch (err) { setPinErrors(current => ({ ...current, [id]: err instanceof Error ? err.message : 'No se pudo cambiar el fijado personal.' })); }
    finally { pendingPins.current.delete(id); setPinBusy(current => ({ ...current, [id]: false })); }
  }
  const [mine, setMine] = useState(false);
  const [kind, setKind] = useState('all');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('updated');
  const [view, setView] = useState(() => { try { return localStorage.getItem('ey-documents-view') === 'list' ? 'list' : 'cards'; } catch { return 'cards'; } });
  useEffect(() => { try { localStorage.setItem('ey-documents-view', view); } catch { /* Storage can be unavailable in private sessions. */ } }, [view]);
  const rows = documents.filter(d => (!mine || d.created_by === userId) && (kind === 'all' || (d.kind || 'document') === kind) && `${d.title || ''} ${d.url || ''} ${programName(programs, d.program_id)}`.toLocaleLowerCase().includes(search.toLocaleLowerCase())).sort((a, b) => Number(pinnedIds.includes(String(b.id))) - Number(pinnedIds.includes(String(a.id))) || (sort === 'title' ? String(a.title || '').localeCompare(String(b.title || '')) : (Date.parse(b.updated_at || b.created_at) || 0) - (Date.parse(a.updated_at || a.created_at) || 0)));
  return <section className="docs-library" aria-label="Biblioteca">
    <div className="docs-main"><header className="docs-library-heading"><div><p className="docs-eyebrow">Ideas y recursos</p><h1>{mine ? 'Mis elementos' : 'Todo el contenido'}</h1><p>Referencias, notas y materiales del equipo en un solo lugar.</p></div>{editable && <DocumentMenu label="+ Crear" onSelect={value => onCreate(value as 'document' | 'link' | 'note')} options={kindOptions}/>}</header>
      <div className="docs-scope-switch" role="tablist" aria-label="Alcance del contenido"><button role="tab" aria-selected={!mine} onClick={() => setMine(false)}>Todo <span>{documents.length}</span></button><button role="tab" aria-selected={mine} onClick={() => setMine(true)}>Mis elementos <span>{documents.filter(d => d.created_by === userId).length}</span></button></div>
      <div className="docs-filters"><input aria-label="Buscar contenido" placeholder="Buscar por título o contenido..." value={search} onChange={e => setSearch(e.target.value)}/><DocumentMenu label="Tipo de elemento" value={kind} onSelect={setKind} options={[{ value: 'all', label: 'Todos' }, ...kindOptions.map(option => ({ ...option, label: option.value === 'document' ? 'Documentos' : option.value === 'link' ? 'Enlaces' : 'Notas' }))]}/><DocumentMenu label="Ordenar contenido" value={sort} onSelect={setSort} options={[{ value: 'updated', label: 'Actividad reciente', icon: <Clock size={16}/> }, { value: 'title', label: 'Nombre A-Z', icon: <ArrowDownAZ size={16}/> }]}/><div className="docs-view-toggle" role="group" aria-label="Vista del contenido"><button aria-label="Tarjetas" aria-pressed={view === 'cards'} onClick={() => setView('cards')}><LayoutGrid size={18}/></button><button aria-label="Lista" aria-pressed={view === 'list'} onClick={() => setView('list')}><List size={18}/></button></div></div>
      {rows.some(d=>pinnedIds.includes(String(d.id)))&&<section className="docs-pinned-section" aria-label="Elementos fijados">
        <h2><Pin size={16}/>Fijados</h2>
        <div className="docs-pinned-row">{rows.filter(d=>pinnedIds.includes(String(d.id))).map(d=>{
          const type=kindOptions.find(option=>option.value===d.kind)||kindOptions[0];
          const url=d.kind==='link'?safeURL(d.url):'';
          return <article className="docs-pinned-card" key={d.id}>
            <button className="docs-pinned-open" onClick={()=>onOpen(d)}><span className="docs-pinned-icon" style={coverCSS(d.cover_style||(d.kind==='note'?'#fde68a':''))}>{type.icon}</span><span><strong>{d.title||'Sin título'}</strong><small>{url?new URL(url).hostname:programName(programs,d.program_id)}</small></span></button>
            {onTogglePin&&<button className="docs-pinned-remove" title="Desfijar para mí" aria-label={`Desfijar: ${d.title||'Sin título'}`} disabled={!!pinBusy[String(d.id)]} onClick={()=>void togglePin(d)}><PinOff size={15}/></button>}
            {url&&<a className="docs-pinned-visit" href={url} target="_blank" rel="noopener noreferrer" aria-label={`Abrir enlace: ${d.title||url}`}><ExternalLink size={14}/></a>}
            {pinErrors[String(d.id)]&&<p className="docs-error" role="alert">{pinErrors[String(d.id)]}</p>}
          </article>;
        })}</div>
      </section>}
      {rows.some(d=>pinnedIds.includes(String(d.id)))&&<h2 className="docs-other-heading">Otros elementos</h2>}
      {view === 'list' && <div className="docs-row-labels"><span>Nombre</span><span>Espacio</span><span>Tareas</span></div>}
      <div className={view === 'cards' ? 'docs-cards' : 'docs-list'}>{rows.filter(d=>!pinnedIds.includes(String(d.id))).map(d => {
        const type = kindOptions.find(option => option.value === d.kind) || kindOptions[0];
        const url = d.kind === 'link' ? safeURL(d.url) : '';
        const pinned = pinnedIds.includes(String(d.id));
        return <article className={`docs-item ${view === 'cards' ? 'docs-item-card' : 'docs-item-row'} ${d.kind === 'note' ? 'docs-item-note' : ''}`} style={view === 'cards' && d.kind === 'note' ? coverCSS(d.cover_style || '#fde68a') : undefined} key={d.id}>
          <button className={view === 'cards' ? 'docs-card' : 'docs-row'} onClick={() => onOpen(d)}>{view === 'cards' && <span className="docs-card-cover" style={coverCSS(d.cover_style || (d.kind === 'note' ? '#fde68a' : ''))}>{type.icon}<span>{type.label}</span></span>}<span className="docs-row-title">{view === 'list' && <span className="docs-file" style={coverCSS(d.cover_style)}>{type.icon}</span>}<span><strong>{d.title || 'Sin título'}</strong><small className="docs-creator"><Avatar id={d.created_by} name={creatorName(profiles, d.created_by)} avatar={profiles.find(p=>p.id===d.created_by)?.avatar_key} size={28}/>{creatorName(profiles, d.created_by)} · {createdDate(d.created_at)}</small></span></span><span className="docs-card-program">{programName(programs, d.program_id)}</span>{view === 'cards' && <span className="docs-card-preview">{plainPreview(d.content) || (d.kind === 'link' ? 'Sin descripción' : 'Sin contenido')}</span>}<span className="docs-card-footer">{tasks.filter(t => t.document_id === d.id).length} tareas</span></button>
          {(onTogglePin || pinned) && <div className="docs-pin-actions">{pinned && <span className="docs-pin-badge" title="Fijado para mí"><Pin size={14} aria-hidden="true"/>Fijado</span>}{onTogglePin && <button type="button" className="docs-pin-button" aria-label={`${pinned ? 'Desfijar para mí' : 'Fijar para mí'}: ${d.title || 'Sin título'}`} title={pinned ? 'Desfijar para mí' : 'Fijar para mí'} aria-pressed={pinned} aria-busy={!!pinBusy[String(d.id)]} disabled={!!pinBusy[String(d.id)]} onClick={() => void togglePin(d)}>{pinned ? <PinOff size={16} aria-hidden="true"/> : <Pin size={16} aria-hidden="true"/>}</button>}</div>}
          {pinErrors[String(d.id)] && <p className="docs-error docs-pin-error" role="alert">{pinErrors[String(d.id)]}</p>}
          {url && <a className="docs-external-link" href={url} target="_blank" rel="noopener noreferrer" title={url}><Link size={14}/>{new URL(url).hostname}<span className="docs-link-url">{url}</span></a>}
        </article>;
      })}</div>
      {!rows.length && <div className="docs-empty"><h3>{search || kind !== 'all' ? 'Sin resultados' : 'Tu colección empieza aquí'}</h3><p>{search || kind !== 'all' ? 'Probá con otro nombre, espacio o tipo.' : 'Creá un documento, enlace o nota para reunir ideas y vincular tareas.'}</p></div>}
    </div>
  </section>;
}

export function SelectionEditor({ value, onChange, editable, placeholder = 'Empezá a escribir. Seleccioná texto para darle formato.' }: { value: string; onChange: (value: string) => void; editable: boolean; placeholder?: string }) {
  const editor = useRef<HTMLDivElement>(null);
  const toolbar = useRef<HTMLDivElement>(null);
  const range = useRef<Range | null>(null);
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const html = initialHTML(value);
    if (editor.current && cleanHTML(editor.current.innerHTML) !== html) {
      editor.current.innerHTML = html;
      range.current = null;
      setPosition(null);
    }
  }, [value]);
  useEffect(() => {
    const update = () => {
      if (!editable) { setPosition(null); return; }
      const inToolbar = toolbar.current?.contains(window.document.activeElement);
      const selection = window.getSelection();
      const selected = inToolbar ? range.current : selection?.rangeCount && !selection.isCollapsed ? selection.getRangeAt(0) : null;
      if (!selected) { setPosition(null); return; }
      if (!editor.current?.contains(selected.commonAncestorContainer)) { setPosition(null); return; }
      range.current = selected.cloneRange();
      const rect = selected.getBoundingClientRect();
      const bounds = editor.current.closest('dialog')?.getBoundingClientRect();
      const top = Math.max(0, bounds?.top || 0), bottom = Math.min(window.innerHeight, bounds?.bottom ?? window.innerHeight);
      if (rect.bottom < top || rect.top > bottom) { setPosition(null); return; }
      const width = toolbar.current?.offsetWidth || Math.min(650, window.innerWidth - 24);
      const height = toolbar.current?.offsetHeight || 46;
      setPosition({ left: Math.max(12, Math.min(rect.left + rect.width / 2 - width / 2, window.innerWidth - width - 12)), top: Math.max(top + 12, Math.min(rect.top - height - 10, bottom - height - 12)) });
    };
    const focus = (event: FocusEvent) => { if (!editor.current?.contains(event.target as Node) && !toolbar.current?.contains(event.target as Node)) setPosition(null); };
    window.document.addEventListener('selectionchange', update);
    window.document.addEventListener('focusin', focus);
    window.addEventListener('scroll', update, true);
    window.addEventListener('resize', update);
    update();
    return () => {
      window.document.removeEventListener('selectionchange', update);
      window.document.removeEventListener('focusin', focus);
      window.removeEventListener('scroll', update, true);
      window.removeEventListener('resize', update);
    };
  }, [editable]);
  function emit() { if (editable && editor.current) onChange(cleanHTML(editor.current.innerHTML)); }
  function command(name: string, value?: string) {
    if (!editable || !range.current || !editor.current?.contains(range.current.commonAncestorContainer)) return;
    editor.current.focus({ preventScroll: true });
    const selection = window.getSelection();
    selection?.removeAllRanges(); selection?.addRange(range.current);
    window.document.execCommand(name, false, value);
    if (selection?.rangeCount) range.current = selection.getRangeAt(0).cloneRange();
    emit();
  }
  function paste(event: ClipboardEvent<HTMLDivElement>) {
    event.preventDefault();
    if (!editable) return;
    const html = event.clipboardData.getData('text/html');
    const node = window.document.createElement('div'); node.textContent = event.clipboardData.getData('text/plain');
    window.document.execCommand('insertHTML', false, html ? cleanHTML(html) : node.innerHTML.replace(/\r?\n/g, '<br>'));
    emit();
  }
  return <>
    <div ref={editor} className="docs-content" style={{ outline: 'none', border: 0, boxShadow: 'none' }} role="textbox" aria-label={placeholder} aria-multiline="true" aria-readonly={!editable} contentEditable={editable} suppressContentEditableWarning data-placeholder={placeholder} onInput={emit} onPaste={paste} onDrop={e => e.preventDefault()} onClick={e => { const anchor = (e.target as HTMLElement).closest('a'); if (anchor) { e.preventDefault(); if (!editable && /^(https?:|mailto:|tel:)/i.test(anchor.href)) window.open(anchor.href, '_blank', 'noopener,noreferrer'); } }}/>
    {error && <p className="docs-error" role="alert">{error}</p>}
    {position && editable && <SelectionToolbar toolbar={toolbar} position={position} command={command} setError={setError}/>}
  </>;
}

export function DocumentEditor(props: DocumentEditorProps) {
  return <EditorSession key={props.document.id || `new-${props.document.kind || 'document'}`} {...props}/>;
}
function EditorSession({ document: doc, tasks, programs, editable, busy, profiles = [], accessControls, onSave, onClose, onOpenTask }: DocumentEditorProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const editor = useRef<HTMLDivElement>(null);
  const range = useRef<Range | null>(null);
  const toolbar = useRef<HTMLDivElement>(null);
  const [title, setTitle] = useState(doc.title || '');
  const kind = doc.kind || 'document';
  const kindLabel = kindOptions.find(option => option.value === kind)?.label || 'Documento';
  const [url, setURL] = useState<string>(doc.url || '');
  const [assignee, setAssignee] = useState<string | null>(doc.assignee_id || null);
  const [program, setProgram] = useState(doc.program_id || '');
  const [cover, setCover] = useState<string>(typeof doc.cover_style === 'string' ? doc.cover_style : '');
  const [picker, setPicker] = useState<'cover' | 'tasks' | null>(null);
  const [linked, setLinked] = useState<string[]>(tasks.filter(t => doc.id && t.document_id === doc.id).map(t => String(t.id)));
  const [taskSearch, setTaskSearch] = useState('');
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const baseline = useRef('');
  const locked = busy || saving;
  const availableTasks = tasks.filter(t => String(t.title || '').toLocaleLowerCase().includes(taskSearch.toLocaleLowerCase()));
  const members = profiles.filter(p => !program || p.role==='administrador'||(Array.isArray(p.program_ids) && p.program_ids.includes(program)));
  function snapshot(content = cleanHTML(editor.current?.innerHTML || '')) {
    return JSON.stringify([title, content, program, cover, kind, url, assignee, [...linked].sort()]);
  }
  async function canLeave() {
    if (locked) return false;
    if (!editable || snapshot() === baseline.current) return true;
    return await confirmAction('Hay cambios sin guardar. ¿Querés descartarlos y salir?');
  }
  function changeProgram(next: string) {
    setProgram(next);
    if (assignee && !profiles.some(p => p.id === assignee && (!next || p.role==='administrador'||(Array.isArray(p.program_ids) && p.program_ids.includes(next))))) setAssignee(null);
  }
  useEffect(() => {
    const previous = window.document.activeElement as HTMLElement | null;
    const modal = dialog.current!;
    if (editor.current) editor.current.innerHTML = initialHTML(doc.content);
    baseline.current = snapshot();
    modal.showModal();
    return () => { modal.close(); previous?.focus(); };
    // Initialize once per document session; prop refreshes must not reset the caret.
  }, []);
  useEffect(() => {
    const update = () => {
      if (toolbar.current?.contains(window.document.activeElement)) return;
      const selection = window.getSelection();
      if (!editable || locked || !selection?.rangeCount || selection.isCollapsed) { setPosition(null); return; }
      const selected = selection.getRangeAt(0);
      if (!editor.current?.contains(selected.commonAncestorContainer)) return;
      range.current = selected.cloneRange();
      const rect = selected.getBoundingClientRect();
      if (rect.bottom < 70 || rect.top > window.innerHeight) { setPosition(null); return; }
      const width = toolbar.current?.offsetWidth || Math.min(650, window.innerWidth - 24);
      const height = toolbar.current?.offsetHeight || 90;
      setPosition({ left: Math.max(12, Math.min(rect.left + rect.width / 2 - width / 2, window.innerWidth - width - 12)), top: Math.max(72, Math.min(rect.top - height - 10, window.innerHeight - height - 12)) });
    };
    const selectionChanged = () => {
      const active = window.document.activeElement;
      if (toolbar.current?.contains(active)) return;
      const selection = window.getSelection();
      if (!selection?.anchorNode || !editor.current?.contains(selection.anchorNode)) { setPosition(null); return; }
      update();
    };
    window.document.addEventListener('selectionchange', selectionChanged);
    window.addEventListener('scroll', update, true);
    window.addEventListener('resize', update);
    return () => { window.document.removeEventListener('selectionchange', selectionChanged); window.removeEventListener('scroll', update, true); window.removeEventListener('resize', update); };
  }, [editable, locked]);
  function command(name: string, value?: string) {
    if (!editable || locked || !range.current || !editor.current?.contains(range.current.commonAncestorContainer)) return;
    editor.current.focus();
    const selection = window.getSelection();
    selection?.removeAllRanges(); selection?.addRange(range.current);
    window.document.execCommand(name, false, value);
    if (selection?.rangeCount) range.current = selection.getRangeAt(0).cloneRange();
  }
  function paste(event: ClipboardEvent<HTMLDivElement>) {
    event.preventDefault();
    if (!editable || locked) return;
    const html = event.clipboardData.getData('text/html');
    const text = event.clipboardData.getData('text/plain');
    const node = window.document.createElement('div'); node.textContent = text;
    window.document.execCommand('insertHTML', false, html ? cleanHTML(html) : node.innerHTML.replace(/\r?\n/g, '<br>'));
  }
  async function save() {
    if (locked || !editable) return;
    if (!title.trim()) { setError('Escribí un título antes de guardar.'); return; }
    if (kind === 'link' && !safeURL(url)) { setError('Ingresá una URL válida con https:// o http://.'); return; }
    if (assignee && !members.some(p => p.id === assignee)) { setError('El responsable debe estar disponible en el espacio seleccionado.'); return; }
    setSaving(true); setError('');
    const content = cleanHTML(editor.current?.innerHTML || '');
    try {
      await onSave({ title: title.trim(), content, program_id: program || null, cover_style: cover, kind, url: kind === 'link' ? safeURL(url) : '', assignee_id: assignee }, linked);
      baseline.current = snapshot(content);
      setNotice('Cambios guardados en Biblioteca.');
    }
    catch (err) { setError(err instanceof Error ? err.message : 'No se pudo guardar en Biblioteca.'); }
    finally { setSaving(false); }
  }
  return <dialog ref={dialog} className="docs-dialog" aria-labelledby="docs-editor-label" aria-busy={locked} onCancel={async e => { e.preventDefault(); if (picker) setPicker(null); else if (await canLeave()) onClose(); }} onKeyDown={e => {
    if (e.key !== 'Tab') return;
    const focusable = Array.from(dialog.current!.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled),a[href],[contenteditable="true"],[tabindex="0"]')).filter(el => el.getClientRects().length);
    const first = focusable[0], last = focusable[focusable.length - 1];
    if (e.shiftKey && window.document.activeElement === first) { e.preventDefault(); last?.focus(); }
    else if (!e.shiftKey && window.document.activeElement === last) { e.preventDefault(); first?.focus(); }
  }}>
    <header className="docs-editor-header"><span id="docs-editor-label">Biblioteca / {kindLabel} <span className="docs-header-title">/ {title || 'Sin título'}</span></span><div className="docs-header-actions">{accessControls}{editable && <button className="docs-primary" disabled={locked} onClick={save}>{locked ? 'Guardando...' : 'Guardar'}</button>}<button aria-label="Cerrar Biblioteca" disabled={locked} onClick={async () => { if (await canLeave()) onClose(); }}>Cerrar &times;</button></div></header>
    <div className="docs-editor-scroll">{cover && <div className="docs-cover" style={coverCSS(cover)}>{editable && <button disabled={locked} onClick={() => setPicker(picker === 'cover' ? null : 'cover')} aria-expanded={picker === 'cover'}>Cambiar portada</button>}</div>}
      <main className="docs-paper">
        {!cover && editable && <button className="docs-add-cover" disabled={locked} aria-expanded={picker === 'cover'} onClick={() => setPicker(picker === 'cover' ? null : 'cover')}>+ Agregar portada</button>}
        {picker === 'cover' && <section className="docs-picker" aria-label="Elegir portada"><header><strong>Color y textura</strong><button onClick={() => setPicker(null)} aria-label="Cerrar selector de portada">&times;</button></header><button disabled={locked} aria-pressed={!cover} onClick={() => setCover('')}>Sin portada</button><div className="docs-swatches">{covers.map((preset, index) => <button disabled={locked} key={preset} style={coverCSS(preset)} aria-label={`Portada ${index + 1}`} aria-pressed={cover === preset} onClick={() => setCover(preset)}/>)}</div><label>Color personalizado <input disabled={locked} type="color" value={/^#[\da-f]{6}$/i.test(cover) ? cover : '#c4b5fd'} onChange={e => setCover(e.target.value)}/></label></section>}
        <p className="docs-eyebrow">{kindLabel}</p><input className="docs-title" aria-label="Título" placeholder="Sin título" value={title} readOnly={!editable || locked} onChange={e => setTitle(e.target.value)}/>
        <p className="docs-creator"><Avatar id={doc.created_by} name={creatorName(profiles, doc.created_by)} avatar={profiles.find(p=>p.id===doc.created_by)?.avatar_key} size={28}/>{creatorName(profiles, doc.created_by)} · {createdDate(doc.created_at)}</p>
        <div className="docs-metadata"><span>Espacio</span><DocumentMenu label="Espacio" value={program} disabled={!editable || locked} onSelect={changeProgram} options={[{ value: '', label: 'Tema libre', icon: <StickyNote size={16}/> }, ...programs.map(p => ({ value: p.id, label: p.name, icon: <span className="docs-program-dot" style={{ backgroundColor: /^#[\da-f]{3,8}$/i.test(p.color || '') ? p.color : '#a78bfa' }}/> }))]}/><button disabled={!editable || locked} onClick={() => setPicker(picker === 'tasks' ? null : 'tasks')} aria-expanded={picker === 'tasks'}>{linked.length} tareas vinculadas {editable && '+'}</button></div>
        <div className="docs-metadata"><span>Responsable</span><DocumentMenu label={assignee ? 'Responsable no disponible' : 'Sin responsable'} value={assignee || ''} disabled={!editable || locked} onSelect={value => setAssignee(value || null)} options={[{ value: '', label: 'Sin responsable' }, ...members.map(p => ({ value: p.id, label: p.full_name || p.email || 'Sin nombre' }))]}/></div>
        {kind === 'link' && <div className="docs-url-field"><label htmlFor="docs-link-url">URL del enlace (obligatoria)</label><input id="docs-link-url" type="url" required value={url} placeholder="https://" readOnly={!editable || locked} onChange={e => setURL(e.target.value)}/>{safeURL(url) && <a href={safeURL(url)} target="_blank" rel="noopener noreferrer">Abrir enlace en otra pestaña</a>}<p>Descripción y notas opcionales</p></div>}
        {notice && <p className="docs-notice" role="status">{notice}</p>}
        {picker === 'tasks' && <section className="docs-picker" aria-label="Vincular tareas"><header><strong>Vincular tareas</strong><button aria-label="Cerrar selector de tareas" onClick={() => setPicker(null)}>&times;</button></header><p>Podés vincular cualquier tarea disponible. Seleccionar una tarea de otro documento la moverá a este al guardar.</p><input aria-label="Buscar tareas" placeholder="Buscar tareas..." value={taskSearch} onChange={e => setTaskSearch(e.target.value)}/><div className="docs-task-options">{availableTasks.map(t => <label key={t.id}><input type="checkbox" checked={linked.includes(String(t.id))} disabled={locked} onChange={e => setLinked(ids => e.target.checked ? [...ids, String(t.id)] : ids.filter(id => id !== String(t.id)))}/><span>{t.title || 'Sin título'}{t.document_id && t.document_id !== doc.id && <small>Vinculada a otro documento</small>}</span></label>)}{!availableTasks.length && <p>No hay tareas que coincidan.</p>}</div></section>}
        {linked.length > 0 && <div className="docs-task-chips">{tasks.filter(t => linked.includes(String(t.id))).map(t => <button disabled={locked} key={t.id} onClick={async () => { if (await canLeave()) onOpenTask(t); }}>{t.title || 'Sin título'} <span aria-hidden="true">↗</span></button>)}</div>}
        {error && <p className="docs-error" role="alert">{error}</p>}
        <div ref={editor} className="docs-content" role="textbox" aria-label={kind === 'link' ? 'Descripción y notas opcionales' : `Contenido: ${kindLabel}`} aria-multiline="true" aria-readonly={!editable || locked} contentEditable={editable && !locked} suppressContentEditableWarning data-placeholder={kind === 'link' ? 'Agregá una descripción o notas (opcional).' : 'Empezá a escribir. Seleccioná texto para darle formato.'} onPaste={paste} onDrop={e => { if (editable) e.preventDefault(); }} onClick={e => { const anchor = (e.target as HTMLElement).closest('a'); if (anchor) { e.preventDefault(); if (!editable && anchor.href && /^(https?:|mailto:|tel:)/i.test(anchor.href)) window.open(anchor.href, '_blank', 'noopener,noreferrer'); } }}/>
      </main>
    </div>
    {position && editable && !locked && <SelectionToolbar toolbar={toolbar} position={position} command={command} setError={setError}/>}
  </dialog>;
}

function SelectionToolbar({ toolbar, position, command, setError }: { toolbar: { current: HTMLDivElement | null }; position: { left: number; top: number }; command: (name: string, value?: string) => void; setError: (message: string) => void }) {
  return <div ref={toolbar} className="docs-toolbar" role="toolbar" aria-label="Formato del texto seleccionado" style={{ ...position, position: 'fixed', flexWrap: 'nowrap' }} onMouseDown={e => { if ((e.target as HTMLElement).closest('button')) e.preventDefault(); }}>
      <button type="button" aria-label="Negrita" onClick={() => command('bold')}><b>B</b></button><button type="button" aria-label="Cursiva" onClick={() => command('italic')}><i>I</i></button><button type="button" aria-label="Subrayado" onClick={() => command('underline')}><u>U</u></button>
      <DocumentMenu label="Estilo de párrafo" onSelect={value => command('formatBlock', value)} options={[{ value: 'p', label: 'Párrafo', icon: <Type size={16}/> }, { value: 'h1', label: 'Título 1', icon: <Heading1 size={18}/>, style: { fontSize: 24, fontWeight: 700 } }, { value: 'h2', label: 'Título 2', icon: <Heading2 size={18}/>, style: { fontSize: 20, fontWeight: 700 } }, { value: 'h3', label: 'Título 3', icon: <Heading3 size={18}/>, style: { fontSize: 16, fontWeight: 600 } }, { value: 'blockquote', label: 'Cita', icon: <Quote size={16}/>, style: { fontStyle: 'italic' } }]}/>
      <DocumentMenu label="Alineación" onSelect={value => command(value)} options={[{ value: 'justifyLeft', label: 'Izquierda', icon: <AlignLeft size={16}/> }, { value: 'justifyCenter', label: 'Centro', icon: <AlignCenter size={16}/> }, { value: 'justifyRight', label: 'Derecha', icon: <AlignRight size={16}/> }, { value: 'justifyFull', label: 'Justificar', icon: <AlignJustify size={16}/> }]}/>
      <button type="button" aria-label="Lista con viñetas" onClick={() => command('insertUnorderedList')}>• Lista</button><button type="button" aria-label="Lista numerada" onClick={() => command('insertOrderedList')}>1. Lista</button>
      <label title="Color del texto">A<input aria-label="Color del texto" type="color" defaultValue="#4b4458" onChange={e => command('foreColor', e.target.value)}/></label><label title="Resaltado">Fondo<input aria-label="Color de resaltado" type="color" defaultValue="#fde68a" onChange={e => command('hiliteColor', e.target.value)}/></label>
      <button type="button" aria-label="Agregar enlace" onClick={async () => { const url = await requestValue('URL del enlace (https://, mailto: o tel:)', { type: 'url' }); if (!url) return; if (/^(https?:\/\/|mailto:|tel:)/i.test(url.trim())) command('createLink', url.trim()); else setError('Usá un enlace https://, http://, mailto: o tel: válido.'); }}>Enlace</button><button type="button" aria-label="Quitar enlace" onClick={() => command('unlink')}>Sin enlace</button>
    </div>;
}
