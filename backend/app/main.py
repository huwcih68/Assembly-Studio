import shutil
import time
import threading
from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from .models import AssemblyRequest, DisassemblyRequest, ActionRequest, RegisterWrite, MemoryWrite, BreakpointRequest, integer
from .assembler import assemble, disassemble
from .emulator import Session

sessions: dict[str,Session]={}
registry_lock=threading.Lock()

@asynccontextmanager
async def lifespan(app):
    yield
    sessions.clear()

app=FastAPI(title='Assembly Studio API',version='1.0.0',lifespan=lifespan)
app.add_middleware(TrustedHostMiddleware,allowed_hosts=['127.0.0.1','localhost','testserver'])
app.add_middleware(CORSMiddleware,allow_origins=['http://127.0.0.1:5173','http://localhost:5173','http://127.0.0.1:4173'],allow_methods=['GET','POST','PUT','DELETE'],allow_headers=['Content-Type'])

@app.middleware('http')
async def local_boundary(request:Request,call_next):
    origin=request.headers.get('origin')
    if origin and origin not in ['http://127.0.0.1:5173','http://localhost:5173','http://127.0.0.1:4173','http://127.0.0.1:8000','http://localhost:8000']:
        return JSONResponse(status_code=403,content={'detail':'Untrusted browser origin.'})
    if int(request.headers.get('content-length','0'))>1048576:
        return JSONResponse(status_code=413,content={'detail':'Request exceeds 1 MiB.'})
    return await call_next(request)

@app.exception_handler(ValueError)
async def value_error(request,exc):
    return JSONResponse(status_code=400,content={'detail':str(exc)})

def session(sid):
    obj=sessions.get(sid)
    if not obj:
        raise HTTPException(404,'Session expired or not found. Assemble again.')
    obj.last_used=time.monotonic()
    return obj

@app.get('/api/health')
def health():
    import unicorn,capstone,keystone
    return {'ok':True,'architectures':['x86','x64'],'engines':{'unicorn':unicorn.__version__,'capstone':capstone.__version__,'keystone':keystone.__version__,'nasm':bool(shutil.which('nasm'))},'limits':{'sessions':8,'memory_bytes_per_session':393216,'history':512}}

@app.post('/api/assemble')
def assemble_code(req:AssemblyRequest):
    return assemble(req)

@app.post('/api/disassemble')
def disassemble_code(req:DisassemblyRequest):
    try:
        code=bytes.fromhex(req.hex)
    except ValueError:
        raise ValueError('Enter hexadecimal bytes separated by spaces.') from None
    instructions=disassemble(code,req.architecture,integer(req.address))
    consumed=sum(ins['size'] for ins in instructions)
    return {'instructions':instructions,'size':len(code),'decoded':consumed,'warning':f'{len(code)-consumed} trailing bytes could not be decoded.' if consumed<len(code) else None}

@app.post('/api/sessions')
def create_session(req:AssemblyRequest):
    with registry_lock:
        for sid in list(sessions):
            if time.monotonic()-sessions[sid].last_used>1800:
                del sessions[sid]
        if len(sessions)>=8:
            raise HTTPException(429,'Eight sessions already active. Close an unused session or restart backend.')
        program=assemble(req)
        obj=Session(program)
        sessions[obj.id]=obj
    return {'program':program,'cpu':obj.view()}

@app.get('/api/sessions/{sid}')
def read_session(sid:str):
    obj=session(sid)
    with obj.lock:
        return obj.view()

@app.post('/api/sessions/{sid}/action')
def perform(sid:str,req:ActionRequest):
    obj=session(sid)
    with obj.lock:
        try:
            return obj.action(req)
        except Exception as exc:
            obj.state,obj.reason='error',str(exc)
            return obj.view()

@app.put('/api/sessions/{sid}/registers')
def write_register(sid:str,req:RegisterWrite):
    obj=session(sid)
    with obj.lock:
        name=req.name.upper()
        if name not in obj.regs or name in ('CS','DS','SS','ES','FS','GS'):
            raise ValueError('Unknown or read-only segment register.')
        if obj.state=='running':
            raise ValueError('Pause before editing CPU state.')
        value=integer(req.value)
        bits=32 if name=='EFLAGS' else obj.bits
        if not 0<=value<2**bits:
            raise ValueError(f'Value must fit an unsigned {bits}-bit register.')
        obj.cpu.reg_write(obj.regs[name],value)
        obj.history.clear()
        obj.reason='Register edited; reverse history reset.'
        return obj.view()

@app.get('/api/sessions/{sid}/memory')
def read_memory(sid:str,address:str='0x200000',size:int=256):
    obj=session(sid)
    with obj.lock:
        return obj.memory(integer(address),size)

@app.put('/api/sessions/{sid}/memory')
def write_memory(sid:str,req:MemoryWrite):
    obj=session(sid)
    with obj.lock:
        if obj.state=='running':
            raise ValueError('Pause before editing memory.')
        data=bytes.fromhex(req.hex)
        obj.memory(integer(req.address),len(data))
        obj.cpu.mem_write(integer(req.address),data)
        obj.cpu.ctl_remove_cache(integer(req.address),integer(req.address)+len(data))
        obj.history.clear()
        obj.reason='Memory edited; reverse history reset.'
        return obj.view()

@app.put('/api/sessions/{sid}/breakpoints')
def add_breakpoint(sid:str,req:BreakpointRequest):
    obj=session(sid)
    with obj.lock:
        obj._condition(req.condition)
        if req.line not in obj.program['line_map'].values():
            raise ValueError('No executable instruction on this line.')
        obj.breakpoints[req.line]=req.condition
        return obj.view()

@app.delete('/api/sessions/{sid}/breakpoints/{line}')
def remove_breakpoint(sid:str,line:int):
    obj=session(sid)
    with obj.lock:
        obj.breakpoints.pop(line,None)
        return obj.view()

@app.delete('/api/sessions/{sid}')
def destroy(sid:str):
    sessions.pop(sid,None)
    return {'ok':True}
