import React, {useEffect, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {createClient} from '@supabase/supabase-js';
import {LayoutDashboard, Columns3, CalendarDays, Files, Radio, Users, Settings, Bell, Search, Plus, Sun, Moon, X, ChevronLeft, ChevronRight, ArrowUpRight, Check, Clock3, Circle, FileText, Paperclip, Link, LogOut, Menu, Sparkles, ShieldCheck, Upload, CheckCheck, Sheet, Presentation, Palette, Scissors, Video, AlignLeft, Flag, Tag, UserRound, CheckCircle2, KeyRound, Image as ImageIcon, Bold, Italic, Underline, Highlighter, AlignCenter, AlignRight, Heading2, Heading3, Type, Eraser, ExternalLink, Archive, ArchiveRestore, UserPlus, Trash2} from 'lucide-react';
import logoEy from './assets/imgs/logo-ey.png';
import './style.css';
import {DocumentLibrary, DocumentEditor} from './Documents';
import {TaskEditor} from './TaskEditor';
import {ViewSkeleton} from './ViewSkeleton';
import {requestValue} from './AppDialog';
import type {TaskValues} from './TaskEditor';
import {ShareControls} from './ShareControls';
import {PublicItem} from './PublicItem';
import {AVATAR_OPTIONS, Avatar} from './Avatar';
import './theme.css';

const env=import.meta.env;
const db = env.VITE_SUPABASE_URL && env.VITE_SUPABASE_PUBLISHABLE_KEY ? createClient(env.VITE_SUPABASE_URL,env.VITE_SUPABASE_PUBLISHABLE_KEY) : null;
type Row=Record<string,any>;
// Older seed data already persisted these exact damaged strings in Supabase.
function repairProgramText(value:string){
 return value.replaceAll('C?PSULAS ?LVARO','CÁPSULAS ÁLVARO')
  .replaceAll('C?psulas de ?lvaro','Cápsulas de Álvaro')
  .replaceAll('TARANT?POLIS','TARANTÓPOLIS')
  .replaceAll('Econom?a','Economía');
}
const navigation=[['Inicio',LayoutDashboard],['Tareas',Columns3],['Calendario',CalendarDays],['Biblioteca',Files],['Programas',Radio],['Equipo',Users],['Configuración',Settings]] as const;
const pageSlugs:Record<string,string>={inicio:'Inicio',tareas:'Tareas',calendario:'Calendario',biblioteca:'Biblioteca',documentos:'Biblioteca',programas:'Programas',equipo:'Equipo',perfil:'Perfil',configuracion:'Configuración',notificaciones:'Notificaciones'};
const slugFor=(page:string)=>Object.entries(pageSlugs).find(([,v])=>v===page)?.[0]||'inicio';
function parseHash(){
 const raw = window.location.hash.replace(/^#\/?/,'');
 const [pathPart, queryPart=''] = raw.split('?');
 const page = pageSlugs[(pathPart||'inicio').toLowerCase()] || 'Inicio';
 const q = new URLSearchParams(queryPart);
 return {page, program:q.get('program')||'', week:q.get('week')||'', task:q.get('task')||'', doc:q.get('doc')||'', prog:q.get('prog')||'', profile:q.get('profile')||'', view:q.get('view')||''};
}
function buildHash({page,program,week,task,doc,prog,profile,view}:{page:string;program?:string;week?:string;task?:string;doc?:string;prog?:string;profile?:string;view?:string}){
 const q = new URLSearchParams();
 if(program) q.set('program',program);
 if(page==='Calendario' && week) q.set('week',week);
 if(task) q.set('task',task);
 if(doc) q.set('doc',doc);
 if(prog) q.set('prog',prog);
 if(profile) q.set('profile',profile);
 if(view==='panel') q.set('view','panel');
 const qs=q.toString();
 return '#/'+slugFor(page)+(qs?'?'+qs:'');
}
const states=['Tarea solicitada','En proceso','Revisión','Finalizado','Ajustes'];
const taskTypes=['REELS','SEGMENTO'];
const defaultPrograms=['DANANN','WPLAY','PXLV','CHARLAS','CÁPSULAS ÁLVARO','TARANTÓPOLIS','Economía P/Arg','OLMEDO'];

function stripHtml(html?:string){
 return String(html||'').replace(/<[^>]*>/g,' ').replace(/&nbsp;/g,' ').replace(/\s+/g,' ').trim();
}
function startOfWeek(d:Date){
 const x=new Date(d); const day=(x.getDay()+6)%7; x.setDate(x.getDate()-day); x.setHours(0,0,0,0); return x;
}
function addDays(d:Date,n:number){ const x=new Date(d); x.setDate(x.getDate()+n); return x; }
function sameDay(a:Date,b:Date){ return a.getFullYear()===b.getFullYear() && a.getMonth()===b.getMonth() && a.getDate()===b.getDate(); }

function localDateKey(d:Date){ const y=d.getFullYear(); const m=String(d.getMonth()+1).padStart(2,'0'); const da=String(d.getDate()).padStart(2,'0'); return `${y}-${m}-${da}`; }
function taskOrder(task:Row){const value=Number(task.kanban_order);return Number.isFinite(value)?value:(Date.parse(task.created_at)||0)}
function orderedTasks(rows:Row[]){return [...rows].sort((a,b)=>taskOrder(a)-taskOrder(b)||String(a.id).localeCompare(String(b.id)))}


const teamLinks=[
 {title:'Parrilla',description:'La programación del equipo',icon:Sheet,color:'#d5f3e3',ink:'#185c40',url:'https://docs.google.com/spreadsheets/d/14NjW6ia-aXdnGiTcC5SnyUKbuGz17s_meMBQRe8X34c/edit?usp=sharing'},
 {title:'Presentación',description:'Ideas y propuestas compartidas',icon:Presentation,color:'#fff0ba',ink:'#705015',url:'https://docs.google.com/presentation/d/1lBHsBnb3dyK2GmExIVHbw_LaWLED64VITRL094MtpLY/edit?usp=sharing'},
 {title:'Materiales gráficos',description:'Recursos visuales del estudio',icon:Palette,color:'#eadbff',ink:'#60378b',url:'https://drive.google.com/drive/folders/1LQhbPLOA7XlIXerMPm-ULemlU-gAT010?usp=sharing'},
 {title:'Edición Depe',description:'Carpeta de edición',icon:Scissors,color:'#d5eaff',ink:'#245783',url:'https://drive.google.com/drive/folders/1p7XgdgF7JWc6LzM2saGo1B1fhedIxW7A?usp=sharing'},
 {title:'Edición Génesis',description:'Carpeta de edición',icon:Scissors,color:'#ffdae8',ink:'#8a3555',url:'https://drive.google.com/drive/folders/18F485drZzcd4qAhwbChc-AG9JBH_-F6B?usp=sharing'},
 {title:'Edición Mauro',description:'Carpeta de edición',icon:Scissors,color:'#ffdfc8',ink:'#87471d',url:'https://drive.google.com/drive/folders/1-Db6cs3Uv0nEOLNWwXtZ0Mg5p08Pm95o?usp=sharing'},
 {title:'Grabaciones',description:'Todo lo que salió al aire',icon:Video,color:'#cbefef',ink:'#205f64',url:'https://drive.google.com/drive/folders/1fm_l_FBfZWtYQ0X-D1NXUyP7c4SQqZZ-?usp=sharing'},
];

function App(){
 const SUPER_ADMIN_EMAIL='mauroivanmedel@gmail.com';
 const initialRoute = parseHash();
 const [loadedUserId,setLoadedUserId]=useState<string|null>(null);
 const [pinnedIds,setPinnedIds]=useState<string[]>([]);
 const [pinsError,setPinsError]=useState('');
 const [draggedTask,setDraggedTask]=useState<string|null>(null);
 const [dropState,setDropState]=useState<string|null>(null);
 const [dropTarget,setDropTarget]=useState<{taskId:string;edge:'before'|'after'}|null>(null);
 const [movingTask,setMovingTask]=useState<string|null>(null);
 const suppressTaskClick=React.useRef(false);
 const [taskComments,setTaskComments]=useState<Row[]>([]);
 const [commentsError,setCommentsError]=useState('');
 const [sidebarCollapsed,setSidebarCollapsed]=useState(()=>localStorage.getItem('ey-sidebar-collapsed')==='true');
 const [railCollapsed,setRailCollapsed]=useState(()=>localStorage.getItem('ey-rail-collapsed')==='true');
 const [topbarMenu,setTopbarMenu]=useState<'notifications'|'account'|null>(null);
 const [notificationView,setNotificationView]=useState<'all'|'unread'>('all');
 const [notificationHistoryView,setNotificationHistoryView]=useState<'active'|'archived'>('active');
 const [taskFilters,setTaskFilters]=useState({program:'',priority:'',assignee:'',type:''});
 const [taskView,setTaskView]=useState<'board'|'archived'>('board');
 const [archiveSearch,setArchiveSearch]=useState('');
 const [selectedProfileId,setSelectedProfileId]=useState(initialRoute.profile);
 const [profileStats,setProfileStats]=useState<Row|null>(null);
 const [profileStatsLoading,setProfileStatsLoading]=useState(false);
 const [avatarSaving,setAvatarSaving]=useState(false);
 const topbarMenusRef=React.useRef<HTMLDivElement>(null);
 useEffect(()=>{localStorage.setItem('ey-sidebar-collapsed',String(sidebarCollapsed))},[sidebarCollapsed]);
 useEffect(()=>{localStorage.setItem('ey-rail-collapsed',String(railCollapsed))},[railCollapsed]);
 const [page,setPage]=useState(initialRoute.page),[dark,setDark]=useState(localStorage.getItem('ey-theme')==='dark'),[session,setSession]=useState<any>(null),[authReady,setAuthReady]=useState(!db),[profile,setProfile]=useState<Row|null>(null),[data,setData]=useState<Record<string,Row[]>>({programs:[],tasks:[],documents:[],profiles:[],notifications:[],assets:[],program_members:[]}),[modal,setModal]=useState<any>(null),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[query,setQuery]=useState(''),[program,setProgram]=useState(initialRoute.program),[weekOf,setWeekOf]=useState(()=>{const base = initialRoute.week?new Date(initialRoute.week+'T00:00:00'):new Date(2026,11,7); const d = isNaN(base.getTime())?new Date(2026,11,7):base; const day=(d.getDay()+6)%7; d.setDate(d.getDate()-day); d.setHours(0,0,0,0); return d;}),[mobile,setMobile]=useState(false),[loading,setLoading]=useState(false),[loadError,setLoadError]=useState(''),[authView,setAuthView]=useState<'login'|'recover'>('login'),[loginMode,setLoginMode]=useState<'team'|'superadmin'>('team'),[adminUsers,setAdminUsers]=useState<any[]>([]),[adminUsersLoading,setAdminUsersLoading]=useState(false),[adminUsersError,setAdminUsersError]=useState(''),[creatingUser,setCreatingUser]=useState(false),[newUserUsername,setNewUserUsername]=useState(''),[newUserPassword,setNewUserPassword]=useState(''),[newUserName,setNewUserName]=useState(''),[superView,setSuperView]=useState<'panel'|'app'>(()=> (initialRoute.view==='panel'?'panel':'app'));
 const admin=profile?.role==='administrador',editor=admin||profile?.role==='operador';
 const isSuperAdmin = String(session?.user?.email||'').toLowerCase()===SUPER_ADMIN_EMAIL;
 function canEditItem(item:Row){
  if(!session)return false;
  if(!item.id)return editor;
  return admin||item.created_by===session.user.id||(item.co_owner_ids||[]).includes(session.user.id);
 }
 const teamProfiles=data.profiles.map(p=>({...p,program_ids:data.program_members.filter(m=>m.user_id===p.id).map(m=>m.program_id)}));
 function accessControls(item:Row,kind:'task'|'document'){
  return <ShareControls item={item.id?item:{...item,created_by:session?.user?.id}} kind={kind} profiles={teamProfiles} currentUserId={session?.user?.id||''} isAdmin={admin} onChange={values=>updateSharing(kind,item.id,values)} onDelete={()=>deleteItem(kind,item.id)}/>;
 }
 useEffect(()=>{if(!session)setLoadedUserId(null)},[session?.user?.id]);
 async function loadAdminUsers(){
  if(!session?.access_token) return;
  setAdminUsersLoading(true);setAdminUsersError('');
  try{
   const r=await fetch('/api/admin/users',{headers:{Authorization:`Bearer ${session.access_token}`}});
   const j=await r.json().catch(()=>({}));
   if(!r.ok) throw Error(j.error||'No se pudieron cargar los usuarios.');
   setAdminUsers(j.users||[]);
  }catch(e:any){setAdminUsersError(e.message||'No se pudieron cargar los usuarios.')}
  finally{setAdminUsersLoading(false)}
 }
 async function setUserPassword(userId:string,email:string){
  const password = await requestValue(`Nueva contraseña para ${email} (mínimo 8 caracteres)`,{title:'Cambiar contraseña',type:'password',confirmLabel:'Actualizar contraseña'});
  if(password===null) return;
  if(password.length<8){setNotice('La contraseña debe tener al menos 8 caracteres.');return;}
  setBusy(true);
  try{
   const r=await fetch(`/api/admin/users/${encodeURIComponent(userId)}/password`,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${session?.access_token||''}`},body:JSON.stringify({password})});
   const j=await r.json().catch(()=>({}));
   if(!r.ok) throw Error(j.error||'No se pudo cambiar la contraseña.');
   setNotice(`Contraseña actualizada para ${email}.`);
  }catch(e:any){setNotice(e.message||'No se pudo cambiar la contraseña.')}
  finally{setBusy(false)}
}
async function createUser(){
  if(!session?.access_token) return;
  if(!newUserUsername){setNotice('Nombre de usuario requerido.');return;}
  if(newUserPassword.length<8){setNotice('La contraseña debe tener al menos 8 caracteres.');return;}
  setBusy(true);
  try{
    const r=await fetch('/api/admin/users',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${session.access_token}`},body:JSON.stringify({username:newUserUsername,password:newUserPassword,full_name:newUserName})});
    let j;
    try{j=await r.json()}catch(_){j={error:`HTTP ${r.status}`}}
    if(!r.ok) throw Error(typeof j.error==='string'?j.error:(j.error&&j.error.message?j.error.message:JSON.stringify(j)||'No se pudo crear el usuario.'));
    setNotice(`Usuario ${newUserUsername} creado.`);
    setNewUserUsername('');setNewUserPassword('');setNewUserName('');setCreatingUser(false);
    await loadAdminUsers();
  }catch(e:any){setNotice(e.message||'No se pudo crear el usuario.')}
  finally{setBusy(false)}
}
async function deleteUser(userId:string,email:string){
  if(!confirm(`¿Eliminar al usuario ${email}? Esta acción no se deshace.`))return;
  if(!session?.access_token) return;
  setBusy(true);
  try{
    const r=await fetch(`/api/admin/users/${encodeURIComponent(userId)}`,{method:'DELETE',headers:{Authorization:`Bearer ${session.access_token}`}});
    const j=await r.json().catch(()=>({}));
    if(!r.ok) throw Error(j.error||'No se pudo eliminar el usuario.');
    setNotice(`Usuario ${email} eliminado.`);
    await loadAdminUsers();
  }catch(e:any){setNotice(e.message||'No se pudo eliminar el usuario.')}
  finally{setBusy(false)}
}
useEffect(()=>{document.documentElement.dataset.theme=dark?'dark':'light';localStorage.setItem('ey-theme',dark?'dark':'light')},[dark]);
 useEffect(()=>{if(!db){setAuthReady(true);return;}db.auth.getSession().then(({data})=>{setSession(data.session);setAuthReady(true)});const {data:s}=db.auth.onAuthStateChange((event,sess)=>{setSession(sess);setAuthReady(true);if(event==='PASSWORD_RECOVERY')setModal({type:'password'})});return()=>s.subscription.unsubscribe()},[]);
 useEffect(()=>{if(!session){setLoadError('');setData({programs:[],tasks:[],documents:[],profiles:[],notifications:[],assets:[],program_members:[]});setProfile(null);return}refresh();if(!db)return;const channel=db.channel('ey-updates').on('postgres_changes',{event:'*',schema:'public'},()=>refresh()).subscribe();const timer=setInterval(refresh,60000);return()=>{db!.removeChannel(channel);clearInterval(timer)}},[session]);
 useEffect(()=>{if(isSuperAdmin) loadAdminUsers();},[isSuperAdmin,session?.access_token]);
 useEffect(()=>{
  if(!db||!session){setPinnedIds([]);setPinsError('');return;}
  let active=true;
  db.from('document_pins').select('document_id').eq('user_id',session.user.id).then(({data:pins,error})=>{
   if(!active)return;
   if(error){setPinsError('Para fijar elementos, falta habilitar la migración 20261212_library_spaces_and_pins.sql.');return;}
   setPinsError('');setPinnedIds((pins||[]).map(pin=>pin.document_id));
  });
  return()=>{active=false};
 },[session?.user?.id,data.documents]);
 useEffect(()=>{
  const apply=()=>{
   const r=parseHash();
   setPage(r.page);
    setProgram(r.program||'');
    if(r.page==='Perfil')setSelectedProfileId(r.profile||session?.user?.id||'');
   if(r.view==='panel') setSuperView('panel'); else setSuperView('app');
   if(r.week){const d=new Date(r.week+'T00:00:00'); if(!isNaN(d.getTime())){const day=(d.getDay()+6)%7; d.setDate(d.getDate()-day); d.setHours(0,0,0,0); setWeekOf(prev=> localDateKey(prev)===localDateKey(d)?prev:d);}}
   if(r.task){const t=data.tasks.find(x=>String(x.id)===r.task); if(t) setModal({type:'task',row:t});}
   else if(r.doc){const d=data.documents.find(x=>String(x.id)===r.doc); if(d) setModal({type:'document',row:d});}
   else if(r.prog){const p=data.programs.find(x=>String(x.id)===r.prog); if(p) setModal({type:'program',row:p});}
   else setModal((m:any)=> (m?.type==='task'||m?.type==='document'||m?.type==='program') && m?.row?.id ? null : m);
  };
  window.addEventListener('hashchange',apply);
  return ()=>window.removeEventListener('hashchange',apply);
  },[data.tasks,data.documents,data.programs,session?.user?.id]);
 useEffect(()=>{ // resolve deep link once data arrives
  const r=parseHash();
  if(r.task){const t=data.tasks.find(x=>String(x.id)===r.task); if(t) setModal({type:'task',row:t});}
  if(r.doc){const d=data.documents.find(x=>String(x.id)===r.doc); if(d) setModal({type:'document',row:d});}
  if(r.prog){const p=data.programs.find(x=>String(x.id)===r.prog); if(p) setModal({type:'program',row:p});}
 },[data.tasks.length,data.documents.length,data.programs.length]);
 useEffect(()=>{
  if(!authReady) return;
  const pendingRoute = parseHash();
  if((pendingRoute.task || pendingRoute.doc || pendingRoute.prog) && !modal) return;
  const modalForHash = (modal?.type==='task'||modal?.type==='document'||modal?.type==='program') ? modal : null;
   const desired = routeHash(page,program,weekOf,modalForHash,superView);
  if(window.location.hash !== desired) window.location.replace(desired);
  },[page,program,weekOf,modal?.type,modal?.row?.id,superView,isSuperAdmin,authReady,selectedProfileId]);
  useEffect(()=>{
   if(!db||!session||page!=='Perfil'||!selectedProfileId){setProfileStats(null);return}
   let active=true;setProfileStatsLoading(true);
   db.rpc('get_profile_task_stats',{p_user_id:selectedProfileId}).then(({data:stats,error})=>{if(!active)return;setProfileStats(error?null:(stats||{}));if(error)setNotice(String(error.message).includes('get_profile_task_stats')?'Falta aplicar la migración 20261216_user_profiles_task_metrics.sql.':error.message);setProfileStatsLoading(false)});
   return()=>{active=false};
  },[page,selectedProfileId,session?.user?.id]);
 useEffect(()=>{if(!modal||modal.type==='document'||modal.type==='task')return;const previous=document.activeElement as HTMLElement;const panel=document.querySelector('.modal') as HTMLElement;const focusable=()=>Array.from(panel.querySelectorAll<HTMLElement>('button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),textarea:not(:disabled)'));focusable()[0]?.focus();const trap=(e:KeyboardEvent)=>{if(e.key!=='Tab')return;const nodes=focusable(),first=nodes[0],last=nodes[nodes.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus()}};document.addEventListener('keydown',trap);const overflow=document.body.style.overflow;document.body.style.overflow='hidden';return()=>{document.removeEventListener('keydown',trap);document.body.style.overflow=overflow;previous?.focus()}},[modal]);
 useEffect(()=>{
  setTaskComments([]);setCommentsError('');
  if(!db||!session||modal?.type!=='task'||!modal.row?.id)return;
  let active=true;
  const taskId=modal.row.id;
  const load=async()=>{
   const {data:comments,error}=await db!.from('task_comments').select('*').eq('task_id',taskId).order('created_at');
   if(!active)return;
   if(error){setCommentsError('No se pudieron cargar los comentarios. Verificá la migración 20261210_task_comments_and_attachments.sql.');return;}
   setCommentsError('');setTaskComments(comments||[]);
  };
  void load();
  const channel=db.channel('task-comments-'+taskId).on('postgres_changes',{event:'*',schema:'public',table:'task_comments',filter:'task_id=eq.'+taskId},()=>void load()).subscribe();
  const timer=setInterval(()=>void load(),15000);
  return()=>{active=false;clearInterval(timer);void db!.removeChannel(channel)};
 },[modal?.type,modal?.row?.id,session?.user?.id]);
 useEffect(()=>{if(!notice)return;const t=setTimeout(()=>setNotice(''),4500);return()=>clearTimeout(t)},[notice]);
 useEffect(()=>{if(!topbarMenu)return;const close=(event:MouseEvent)=>{if(!topbarMenusRef.current?.contains(event.target as Node))setTopbarMenu(null)};const escape=(event:KeyboardEvent)=>{if(event.key==='Escape')setTopbarMenu(null)};document.addEventListener('mousedown',close);document.addEventListener('keydown',escape);return()=>{document.removeEventListener('mousedown',close);document.removeEventListener('keydown',escape)}},[topbarMenu]);

 async function refresh(){if(!db||!session)return;setLoading(true);setLoadError('');try{const tables=Object.keys(data);const results=await Promise.all(tables.map(t=>db!.from(t).select('*')));const failed=results.find(r=>r.error);if(failed)throw failed.error;const next=Object.fromEntries(tables.map((t,i)=>[t,results[i].data||[]]));
 next.programs=next.programs.map((p:Row)=>({...p,name:repairProgramText(p.name||''),description:p.description==null?p.description:repairProgramText(p.description)}));
 setData(next);setProfile(next.profiles.find((p:Row)=>p.id===session.user.id)||null);setLoadedUserId(session.user.id)}catch(e:any){setLoadError('No se pudieron cargar los datos. '+(e.message||''))}finally{setLoading(false)}}
 function open(type:string,row?:Partial<Row>){
  if(!db){setModal({type:'connection'});return}
  if(!session){setModal({type:'auth'});return}
  if(type==='task' && row?.id){ openRoute({page,task:String(row.id)}); return; }
   if(type==='document' && row?.id){ openRoute({page:'Biblioteca',doc:String(row.id)}); return; }
  if(type==='program' && row?.id){ openRoute({page:'Programas',prog:String(row.id)}); return; }
  setModal({type,row});
 }
 async function mutate(table:string,values:any,id?:string){if(!db)throw Error('Conectá Supabase para guardar.');const r=id?await db.from(table).update(values).eq('id',id).select().single():await db.from(table).insert(values).select().single();if(r.error)throw r.error;return r.data}
 async function completionPatch(task:Row,nextStatus:string,nextType=String(task?.task_type||'REELS')){
  const wasCompleted=task?.status==='Finalizado';
  if(nextStatus==='Finalizado'&&!wasCompleted){
   const isSegment=nextType==='SEGMENTO';
   const amount=await requestValue(`¿Cuántos ${isSegment?'segmentos':'reels'} hiciste en esta tarea?`,{title:'Producción realizada',type:'number',confirmLabel:'Finalizar tarea'});
   if(amount===null)throw Error('Finalización cancelada. La tarea no cambió de estado.');
   const completedAmount=Number(amount);
   if(!Number.isInteger(completedAmount)||completedAmount<0)throw Error('Ingresá una cantidad entera igual o mayor que cero.');
   return {completed_at:new Date().toISOString(),completed_reels:isSegment?0:completedAmount,completed_segments:isSegment?completedAmount:0};
  }
  if(nextStatus!=='Finalizado'&&wasCompleted)return {completed_at:null,completed_reels:0,completed_segments:0};
  return {};
 }
 async function saveTask(values:TaskValues){
   if(!session||!canEditItem(modal?.row||{}))throw Error('No tenés permiso para editar tareas.');
   const completion=await completionPatch(modal?.row||{},values.status,values.task_type);
   setBusy(true);
   try{
   const statusChanged=modal?.row?.id&&modal.row.status!==values.status;
   const lastOrder=Math.max(0,...data.tasks.filter(t=>t.id!==modal?.row?.id&&(t.status||states[0])===values.status).map(taskOrder));
   const saved=await mutate('tasks',{...values,...completion,links:values.attachments.map(a=>a.url),...(statusChanged?{kanban_order:lastOrder+1024}:{}),...(!modal?.row?.id?{created_by:session.user.id}:{})},modal?.row?.id);
   await refresh();
   setModal({type:'task',row:saved});
   window.location.hash=buildHash({page,program,week:localDateKey(weekOf),task:saved.id,view:isSuperAdmin?superView:''});
   setNotice('Tarea guardada.');
  }catch(e:any){
   if(String(e.message).includes('tasks_status_check'))throw Error('Falta aplicar 20261209_editorial_task_statuses.sql en Supabase. La tarea no se guardó; tus cambios siguen aquí.');
   if(String(e.message).includes('attachments'))throw Error('Falta aplicar 20261210_task_comments_and_attachments.sql en Supabase.');
   if(String(e.message).includes('kanban_order'))throw Error('Falta aplicar 20261215_task_kanban_order.sql en Supabase.');
   throw e;
  }finally{setBusy(false)}
 }
 async function postTaskComment(body:string,mentions:string[]){
  if(!db||!session||modal?.type!=='task'||!modal.row?.id)throw Error('Guardá la tarea antes de comentar.');
  const saved=await mutate('task_comments',{task_id:modal.row.id,author_id:session.user.id,body,mentioned_user_ids:mentions});
  setTaskComments(rows=>rows.some(c=>c.id===saved.id)?rows:[...rows,saved]);
 }
 async function saveDocument(values:{title:string;content:string;program_id:string|null;cover_style:string;kind:string;url:string;assignee_id:string|null},linkedTaskIds:string[]){
  if(!db||!session||!canEditItem(modal?.row||{})) throw Error('No tenés permiso para guardar este elemento.');
  setBusy(true);
  try{
   const {data:saved,error}=await db.rpc('save_document_workspace',{p_id:modal?.row?.id||null,p_title:values.title,p_content:values.content,p_program_id:values.program_id,p_cover_style:values.cover_style,p_task_ids:linkedTaskIds,p_kind:values.kind,p_url:values.url,p_assignee_id:values.assignee_id});
    if(error) throw Error(error.message.includes('save_document_workspace')?'Falta aplicar la migración 20261212_library_spaces_and_pins.sql en Supabase.':error.message);
   await refresh();
   setModal({type:'document',row:saved});
   window.location.hash=buildHash({page:'Biblioteca',program,doc:saved.id,view:isSuperAdmin?superView:''});
   setNotice('Elemento de Biblioteca y tareas vinculadas guardados.');
  }finally{setBusy(false)}
 }
 async function updateSharing(kind:'task'|'document',id:string,values:{co_owner_ids:string[];visibility:'private'|'public'}){
  if(!id)throw Error('Guardá el elemento antes de compartirlo.');
  const table=kind==='task'?'tasks':'documents';
  const saved=await mutate(table,values,id);
  setData(current=>({...current,[table]:current[table].map(item=>item.id===id?saved:item)}));
  setModal((current:any)=>current?.row?.id===id?{...current,row:saved}:current);
 }
 async function togglePin(item:Row){
  if(!db||!session)throw Error('Iniciá sesión para fijar elementos.');
  const pinned=pinnedIds.includes(item.id);
  const result=pinned
   ?await db.from('document_pins').delete().eq('user_id',session.user.id).eq('document_id',item.id)
   :await db.from('document_pins').insert({user_id:session.user.id,document_id:item.id});
  if(result.error)throw Error(result.error.message);
  setPinsError('');setPinnedIds(ids=>pinned?ids.filter(id=>id!==item.id):Array.from(new Set([...ids,item.id])));
 }
 async function deleteItem(kind:'task'|'document',id:string){
  if(!db||!id)throw Error('Elemento no disponible.');
  const {error}=await db.rpc('delete_owned_item',{p_kind:kind,p_id:id});
  if(error)throw Error(error.message);
  setModal(null);
  window.location.hash=buildHash({page,program,week:localDateKey(weekOf),view:isSuperAdmin?superView:''});
  await refresh();setNotice('Elemento eliminado.');
 }
 async function setTaskArchived(task:Row,archived:boolean){
  if(task.status!=='Finalizado'&&!task.archived_at)throw Error('Solo se pueden archivar tareas finalizadas.');
  const saved=await mutate('tasks',{archived_at:archived?new Date().toISOString():null},task.id);
  setData(current=>({...current,tasks:current.tasks.map(t=>t.id===saved.id?saved:t)}));
  setModal(null);window.location.hash=buildHash({page:'Tareas',view:isSuperAdmin?superView:''});
  setTaskView(archived?'archived':'board');setNotice(archived?'Tarea archivada.':'Tarea restaurada.');
 }
 async function submit(e:React.FormEvent<HTMLFormElement>){e.preventDefault();if(!db)return;setBusy(true);const f=new FormData(e.currentTarget),v=Object.fromEntries(f.entries());try{
 if(modal?.type==='login'){const r=await db.auth.signInWithPassword({email:String(v.email),password:String(v.password)});if(r.error)throw r.error;setNotice('Bienvenido/a.');return;}
 if(modal.type==='auth'){const r=await db.auth.signInWithPassword({email:String(v.email),password:String(v.password)});if(r.error)throw r.error;}
 if(modal.type==='recover'){const {error}=await db.auth.resetPasswordForEmail(String(v.email),{redirectTo:window.location.origin});if(error)throw error;setModal(null);setNotice('Si el correo tiene una cuenta, recibirás un enlace para elegir tu contraseña.');return;}
 if(modal.type==='password'){if(v.password!==v.confirm_password)throw Error('Las contraseñas no coinciden.');const {error}=await db.auth.updateUser({password:String(v.password)});if(error)throw error;setModal(null);setNotice('Contraseña guardada. Ya podés usar tu cuenta.');return;}
 if(modal.type==='program'){await mutate('programs',{name:v.name,description:v.description,color:v.color,brand_notes:v.brand_notes},modal.row?.id)}
 if(modal.type==='document'){await mutate('documents',{title:v.title,content:v.content,program_id:v.program_id,created_by:session.user.id},modal.row?.id)}
 if(modal.type==='task'){
  const links = String(v.links||'').split('\n').map(s=>s.trim()).filter(Boolean);
  const cover = String(v.cover_url||'').trim(); if(cover) links.unshift(cover);
  const dueDate = String(v.due_date||'').trim();
  const dueTime = String(v.due_time||'').trim();
  const dueAt = dueDate ? new Date(`${dueDate}T${dueTime||'12:00'}`).toISOString() : null;
  const payload:any={title:v.title,description:v.description,program_id:v.program_id,status:v.status||'Tarea solicitada',priority:v.priority||'Media',task_type:v.task_type||'REELS',assignee_id:v.assignee_id||null,document_id:v.document_id||null,due_at:dueAt,links:Array.from(new Set(links)),cover_url:cover||null};
  if(!modal.row?.id) payload.created_by=session.user.id;
  try{
    await mutate('tasks',payload,modal.row?.id);
  }catch(err:any){
    const msg=String(err?.message||'');
    if(msg.includes('tasks_status_check')){
      throw Error('No se guardó la tarea: la base de datos todavía usa los estados anteriores. Falta aplicar 20261209_editorial_task_statuses.sql en Supabase. Tus datos siguen en el formulario.');
    } else {
      throw err;
    }
  }
 }
 if(modal.type==='member'){await mutate('profiles',{role:v.role},modal.row.id);const current=data.program_members.filter(m=>m.user_id===modal.row.id);const chosen=f.getAll('programs').map(String);for(const p of chosen.filter(id=>!current.some(m=>m.program_id===id))){await mutate('program_members',{user_id:modal.row.id,program_id:p})}for(const m of current.filter(m=>!chosen.includes(m.program_id))){const r=await db.from('program_members').delete().eq('id',m.id);if(r.error)throw r.error}}
 if(modal.type==='asset'){const file=f.get('file') as File;if(!file?.size)throw Error('Seleccioná un archivo.');if(file.size>20*1024*1024)throw Error('El archivo supera los 20 MB.');const path=`${v.program_id}/${crypto.randomUUID()}/${file.name.replace(/[^a-zA-Z0-9._-]/g,'_')}`;const r=await db.storage.from('materials').upload(path,file);if(r.error)throw r.error;try{await mutate('assets',{name:file.name,path,kind:v.kind,program_id:v.program_id,task_id:v.task_id||null,created_by:session.user.id})}catch(err){await db.storage.from('materials').remove([path]);throw err}}
 if(modal?.row?.id && (modal.type==='task'||modal.type==='document'||modal.type==='program')) window.location.hash = buildHash({page,program,week:localDateKey(weekOf),view:isSuperAdmin?superView:''}); else setModal(null); await refresh(); setNotice('Guardado correctamente');
 }catch(e:any){setNotice(e.message==='Invalid login credentials'?'Correo o contraseña incorrectos.':(e.message||'Ocurrió un error.'))}finally{setBusy(false)}}
  async function moveTask(task:Row,value:string,targetId?:string,edge:'before'|'after'='after'){
   if(!canEditItem(task)||movingTask||!states.includes(value))return;
   let completion:Row;
   try{completion=await completionPatch(task,value)}catch(e:any){setNotice(e.message||'No se pudo cambiar el estado.');return}
   const column=orderedTasks(tasks.filter(t=>t.id!==task.id&&(t.status||states[0])===value));
   const targetIndex=targetId?column.findIndex(t=>t.id===targetId):-1;
   const insertAt=targetIndex<0?column.length:targetIndex+(edge==='after'?1:0);
   const previous=column[insertAt-1],next=column[insertAt];
   const kanbanOrder=previous&&next?(taskOrder(previous)+taskOrder(next))/2:previous?taskOrder(previous)+1024:next?taskOrder(next)-1024:Date.now();
   setMovingTask(task.id);
   try{
    const saved=await mutate('tasks',{status:value,kanban_order:kanbanOrder,...completion},task.id);
    setData(current=>({...current,tasks:current.tasks.map(t=>t.id===saved.id?saved:t)}));
    setNotice(task.status===value?'Orden de tareas actualizado.':'Tarea movida a '+value+'.');
   }catch(e:any){const message=String(e.message||'');setNotice(message.includes('kanban_order')?'Falta aplicar la migración 20261215_task_kanban_order.sql.':message.includes('tasks_status_check')?'No se movió la tarea. Falta aplicar la migración de estados en Supabase.':('No se pudo mover la tarea: '+message))}
   finally{setMovingTask(null)}
  }
  function dragTask(e:React.DragEvent,id:string){
   if(!canEditItem(data.tasks.find(t=>t.id===id)||{})||movingTask){e.preventDefault();return;}
   e.dataTransfer.setData('text/plain',id);e.dataTransfer.effectAllowed='move';
   suppressTaskClick.current=true;setDraggedTask(id);
  }
  function endTaskDrag(){
   setDraggedTask(null);setDropState(null);setDropTarget(null);
   setTimeout(()=>{suppressTaskClick.current=false},0);
  }
  function overTaskColumn(e:React.DragEvent,value:string){
   if(!draggedTask||movingTask)return;
   e.preventDefault();e.dataTransfer.dropEffect='move';setDropState(value);setDropTarget(null);
  }
  function overTaskCard(e:React.DragEvent,value:string,targetId:string){
   if(!draggedTask||movingTask||draggedTask===targetId)return;
   e.preventDefault();e.stopPropagation();e.dataTransfer.dropEffect='move';
   const bounds=e.currentTarget.getBoundingClientRect();
   setDropState(value);setDropTarget({taskId:targetId,edge:e.clientY<bounds.top+bounds.height/2?'before':'after'});
  }
  function dropTask(e:React.DragEvent,value:string,targetId?:string,edge:'before'|'after'='after'){
   e.preventDefault();e.stopPropagation();
   const task=data.tasks.find(t=>t.id===draggedTask&&t.id===e.dataTransfer.getData('text/plain'));
   endTaskDrag();
   if(task&&task.id!==targetId)void moveTask(task,value,targetId,edge);
  }
  function dropTaskOnCard(e:React.DragEvent,value:string,targetId:string){
   const bounds=e.currentTarget.getBoundingClientRect();
   dropTask(e,value,targetId,e.clientY<bounds.top+bounds.height/2?'before':'after');
  }
 async function download(asset:Row){if(!db)return;const r=await db.storage.from('materials').createSignedUrl(asset.path,120);if(r.error){setNotice(r.error.message);return}window.open(r.data.signedUrl,'_blank')}
 async function markNotification(item:Row){
  try{
   if(!item.read_at) await mutate('notifications',{read_at:new Date().toISOString()},item.id);
   setTopbarMenu(null);
   if(item.task_id){const task=data.tasks.find(t=>t.id===item.task_id);if(task)open('task',task)}
   await refresh();
  }catch(e:any){setNotice(e.message||'No se pudo actualizar la notificación.')}
 }
  async function markAllNotifications(){
   if(!db||!session)return;
   try{const {error}=await db.from('notifications').update({read_at:new Date().toISOString()}).eq('user_id',session.user.id).is('read_at',null).is('archived_at',null);if(error)throw error;await refresh()}
   catch(e:any){setNotice(e.message||'No se pudieron marcar las notificaciones.')}
  }
  async function setNotificationArchived(item:Row,archived:boolean){
   try{
    await mutate('notifications',{archived_at:archived?new Date().toISOString():null},item.id);
    await refresh();
    setNotice(archived?'Notificación archivada.':'Notificación restaurada.');
   }catch(e:any){
    const message=String(e.message||'');
    setNotice(message.includes('archived_at')?'Falta aplicar la migración 20261214_notifications_archive.sql.':message||'No se pudo actualizar la notificación.');
   }
  }
 async function chooseAvatar(avatarKey:string){
  if(!db||!session||avatarSaving)return;
  setAvatarSaving(true);
  try{
   const {data:saved,error}=await db.rpc('set_profile_avatar',{p_avatar_key:avatarKey});
   if(error)throw error;
   const savedProfile=Array.isArray(saved)?saved[0]:saved;
   if(!savedProfile)throw Error('No se recibió el perfil actualizado.');
   setProfile(savedProfile);setData(current=>({...current,profiles:current.profiles.map(p=>p.id===savedProfile.id?savedProfile:p)}));setNotice('Avatar actualizado.');
  }catch(e:any){const message=String(e.message||'');setNotice(message.includes('avatar_key')||message.includes('set_profile_avatar')?'Falta aplicar la migración 20261213_profiles_avatar.sql.':message||'No se pudo actualizar el avatar.')}
  finally{setAvatarSaving(false)}
 }
 function getProgram(id?:string){return data.programs.find(p=>p.id===id)}
 function dateLabel(value?:string){return value?new Date(value).toLocaleDateString('es-AR',{day:'numeric',month:'short'}):''}
 function dateTimeLabel(value?:string){return value?new Date(value).toLocaleString('es-AR',{day:'2-digit',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit'}):''}
 function routeHash(nextPage=page,nextProgram=program,nextWeek=weekOf,nextModal=modal,nextSuperView=superView){
  const week = localDateKey(nextWeek);
  const task = nextModal?.type==='task' && nextModal?.row?.id ? String(nextModal.row.id) : '';
  const doc = nextModal?.type==='document' && nextModal?.row?.id ? String(nextModal.row.id) : '';
  const prog = nextModal?.type==='program' && nextModal?.row?.id ? String(nextModal.row.id) : '';
  return buildHash({page:nextPage,program:nextProgram,week,task,doc,prog,profile:nextPage==='Perfil'?selectedProfileId:'',view:isSuperAdmin?nextSuperView:''});
 }
 function navigate(next:string){setPage(next);setMobile(false);setTopbarMenu(null);window.location.hash = routeHash(next,program,weekOf,null,superView)}
  function openRoute(next:{page?:string;program?:string;week?:Date;task?:string;doc?:string;prog?:string}){
   window.location.hash = buildHash({page:next.page||page,program:next.program??program,week:localDateKey(next.week||weekOf),task:next.task,doc:next.doc,prog:next.prog,profile: page==='Perfil'?selectedProfileId:'',view:isSuperAdmin?superView:''});
  }
 function openProfile(id:string){setSelectedProfileId(id);setPage('Perfil');setTopbarMenu(null);window.location.hash=buildHash({page:'Perfil',profile:id,view:isSuperAdmin?superView:''})}
 const tasks=data.tasks.filter(t=>!t.archived_at&&(!program||t.program_id===program)&&t.title?.toLowerCase().includes(query.toLowerCase()));
  const archivedTasks=orderedTasks(data.tasks.filter(t=>t.archived_at&&String(t.title||'').toLocaleLowerCase().includes(archiveSearch.toLocaleLowerCase())));
  const now=new Date();const weekStart=startOfWeek(now);const completedAll=data.tasks.filter(t=>t.status==='Finalizado'&&t.completed_at);const completedToday=completedAll.filter(t=>sameDay(new Date(t.completed_at),now));const completedWeek=completedAll.filter(t=>{const d=new Date(t.completed_at);return d>=weekStart&&!sameDay(d,now);});
 const kanbanTasks=tasks.filter(t=>(!taskFilters.program||t.program_id===taskFilters.program)&&(!taskFilters.priority||t.priority===taskFilters.priority)&&(!taskFilters.type||t.task_type===taskFilters.type)&&(!taskFilters.assignee||(taskFilters.assignee==='unassigned'?!t.assignee_id:t.assignee_id===taskFilters.assignee)));
 const activeTaskFilters=Object.values(taskFilters).filter(Boolean).length;
 const docs=data.documents.filter(d=>(!program||!d.program_id||d.program_id===program)&&d.title?.toLowerCase().includes(query.toLowerCase()));
 const allNotifications=[...data.notifications].sort((a,b)=>(Date.parse(b.created_at)||0)-(Date.parse(a.created_at)||0));
 const notifications=allNotifications.filter(item=>!item.archived_at);
 const archivedNotifications=allNotifications.filter(item=>!!item.archived_at);
 const unreadNotifications=notifications.filter(item=>!item.read_at);
 const visibleNotifications=notificationView==='unread'?unreadNotifications:notifications;
 const historyNotifications=notificationHistoryView==='archived'?archivedNotifications:notifications;
 const row=modal?.row||{};

 if(!authReady) return <div className="loading-screen"><img src={logoEy} alt="EY!"/></div>;

  if(session && isSuperAdmin && superView==='panel'){
   const ownId = String(session.user?.id||'');
   return <main className="super-admin-page"><div className="super-admin-shell">
     <div className="super-admin-top">
       <div className="login-brand"><span className="logo-mark"><img src={logoEy} alt="EY!"/></span><div><p className="eyebrow">EY! STREAMING</p><h1>Panel de super administrador</h1><p className="lead">Gestioná usuarios del equipo. Solo visible para {SUPER_ADMIN_EMAIL}.</p></div></div>
       <div className="super-admin-actions">
         <button className="secondary" onClick={()=>{sessionStorage.setItem('ey-super-view','app');setSuperView('app');window.location.hash=buildHash({page,program,week:localDateKey(weekOf),view:'app'});}}><ArrowUpRight size={16}/>Ir al dashboard</button>
         <button className="secondary" onClick={()=>{sessionStorage.removeItem('ey-super-view'); if(db) db.auth.signOut();}}><LogOut size={16}/>Cerrar sesión</button>
       </div>
     </div>
     <section className="panel super-admin-panel">
       <div className="panel-head"><div><p className="eyebrow">Usuarios</p><h2>Accesos del equipo</h2></div><div className="super-admin-head-right"><button className="secondary" onClick={loadAdminUsers} disabled={adminUsersLoading}>{adminUsersLoading?'Cargando…':'Actualizar'}</button>{creatingUser?<button className="secondary" onClick={()=>setCreatingUser(false)}>Cancelar</button>:<button className="secondary" onClick={()=>setCreatingUser(true)}><UserPlus size={14}/> Agregar usuario</button>}</div></div>
       {adminUsersError&&<p role="alert" className="form-error">{adminUsersError}</p>}
       {creatingUser&&<div className="super-admin-form"><form onSubmit={async e=>{e.preventDefault();await createUser()}}><label>Nombre de usuario<input name="username" type="text" value={newUserUsername} onChange={e=>setNewUserUsername(e.target.value)} required placeholder="usuario"/></label><label>Contraseña<input name="password" type="password" value={newUserPassword} onChange={e=>setNewUserPassword(e.target.value)} required placeholder="Mínimo 8 caracteres"/></label><label>Nombre completo<input name="full_name" type="text" value={newUserName} onChange={e=>setNewUserName(e.target.value)} placeholder="Opcional"/></label><button className="primary" type="submit" disabled={busy}>{busy?'Creando…':'Crear usuario'}</button><p className="form-hint">El usuario creado accede como equipo regular, sin ingreso a superadmin.</p></form></div>}
       <div className="super-admin-list">
         {adminUsers.map(u=>{
          const isOwn = String(u.id)===ownId;
          return (
           <div className="super-admin-user" key={u.id}>
              <div className="super-admin-user-main"><Avatar id={u.id} name={u.profile?.full_name||u.email} avatar={u.profile?.avatar_key} size={44}/>
               <div><strong>{u.profile?.full_name||u.email||'Sin nombre'}</strong><p>{u.email||'Sin nombre de usuario'}{u.last_sign_in_at?` · Último acceso: ${new Date(u.last_sign_in_at).toLocaleString('es-AR')}`:''}</p></div>
             </div>
             <div className="super-admin-user-meta"><span className="tag">{u.profile?.role||'sin rol'}</span><span className="pw-hint">Contraseña: oculta (hasheada)</span><button className="secondary" onClick={()=>setUserPassword(u.id,u.email||u.id)} disabled={busy}><KeyRound size={16}/>Cambiar contraseña</button><button className="danger" onClick={()=>deleteUser(u.id,u.email||u.id)} disabled={busy||isOwn}>{isOwn?'Tú (super admin)':'Eliminar'}</button></div>
           </div>
          );
         })}
         {!adminUsersLoading&&!adminUsers.length&&!adminUsersError&&<p className="lead">No se encontraron usuarios.</p>}
       </div>
     </section>
     {notice&&<div className="toast" role="status">{notice}<button aria-label="Cerrar mensaje" onClick={()=>setNotice('')}><X size={17}/></button></div>}
   </div></main>;
  }

 if(!session){
  return <main className="login-page"><div className="login-shell">
    <section className="login-hero">
      <div className="login-brand"><span className="logo-mark"><img src={logoEy} alt="EY!"/></span><div><p className="eyebrow">EY! STREAMING</p><h1>Entrá al estudio</h1><p className="lead">Tu espacio para coordinar programas, tareas y materiales.</p></div></div>
      <div className="login-hero-card"><p className="eyebrow">Un espacio para tu equipo</p><h2>Todo lo que hacemos, en un solo lugar.</h2><p>Programas, tareas, documentos y materiales conectados para que el equipo trabaje con claridad.</p></div>
    </section>
    <section className="login-card panel">
      <div className="login-card-head"><p className="eyebrow">Acceso</p><h2>{loginMode==='superadmin'?'Super administrador':(authView==='recover'?'Crear o recuperar contraseña':'Ingresá a tu cuenta')}</h2><p>{loginMode==='superadmin'?'Acceso privado para gestión de contraseñas.':(authView==='recover'?'Te enviamos un enlace para elegir tu contraseña.':'Usá el correo y la contraseña de tu equipo.')}</p></div>
      {loginMode==='team'?<>
        {authView==='login'?<form className="login-form" onSubmit={async e=>{e.preventDefault();if(!db)return;setBusy(true);const f=new FormData(e.currentTarget);try{const r=await db.auth.signInWithPassword({email:String(f.get('email')),password:String(f.get('password'))});if(r.error)throw r.error;setNotice('Bienvenido/a.');}catch(err:any){setNotice(err.message==='Invalid login credentials'?'Correo o contraseña incorrectos.':(err.message||'Ocurrió un error.'))}finally{setBusy(false)}}}>
          <label>Correo electrónico<input name="email" type="email" autoComplete="username" required placeholder="nombre@equipo.com"/></label>
          <label>Contraseña<input name="password" type="password" autoComplete="current-password" required placeholder="Tu contraseña"/></label>
          <button className="primary" type="submit" disabled={busy||!db}>{busy?'Ingresando…':'Entrar'}</button>
          <button type="button" className="text-button" onClick={()=>setAuthView('recover')}>Crear o recuperar mi contraseña</button>
          {!db&&<p role="alert" className="form-error">Falta configurar Supabase en el archivo .env.</p>}
        </form>:<form className="login-form" onSubmit={async e=>{e.preventDefault();if(!db)return;setBusy(true);const f=new FormData(e.currentTarget);try{const {error}=await db.auth.resetPasswordForEmail(String(f.get('email')),{redirectTo:window.location.origin});if(error)throw error;setNotice('Si el correo tiene una cuenta, recibirás un enlace para elegir tu contraseña.');setAuthView('login');}catch(err:any){setNotice(err.message||'Ocurrió un error.')}finally{setBusy(false)}}}>
          <label>Correo electrónico<input name="email" type="email" autoComplete="email" required placeholder="nombre@equipo.com"/></label>
          <button className="primary" type="submit" disabled={busy||!db}>{busy?'Enviando…':'Enviarme enlace'}</button>
          <button type="button" className="text-button" onClick={()=>setAuthView('login')}>Volver a iniciar sesión</button>
        </form>}
        <button type="button" className="text-button super-admin-entry" onClick={()=>{setLoginMode('superadmin');setAuthView('login');}}>Soy super admin</button>
      </>:<form className="login-form" onSubmit={async e=>{e.preventDefault();if(!db)return;setBusy(true);const f=new FormData(e.currentTarget);const email=String(f.get('email')).trim().toLowerCase();try{if(email!==SUPER_ADMIN_EMAIL) throw Error('Este acceso es solo para el super administrador.');const r=await db.auth.signInWithPassword({email,password:String(f.get('password'))});if(r.error)throw r.error;setNotice('Bienvenido/a, super admin.');}catch(err:any){setNotice(err.message==='Invalid login credentials'?'Correo o contraseña incorrectos.':(err.message||'Ocurrió un error.'))}finally{setBusy(false)}}}>
        <label>Correo de super admin<input name="email" type="email" autoComplete="off" required placeholder="correo@admin.com"/></label>
        <label>Contraseña<input name="password" type="password" autoComplete="current-password" required placeholder="Tu contraseña"/></label>
        <button className="primary" type="submit" disabled={busy||!db}>{busy?'Ingresando…':'Entrar como super admin'}</button>
        <button type="button" className="text-button" onClick={()=>setLoginMode('team')}>Volver al acceso del equipo</button>
        {!db&&<p role="alert" className="form-error">Falta configurar Supabase en el archivo .env.</p>}
      </form>}
    </section>
    {notice&&<div className="toast" role="status">{notice}<button aria-label="Cerrar mensaje" onClick={()=>setNotice('')}><X size={17}/></button></div>}
  </div></main>;
 }

 const home = page==='Inicio';
 return <div className={'shell'+(sidebarCollapsed?' sidebar-collapsed':'')}>
  {mobile&&<button className="mobile-scrim" aria-label="Cerrar menú" onClick={()=>setMobile(false)}/>}
  <aside className={mobile?'sidebar open':'sidebar'}>
    <button className="icon-button sidebar-toggle" aria-label={sidebarCollapsed?'Expandir menú lateral':'Contraer menú lateral'} aria-expanded={!sidebarCollapsed} onClick={()=>setSidebarCollapsed(!sidebarCollapsed)}>{sidebarCollapsed?<ChevronRight size={18}/>:<ChevronLeft size={18}/>}</button>
    <div className="brand"><span className="logo-mark"><img src={logoEy} alt="EY!"/></span><div className="sidebar-label"><p className="eyebrow">SISTEMA DE GESTIÓN</p><h1>ESTUDIO</h1></div></div>
    <p className="eyebrow">Espacio de trabajo</p>
    <nav className="nav">{navigation.map(([name,Icon])=><button key={name} title={name} aria-label={name} className={name===page?'active':''} onClick={()=>navigate(name)}><Icon size={18}/><span className="sidebar-label">{name}</span></button>)}</nav>
    <div className="sidebar-foot"><button className="ghost" aria-label={db?'Sesión activa':'Conectar Supabase'} onClick={()=>open('connection')}><Sparkles size={16}/><span className="sidebar-label">{db?'Sesión activa':'Conectar Supabase'}</span></button><button className="sidebar-account" aria-label="Abrir configuración de cuenta" onClick={()=>navigate('Configuración')}><Avatar id={session.user.id} name={profile?.full_name||session.user.email} avatar={profile?.avatar_key} size={40}/><span className="sidebar-label"><strong>{profile?.full_name||session.user.email}</strong><small>{profile?.role||'Mi cuenta'}</small></span></button></div>
  </aside>
  <main className="main">
    <header className="topbar">
      <div className="topbar-left"><button className="mobile-menu" aria-label="Abrir menú" onClick={()=>setMobile(true)}><Menu/></button><div><p className="eyebrow">{home?'EL DETRÁS DE ESCENA':'EY! STREAMING / ESTUDIO'}</p><h2>{home?<>Hola, <span className="accent-name">{(profile?.full_name||session.user.email||'equipo').split(' ')[0]}</span>.</>:page}</h2></div></div>
      <div className="topbar-actions">
        {home&&<button className="secondary rail-toggle" aria-expanded={!railCollapsed} onClick={()=>setRailCollapsed(!railCollapsed)}>{railCollapsed?<ChevronLeft size={16}/>:<ChevronRight size={16}/>}<span>{railCollapsed?'Mostrar panel':'Ocultar panel'}</span></button>}
        <div className="search"><Search size={17}/><input aria-label="Buscar" placeholder="Buscar..." value={query} onChange={e=>setQuery(e.target.value)}/></div>
        <button className="icon-button" aria-label={dark?'Activar tema claro':'Activar tema oscuro'} onClick={()=>setDark(!dark)}>{dark?<Sun/>:<Moon/>}</button>
        <div className="topbar-popovers" ref={topbarMenusRef}>
          <div className="topbar-popover-anchor"><button className="icon-button" aria-label="Ver notificaciones" aria-expanded={topbarMenu==='notifications'} onClick={()=>setTopbarMenu(current=>current==='notifications'?null:'notifications')}><Bell/>{unreadNotifications.length>0&&<span className="notification-badge">{unreadNotifications.length>9?'9+':unreadNotifications.length}</span>}</button>{topbarMenu==='notifications'&&<section className="topbar-dropdown notification-center" aria-label="Centro de notificaciones"><header><div><p className="eyebrow">Centro de actividad</p><h3>Notificaciones</h3></div>{unreadNotifications.length>0&&<button className="text-button" onClick={()=>void markAllNotifications()}><CheckCheck size={15}/>Marcar todas</button>}</header><div className="notification-tabs" role="tablist"><button role="tab" aria-selected={notificationView==='all'} onClick={()=>setNotificationView('all')}>Todas <span>{notifications.length}</span></button><button role="tab" aria-selected={notificationView==='unread'} onClick={()=>setNotificationView('unread')}>No leídas <span>{unreadNotifications.length}</span></button></div><div className="notification-list">{visibleNotifications.map(item=><button className={'notification-item'+(!item.read_at?' unread':'')} key={item.id} onClick={()=>void markNotification(item)}><span className="notification-icon"><Bell size={16}/></span><span><strong>{item.title}</strong><small>{dateLabel(item.created_at)}{item.task_id?' · Abrir tarea':''}</small></span>{!item.read_at&&<i aria-label="No leída"/>}</button>)}{!visibleNotifications.length&&<div className="dropdown-empty"><CheckCheck size={26}/><strong>{notificationView==='unread'?'No tenés pendientes':'Todo al día'}</strong><p>Las asignaciones y cambios de tareas aparecerán acá.</p></div>}</div><footer className="notification-center-footer"><button onClick={()=>navigate('Notificaciones')}>Ver todas las notificaciones <ArrowUpRight size={14}/></button></footer></section>}</div>
          <div className="topbar-popover-anchor"><button className="avatar account-trigger" aria-label="Abrir cuenta" aria-expanded={topbarMenu==='account'} onClick={()=>setTopbarMenu(current=>current==='account'?null:'account')}><Avatar id={session.user.id} name={profile?.full_name||session.user.email} avatar={profile?.avatar_key} size={40}/></button>{topbarMenu==='account'&&<section className="topbar-dropdown account-dropdown" aria-label="Menú de cuenta"><div className="account-dropdown-profile"><Avatar id={session.user.id} name={profile?.full_name||session.user.email} avatar={profile?.avatar_key} size={52}/><div><strong>{profile?.full_name||session.user.email||'Tu cuenta'}</strong><p>{session.user.email}</p><span>{profile?.role||'Acceso pendiente'}</span></div></div><div className="avatar-picker"><div><strong>Elegí tu avatar</strong><small>Se mostrará en todo el espacio de trabajo.</small></div><div className="avatar-options">{AVATAR_OPTIONS.map(option=><button key={option} aria-label={`Usar avatar ${option}`} aria-pressed={profile?.avatar_key===option} disabled={avatarSaving} onClick={()=>void chooseAvatar(option)}><Avatar id={option} name={profile?.full_name||session.user.email} avatar={option} size={42}/>{profile?.avatar_key===option&&<Check size={14}/>}</button>)}</div></div><div className="account-dropdown-actions">{isSuperAdmin&&<button onClick={()=>{sessionStorage.setItem('ey-super-view','panel');setSuperView('panel');setTopbarMenu(null);window.location.hash=buildHash({page,program,week:localDateKey(weekOf),view:'panel'});}}><ShieldCheck size={17}/>Panel super admin</button>}<button onClick={()=>{setTopbarMenu(null);setModal({type:'password'})}}><KeyRound size={17}/>Cambiar contraseña</button><button onClick={()=>{setTopbarMenu(null);navigate('Configuración')}}><Settings size={17}/>Configuración</button><button className="danger" onClick={async()=>{setTopbarMenu(null);sessionStorage.removeItem('ey-super-view');if(db)await db.auth.signOut();}}><LogOut size={17}/>Cerrar sesión</button></div></section>}</div>
        </div>
      </div>
    </header>

    {loadError&&<div className="banner" role="alert">{loadError}</div>}
    <div className="content" aria-busy={loading}>
      {loadedUserId!==session.user.id&&!loadError?<ViewSkeleton page={page}/>:<>

      {page==='Inicio'&&<div className={'dashboard-layout'+(railCollapsed?' rail-collapsed':'')}>
        <section className="hero-grid">
          <article className="panel hero-main">
            <div className="panel-head"><div><p className="eyebrow">Lo que está pasando</p><h3>Un vistazo al estudio</h3></div>{editor&&<button className="primary" onClick={()=>open('task',{})}><Plus size={16}/>Nueva tarea</button>}</div>
            <div className="stat-grid">
              <div className="stat-card"><p className="eyebrow">Tareas activas</p><strong>{tasks.filter(t=>t.status!=='Finalizado').length}</strong><span>En movimiento</span></div>
              <div className="stat-card"><p className="eyebrow">Para hoy</p><strong>{tasks.filter(t=>t.due_at && new Date(t.due_at).toDateString()===new Date().toDateString()).length}</strong><span>Vencen hoy</span></div>
              <div className="stat-card"><p className="eyebrow">Biblioteca</p><strong>{docs.length}</strong><span>Documentos, enlaces y notas</span></div>
              <div className="stat-card"><p className="eyebrow">Programas</p><strong>{data.programs.length}</strong><span>Activos</span></div>
            </div>
          </article>
          <article className="panel hero-side">
            <div className="panel-head"><div><p className="eyebrow">Mi equipo</p><h3>Personas</h3></div></div>
            <div className="people-list">{data.profiles.slice(0,6).map(p=><div className="person-row" key={p.id}><Avatar id={p.id} name={p.full_name||p.email} avatar={p.avatar_key} size={40}/><div><strong>{p.full_name||p.email}</strong><p>{p.role||'miembro'}</p></div></div>)}{!data.profiles.length&&<p className="lead">Todavía no hay perfiles visibles.</p>}</div>
          </article>
        </section>

        <section className="split-grid">
          <article className="panel">
            <div className="panel-head"><div><p className="eyebrow">Mis tareas</p><h3>Lo próximo</h3></div><button className="secondary" onClick={()=>navigate('Tareas')}>Ver todo</button></div>
            <div className="task-list">{tasks.filter(t=>t.status!=='Finalizado').slice(0,6).map(t=>(
              <button className="task-row" key={t.id} onClick={()=>open('task',t)}>
                <span className={"status-dot "+(t.status==='En proceso'?'progress':t.status==='Revisión'?'review':'pending')}/>
                <span className="task-row-main"><strong>{t.title}</strong><small>{getProgram(t.program_id)?.name||'Sin programa'}{t.due_at?` · ${dateLabel(t.due_at)}`:''}</small></span>
                <span className="tag">{t.priority||'Media'}</span>
              </button>
            ))}{!tasks.filter(t=>t.status!=='Finalizado').length&&<Empty icon={CheckCheck} title="Todo en orden" description="No hay tareas pendientes por ahora."/>}</div>
          </article>
          <article className="panel">
            <div className="panel-head"><div><p className="eyebrow">Herramientas del equipo</p><h3>Accesos rápidos</h3></div></div>
            <div className="resource-grid">{teamLinks.map(link=>{const Icon=link.icon;return <a className="resource-card" key={link.title} href={link.url} target="_blank" rel="noreferrer"><span className="resource-icon" style={{background:link.color,color:link.ink}}><Icon size={20}/></span><span><strong>{link.title}</strong><small>{link.description}</small></span><ArrowUpRight size={16}/></a>})}</div>
          </article>
        </section>
        <section className="dashboard-board">
          <div className="panel-head"><div><p className="eyebrow">Producción en movimiento</p><h3>Tablero del estudio</h3></div><button className="text-button" onClick={()=>navigate('Tareas')}>Ver todas las tareas <ArrowUpRight size={14}/></button></div>
          <div className="dashboard-columns">{states.map((state,i)=><div className={'dashboard-column'+(dropState===state?' kanban-drop-active':'')} key={state} onDragOver={e=>overTaskColumn(e,state)} onDrop={e=>dropTask(e,state)}>
            <div className="dashboard-column-title"><span className={'dashboard-state state-'+i}/><strong>{state}</strong><span>{tasks.filter(t=>(t.status||states[0])===state).length}</span></div>
            {orderedTasks(tasks.filter(t=>(t.status||states[0])===state)).slice(0,4).map(t=><button className={'dashboard-task'+(draggedTask===t.id?' kanban-dragging':'')+(dropTarget?.taskId===t.id?' kanban-drop-'+dropTarget?.edge:'')} key={t.id} draggable={canEditItem(t)&&!movingTask} aria-busy={movingTask===t.id} onDragStart={e=>dragTask(e,t.id)} onDragEnd={endTaskDrag} onDragOver={e=>overTaskCard(e,state,t.id)} onDrop={e=>dropTaskOnCard(e,state,t.id)} onClick={()=>{if(!suppressTaskClick.current)open('task',t)}}><span className="tag">{getProgram(t.program_id)?.name||t.task_type||'Edición'}</span><strong>{t.title}</strong><p>{stripHtml(t.description)||'Sin descripción'}</p><small><CalendarDays size={12}/>{t.due_at?dateLabel(t.due_at):'Sin fecha'}</small><small>Creada por {data.profiles.find(p=>p.id===t.created_by)?.full_name||data.profiles.find(p=>p.id===t.created_by)?.email||'Usuario no disponible'}</small></button>)}
            {!tasks.some(t=>(t.status||states[0])===state)&&<div className="dashboard-column-empty">Sin tareas</div>}
          </div>)}</div>
        </section>
      </div>}

      {page==='Tareas'&&<section className="panel task-board-panel">
        <div className="panel-head"><div><p className="eyebrow">Producción / Equipo</p><h3>Todo listo para crear.</h3><p className="lead">Ideas, ediciones y entregas en un mismo lugar.</p></div><div className="board-header-actions"><div className="avatar-stack" aria-label="Integrantes del equipo">{data.profiles.slice(0,4).map(p=><Avatar key={p.id} id={p.id} name={p.full_name||p.email} avatar={p.avatar_key} size={32}/>)}</div>{editor&&<button className="primary" onClick={()=>open('task',{})}><Plus size={16}/>Nueva tarea</button>}</div></div>
        <nav className="workspace-tabs" aria-label="Vistas de producción"><button className={taskView==='board'?'active':''} aria-current={taskView==='board'?'page':undefined} onClick={()=>setTaskView('board')}><Columns3 size={16}/>Tablero</button><button className={taskView==='archived'?'active':''} aria-current={taskView==='archived'?'page':undefined} onClick={()=>setTaskView('archived')}><Archive size={16}/>Archivadas <span>{archivedTasks.length}</span></button><button onClick={()=>navigate('Calendario')}><CalendarDays size={16}/>Calendario</button><button onClick={()=>navigate('Biblioteca')}><Files size={16}/>Biblioteca</button></nav>
        {taskView==='board'?<><section className="kanban-filters" aria-label="Filtros de tareas"><div className="kanban-filter kanban-filter-program"><label htmlFor="task-program-filter"><Radio size={15}/>Programa</label><select id="task-program-filter" value={taskFilters.program} onChange={e=>setTaskFilters(filters=>({...filters,program:e.target.value}))}><option value="">Todos los programas</option>{data.programs.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></div><div className="kanban-filter kanban-filter-priority"><label htmlFor="task-priority-filter"><Flag size={15}/>Urgencia</label><select id="task-priority-filter" value={taskFilters.priority} onChange={e=>setTaskFilters(filters=>({...filters,priority:e.target.value}))}><option value="">Todas</option><option value="Alta">Alta</option><option value="Media">Media</option><option value="Baja">Baja</option></select></div><div className="kanban-filter kanban-filter-assignee"><label htmlFor="task-assignee-filter"><UserRound size={15}/>Asignado a</label><select id="task-assignee-filter" value={taskFilters.assignee} onChange={e=>setTaskFilters(filters=>({...filters,assignee:e.target.value}))}><option value="">Todas las personas</option><option value="unassigned">Sin asignar</option>{data.profiles.map(p=><option key={p.id} value={p.id}>{p.full_name||p.email}</option>)}</select></div><div className="kanban-filter kanban-filter-type"><label htmlFor="task-type-filter"><Video size={15}/>Formato</label><select id="task-type-filter" value={taskFilters.type} onChange={e=>setTaskFilters(filters=>({...filters,type:e.target.value}))}><option value="">Todos</option><option value="REELS">Reel</option><option value="SEGMENTO">Segmento</option></select></div><div className="kanban-filter-summary"><span>{kanbanTasks.length} {kanbanTasks.length===1?'tarea':'tareas'}</span>{activeTaskFilters>0&&<button type="button" onClick={()=>setTaskFilters({program:'',priority:'',assignee:'',type:''})}><X size={14}/>Limpiar filtros</button>}</div></section>
        <div className="board">{states.map((state,idx)=>(
          <div className={'board-col'+(dropState===state?' kanban-drop-active':'')} key={state} onDragOver={e=>overTaskColumn(e,state)} onDrop={e=>dropTask(e,state)}>
            <div className="board-col-head"><span className={"status-pill s"+idx+" active static"}><i/>{state}</span><span className="count">{kanbanTasks.filter(t=>(t.status||'Tarea solicitada')===state).length}</span></div>
            <div className="board-cards">{orderedTasks(kanbanTasks.filter(t=>(t.status||'Tarea solicitada')===state)).map(t=>(
              <button className={'board-card'+(draggedTask===t.id?' kanban-dragging':'')+(dropTarget?.taskId===t.id?' kanban-drop-'+dropTarget?.edge:'')} key={t.id} draggable={canEditItem(t)&&!movingTask} aria-busy={movingTask===t.id} onDragStart={e=>dragTask(e,t.id)} onDragEnd={endTaskDrag} onDragOver={e=>overTaskCard(e,state,t.id)} onDrop={e=>dropTaskOnCard(e,state,t.id)} onClick={()=>{if(!suppressTaskClick.current)open('task',t)}}>
                <div className="board-card-top"><span className="card-date"><CalendarDays size={13}/>{t.due_at?dateLabel(t.due_at):'Sin fecha'}</span><span className={'priority priority-'+(t.priority||'Media').toLowerCase()}>{t.priority||'Media'}</span></div>
                <strong>{t.title}</strong>
                <small className="lead">Creada por {data.profiles.find(p=>p.id===t.created_by)?.full_name||data.profiles.find(p=>p.id===t.created_by)?.email||'Usuario no disponible'}</small>
                <p>{stripHtml(t.description)||'Sin descripción'}</p>
                <div className="card-tags"><span className="card-program-pill" style={{'--program-color':getProgram(t.program_id)?.color||'#8a6cc7'} as React.CSSProperties}>{getProgram(t.program_id)?.name||'General'}</span><span className={'card-type-pill card-type-'+String(t.task_type||'REELS').toLowerCase()}>{t.task_type==='SEGMENTO'?'Segmento':'Reel'}</span></div>
                <div className="board-card-foot"><span className="card-assignee">{t.assignee_id?<Avatar id={t.assignee_id} name={data.profiles.find(p=>p.id===t.assignee_id)?.full_name||'Responsable'} avatar={data.profiles.find(p=>p.id===t.assignee_id)?.avatar_key} size={42}/>:<span className="card-assignee-empty"><UserRound size={20}/></span>}<span><small>ASIGNADO A</small><b>{data.profiles.find(p=>p.id===t.assignee_id)?.full_name||data.profiles.find(p=>p.id===t.assignee_id)?.email||'Sin asignar'}</b></span></span></div>
              </button>
            ))}</div>
            {editor&&<button className="board-add-task" onClick={()=>open('task',{status:state,program_id:program})}><Plus size={15}/>Agregar tarea</button>}
          </div>
        ))}</div></>:<section className="task-archive"><div className="task-archive-head"><div><p className="eyebrow">Historial</p><h3>Tareas archivadas</h3><p className="lead">Las tareas finalizadas que archivaste se conservan acá.</p></div><label><Search size={17}/><input value={archiveSearch} onChange={e=>setArchiveSearch(e.target.value)} placeholder="Buscar tareas archivadas..." aria-label="Buscar tareas archivadas"/></label></div><div className="task-archive-list">{archivedTasks.map(t=><article key={t.id} className="task-archive-card"><button onClick={()=>open('task',t)}><span className="task-archive-icon"><Archive size={18}/></span><span><strong>{t.title}</strong><small>{getProgram(t.program_id)?.name||'General'} · Archivada el {dateTimeLabel(t.archived_at)}</small></span></button><div><span>{t.completed_reels||0} reels</span><span>{t.completed_segments||0} segmentos</span><button className="secondary small" onClick={()=>void setTaskArchived(t,false)}><ArchiveRestore size={14}/>Restaurar</button></div></article>)}{!archivedTasks.length&&<div className="task-archive-empty"><Archive size={30}/><strong>No hay tareas archivadas</strong><p>{archiveSearch?'No encontramos resultados para esa búsqueda.':'Abrí una tarea finalizada y elegí Archivar.'}</p></div>}</div></section>}
      </section>}

      {page==='Calendario'&&<WeekCalendar weekOf={weekOf} setWeekOf={setWeekOf} tasks={tasks} onOpen={(t)=>open('task',t)} />}

      {page==='Biblioteca'&&<>{pinsError&&<div className="banner" role="status">{pinsError}</div>}<DocumentLibrary documents={docs} tasks={data.tasks} programs={data.programs} profiles={teamProfiles} userId={session.user.id} editable={editor} pinnedIds={pinnedIds} onTogglePin={togglePin} onOpen={d=>open('document',d)} onCreate={kind=>open('document',{program_id:program||null,kind:kind||'document',cover_style:kind==='note'?'#fde68a':''})}/></>}

      {page==='Programas'&&<section className="panel">
        <div className="panel-head"><div><p className="eyebrow">Programas</p><h3>Identidad de cada espacio</h3></div>{editor&&<button className="primary" onClick={()=>open('program',{})}><Plus size={16}/>Nuevo programa</button>}</div>
        <div className="program-grid">{data.programs.map(p=>(
          <button className="program-card" key={p.id} onClick={()=>open('program',p)}>
            <div className="program-card-top"><span className="program-dot" style={{background:p.color||'#c0bcd2'}}/><span className="tag">{data.tasks.filter(t=>t.program_id===p.id).length} tareas</span></div>
            <strong>{p.name}</strong>
            <p>{p.description||'Sin descripción'}</p>
          </button>
        ))}{!data.programs.length&&<Empty icon={Radio} title="No hay programas" description="Creá el primer programa del estudio."/>}</div>
      </section>}

      {page==='Equipo'&&<section className="panel">
        <div className="panel-head"><div><p className="eyebrow">Equipo</p><h3>Personas y accesos</h3></div></div>
        <div className="team-grid">{data.profiles.map(p=>(
          <div className="team-card" key={p.id}>
            <div className="team-card-top"><Avatar id={p.id} name={p.full_name||p.email} avatar={p.avatar_key} size={56}/>{admin&&p.id!==session.user.id&&<button className="secondary small" onClick={()=>open('member',p)}>Gestionar</button>}</div>
            <button className="team-profile-link" onClick={()=>openProfile(p.id)}><strong>{p.full_name||p.email}</strong><span>Ver perfil <ArrowUpRight size={13}/></span></button>
            <p>{p.email}</p>
            <div className="team-card-meta"><span className="tag">{p.role||'sin rol'}</span></div>
          </div>
        ))}{!data.profiles.length&&<Empty icon={Users} title="Sin perfiles" description="Los perfiles aparecerán cuando existan en la base."/>}</div>
      </section>}

      {page==='Perfil'&&(()=>{const person=data.profiles.find(p=>p.id===(selectedProfileId||session.user.id));const byStatus=profileStats?.by_status||{};const pillsToday=completedToday.map(t=>{const p=getProgram(t.program_id);return <button key={t.id} className="profile-task-pill" type="button" onClick={()=>open('task',t)} title={t.title}><span className="profile-task-pill-title">{t.title}</span>{p?<span className="profile-task-pill-chip">{p.name||'Programa'}</span>:null}</button>});const pillsWeek=completedWeek.map(t=>{const p=getProgram(t.program_id);return <button key={t.id} className="profile-task-pill" type="button" onClick={()=>open('task',t)} title={t.title}><span className="profile-task-pill-title">{t.title}</span>{p?<span className="profile-task-pill-chip">{p.name||'Programa'}</span>:null}</button>});return <section className="profile-page"><div className="panel profile-hero"><Avatar id={person?.id} name={person?.full_name||person?.email} avatar={person?.avatar_key} size={88}/><div><p className="eyebrow">Perfil del equipo</p><h3>{person?.full_name||person?.email||'Usuario'}</h3><p>{person?.role||'Integrante'} · {person?.email}</p></div><button className="secondary" onClick={()=>navigate('Equipo')}><Users size={16}/>Ver equipo</button></div>{profileStatsLoading?<ViewSkeleton page="Perfil"/>:<><div className="profile-stat-grid"><article><span className="profile-stat-icon lavender"><Columns3/></span><small>Tareas activas</small><strong>{profileStats?.total_tasks||0}</strong></article><article><span className="profile-stat-icon mint"><CheckCircle2/></span><small>Finalizadas esta semana</small><strong>{profileStats?.completed_week||0}</strong></article><article><span className="profile-stat-icon pink"><Video/></span><small>Reels realizados</small><strong>{profileStats?.total_reels||0}</strong></article><article><span className="profile-stat-icon sky"><AlignLeft/></span><small>Segmentos realizados</small><strong>{profileStats?.total_segments||0}</strong></article></div><div className="profile-detail-grid"><section className="panel"><div className="panel-head"><div><p className="eyebrow">Carga actual</p><h3>Tareas por estado</h3></div></div><div className="profile-status-list">{states.map((state,index)=><div key={state}><span className={'status-pill s'+index+' active static'}><i/>{state}</span><strong>{byStatus[state]||0}</strong></div>)}</div></section><section className="panel"><div className="panel-head"><div><p className="eyebrow">Ritmo de entrega</p><h3>Finalizaciones</h3></div></div><section className="profile-task-period"><div className="profile-task-period-head"><p className="eyebrow">Finalizadas hoy</p><strong>{completedToday.length}</strong></div><div className="profile-task-pills">{pillsToday}</div>{!completedToday.length&&<div className="profile-task-empty"><span>Sin tareas finalizadas hoy</span></div>}</section><section className="profile-task-period"><div className="profile-task-period-head"><p className="eyebrow">Finalizadas esta semana</p><strong>{completedWeek.length}</strong></div><div className="profile-task-pills">{pillsWeek}</div>{!completedWeek.length&&<div className="profile-task-empty"><span>Sin tareas finalizadas esta semana</span></div>}</section></section></div></>}</section>})()}

      {page==='Notificaciones'&&<section className="panel notification-history">
        <div className="panel-head"><div><p className="eyebrow">Centro de actividad</p><h3>Historial de notificaciones</h3><p className="lead">Consultá la fecha y hora de cada actividad. Al eliminar una notificación, se guarda en Archivadas.</p></div>{unreadNotifications.length>0&&<button className="secondary" onClick={()=>void markAllNotifications()}><CheckCheck size={16}/>Marcar todas como leídas</button>}</div>
        <div className="notification-history-tabs" role="tablist" aria-label="Filtrar notificaciones"><button role="tab" aria-selected={notificationHistoryView==='active'} onClick={()=>setNotificationHistoryView('active')}>Recientes <span>{notifications.length}</span></button><button role="tab" aria-selected={notificationHistoryView==='archived'} onClick={()=>setNotificationHistoryView('archived')}>Archivadas <span>{archivedNotifications.length}</span></button></div>
        <div className="notification-history-list">{historyNotifications.map(item=><article className={'notification-history-item'+(!item.read_at?' unread':'')} key={item.id}><button className="notification-history-open" onClick={()=>void markNotification(item)}><span className="notification-history-icon">{item.archived_at?<Archive size={18}/>:<Bell size={18}/>}</span><span><strong>{item.title}</strong><small><Clock3 size={13}/>{dateTimeLabel(item.created_at)}</small>{item.archived_at&&<small>Archivada el {dateTimeLabel(item.archived_at)}</small>}</span>{!item.read_at&&<i>Sin leer</i>}</button><button className="notification-archive-action" title={item.archived_at?'Restaurar notificación':'Archivar notificación'} aria-label={`${item.archived_at?'Restaurar':'Archivar'}: ${item.title}`} onClick={()=>void setNotificationArchived(item,!item.archived_at)}>{item.archived_at?<ArchiveRestore size={18}/>:<Archive size={18}/>}<span>{item.archived_at?'Restaurar':'Eliminar'}</span></button></article>)}{!historyNotifications.length&&<div className="notification-history-empty"><CheckCheck size={32}/><strong>{notificationHistoryView==='archived'?'No hay notificaciones archivadas':'Todo al día'}</strong><p>{notificationHistoryView==='archived'?'Las notificaciones que elimines aparecerán acá.':'Las nuevas notificaciones aparecerán en este historial.'}</p></div>}</div>
      </section>}

      {page==='Configuración'&&<section className="panel">
        <div className="panel-head"><div><p className="eyebrow">Configuración</p><h3>Tu cuenta</h3></div></div>
        <div className="settings-grid">
          <div className="setting-card"><div><strong>Cuenta</strong><p>{session.user.email}</p></div><button className="secondary" onClick={()=>open('password')}><KeyRound size={16}/>Cambiar contraseña</button></div>
          <div className="setting-card"><div><strong>Tema</strong><p>Elegí cómo querés ver el estudio.</p></div><button className="secondary" onClick={()=>setDark(!dark)}>{dark?<Sun size={16}/>:<Moon size={16}/>}{dark?'Tema claro':'Tema oscuro'}</button></div>
          {isSuperAdmin&&<div className="setting-card"><div><strong>Super admin</strong><p>Gestionar contraseñas de usuarios.</p></div><button className="secondary" onClick={()=>{sessionStorage.setItem('ey-super-view','panel');setSuperView('panel');window.location.hash=buildHash({page,program,week:localDateKey(weekOf),view:'panel'});}}><ShieldCheck size={16}/>Abrir panel</button></div>}
          <div className="setting-card"><div><strong>Sesión</strong><p>Cerrar sesión en este dispositivo.</p></div><button className="secondary" onClick={()=>{sessionStorage.removeItem('ey-super-view'); if(db) db.auth.signOut();}}><LogOut size={16}/>Cerrar sesión</button></div>
        </div>
      </section>}

      </>}
      <footer>EY! STREAMING <span>Un espacio para que las cosas pasen.</span><span>Hecho para tu equipo.</span></footer>
    </div>
  </main>

  {notice&&<div className="toast" role="status">{notice}<button aria-label="Cerrar mensaje" onClick={()=>setNotice('')}><X size={17}/></button></div>}

  {modal?.type==='document'&&<DocumentEditor document={row.id?row:{...row,created_by:session.user.id}} tasks={data.tasks} programs={data.programs} profiles={teamProfiles} accessControls={accessControls(row,'document')} editable={canEditItem(row)} busy={busy} onSave={saveDocument} onClose={()=>{setModal(null);window.location.hash=buildHash({page,program,week:localDateKey(weekOf),view:isSuperAdmin?superView:''})}} onOpenTask={t=>open('task',t)}/>}
  {modal?.type==='task'&&<TaskEditor task={row} programs={data.programs} profiles={teamProfiles} accessControls={accessControls(row,'task')} documents={data.documents} comments={taskComments} assets={data.assets} editable={canEditItem(row)} busy={busy} currentUserId={session.user.id} onSave={saveTask} onPostComment={postTaskComment} onArchive={(row.status==='Finalizado'||row.archived_at)&&canEditItem(row)?()=>setTaskArchived(row,!row.archived_at):undefined} commentsError={commentsError} onClose={()=>{setModal(null);window.location.hash=buildHash({page,program,week:localDateKey(weekOf),profile: page==='Perfil'?selectedProfileId:'',view:isSuperAdmin?superView:''})}} onOpenDocument={d=>open('document',d)} onDownloadAsset={download}/>} 
  {modal&&modal.type!=='document'&&modal.type!=='task'&&<div className="modal-backdrop" onClick={e=>{if(e.target===e.currentTarget&&!busy){ if(modal?.row?.id && (modal.type==='task'||modal.type==='document'||modal.type==='program')) window.location.hash = buildHash({page,program,week:localDateKey(weekOf),view:isSuperAdmin?superView:''}); else setModal(null);}}}>
    <section className={"modal"+(modal.type==='task'?' modal-task':'')} role="dialog" aria-modal="true" aria-label="Panel de edición" onKeyDown={e=>{if(e.key==='Escape'&&!busy){ if(modal?.row?.id && (modal.type==='task'||modal.type==='document'||modal.type==='program')) window.location.hash = buildHash({page,program,week:localDateKey(weekOf),view:isSuperAdmin?superView:''}); else setModal(null);}}}>
      <div className="modal-heading">
        <div><div className="modal-kicker"><span className="modal-kicker-dot"/>EY! STREAMING / ESTUDIO</div>
        <h2>{({connection:'Conectemos tu estudio',auth:'Bienvenido a EY!',recover:'Crear o recuperar contraseña',password:'Elegí tu contraseña',task:row.id?'Detalle de la tarea':'Una nueva idea en marcha',program:row.id?'Identidad del programa':'Un nuevo programa',document:row.id?'Tu documento':'Un espacio para tu idea',asset:'Subir material',member:'Gestionar acceso'} as any)[modal.type]}</h2></div>
        <button className="icon-button modal-close" aria-label="Cerrar panel" disabled={busy} onClick={()=>{ if(modal?.row?.id && (modal.type==='task'||modal.type==='document'||modal.type==='program')) window.location.hash = buildHash({page,program,week:localDateKey(weekOf),view:isSuperAdmin?superView:''}); else setModal(null); }}><X/></button>
      </div>

      {modal.type==='connection'?<div className="connection-content"><span className="empty-icon"><Radio size={30}/></span><p>{db?'La URL y la clave pública están configuradas. Iniciá sesión para acceder a los datos de tu equipo.':'Falta configurar la conexión del estudio en el archivo .env.'}</p>{loadError&&<p role="alert">{loadError}</p>}</div>
      :<form onSubmit={submit} className={modal.type==='task'?'task-form':''}>

        {modal.type==='auth'?<><p>Ingresá con la cuenta de tu equipo.</p><label>Correo electrónico<input name="email" type="email" autoComplete="email" required/></label><label>Contraseña<input name="password" type="password" autoComplete="current-password" required/></label><button type="button" className="text-button" onClick={()=>setModal({type:'recover'})}>Crear o recuperar mi contraseña</button></>
        :modal.type==='recover'?<><p>Ingresá tu correo para recibir un enlace de acceso.</p><label>Correo electrónico<input name="email" type="email" autoComplete="email" required/></label></>
        :modal.type==='password'?<><label>Nueva contraseña<input name="password" type="password" autoComplete="new-password" minLength={8} required/></label><label>Repetir contraseña<input name="confirm_password" type="password" autoComplete="new-password" minLength={8} required/></label></>
        :<>

        {modal.type==='task'?<><div className="task-layout"><div className="task-main">
          <div className="bento-card glass-card hero-card">
            <div className="bento-title"><Sparkles size={16}/>Idea principal <span className="pill soft-pill">{row.task_type||'Tarea'}</span></div>
            <label><span className="field-label"><FileText size={15}/>Tema / título de la tarea</span><input className="input-hero" name="title" defaultValue={row.title} required maxLength={180} autoFocus placeholder="Ej: Reel estreno del próximo capítulo"/></label>
            <div className="field-row" style={{marginTop:14}}>
              <label><span className="field-label"><Tag size={15}/>Tipo de tarea</span>
                <div className="choice-pills">{taskTypes.map(t=><label key={t} className="choice-pill"><input type="radio" name="task_type" value={t} defaultChecked={(row.task_type||'REELS')===t}/><span>{t}</span></label>)}</div>
              </label>
              <label><span className="field-label"><Radio size={15}/>Programa</span><select name="program_id" required defaultValue={row.program_id||program}><option value="">Seleccionar programa</option> {data.programs.map((p:any)=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
            </div>
          </div>

          <div className="bento-card">
            <div className="bento-title"><AlignLeft size={16}/>Descripción / guion</div>
            <RichEditor name="description" defaultValue={row.description||''} placeholder="Contá el objetivo, referencias, copies, cambios y lo que haga falta..." />
          </div>

          <div className="bento-card soft">
            <div className="bento-title"><CalendarDays size={16}/>Plan y publicación <span className="pill">{row.status||'Tarea solicitada'}</span></div>
            <div className="status-pills">{states.map((s,i)=><label key={s} className={"status-pill st"+i}><input type="radio" name="status" value={s} defaultChecked={(row.status||'Tarea solicitada')===s}/><i/><span>{s}</span></label>)}</div>
            <div className="task-meta-grid" style={{marginTop:16}}>
              <label><span className="field-label"><CalendarDays size={15}/>Fecha de inicio</span><input type="text" value={row.created_at?new Date(row.created_at).toLocaleString('es-AR',{dateStyle:'medium',timeStyle:'short'}):'Se guarda al crear la tarea'} readOnly className="input-readonly"/></label>
              <label><span className="field-label"><Clock3 size={15}/>Fecha y hora de publicación</span><div className="date-time-picker"><input type="date" name="due_date" required={!!row.due_at} defaultValue={row.due_at?localDateKey(new Date(row.due_at)):''}/><input type="time" name="due_time" defaultValue={row.due_at?new Date(row.due_at).toLocaleTimeString('es-AR',{hour:'2-digit',minute:'2-digit',hour12:false}):''} /></div></label>
            </div>
            <p className="field-hint"><Clock3 size={14}/>La fecha de publicación es la entrega esperada de la edición.</p>
          </div>

          <div className="bento-card">
            <div className="bento-title"><Link size={16}/>Portada y recursos</div>
            <label><span className="field-label"><ImageIcon size={15}/>Portada (link de Drive o imagen)</span><input name="cover_url" defaultValue={row.cover_url||''} placeholder="https://drive.google.com/... o https://..."/></label>
            {(row.cover_url||'').startsWith('http')&&<a className="cover-preview" href={row.cover_url} target="_blank" rel="noreferrer"><img src={row.cover_url} alt="Portada" onError={(e)=>{(e.currentTarget.parentElement as HTMLElement).classList.add('broken')}}/><span><ImageIcon size={15}/>Abrir portada</span></a>}
            <label style={{marginTop:14}}><span className="field-label"><FileText size={15}/>Documento vinculado</span><select name="document_id" defaultValue={row.document_id||''}><option value="">Sin documento</option>{data.documents.map(d=><option key={d.id} value={d.id}>{d.title}</option>)}</select></label>
            <label style={{marginTop:14}}><span className="field-label"><Link size={15}/>Enlaces (uno por línea)</span><textarea name="links" rows={3} defaultValue={(row.links||[]).filter((l:string)=>l!==row.cover_url).join('\n')} placeholder="https://…"/></label>
          </div>
        </div>
        <div className="task-side">
          <div className="bento-card glass-card">
            <div className="bento-title"><UserRound size={16}/>Asignación</div>
            <label><span className="field-label"><UserRound size={15}/>Editor / responsable</span><select name="assignee_id" defaultValue={row.assignee_id||''}><option value="">Sin asignar</option>{data.profiles.filter(p=>['administrador','operador','editor'].includes(String(p.role||'').toLowerCase()) || true).map(p=><option key={p.id} value={p.id}>{p.full_name||p.email}</option>)}</select></label>
            <p className="field-hint">Se asigna por mail/usuario del equipo (roles y permisos se ajustan desde Equipo).</p>
          </div>
          <div className="bento-card soft">
            <div className="bento-title"><Flag size={16}/>Prioridad</div>
            <div className="choice-pills vertical">{['Baja','Media','Alta'].map(p=><label key={p} className={"choice-pill prio prio-"+p.toLowerCase()}><input type="radio" name="priority" value={p} defaultChecked={(row.priority||'Media')===p}/><span>{p}</span></label>)}</div>
          </div>
          <div className="bento-card">
            <div className="bento-title"><Paperclip size={16}/>Material adjunto</div>
            {row.id?<>
              <div className="asset-list">{data.assets.filter(a=>a.task_id===row.id).map(a=><button key={a.id} type="button" className="asset" onClick={()=>download(a)}><Paperclip size={15}/>{a.name}</button>)}{!data.assets.filter(a=>a.task_id===row.id).length&&<p className="empty-inline">No hay archivos adjuntos.</p>}</div>
              {editor&&<button type="button" className="secondary" style={{marginTop:12}} onClick={()=>setModal({type:'asset',row:{task_id:row.id,program_id:row.program_id||program}})}><Upload size={15}/>Adjuntar material</button>}
            </>:<p className="empty-inline">Guardá la tarea primero para adjuntar materiales.</p>}
          </div>
        </div></div></>

        :modal.type==='program'?<>
          <label><span className="field-label"><Radio size={15}/>Nombre</span><input name="name" defaultValue={row.name} required maxLength={120} autoFocus/></label>
          <label><span className="field-label"><AlignLeft size={15}/>Descripción</span><textarea name="description" rows={4} defaultValue={row.description}/></label>
          <div className="field-row"><label><span className="field-label"><Palette size={15}/>Color</span><input name="color" type="color" defaultValue={row.color||'#b793e6'}/></label></div>
          <label><span className="field-label"><Sparkles size={15}/>Notas de marca</span><textarea name="brand_notes" rows={3} defaultValue={row.brand_notes}/></label>
        </>
        :modal.type==='document'?<>
          <label><span className="field-label"><FileText size={15}/>Título</span><input name="title" defaultValue={row.title} required maxLength={180} autoFocus/></label>
          <label><span className="field-label"><Radio size={15}/>Programa</span><select name="program_id" required defaultValue={row.program_id||program}><option value="">Seleccionar programa</option>{data.programs.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          <label><span className="field-label"><AlignLeft size={15}/>Contenido</span><textarea name="content" rows={12} defaultValue={row.content} placeholder="Escribí aquí..."/></label>
        </>
        :modal.type==='asset'?<>
          <p>Subí un archivo para el equipo.</p>
          <label><span className="field-label"><Paperclip size={15}/>Archivo</span><input name="file" type="file" required/></label>
          <label><span className="field-label"><Tag size={15}/>Tipo</span><select name="kind" defaultValue={row.kind||'archivo'}><option value="archivo">Archivo</option><option value="imagen">Imagen</option><option value="video">Video</option><option value="audio">Audio</option><option value="documento">Documento</option></select></label>
          <label><span className="field-label"><Radio size={15}/>Programa</span><select name="program_id" required defaultValue={row.program_id||program}><option value="">Seleccionar programa</option>{data.programs.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          <input type="hidden" name="task_id" value={row.task_id||''}/>
        </>
        :modal.type==='member'?<>
          <p>Gestioná el rol y los programas de <strong>{row.full_name||row.email}</strong>.</p>
          <label><span className="field-label"><ShieldCheck size={15}/>Rol</span><select name="role" defaultValue={row.role||'invitado'}><option value="administrador">Administrador</option><option value="operador">Operador</option><option value="consultor">Consultor</option><option value="invitado">Invitado</option></select></label>
          <div className="check-list"><p className="field-label"><Radio size={15}/>Programas</p>{data.programs.map(p=><label key={p.id} className="check-row"><input type="checkbox" name="programs" value={p.id} defaultChecked={data.program_members.some(m=>m.user_id===row.id&&m.program_id===p.id)}/><span>{p.name}</span></label>)}</div>
        </>:null}
        </>}

        {modal.type!=='connection'&&<div className="form-actions">
          <button type="button" className="secondary" onClick={()=>setModal(null)} disabled={busy}>Cancelar</button>
          <button className="primary" type="submit" disabled={busy}>{busy?'Guardando…':(row.id?'Guardar cambios':'Crear')}</button>
        </div>}
      </form>}
    </section>
  </div>}
 </div>;
}

function WeekCalendar({weekOf,setWeekOf,tasks,onOpen}:{weekOf:Date,setWeekOf:(d:Date)=>void,tasks:Row[],onOpen:(t:Row)=>void}){
 const days=Array.from({length:7},(_,i)=>addDays(weekOf,i));
 const end=addDays(weekOf,6);
 const label = `${weekOf.toLocaleDateString('es-AR',{day:'numeric',month:'long'})} al ${end.toLocaleDateString('es-AR',{day:'numeric',month:'long',year:'numeric'})}`;
 const go=(n:number)=>setWeekOf(startOfWeek(addDays(weekOf,n*7)));
 return <section className="panel week-panel">
  <div className="panel-head"><div><p className="eyebrow">Calendario semanal</p><h3 style={{textTransform:'capitalize'}}>{label}</h3><p className="lead" style={{marginTop:6}}>Las tareas aparecen por su fecha de publicación / entrega.</p></div>
    <div className="calendar-nav"><button className="icon-button" aria-label="Semana anterior" onClick={()=>go(-1)}><ChevronLeft/></button><button className="secondary" onClick={()=>setWeekOf(startOfWeek(new Date()))}>Esta semana</button><button className="icon-button" aria-label="Semana siguiente" onClick={()=>go(1)}><ChevronRight/></button></div>
  </div>
  <div className="week-grid">{days.map((d,i)=>{
    const dayTasks=tasks.filter(t=>t.due_at && sameDay(new Date(t.due_at),d)).sort((a,b)=>new Date(a.due_at).getTime()-new Date(b.due_at).getTime());
    const today=sameDay(d,new Date());
    const names=['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'];
    return <div key={i} className={"week-day"+(today?' today':'')}>
      <div className="week-day-head"><span className="week-day-name">{names[i]}</span><span className="week-day-num">{d.getDate()}</span></div>
      <div className="week-day-body">
        {dayTasks.map(t=>{
          const prog = t.program_id;
          return <button key={t.id} className={"week-task status-"+String(t.status||'').toLowerCase().replace(/[^a-]+/g,'-')} onClick={()=>onOpen(t)}>
            <div className="week-task-top"><span className="week-task-time">{new Date(t.due_at).toLocaleTimeString('es-AR',{hour:'2-digit',minute:'2-digit'})}</span><span className="week-task-type">{t.task_type||'Tarea'}</span></div>
            <strong>{t.title}</strong>
            <span className="week-task-meta">{t.status||'Tarea solicitada'}</span>
          </button>;
        })}
        {!dayTasks.length&&<div className="week-empty">Sin publicaciones</div>}
      </div>
    </div>;
  })}</div>
 </section>;
}

function RichEditor({name,defaultValue,placeholder}:{name:string,defaultValue:string,placeholder?:string}){
 const ref=React.useRef<HTMLDivElement>(null);
 const [html,setHtml]=React.useState(defaultValue||'');
 useEffect(()=>{if(ref.current && ref.current.innerHTML!==defaultValue) ref.current.innerHTML=defaultValue||'';},[]);
 const cmd=(command:string,value?:string)=>{document.execCommand(command,false,value); ref.current&&setHtml(ref.current.innerHTML);};
 const onInput=()=>{ref.current&&setHtml(ref.current.innerHTML)};
 return <div className="rich-editor">
  <div className="rich-toolbar">
    <button type="button" className="rt-btn" onMouseDown={e=>e.preventDefault()} onClick={()=>cmd('bold')} title="Negrita"><Bold size={15}/></button>
    <button type="button" className="rt-btn" onMouseDown={e=>e.preventDefault()} onClick={()=>cmd('italic')} title="Itálica"><Italic size={15}/></button>
    <button type="button" className="rt-btn" onMouseDown={e=>e.preventDefault()} onClick={()=>cmd('underline')} title="Subrayado"><Underline size={15}/></button>
    <span className="rt-sep"/>
    <button type="button" className="rt-btn" onMouseDown={e=>e.preventDefault()} onClick={()=>cmd('formatBlock','H2')} title="Encabezado grande"><Heading2 size={15}/></button>
    <button type="button" className="rt-btn" onMouseDown={e=>e.preventDefault()} onClick={()=>cmd('formatBlock','H3')} title="Encabezado mediano"><Heading3 size={15}/></button>
    <button type="button" className="rt-btn" onMouseDown={e=>e.preventDefault()} onClick={()=>cmd('formatBlock','P')} title="Texto normal"><Type size={15}/></button>
    <span className="rt-sep"/>
    <button type="button" className="rt-btn" onMouseDown={e=>e.preventDefault()} onClick={()=>cmd('justifyLeft')} title="Alinear izquierda"><AlignLeft size={15}/></button>
    <button type="button" className="rt-btn" onMouseDown={e=>e.preventDefault()} onClick={()=>cmd('justifyCenter')} title="Centrar"><AlignCenter size={15}/></button>
    <button type="button" className="rt-btn" onMouseDown={e=>e.preventDefault()} onClick={()=>cmd('justifyRight')} title="Alinear derecha"><AlignRight size={15}/></button>
    <span className="rt-sep"/>
    <label className="rt-color" title="Color de texto"><span style={{fontSize:12,fontWeight:700}}>A</span><input type="color" onMouseDown={e=>e.stopPropagation()} onChange={e=>cmd('foreColor',e.target.value)} defaultValue="#7a49c9"/></label>
    <label className="rt-color highlight" title="Resaltar"><Highlighter size={15}/><input type="color" onMouseDown={e=>e.stopPropagation()} onChange={e=>cmd('hiliteColor',e.target.value)} defaultValue="#fff0a6"/></label>
    <button type="button" className="rt-btn" onMouseDown={e=>e.preventDefault()} onClick={()=>cmd('removeFormat')} title="Limpiar formato"><Eraser size={15}/></button>
  </div>
  <div ref={ref} className="rich-area" contentEditable suppressContentEditableWarning onInput={onInput} data-placeholder={placeholder||'Escribí la descripción...'} />
  <input type="hidden" name={name} value={html}/>
 </div>;
}

function Empty({icon:Icon,title,description}:{icon:any,title:string,description:string}){
 return <div className="empty"><span className="empty-icon"><Icon size={28}/></span><strong>{title}</strong><p>{description}</p></div>;
}

function Root(){
 const [hash,setHash]=useState(window.location.hash);
 useEffect(()=>{const update=()=>setHash(window.location.hash);window.addEventListener('hashchange',update);return()=>window.removeEventListener('hashchange',update)},[]);
 const publicRoute=/^#\/public\/([^/]+)\/([^/?#]+)$/.exec(hash);
 if(publicRoute)return <PublicItem client={db} kind={publicRoute[1]} token={publicRoute[2]}/>;
 return <App/>;
}

createRoot(document.getElementById('root')!).render(<Root/>);
