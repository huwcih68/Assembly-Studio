export type Architecture = 'x86' | 'x64';
export interface SourceFile {id:string; path:string; content:string; folder?:boolean; binary?:boolean}
export interface Instruction {address:string;mnemonic:string;operands:string;hex:string;size:number;line?:number;encoding:Record<string,string>}
export interface Program {engine:string;architecture:Architecture;hex:string;size:number;entry:string;instructions:Instruction[]}
export interface Trace {address:string;mnemonic:string;operands:string;hex:string;line?:number;before:Record<string,string>;after:Record<string,string>;number:number}
export interface Memory {address:string;hex:string}
export interface CPU {id:string;architecture:Architecture;state:'ready'|'running'|'paused'|'finished'|'stopped'|'error';reason:string;registers:Record<string,string>;flags:Record<string,number|null>;changed:string[];count:number;pc:string;line?:number;last:Trace|null;output:string;history:Trace[];history_available:number;breakpoints:{line:number;condition:string}[];accesses:{kind:string;address:string;size:number}[];stack:Memory;memory:Memory;regions:{name:string;start:string;size:number;permissions:string}[];call_depth:number;pending:boolean}
export interface Settings {theme:'dark'|'light';accent:string;font:string;fontSize:number;lineHeight:number;tabSize:number;wrap:boolean;minimap:boolean;ligatures:boolean;autoSave:boolean;architecture:Architecture;format:'hex'|'unsigned'|'signed'|'binary';speed:number;executionMode:'instant'|'step'|'auto';playbackRate:number;maxInstructions:number;animation:boolean;language:'vi'|'en'}
export type Activity='explorer'|'search'|'instructions'|'debug'|'cpu'|'memory'|'binary'|'learning';
