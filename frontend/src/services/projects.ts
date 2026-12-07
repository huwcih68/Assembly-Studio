import {get} from 'idb-keyval';
import {useWorkspace,makeFile} from '../stores/workspace';
export async function newProject(){
 const state=useWorkspace.getState();
 const name=prompt('New project name','Assembly Experiment');
 if(!name?.trim())return;
 try{
  const library=await get('assembly-studio-projects')??{};
  if(library[name.trim()])throw new Error('A saved project already uses this name. Open it or choose a different name.');
  await state.save();
  if(!useWorkspace.getState().saved)throw new Error('Save the current project before creating another. Export a ZIP if storage is unavailable.');
  const file=makeFile('main.asm','; '+name.trim()+'\nmov rax, 42\nhlt\n');
  state.configure({architecture:'x64'});
  state.update({project:name.trim(),files:[file],tabs:[file.id],active:file.id,saved:false,breakpoints:[],error:''});
  await useWorkspace.getState().save();
 }catch(e){state.update({error:String(e)})}
}
export async function openProject(){
 const state=useWorkspace.getState();
 try{
  await state.save();
  const library=await get('assembly-studio-projects')??{};
  const names=Object.keys(library);
  const name=prompt('Saved projects:\n'+names.join('\n')+'\n\nEnter project name:');
  if(!name)return;
  const saved=library[name];if(!saved)throw new Error('Saved project not found.');
  state.update({...saved,saved:false,error:''});
  await useWorkspace.getState().save();
 }catch(e){state.update({error:String(e)})}
}
