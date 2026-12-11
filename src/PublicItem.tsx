import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import DOMPurify from 'dompurify';
import './public-item.css';

export interface PublicItemProps {
  client: SupabaseClient | null;
  kind: string;
  token: string;
}

interface PublicDocument {
  type: 'document';
  kind?: string | null;
  title?: string | null;
  body?: string | null;
  cover?: string | null;
  url?: string | null;
  creator_name?: string | null;
}
interface PublicTask {
  type: 'task';
  title?: string;
  body?: string;
  cover?: string;
  status?: string;
  priority?: string;
  due_at?: string;
  task_type?: string;
  links?: string[];
  attachments?: {name:string;url:string}[];
  creator_name?: string;
  document?: PublicDocument;
}
type Item = PublicTask | PublicDocument;

function safeURL(value: unknown): string {
  if (typeof value !== 'string') return '';
  try {
    const url = new URL(value.trim());
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : '';
  } catch { return ''; }
}

function coverCSS(value: string): CSSProperties {
  if (/^#[\da-f]{6}$/i.test(value)) return { background: value };
  switch (value) {
    case 'pattern:dots': return { backgroundColor: '#ddd6fe', backgroundImage: 'radial-gradient(#a78bfa 1.5px, transparent 1.5px)', backgroundSize: '16px 16px' };
    case 'pattern:lines': return { background: 'repeating-linear-gradient(135deg,#ddd6fe,#ddd6fe 12px,#c4b5fd 12px,#c4b5fd 14px)' };
    case 'pattern:grid': return { backgroundColor: '#dbeafe', backgroundImage: 'linear-gradient(#bfdbfe 1px,transparent 1px),linear-gradient(90deg,#bfdbfe 1px,transparent 1px)', backgroundSize: '24px 24px' };
    case 'pattern:gradient': return { background: 'linear-gradient(120deg,#c4b5fd,#fbcfe8,#fde68a)' };
    default: return {};
  }
}

function cleanContent(text: string): string {
  const template = document.createElement('template');
  if (!/<\/?(?:p|div|span|br|strong|b|em|i|u|h[1-6]|ul|ol|li|table|blockquote|pre|a|font)\b[^>]*>/i.test(text)) {
    const node = document.createElement('div');
    node.textContent = text;
    return node.innerHTML.replace(/\r?\n/g, '<br>');
  }
  template.innerHTML = DOMPurify.sanitize(text, {
    ALLOWED_TAGS: ['p', 'div', 'span', 'br', 'b', 'strong', 'i', 'em', 'u', 's', 'strike', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'pre', 'code', 'ul', 'ol', 'li', 'a', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'hr', 'sub', 'sup', 'font'],
    ALLOWED_ATTR: ['href', 'title', 'style', 'colspan', 'rowspan', 'start', 'color', 'align', 'face', 'size'],
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
  });
  template.content.querySelectorAll<HTMLElement>('*').forEach(el => {
    if (el.tagName === 'FONT') {
      const face = el.getAttribute('face') || '';
      const size = el.getAttribute('size') || '';
      const color = el.getAttribute('color') || '';
      if (/^[\w\s,'"-]{1,200}$/.test(face)) el.style.fontFamily ||= face;
      if (/^[1-7]$/.test(size)) el.style.fontSize ||= ['10px', '13px', '16px', '18px', '24px', '32px', '48px'][Number(size) - 1];
      if (/^(#[\da-f]{3,8}|[a-z]{1,30})$/i.test(color)) el.style.color ||= color;
    }
    const kept: [string, string][] = [];
    for (const name of ['color', 'background-color', 'font-weight', 'font-style', 'text-decoration', 'text-decoration-color', 'text-align', 'font-size', 'font-family', 'line-height']) {
      const value = el.style.getPropertyValue(name);
      if (!value || /url|var\(|expression|[<>\\@;{}]/i.test(value)) continue;
      if (name === 'font-family' && !/^[\w\s,'"-]{1,200}$/.test(value)) continue;
      if (name === 'font-size' && !/^(?:\d+(?:\.\d+)?(?:px|pt|em|rem|%)|xx-small|x-small|small|medium|large|x-large|xx-large|smaller|larger)$/i.test(value)) continue;
      if (name === 'line-height' && !/^(?:normal|\d+(?:\.\d+)?(?:px|pt|em|rem|%)?)$/i.test(value)) continue;
      kept.push([name, value]);
    }
    el.removeAttribute('style');
    kept.forEach(([name, value]) => el.style.setProperty(name, value));
    if (el.tagName === 'FONT') {
      const span = document.createElement('span');
      span.style.cssText = el.style.cssText;
      span.append(...Array.from(el.childNodes));
      el.replaceWith(span);
    }
    if (el.tagName === 'A') {
      const href = safeURL(el.getAttribute('href'));
      if (href) el.setAttribute('href', href);
      else el.removeAttribute('href');
      el.setAttribute('target', '_blank');
      el.setAttribute('rel', 'noopener noreferrer');
    }
  });
  return template.innerHTML;
}

function ItemContent({ item }: { item: Item }) {
  const task = item.type === 'task' ? item : null;
  const url = item.type === 'document' ? safeURL(item.url) : '';
  const cover = task ? safeURL(task.cover) : '';
  const [brokenCover, setBrokenCover] = useState('');
  const due = task?.due_at ? new Date(task.due_at) : null;
  const label = item.type === 'task' ? 'Tarea' : item.kind === 'link' ? 'Enlace' : item.kind === 'note' ? 'Nota' : 'Documento';
  return <article className="public-item-card">
    {cover && <a className="public-item-cover" href={cover} target="_blank" rel="noopener noreferrer">{brokenCover !== cover && <img src={cover} alt="Portada de la tarea" referrerPolicy="no-referrer" onError={() => setBrokenCover(cover)}/>}<span>Abrir portada</span></a>}
    {item.type === 'document' && item.cover && <div className="public-item-cover public-item-pattern" style={coverCSS(item.cover)}/>}
    <div className="public-item-content">
      <p className="public-item-label">{label} compartido</p>
      <h1>{item.title || 'Sin título'}</h1>
      {item.creator_name && <p className="public-item-creator">Por {item.creator_name}</p>}
      {task && <dl className="public-item-meta">
        {task.status && <div><dt>Estado</dt><dd>{task.status}</dd></div>}
        {task.task_type && <div><dt>Tipo</dt><dd>{task.task_type}</dd></div>}
        {task.priority && <div><dt>Prioridad</dt><dd>{task.priority}</dd></div>}
        {due && !Number.isNaN(due.getTime()) && <div><dt>Vencimiento</dt><dd><time dateTime={due.toISOString()}>{due.toLocaleString('es')}</time></dd></div>}
      </dl>}
      {url && <a className="public-item-link" href={url} target="_blank" rel="noopener noreferrer">Abrir enlace</a>}
      {item.body && <div className="public-item-body" dangerouslySetInnerHTML={{ __html: cleanContent(item.body) }}/>}
      {task && <ul className="public-item-links">{(task.attachments?.length?task.attachments:(task.links||[]).map(url=>({name:url,url}))).filter(link=>safeURL(link.url)).map((link,index)=><li key={index}><a href={safeURL(link.url)} target="_blank" rel="noopener noreferrer">{link.name||link.url}</a></li>)}</ul>}
      {task?.document?.type === 'document' && <section className="public-item-document" aria-label="Documento vinculado"><ItemContent item={task.document}/></section>}
    </div>
  </article>;
}

export function PublicItem({ client, kind, token }: PublicItemProps) {
  const [result, setResult] = useState<{ client: SupabaseClient; kind: string; token: string; item: Item | null } | null>(null);
  const valid = (kind === 'task' || kind === 'document') && /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(token);
  useEffect(() => {
    if (!client || !valid) return;
    let active = true;
    async function load() {
      let item: Item | null = null;
      try {
        const { data, error } = await client!.rpc('get_public_item', { p_kind: kind, p_token: token });
        if (!error && data && typeof data === 'object' && data.type === kind) item = data as Item;
      } catch { /* Unavailable items and failed requests share the same public state. */ }
      if (active) setResult({ client: client!, kind, token, item });
    }
    void load();
    return () => { active = false; };
  }, [client, kind, token, valid]);
  const current = result?.client === client && result?.kind === kind && result?.token === token;
  const loading = client && valid && !current;
  return <main className="public-item-page">
    {loading ? <div className="public-item-card public-item-skeleton" role="status" aria-label="Cargando contenido" aria-busy="true"><div/><div/><div/><div/></div>
      : current && result?.item ? <ItemContent item={result.item}/>
        : <section className="public-item-card public-item-unavailable"><h1>Contenido no disponible</h1><p>Este enlace no está disponible.</p></section>}
  </main>;
}

export default PublicItem;
