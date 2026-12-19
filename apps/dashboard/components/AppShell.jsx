'use client';
import {useEffect,useRef,useState} from 'react';
import {demoFleet,demoState,recipes,startDemo} from './demo.mjs';

function Dot({state}){return <span aria-hidden="true" className={'dot '+(state==='Offline'?'offline':state==='Running'?'active':'')}/>;}
export function AppShell(){
 const [runs,setRuns]=useState([]),[selected,setSelected]=useState(null),[draft,setDraft]=useState(''),[recipe,setRecipe]=useState(null),[filter,setFilter]=useState(''),[now,setNow]=useState(0);
 const drawer=useRef(null),sideDialog=useRef(null),field=useRef(null),seq=useRef(100);
 const current=runs.find(r=>r.id===selected);
 const state=current?demoState(current,now):null;
 useEffect(()=>{if(!runs.some(r=>r.recipe!=='offline'&&now-r.at<2000))return; const t=setTimeout(()=>setNow(Date.now()),160);return()=>clearTimeout(t);},[runs,now]);
 function pick(r){setDraft(r.prompt);setRecipe(r.id);field.current?.focus();}
 function reset(){setSelected(null);setDraft('');setRecipe(null);sideDialog.current?.close();field.current?.focus();}
 function submit(e){
  e.preventDefault();
  const at=Date.now(), id='RUN-'+seq.current;
  const record=startDemo(draft,id,recipe,at);
  if(!record)return;
  seq.current++;setNow(at);setRuns(prev=>[record,...prev].slice(0,60));setSelected(id);setDraft('');setRecipe(null);
 }
 function history(mobile=false){return <>
  <div className="brand"><span className="logo" aria-hidden="true">M</span><div>Mind IO<small>LOCAL AI WORKSPACE</small></div></div>
  <button className="new" type="button" onClick={reset}><span aria-hidden="true">＋</span> New run</button>
  <label className="search"><span aria-hidden="true">⌕</span><input aria-label={mobile?'Search mobile run history':'Search run history'} placeholder="Search runs" value={filter} onChange={e=>setFilter(e.target.value)}/></label>
  <div className="side-label">RUN HISTORY</div>
  <div className="run-list">{runs.filter(r=>r.prompt.toLowerCase().includes(filter.trim().toLowerCase())||r.id.toLowerCase().includes(filter.trim().toLowerCase())).map(r=><button key={r.id} aria-pressed={selected===r.id} className="run-link" onClick={()=>{setSelected(r.id);sideDialog.current?.close()}}><span>{r.prompt}</span><small>{r.id} · {demoState(r,now).status}</small></button>)}
   {!runs.length?<p>No demo runs yet.</p>:!runs.some(r=>(r.prompt+' '+r.id).toLowerCase().includes(filter.trim().toLowerCase()))?<p>No matching runs.</p>:null}</div>
  <footer className="sidebar-foot"><Dot state="Offline"/> <span><b>Coordinator not connected</b><small>Preview uses synthetic workers</small></span></footer>
 </>;}
 return <div className="shell">
  <aside className="sidebar" aria-label="Run navigation">{history()}</aside>
  <dialog ref={sideDialog} className="side-drawer" aria-label="Run navigation"><button className="close" type="button" onClick={()=>sideDialog.current.close()}>Close</button>{history(true)}</dialog>
  <main className="workspace">
   <header className="top"><div className="top-left"><button type="button" className="small menu" onClick={()=>sideDialog.current.showModal()}>Runs</button><span>Workspace</span><span className="slash">/</span><strong>Console</strong></div><button type="button" className="small" aria-haspopup="dialog" onClick={()=>drawer.current.showModal()}><span aria-hidden="true">▥</span> Worker fleet</button></header>
   <div className="content">
   <span className="eyebrow"><Dot state="Running"/> LOCAL PREVIEW · NO DEVICES CONNECTED</span>
   {!current?<section className="hero"><h1>What are we running?</h1><p>One prompt, a clear task plan, and a timeline for every worker. Try a sample to preview the flow.</p><div className="cards">{recipes.map(r=><button className="card" type="button" key={r.id} onClick={()=>pick(r)}><span aria-hidden="true" className="card-icon">{r.icon}</span><strong>{r.title}</strong><span>{r.detail}</span></button>)}</div></section>:
   <section className="timeline" aria-labelledby="run-title"><p className="run-id">{current.id} <span className="status">{state.status}</span></p><h1 id="run-title">{current.prompt}</h1><p role="status">{state.detail}</p><ol>{current.steps.map(([step,worker,model],i)=><li key={step}><b className="step-no">{String(i+1).padStart(2,'0')}</b><div><strong>{step}</strong><small>{worker} · {model}</small></div><span className="status">{state.steps[i]}</span></li>)}</ol></section>}
   <form className="composer" onSubmit={submit}>
    <label className="sr-only" htmlFor="prompt">Task prompt</label>
    <textarea id="prompt" ref={field} rows={2} maxLength={2000} placeholder="Describe a task to simulate…" value={draft} onChange={e=>{setDraft(e.target.value);setRecipe(null)}} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();e.currentTarget.form.requestSubmit();}}}/>
    <div className="compose-bar"><span><Dot state="Ready"/> Local demo</span><button type="submit" disabled={!draft.trim()}>Simulate run <span aria-hidden="true">↗</span></button></div>
   </form>
   <p className="privacy">Preview only. Prompts stay in this tab and disappear on reload.</p>
   </div>
  </main>
  <dialog ref={drawer} className="fleet" aria-labelledby="fleet-title"><div className="fleet-head"><div><span className="side-label">PREVIEW DATA</span><h2 id="fleet-title">Worker fleet</h2></div><button className="small" type="button" onClick={()=>drawer.current.close()}>Close</button></div><p>These are example devices. No live status or model metrics are connected.</p><ul>{demoFleet.map(d=><li key={d.id}><div><b>{d.name}</b><small>{d.role} · {d.model}</small></div><span className="status"><Dot state={d.state}/>{d.state}</span></li>)}</ul></dialog>
 </div>;
}
