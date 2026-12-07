import pytest
from backend.tests.test_engine import make,run
from backend.app.models import ActionRequest

def test_run_to_cursor():
    obj=make('mov rax, 1\nadd rax, 2\nadd rax, 3\nhlt')
    target=obj.program['instructions'][2]['address']
    result=obj.action(ActionRequest(action='run',count=128,until=target))
    assert result['pc']==target
    assert int(result['registers']['RAX'],16)==3
    same=obj.action(ActionRequest(action='run',count=128,until=target))
    assert same['count']==2

def test_breakpoint_at_first_instruction():
    obj=make('mov rax, 42\nhlt')
    obj.breakpoints[1]=''
    first=run(obj)
    assert first['count']==0 and first['line']==1
    second=run(obj)
    assert second['state']=='finished' and int(second['registers']['RAX'],16)==42

def test_unsupported_syscall():
    obj=make('mov rax, 999\nsyscall\nhlt')
    obj.step()
    with pytest.raises(ValueError,match='not supported'):obj.step()
    assert obj.count==1

def test_snapshot_restores_memory_with_overlapping_writes():
    obj=make('mov rax, 0x11223344\nmov [0x200000], eax\nmov word ptr [0x200001], 0xffff\nhlt')
    obj.step();obj.step();saved=obj.memory(0x200000,4)
    obj.step();assert obj.memory(0x200000,4)!=saved
    obj.action(ActionRequest(action='back'))
    assert obj.memory(0x200000,4)==saved

def test_stdin_is_bounded_and_reversible():
    obj=make('mov rax, 0\nmov rdi, 0\nmov rsi, 0x200000\nmov rdx, 4\nsyscall\nhlt')
    obj.stdin='test input'
    for _ in range(5):obj.step()
    assert obj.memory(0x200000,4)['hex']=='74 65 73 74'
    assert obj.stdin==' input'
    obj.action(ActionRequest(action='back'))
    assert obj.stdin=='test input'
    assert obj.memory(0x200000,4)['hex']=='00 00 00 00'

def test_signed_division():
    obj=make('mov rax, -43\ncqo\nmov rbx, 2\nidiv rbx\nhlt')
    result=run(obj)
    assert int(result['registers']['RAX'],16)==2**64-21
    assert int(result['registers']['RDX'],16)==2**64-1

def test_step_back_call_stack():
    obj=make('call fn\nhlt\nfn:\nret')
    sp=obj.registers()['RSP']
    obj.step();assert obj.call_depth==1
    obj.action(ActionRequest(action='back'))
    assert obj.call_depth==0 and obj.registers()['RSP']==sp

def test_session_512_instruction_ring():
    obj=make('again:\ninc rax\njmp again')
    result=run(obj,max_instructions=600)
    while result['state']=='running':result=run(obj,max_instructions=600)
    assert len(obj.history)==512
