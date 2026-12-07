import pytest
from fastapi.testclient import TestClient
from backend.app.main import app,sessions
from backend.app.assembler import assemble,disassemble,BASE
from backend.app.emulator import Session,DATA
from backend.app.models import AssemblyRequest,ActionRequest

def make(source,architecture='x64',**kwargs):
    return Session(assemble(AssemblyRequest(source=source,architecture=architecture,**kwargs)))

def run(obj,**kwargs):
    return obj.action(ActionRequest(action='run',count=512,**kwargs))

@pytest.mark.parametrize('arch,register',[('x86','EAX'),('x64','RAX')])
@pytest.mark.parametrize('body,expected',[('mov {r}, 30\nadd {r}, 20\nsub {r}, 8',42),('mov {r}, 5\nimul {r}, 24',120),('mov {r}, 15\nand {r}, 10\nxor {r}, 15\nshl {r}, 2',20),('mov {r}, -1\ninc {r}',0)])
def test_arithmetic(arch,register,body,expected):
    s=make(body.format(r=register)+'\nhlt',arch)
    assert int(run(s)['registers'][register],16)==expected

def test_roundtrip():
    p=assemble(AssemblyRequest(source='mov rax, 42\nadd rax, rbx\nhlt'))
    result=disassemble(bytes.fromhex(p['hex']),'x64')
    assert [i['mnemonic'] for i in result]==['mov','add','hlt']
    assert result[0]['encoding']['immediate']

def test_flags_zero_carry_overflow():
    s=make('mov al, 255\nadd al, 1\nhlt')
    s.step();s.step()
    assert s.view()['flags']['ZF']==1
    assert s.view()['flags']['CF']==1
    assert s.view()['flags']['OF']==0
    s=make('mov al, 127\nadd al, 1\nhlt')
    s.step();s.step()
    assert s.view()['flags']['OF']==1
    assert s.view()['flags']['SF']==1

def test_undefined_flags():
    s=make('mov rax, 5\nxor rdx, rdx\nmov rbx, 2\ndiv rbx\nmov rcx, 1\nxor rbx, rbx\nhlt')
    for _ in range(4):s.step()
    assert s.view()['flags']['ZF'] is None
    s.step()
    assert s.view()['flags']['ZF'] is None
    s.step()
    assert s.view()['flags']['ZF']==1

def test_memory_write_and_step_back():
    s=make('mov rax, 0x2a\nmov qword ptr [0x200000], rax\nhlt')
    s.step();before=s.view();s.step()
    assert s.memory(DATA,8)['hex'].startswith('2a')
    assert any(a['kind']=='write' for a in s.view()['accesses'])
    s.action(ActionRequest(action='back'))
    assert s.memory(DATA,8)['hex']=='00 '*7+'00'
    assert s.view()['registers']==before['registers']

def test_stack_and_calls():
    s=make('mov rax, 20\ncall fn\nhlt\nfn:\npush rbx\nmov rbx, 22\nadd rax, rbx\npop rbx\nret')
    sp=s.registers()['RSP'];run(s)
    assert int(s.registers()['RAX'],16)==42
    assert s.registers()['RSP']==sp
    assert s.call_depth==0

def test_step_over_out():
    s=make('call fn\nhlt\nfn:\nmov rax, 42\nret')
    result=s.action(ActionRequest(action='over',count=128))
    assert result['state']=='paused'
    assert result['line']==2
    assert int(result['registers']['RAX'],16)==42
    s.reset();s.step()
    result=s.action(ActionRequest(action='out',count=128))
    assert result['line']==2
    assert result['call_depth']==0

def test_conditional_jump():
    s=make('mov rax, 1\ncmp rax, 1\nje equal\nmov rax, 99\nequal:\nadd rax, 41\nhlt')
    assert int(run(s)['registers']['RAX'],16)==42

def test_breakpoint_and_continue():
    s=make('mov rax, 1\nadd rax, 2\nadd rax, 3\nhlt')
    s.breakpoints[2]=''
    result=run(s)
    assert result['count']==1 and result['line']==2
    result=run(s)
    assert int(result['registers']['RAX'],16)==6

def test_conditional_breakpoint():
    s=make('xor rcx, rcx\nagain:\ninc rcx\ncmp rcx, 5\njne again\nhlt')
    s.breakpoints[4]='RCX == 3'
    assert int(run(s)['registers']['RCX'],16)==3

def test_infinite_loop_budget():
    s=make('again:\njmp again')
    result=run(s,max_instructions=20)
    while result['state']=='running':
        result=run(s,max_instructions=20)
    assert result['count']==20
    assert 'budget' in result['reason']

def test_invalid_instruction():
    with pytest.raises(ValueError):make('this is not an instruction')

def test_invalid_memory_rolls_back():
    s=make('mov rax, 0xDEADBEEF\nmov rbx, [rax]\nhlt')
    s.step();before=s.registers()
    with pytest.raises(Exception):s.step()
    assert s.registers()==before

def test_session_isolation():
    a=make('mov rax, 42\nhlt');b=make('mov rax, 7\nhlt');run(a)
    assert int(b.registers()['RAX'],16)==0

def test_nasm_data_source_mapping():
    s=make('section .text\nglobal _start\n_start:\nmov rax, [number]\nhlt\nsection .data\nnumber dq 150\nsection .bss\nbuffer resb 16',engine='nasm')
    assert [i['line'] for i in s.program['instructions']]==[4,5]
    assert [i['mnemonic'] for i in s.program['instructions']]==['mov','hlt']
    assert int(run(s)['registers']['RAX'],16)==150

def test_nasm_simulated_stdout_and_reverse():
    s=make('section .text\nmov rax,1\nmov rdi,1\nmov rsi,msg\nmov rdx,3\nsyscall\nhlt\nsection .data\nmsg db "Hi",10',engine='nasm')
    for _ in range(5):s.step()
    assert s.output=='Hi\n'
    s.action(ActionRequest(action='back'))
    assert s.output==''
    s.step();assert s.output=='Hi\n'

@pytest.mark.parametrize('source',['%include "C:/Windows/win.ini"','incbin "file"','%include "../secret.inc"','times 999999999 db 0','org 0x5000','%define evil %!PATH','[map all evil.txt]'])
def test_nasm_sandbox(source):
    with pytest.raises(ValueError):make(source,engine='nasm')

def test_nasm_include():
    s=make('%include "value.inc"\nsection .text\nmov rax, VALUE\nhlt',engine='nasm',files={'value.inc':'%define VALUE 42'})
    assert int(run(s)['registers']['RAX'],16)==42

def test_api():
    sessions.clear()
    with TestClient(app) as client:
        assert client.get('/api/health').json()['ok']
        result=client.post('/api/sessions',json={'source':'mov eax, 42\nhlt','architecture':'x86'})
        assert result.status_code==200
        sid=result.json()['cpu']['id']
        assert client.put(f'/api/sessions/{sid}/registers',json={'name':'EAX','value':'0xFFFFFFFF'}).status_code==200
        assert client.put(f'/api/sessions/{sid}/registers',json={'name':'EAX','value':'0x100000000'}).status_code==400
        assert client.put(f'/api/sessions/{sid}/memory',json={'address':'0x200000','hex':'41 42'}).status_code==200
        assert client.get(f'/api/sessions/{sid}/memory?address=0x200000&size=2').json()['hex']=='41 42'
        assert client.post(f'/api/sessions/{sid}/action',json={'action':'run'}).json()['registers']['EAX']=='0x0000002A'
        assert client.get(f'/api/sessions/{sid}/memory?address=0x0').status_code==400
        assert client.post('/api/sessions',json={'source':'hlt','architecture':'arm64'}).status_code==422
        assert client.get('/api/health',headers={'origin':'https://evil.example'}).status_code==403
        assert client.delete(f'/api/sessions/{sid}').status_code==200
        assert client.get(f'/api/sessions/{sid}').status_code==404

def test_64bit_precision():
    s=make('mov rax, 0xFEDCBA9876543210\nhlt')
    assert run(s)['registers']['RAX']=='0xFEDCBA9876543210'
