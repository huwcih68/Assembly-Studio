# Architecture and execution semantics

## One source of CPU truth
FastAPI owns isolated Session instances. Each owns one Unicorn x86 CPU, mapped program (256 KiB), data scratch (64 KiB) and stack (64 KiB). Registers, flags, stack, memory, output and trace are read from that instance. API register/address values use hexadecimal strings, preserving all 64 bits. Frontend integer conversions use BigInt.

The frontend requests bounded execution batches. Slow mode requests one instruction with a delay; fast mode requests up to 128, with a backend ceiling of 512 per request and 250 ms per batch. Each Unicorn instruction also has a 20 ms timeout. Pause/Stop cancel the frontend loop, wait for the in-flight bounded batch, then update the session. Maximum instruction count applies across batches.

## Reverse execution
Before every instruction, save the full Unicorn context, output/input, call depth, counter and flag-validity metadata. Memory-write hooks journal the old bytes in write order. Step Back restores writes in reverse order and restores the context and I/O. The ring retains 512 instructions, with at most 64 KiB journal data per instruction. Manual register/memory changes invalidate reverse history. This is real restoration, not source cursor movement.

## Assemblers
Keystone handles instruction snippets and labels in Intel syntax, with semicolon comments stripped. It is not presented as a NASM source-file compiler. NASM handles sections, static data, simple constants and literal includes staged from project files. A flat binary, NASM map and listing determine the executable .text range and source line mapping. NASM is optional; full-source examples need it. Included files may provide constants. Source mapping within code emitted by include files is limited to listing line numbers; open the main source for source-level debugging.

No ELF/PE executable or native host process is built or run from user source. The file inspector parses imported headers statically. NASM is invoked with an argument array, shell=False, a fresh temporary directory and a four-second deadline. Paths, preprocessing, origin directives and repetition are restricted. Code and data share the mapped program region, accurately described as such in the UI; BSS bytes within it begin at zero. Heap allocation and OS process loading are not implemented.

## Simulated I/O
Linux x64 SYSCALL supports read(0), write(1), exit(60); x86 INT 0x80 supports read(3), write(4), exit(1). Only fds 0, 1 and 2 exist. Reads consume console-provided `stdin TEXT` and return EOF when empty. Writes collect UTF-8 stdout/stderr inside the session. Unknown syscalls fail explicitly. No host syscall is forwarded. x64 RCX/R11 syscall clobbers are modeled. HLT is an educational termination instruction.

## Storage, networking and isolation
IndexedDB stores virtual project files and open tabs. localStorage stores settings/layout. Export creates a ZIP in the browser. There is no database server. Vite proxies /api to loopback FastAPI. Both bind to 127.0.0.1, with host and browser-origin validation. At most eight sessions exist; expired sessions are pruned on subsequent creation after 30 minutes idle. Production processes should not expose this personal lab to a network.

## Modules
- frontend/src/editor: Monaco language, documentation, editor and debugger decorations.
- frontend/src/stores: persisted workspace preferences and files, runtime CPU state.
- frontend/src/hooks: bounded debugger request orchestration.
- frontend/src/debugger: registers/flags/watch/memory/stack/history.
- frontend/src/visualizers: conceptual data path and static block graph.
- frontend/src/tools: assemble/disassemble, converters, static file headers.
- backend/app/assembler.py: Keystone/NASM adapters and Capstone decoder.
- backend/app/emulator.py: isolated CPU execution, hooks, snapshots, syscall allowlist.
- backend/app/main.py: validated HTTP routes and session lifecycle.

The API is documented by FastAPI at /docs. Responses from runtime actions include state=error and a reason when guest code faults; validation errors use HTTP 400/422. No websocket is needed for bounded debugger batches.
