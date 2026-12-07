export default async function waitForServers(){
 for(let attempt=0;attempt<120;attempt++){
  try{
   const health=await fetch('http://127.0.0.1:8000/api/health');
   const workspace=await fetch('http://127.0.0.1:5173');
   if(health.ok&&workspace.ok&&(await health.json()).ok&&(await workspace.text()).includes('Assembly Studio'))return;
  }catch{/* Servers may still be starting. */}
  await new Promise(resolve=>setTimeout(resolve,250));
 }
 throw new Error('Start both local servers with start.bat before running E2E tests.');
}
