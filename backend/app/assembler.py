"""Real assembler adapters. NASM executes only as a compiler, never user code."""
import re
import shutil
import subprocess
import tempfile
from pathlib import Path
from capstone import Cs, CS_ARCH_X86, CS_MODE_32, CS_MODE_64
from keystone import Ks, KS_ARCH_X86, KS_MODE_32, KS_MODE_64, KsError
from .models import AssemblyRequest

BASE = 0x100000
MAX_PROGRAM = 0x40000

def decoder(architecture):
    cs = Cs(CS_ARCH_X86, CS_MODE_64 if architecture == 'x64' else CS_MODE_32)
    cs.detail = True
    return cs

def disassemble(code, architecture, address=BASE):
    result = []
    for ins in decoder(architecture).disasm(code, address):
        encoding = ins.encoding
        fields = {}
        for key, offset, size in [('immediate',encoding.imm_offset,encoding.imm_size),('displacement',encoding.disp_offset,encoding.disp_size)]:
            if size:
                fields[key] = bytes(ins.bytes[offset:offset+size]).hex(' ')
        if encoding.modrm_offset:
            fields['modrm'] = f'{ins.modrm:02x}'
            if (ins.modrm & 7) == 4 and (ins.modrm >> 6) != 3 and ins.addr_size != 2:
                fields['sib'] = f'{ins.sib:02x}'
        prefixes = [f'{x:02x}' for x in ins.prefix if x]
        if prefixes:
            fields['prefix'] = ' '.join(prefixes)
        if ins.rex:
            fields['rex'] = f'{ins.rex:02x}'
        result.append({'address':hex(ins.address),'mnemonic':ins.mnemonic,'operands':ins.op_str,'hex':bytes(ins.bytes).hex(' '),'size':ins.size,'encoding':fields,'flags_effect':str(ins.eflags)})
    return result

def assemble(req: AssemblyRequest):
    source = req.source
    engine = req.engine
    if engine == 'auto':
        engine = 'nasm' if re.search(r'^\s*(?:section|segment|bits|global|extern|org|%|\w+\s+(?:db|dw|dd|dq|resb|resd|equ)\b)',source,re.M|re.I) else 'keystone'
    line_map = {}
    code_spans = []
    if engine == 'keystone':
        clean_lines = [line.split(';')[0] for line in source.splitlines()]
        try:
            encoded, _ = Ks(KS_ARCH_X86, KS_MODE_64 if req.architecture == 'x64' else KS_MODE_32).asm('\n'.join(clean_lines), BASE)
        except KsError as exc:
            raise ValueError(f'Keystone: {exc}. Use NASM for sections, data directives and complete source files.') from None
        code = bytes(encoded or [])
        instructions = disassemble(code, req.architecture)
        executable_lines = [i+1 for i,line in enumerate(clean_lines) if line.strip() and not line.strip().endswith(':')]
        # A label and instruction on the same line count as one source instruction.
        for ins, line in zip(instructions, executable_lines):
            line_map[int(ins['address'],16)] = line
        code_spans = [(BASE,BASE+len(code))]
    else:
        executable = shutil.which('nasm')
        if not executable:
            raise ValueError('NASM is not installed or not on PATH. Use Keystone for instruction snippets, or install NASM and restart the backend.')
        if sum(len(x) for x in req.files.values()) > 262144:
            raise ValueError('Included source files exceed 256 KiB.')
        for name in req.files:
            if not re.fullmatch(r'[\w./-]+',name) or '..' in name.split('/') or ':' in name or name.startswith('/') or name in ('main.asm','program.bin','program.lst','program.map'):
                raise ValueError('Unsafe or reserved include filename.')
        for text in [source,*req.files.values()]:
            for line in text.splitlines():
                stripped = line.split(';')[0].strip()
                if re.search(r'\b(?:incbin|org|vstart|start)\b|%!',stripped,re.I) or re.search(r'\[\s*(?:map|warning)',stripped,re.I):
                    raise ValueError('External file reads, environment expansion, custom origins and map directives are disabled.')
                if stripped.startswith('%') and not re.match(r'%\s*(?:include\s+["\'][\w./-]+["\']\s*$|define\s+\w+\s+[\w +*()x-]+$)',stripped,re.I):
                    raise ValueError('Only literal %include and simple %define directives are allowed in this sandbox.')
                inc = re.match(r'%include\s+["\']([^"\']+)',stripped,re.I)
                if inc and inc[1] not in req.files:
                    raise ValueError('Include must refer to an imported project file.')
                if re.search(r'\b(?:times|res[bwdqt])\b',stripped,re.I):
                    amount = re.search(r'\b(?:times|res[bwdqt])\s+(\d+)\b',stripped,re.I)
                    if not amount or int(amount[1]) > 65536:
                        raise ValueError('Data repetition must be a literal integer of at most 65536.')
        with tempfile.TemporaryDirectory(prefix='assembly-studio-') as directory:
            root = Path(directory)
            for name,text in req.files.items():
                dest = root/name
                dest.parent.mkdir(parents=True,exist_ok=True)
                dest.write_text(text,encoding='utf-8')
            bits = 64 if req.architecture == 'x64' else 32
            header = f'BITS {bits}\nORG {BASE}\n[map all program.map]\n'
            (root/'main.asm').write_text(header+source,encoding='utf-8')
            try:
                process = subprocess.run([executable,'-f','bin','-l','program.lst','-o','program.bin','main.asm'],cwd=root,capture_output=True,text=True,timeout=4,shell=False)
            except subprocess.TimeoutExpired:
                raise ValueError('NASM compilation exceeded the four-second time limit. Simplify the source and retry.') from None
            if process.returncode:
                msg = re.sub(r'main.asm:(\d+)',lambda m:f'line {max(1,int(m[1])-3)}',process.stderr)
                raise ValueError('NASM: '+msg[:3000])
            if (root/'program.bin').stat().st_size>MAX_PROGRAM:
                raise ValueError('Program exceeds 256 KiB.')
            code = (root/'program.bin').read_bytes()
            mapping = (root/'program.map').read_text(errors='replace')
            sections = {}
            for line in mapping.splitlines():
                match = re.match(r'\s*([0-9A-F]{1,16})\s+([0-9A-F]{1,16})\s+([0-9A-F]{1,16})\s+([0-9A-F]{1,16})\s+\S+\s+(\.[\w.]+)\s*$',line,re.I)
                if match:
                    sections[match[5]] = (int(match[1],16),int(match[4],16))
            if any(start<BASE or start+size>BASE+MAX_PROGRAM for start,size in sections.values()):
                raise ValueError('Program sections exceed the mapped 256 KiB region.')
            current = '.text'
            for line in (root/'program.lst').read_text(errors='replace').splitlines():
                sm = re.search(r'\bsection\s+(\.[\w.]+)',line,re.I)
                if sm:
                    current = sm[1]
                m = re.match(r'\s*(\d+)\s+([0-9A-F]{8,16})\s+[0-9A-F\[\]<>()-]+\s+(.*)',line,re.I)
                if m and current == '.text' and not re.match(r'\s*(?:(?:\w+):?\s+)?(?:times|d[bwdq]|res[bwdq])\b',m[3],re.I):
                    address = sections.get(current,(BASE,0))[0]+int(m[2],16)
                    line_map.setdefault(address,max(1,int(m[1])-3))
            text_start,text_size = sections.get('.text',(BASE,len(code)))
            code_spans = [(text_start,text_start+text_size)]
            offset = text_start-BASE
            instructions = disassemble(code[offset:offset+text_size],req.architecture,text_start)
    if not code or len(code)>MAX_PROGRAM:
        raise ValueError('Program must contain between 1 byte and 256 KiB.')
    for ins in instructions:
        ins['line'] = line_map.get(int(ins['address'],16))
    return {'engine':engine,'architecture':req.architecture,'hex':code.hex(' '),'size':len(code),'entry':hex(code_spans[0][0]),'instructions':instructions,'line_map':line_map,'code_spans':code_spans}
