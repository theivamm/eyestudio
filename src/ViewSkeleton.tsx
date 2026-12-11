function Lines(){
 return <><span className="skeleton-line skeleton-line-short"/><span className="skeleton-line"/><span className="skeleton-line skeleton-line-medium"/></>;
}

export function ViewSkeleton({page}:{page:string}){
 const board=page==='Tareas';
 const calendar=page==='Calendario';
 const home=page==='Inicio';
 return <section className="view-skeleton" aria-label="Cargando contenido" role="status">
  <div aria-hidden="true">
   <div className="skeleton-heading"><span className="skeleton-line skeleton-line-short"/><span className="skeleton-control"/></div>
   {home&&<div className="skeleton-stats">{Array.from({length:4},(_,i)=><div className="skeleton-card" key={i}><Lines/></div>)}</div>}
   <div className={calendar?'skeleton-week':board||home?'skeleton-board':'skeleton-cards'}>
    {Array.from({length:calendar?7:board?5:home?3:6},(_,i)=><div className="skeleton-card" key={i}>
     <span className="skeleton-line skeleton-line-short"/>
     {calendar||board||home?<>{Array.from({length:i%2+1},(_,j)=><div className="skeleton-item" key={j}><Lines/></div>)}</>:<>{page==='Documentos'&&<div className="skeleton-cover"/>}<Lines/></>}
    </div>)}
   </div>
  </div>
 </section>;
}
