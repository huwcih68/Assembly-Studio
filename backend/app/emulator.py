"""Bounded Unicorn debugger. All views derive from this one CPU instance."""
import re
import time
import threading
from collections import deque
from uuid import uuid4
import unicorn as uc
from unicorn import x86_const as reg
from .assembler import BASE, MAX_PROGRAM, decoder
from .models import integer

STACK = 0x700000
STACK_SIZE = 0x10000
DATA = 0x200000
DATA_SIZE = 0x10000
FLAGS = {'CF':0,'PF':2,'AF':4,'ZF':6,'SF':7,'IF':9,'DF':10,'OF':11}

class Session:
    def __init__(self, assembled):
        self.id = str(uuid4())
        self.program = assembled
        self.arch = assembled['architecture']
        self.bits = 64 if self.arch == 'x64' else 32
        self.prefix = 'R' if self.bits == 64 else 'E'
        self.ip = getattr(reg,'UC_X86_REG_'+self.prefix+'IP')
        self.sp = getattr(reg,'UC_X86_REG_'+self.prefix+'SP')
        names = [self.prefix+x for x in ['AX','BX','CX','DX','SI','DI','BP','SP','IP']]
        if self.bits == 64:
            names += ['R'+str(x) for x in range(8,16)]
        names += ['CS','DS','ES','SS','FS','GS','EFLAGS']
        self.regs = {name:getattr(reg,'UC_X86_REG_'+name) for name in names}
        self.lock = threading.RLock()
        self.last_used = time.monotonic()
        self.breakpoints = {}
        self.reset()

    def reset(self):
        self.cpu = uc.Uc(uc.UC_ARCH_X86,uc.UC_MODE_64 if self.bits==64 else uc.UC_MODE_32)
        self.cpu.mem_map(BASE,MAX_PROGRAM,uc.UC_PROT_ALL)
        self.cpu.mem_map(DATA,DATA_SIZE,uc.UC_PROT_READ|uc.UC_PROT_WRITE)
        self.cpu.mem_map(STACK,STACK_SIZE,uc.UC_PROT_READ|uc.UC_PROT_WRITE)
        self.cpu.mem_write(BASE,bytes.fromhex(self.program['hex']))
        self.cpu.reg_write(self.sp,STACK+STACK_SIZE-0x100)
        self.cpu.reg_write(getattr(reg,'UC_X86_REG_'+self.prefix+'BP'),STACK+STACK_SIZE-0x100)
        self.cpu.reg_write(self.ip,int(self.program['entry'],16))
        self.cpu.reg_write(reg.UC_X86_REG_EFLAGS,2)
        self.history = deque(maxlen=512)
        self.trace = deque(maxlen=512)
        self.count = 0
        self.output = ''
        self.stdin = ''
        self.state = 'ready'
        self.reason = 'Assembled. Ready to execute.'
        self.changed = []
        self.accesses = []
        self.journal = []
        self.current_ins = None
        self.last_ins = None
        self.call_depth = 0
        self.pending_target = None
        self.pending_depth = None
        self.undefined_flags = set()
        self.cpu.hook_add(uc.UC_HOOK_MEM_WRITE,self._write_hook)
        self.cpu.hook_add(uc.UC_HOOK_MEM_READ,self._read_hook)

    def _write_hook(self,cpu,access,address,size,value,_):
        if sum(len(data) for _,data in self.journal)+size>65536:
            raise ValueError('Per-instruction memory write limit exceeded (64 KiB).')
        old = bytes(cpu.mem_read(address,size))
        self.journal.append((address,old))
        if len(self.accesses)<128:
            self.accesses.append({'kind':'write','address':hex(address),'size':size})

    def _read_hook(self,cpu,access,address,size,value,_):
        if len(self.accesses)<128:
            self.accesses.append({'kind':'read','address':hex(address),'size':size})

    def registers(self):
        return {name:f'0x{self.cpu.reg_read(value):0{16 if self.bits==64 and name not in ["CS","DS","ES","SS","FS","GS","EFLAGS"] else 8}X}' for name,value in self.regs.items()}

    def memory(self,address,size):
        if not 1<=size<=4096:
            raise ValueError('Read size must be 1–4096 bytes.')
        try:
            data = bytes(self.cpu.mem_read(address,size))
        except uc.UcError:
            raise ValueError(f'Unmapped memory at {hex(address)}.') from None
        return {'address':hex(address),'hex':data.hex(' ')}

    def _condition(self,condition):
        if not condition:
            return True
        match = re.fullmatch(r'\s*([a-zA-Z0-9]+)\s*(==|!=|>=|<=|>|<)\s*(0x[0-9a-fA-F]+|\d+)\s*',condition)
        if not match or match[1].upper() not in self.regs:
            raise ValueError('Condition syntax: RAX == 0x10 (register, comparison, unsigned literal).')
        a,b = self.cpu.reg_read(self.regs[match[1].upper()]),integer(match[3])
        return {'==':a==b,'!=':a!=b,'>=':a>=b,'<=':a<=b,'>':a>b,'<':a<b}[match[2]]

    def _syscall(self,ins):
        is64 = ins.mnemonic == 'syscall'
        if not is64 and ins.op_str != '0x80':
            raise ValueError('Only int 0x80 is supported; other interrupts are unavailable.')
        def read(name):
            return self.cpu.reg_read(getattr(reg,'UC_X86_REG_'+name))
        num = read('RAX' if is64 else 'EAX')
        nr_read,nr_write,nr_exit = (0,1,60) if is64 else (3,4,1)
        a,b,c = [read(x) for x in (['RDI','RSI','RDX'] if is64 else ['EBX','ECX','EDX'])]
        result = 0
        if num == nr_exit:
            self.state = 'finished'
            self.reason = f'Program exited with code {a & 255}.'
        elif num == nr_write:
            if a not in (1,2) or c>65536:
                raise ValueError('write supports stdout/stderr and at most 64 KiB.')
            self.output = (self.output+bytes(self.cpu.mem_read(b,c)).decode('utf-8',errors='replace'))[-65536:]
            result = c
        elif num == nr_read:
            if a!=0 or c>65536:
                raise ValueError('read supports stdin and at most 64 KiB.')
            data = self.stdin.encode('utf-8')[:c]
            self._write_hook(self.cpu,0,b,len(data),0,None)
            self.cpu.mem_write(b,data)
            self.stdin = self.stdin.encode('utf-8')[len(data):].decode('utf-8',errors='replace')
            result = len(data)
        else:
            raise ValueError(f'Syscall {num} is not supported. Only read, write and exit are emulated; no host syscall is executed.')
        if is64:
            self.cpu.reg_write(reg.UC_X86_REG_RCX,ins.address+ins.size)
            self.cpu.reg_write(reg.UC_X86_REG_R11,read('EFLAGS'))
        self.cpu.reg_write(reg.UC_X86_REG_RAX if is64 else reg.UC_X86_REG_EAX,result)
        self.cpu.reg_write(self.ip,ins.address+ins.size)

    def step(self):
        if self.state in ('finished','stopped','error'):
            return
        address = self.cpu.reg_read(self.ip)
        if not any(a<=address<b for a,b in self.program['code_spans']):
            self.state,self.reason = 'finished','Reached end of executable code.'
            return
        ins = next(decoder(self.arch).disasm(bytes(self.cpu.mem_read(address,15)),address,count=1),None)
        if ins is None:
            raise ValueError(f'Cannot decode instruction at {hex(address)}.')
        before = self.registers()
        snapshot = {'context':self.cpu.context_save(),'writes':[],'output':self.output,'stdin':self.stdin,'count':self.count,'last':self.last_ins,'depth':self.call_depth,'undefined':self.undefined_flags.copy()}
        self.journal = []
        self.accesses = []
        self.history.append(snapshot)
        try:
            if ins.mnemonic in ('syscall','int'):
                self._syscall(ins)
            elif ins.mnemonic=='hlt':
                self.cpu.reg_write(self.ip,address+ins.size)
                self.state,self.reason = 'finished','HLT: program halted.'
            else:
                self.cpu.emu_start(address,0,timeout=20000,count=1)
                if self.cpu.query(uc.UC_QUERY_TIMEOUT):
                    raise ValueError('Instruction exceeded the 20 ms timeout.')
            # Capstone exposes explicit architecturally undefined flags.
            import capstone.x86_const as cx
            for flag in FLAGS:
                if ins.eflags & getattr(cx,'X86_EFLAGS_UNDEFINED_'+flag,0):
                    self.undefined_flags.add(flag)
                elif any(ins.eflags & getattr(cx,'X86_EFLAGS_'+effect+'_'+flag,0) for effect in ('MODIFY','RESET','SET')):
                    self.undefined_flags.discard(flag)
            if ins.mnemonic=='call':
                self.call_depth+=1
            elif ins.mnemonic.startswith('ret'):
                self.call_depth=max(0,self.call_depth-1)
            self.count+=1
            self.last_ins={'address':hex(address),'mnemonic':ins.mnemonic,'operands':ins.op_str,'hex':bytes(ins.bytes).hex(' '),'line':self.program['line_map'].get(address),'before':before,'after':self.registers(),'number':self.count}
            self.trace.append(self.last_ins)
            self.changed=[name for name,val in before.items() if self.last_ins['after'][name]!=val]
            if self.state!='finished':
                self.state,self.reason='paused',f'Executed {ins.mnemonic} {ins.op_str}'.strip()
        except Exception:
            for addr,data in reversed(self.journal):
                self.cpu.mem_write(addr,data)
            self.cpu.context_restore(snapshot['context'])
            self.output,self.stdin=snapshot['output'],snapshot['stdin']
            self.history.pop()
            raise
        finally:
            snapshot['writes']=self.journal.copy()

    def action(self,req):
        if req.stdin is not None:
            self.stdin=req.stdin
        if req.action=='reset':
            self.reset()
        elif req.action in ('stop','pause'):
            self.state='stopped' if req.action=='stop' else 'paused'
            self.reason='Stopped. Restart to run again.' if req.action=='stop' else 'Paused by user.'
            self.pending_target=self.pending_depth=None
        elif req.action=='clear-memory':
            self.cpu.mem_write(DATA,bytes(DATA_SIZE))
            self.cpu.mem_write(STACK,bytes(STACK_SIZE))
            self.history.clear()
            self.reason='Data and stack memory cleared; reverse history reset.'
        elif req.action=='back':
            if not self.history:
                raise ValueError('No earlier snapshot. Reverse history retains the last 512 instructions.')
            snap=self.history.pop()
            for address,data in reversed(snap['writes']):
                self.cpu.mem_write(address,data)
            self.cpu.context_restore(snap['context'])
            self.output,self.stdin,self.count,self.last_ins,self.call_depth,self.undefined_flags=snap['output'],snap['stdin'],snap['count'],snap['last'],snap['depth'],snap['undefined']
            if self.trace:
                self.trace.pop()
            self.changed=[]
            self.accesses=[]
            self.pending_target=self.pending_depth=None
            self.state,self.reason='paused','Restored CPU context, memory writes and simulated I/O.'
        else:
            if req.action=='step':
                self.pending_target=self.pending_depth=None
            if req.action=='over':
                ip=self.cpu.reg_read(self.ip)
                ins=next(decoder(self.arch).disasm(bytes(self.cpu.mem_read(ip,15)),ip,count=1),None)
                self.pending_target=ip+ins.size if ins and ins.mnemonic=='call' else None
            if req.action=='out':
                if self.call_depth==0:
                    raise ValueError('No tracked caller to step out to.')
                self.pending_depth=self.call_depth-1
            limit=1 if req.action=='step' or (req.action=='over' and self.pending_target is None) else req.count
            start=time.monotonic()
            for index in range(limit):
                if self.count>=req.max_instructions:
                    self.state,self.reason='paused','Instruction budget reached. Restart or increase the limit.'
                    self.pending_target=self.pending_depth=None
                    break
                address=self.cpu.reg_read(self.ip)
                line=self.program['line_map'].get(address)
                until=integer(req.until) if req.until else self.pending_target
                if index==0 and self.state=='ready' and line in self.breakpoints and self._condition(self.breakpoints[line]):
                    self.state,self.reason='paused',f'Breakpoint / target reached at {hex(address)}.'
                    break
                if (until is not None and address==until) or (index>0 and ((self.pending_depth is not None and self.call_depth<=self.pending_depth) or (line in self.breakpoints and self._condition(self.breakpoints[line])))):
                    self.pending_target=self.pending_depth=None
                    self.state,self.reason='paused',f'Breakpoint / target reached at {hex(address)}.'
                    break
                self.step()
                if self.state in ('finished','error','stopped'):
                    break
                # Check destination immediately so a breakpoint between HTTP batches cannot be skipped.
                dest=self.cpu.reg_read(self.ip)
                dest_line=self.program['line_map'].get(dest)
                if (until is not None and dest==until) or (self.pending_depth is not None and self.call_depth<=self.pending_depth) or (req.action!='step' and dest_line in self.breakpoints and self._condition(self.breakpoints[dest_line])):
                    self.pending_target=self.pending_depth=None
                    self.state,self.reason='paused',f'Breakpoint / target reached at {hex(dest)}.'
                    break
                if time.monotonic()-start>0.25:
                    break
            else:
                index=limit
            if req.action!='step' and self.state=='paused' and self.reason.startswith('Executed') and self.count<req.max_instructions:
                self.state='running' if limit>1 else 'paused'
        return self.view()

    def view(self):
        registers=self.registers()
        flags=int(registers['EFLAGS'],16)
        ip=self.cpu.reg_read(self.ip)
        sp=self.cpu.reg_read(self.sp)
        stack_start=max(STACK,min(sp,STACK+STACK_SIZE-128))
        return {'id':self.id,'architecture':self.arch,'state':self.state,'reason':self.reason,'registers':registers,'flags':{key:None if key in self.undefined_flags else (flags>>bit)&1 for key,bit in FLAGS.items()},'changed':self.changed,'count':self.count,'pc':hex(ip),'line':self.program['line_map'].get(ip),'last':self.last_ins,'output':self.output,'history':list(self.trace)[-200:],'history_available':len(self.history),'breakpoints':[{'line':line,'condition':value} for line,value in self.breakpoints.items()],'accesses':self.accesses,'stack':self.memory(stack_start,128),'memory':self.memory(DATA,256),'regions':[{'name':'Program (.text / static data)','start':hex(BASE),'size':MAX_PROGRAM,'permissions':'RWX'},{'name':'Data / scratch','start':hex(DATA),'size':DATA_SIZE,'permissions':'RW'},{'name':'Stack','start':hex(STACK),'size':STACK_SIZE,'permissions':'RW'}],'call_depth':self.call_depth,'pending':self.pending_target is not None or self.pending_depth is not None}
