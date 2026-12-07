import {useCallback,useRef} from 'react';
import {useWorkspace} from '../stores/workspace';
import {api,createSession} from '../services/api';
import type {CPU} from '../types';
export function useDebugger(){
 const token=useRef(0);
 const inFlight=useRef<Promise<unknown>|null>(null);
 const build=useCallback(async()=>{
  const s=useWorkspace.getState();const file=s.files.find(f=>f.id===s.active&&!f.folder);
  if(!file||file.binary)throw new Error('Open an Assembly source file before assembling.');
  const includes=Object.fromEntries(s.files.filter(f=>!f.folder&&!f.binary&&f.id!==file.id&&f.path!=='main.asm').map(f=>[f.path,f.content]));
  const result=await createSession(file.content,s.settings.architecture,'auto',includes);
  if(s.cpu)await api('/sessions/'+s.cpu.id,undefined,'DELETE').catch(()=>{});
  useWorkspace.setState({cpu:result.cpu,program:result.program,sessionFile:file.id,sessionSource:file.content,error:'',notice:`${result.program.engine.toUpperCase()} · ${result.program.size} bytes · ${result.program.instructions.length} instructions`,breakpoints:s.breakpoints});
  for(const line of s.breakpoints){await api<CPU>(`/sessions/${result.cpu.id}/breakpoints`,{line,condition:s.breakpointConditions[file.id+':'+line]??''},'PUT').then(cpu=>useWorkspace.setState({cpu})).catch(()=>{})}
  return result.cpu;
 },[]);
 const execute=useCallback(async(action:string,instant=false)=>{
  const s=useWorkspace.getState();
  if(action==='run'&&!instant&&s.settings.executionMode==='step')action='step';
  if(action==='pause'||action==='stop'){
   ++token.current;await inFlight.current?.catch(()=>{});const cpu=useWorkspace.getState().cpu;
   if(cpu)await api<CPU>(`/sessions/${cpu.id}/action`,{action}).then(cpu=>useWorkspace.setState({cpu,busy:false})).catch(e=>useWorkspace.setState({error:String(e),busy:false}));
   return;
  }
  if(s.busy)return;
  const own=++token.current;useWorkspace.setState({busy:true,error:'',notice:''});
  try{
   if(action==='build'){const job=build();inFlight.current=job;await job;return}
   let cpu=s.cpu;
   const file=s.files.find(f=>f.id===s.sessionFile);
   if(!cpu||(['run','step','over','out','cursor'].includes(action)&&s.sessionFile!==null&&(!file||file.content!==s.sessionSource||s.active!==s.sessionFile||cpu.architecture!==s.settings.architecture)&&!s.active.startsWith('tool:'))){const job=build();inFlight.current=job;cpu=await job}
   if(!cpu)return;
   const sid=cpu.id;
   if(action==='run'&&['finished','stopped','error'].includes(cpu.state))cpu=await api<CPU>(`/sessions/${cpu.id}/action`,{action:'reset'});
   let first=true;
   do{
    if(own!==token.current)break;
    const current=useWorkspace.getState();
    const target=action==='cursor'?current.program?.instructions.find(ins=>ins.line===current.cursor.line)?.address:undefined;
    if(action==='cursor'&&!target)throw new Error('No executable instruction at the cursor. Assemble first and choose an instruction line.');
    const req:Promise<CPU>=api<CPU>(`/sessions/${sid}/action`,{action:first&&action!=='cursor'?action:'run',count:instant||current.settings.executionMode==='instant'?128:1,max_instructions:current.settings.maxInstructions,until:target});
    inFlight.current=req;cpu=await req;
    if(own!==token.current)break;
    useWorkspace.setState({cpu,...(cpu.state==='error'?{error:cpu.reason,bottom:true,bottomTab:'Problems'}:{})});
    first=false;
    const shouldContinue=(['run','cursor'].includes(action)&&cpu.state==='paused'&&cpu.reason.startsWith('Executed'))||cpu.state==='running'||cpu.pending;
    if(!['run','over','out','cursor'].includes(action)||!shouldContinue)break;
    await new Promise(r=>setTimeout(r,instant||current.settings.executionMode==='instant'?0:600/([0.5,1,2,4].includes(current.settings.playbackRate)?current.settings.playbackRate:1)));
   }while(own===token.current);
  }catch(e){useWorkspace.setState({error:e instanceof Error?e.message:String(e),bottom:true,bottomTab:'Problems'})}
  finally{if(own===token.current)useWorkspace.setState({busy:false})}
 },[build]);
 const breakpoint=useCallback(async(line:number,condition='')=>{
  const s=useWorkspace.getState();const exists=s.breakpoints.includes(line);
  const next=exists?s.breakpoints.filter(x=>x!==line):[...s.breakpoints,line];const patch={breakpoints:next,breakpointSets:{...s.breakpointSets,[s.active]:next},breakpointConditions:{...s.breakpointConditions,[s.active+':'+line]:condition}};
  if(s.cpu&&s.sessionFile===s.active){try{const cpu=await api<CPU>(`/sessions/${s.cpu.id}/breakpoints${exists?'/'+line:''}`,exists?undefined:{line,condition},exists?'DELETE':'PUT');useWorkspace.setState({cpu,...patch})}catch(e){useWorkspace.setState({error:String(e)})}}
  else useWorkspace.setState(patch);
 },[]);
 return {execute,breakpoint};
}
