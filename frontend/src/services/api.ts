import type {Architecture,CPU,Program} from '../types';
export async function api<T>(path:string,body?:unknown,method?:string):Promise<T>{
 const response=await fetch('/api'+path,{method:method??(body?'POST':'GET'),headers:body?{'Content-Type':'application/json'}:undefined,body:body?JSON.stringify(body):undefined});
 const data=await response.json();
 if(!response.ok) throw new Error(typeof data.detail==='string'?data.detail:JSON.stringify(data.detail??data));
 return data as T;
}
export const createSession=(source:string,architecture:Architecture,engine:string,files:Record<string,string>)=>api<{program:Program;cpu:CPU}>('/sessions',{source,architecture,engine,files});
export function download(name:string,data:BlobPart,type='text/plain') {const url=URL.createObjectURL(new Blob([data],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
