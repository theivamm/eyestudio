import {useEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {AlertTriangle,Link,KeyRound} from 'lucide-react';
import './app-dialog.css';

type Options={title?:string;type?:'text'|'password'|'url'|'number';confirmLabel?:string;cancelLabel?:string};
function showDialog(message:string,input:boolean,options:Options={}):Promise<string|null>{
 return new Promise(resolve=>{
  const host=document.createElement('div');document.body.appendChild(host);
  const root=createRoot(host);
  const finish=(value:string|null)=>{resolve(value);setTimeout(()=>{root.unmount();host.remove()},0)};
  root.render(<AppDialog message={message} input={input} options={options} finish={finish}/>);
 });
}
export async function confirmAction(message:string,options:Options={}){return (await showDialog(message,false,options))!==null}
export function requestValue(message:string,options:Options={}){return showDialog(message,true,options)}

function AppDialog({message,input,options,finish}:{message:string;input:boolean;options:Options;finish:(value:string|null)=>void}){
 const ref=useRef<HTMLDialogElement>(null);
 const [value,setValue]=useState('');
 const done=useRef(false);
 function close(result:string|null){if(done.current)return;done.current=true;ref.current?.close();finish(result)}
 useEffect(()=>{const previous=document.activeElement as HTMLElement|null;ref.current?.showModal();return()=>{ref.current?.close();previous?.isConnected&&previous.focus()}},[]);
 const Icon=!input?AlertTriangle:options.type==='password'?KeyRound:Link;
 return <dialog ref={ref} className="app-dialog" aria-labelledby="app-dialog-title" aria-describedby="app-dialog-message" onCancel={e=>{e.preventDefault();close(null)}}>
  <form onSubmit={e=>{e.preventDefault();close(input?value:'confirmed')}}>
   <span className={'app-dialog-icon'+(!input?' warning':'')}><Icon size={25}/></span>
   <h2 id="app-dialog-title">{options.title||(input?'Ingresar información':'¿Descartar los cambios?')}</h2>
   <p id="app-dialog-message">{message}</p>
    {input&&<input aria-label={message} type={options.type||'text'} min={options.type==='number'?0:undefined} step={options.type==='number'?1:undefined} value={value} onChange={e=>setValue(e.target.value)} required autoFocus autoComplete="off"/>}
   <div className="app-dialog-actions"><button type="button" autoFocus={!input} onClick={()=>close(null)}>{options.cancelLabel||(input?'Cancelar':'Seguir editando')}</button><button type="submit" className={!input?'app-dialog-danger':'app-dialog-primary'}>{options.confirmLabel||(input?'Aceptar':'Descartar cambios')}</button></div>
  </form>
 </dialog>;
}
