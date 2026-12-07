from typing import Literal
from pydantic import BaseModel, Field

class AssemblyRequest(BaseModel):
    source: str = Field(min_length=1, max_length=131072)
    architecture: Literal['x86', 'x64'] = 'x64'
    engine: Literal['auto', 'keystone', 'nasm'] = 'auto'
    files: dict[str, str] = Field(default_factory=dict, max_length=32)

class DisassemblyRequest(BaseModel):
    hex: str = Field(max_length=524288)
    architecture: Literal['x86', 'x64'] = 'x64'
    address: str = '0x100000'

class ActionRequest(BaseModel):
    action: Literal['step','run','back','reset','stop','pause','over','out','clear-memory']
    count: int = Field(default=128, ge=1, le=512)
    max_instructions: int = Field(default=100000, ge=1, le=1000000)
    until: str | None = None
    stdin: str | None = Field(default=None, max_length=65536)

class RegisterWrite(BaseModel):
    name: str = Field(max_length=12)
    value: str = Field(max_length=80)

class MemoryWrite(BaseModel):
    address: str = Field(max_length=40)
    hex: str = Field(max_length=8192)

class BreakpointRequest(BaseModel):
    line: int = Field(ge=1, le=100000)
    condition: str = Field(default='', max_length=120)

def integer(value: str) -> int:
    try:
        return int(value, 0)
    except ValueError:
        raise ValueError('Expected decimal or hexadecimal (0x...) integer.') from None
