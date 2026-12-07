# Assembly Studio

**Write. Execute. Debug. Visualize.**

IDE Assembly chạy trên localhost, dùng React/TypeScript, Monaco và Python/FastAPI. Chương trình được assemble thành machine code thật và chạy trong Unicorn, không thực thi machine code trên hệ điều hành host. Không có tài khoản, cloud hay database server.

## Chạy trên Windows

Yêu cầu: **Python 3.11–3.13 64-bit**, **Node.js 22.12+**, npm; **NASM trên PATH** để dùng section, dữ liệu tĩnh và các ví dụ source đầy đủ. Keystone vẫn dùng được nếu chưa có NASM. Môi trường đã kiểm tra: Windows, Python 3.13.7, Node 24.16, NASM có trên PATH.

1. Mở thư mục dự án, chạy `setup.bat` lần đầu. Script chỉ tạo virtualenv của dự án và cài dependency vào `.venv` / `frontend/node_modules`.
2. Chạy **`start.bat`**. Trình duyệt mở `http://127.0.0.1:5173`.
3. Giữ cửa sổ launcher mở. Nhấn Ctrl+C trong cửa sổ đó để dừng các server do launcher tạo.

Frontend: `http://127.0.0.1:5173` · Backend: `http://127.0.0.1:8000` · API/OpenAPI: `http://127.0.0.1:8000/docs`.

Nếu các server của Assembly Studio đã chạy, launcher mở workspace hiện có. Nếu cổng đang bị ứng dụng khác dùng, launcher báo lỗi và không tắt ứng dụng đó. Khi thêm NASM vào PATH, khởi động lại backend.

Chạy thủ công trong hai terminal từ thư mục dự án:

```powershell
.\.venv\Scripts\python.exe -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
```

```powershell
cd frontend
npm run dev
```

## Thử ngay

Workspace mở trực tiếp `src/array-sum.asm`. Backend tự assemble lần đầu nếu file ASM đang được mở. Không có giá trị thanh ghi giả khi backend chưa kết nối.

1. Nhấn **Assemble** để tạo/reset CPU từ source hiện tại.
2. Nhấn **F11** để thực thi từng instruction; quan sát Registers, Flags và Execution Trace.
3. **Step Back** khôi phục CPU, các byte bộ nhớ đã ghi và I/O mô phỏng.
4. Nhấn **F5** để chạy tiếp. Với ví dụ tổng mảng, RAX cuối cùng bằng **150 / 0x96**.
5. Mở Learning Center để chạy Hello World, factorial, Fibonacci, bubble sort, stack frame và các ví dụ khác.

Source sửa trong editor được lưu vào **IndexedDB** (Auto Save mặc định bật). Ctrl+S lưu thủ công. Settings/layout được lưu trên cùng origin của trình duyệt. Chuyển giữa `localhost` và `127.0.0.1`, đổi trình duyệt hoặc xóa site data sẽ dùng kho lưu trữ khác. Nên Export ZIP để sao lưu.

## Chức năng đang hoạt động

| Nhóm | Triển khai |
|---|---|
| Workspace | Explorer dạng cây; file/folder; rename, duplicate, delete qua context menu; import và kéo thả; export ZIP; tabs; split editor; khôi phục project; resize panel |
| Editor | Monaco chạy local; Assembly syntax; autocomplete instruction/register; hover Việt/Anh; find/replace; undo/redo; minimap; folding; multi-cursor; gutter breakpoint |
| Engine | Keystone cho snippets, NASM cho source có section/data/constant/include giới hạn; Capstone disassembler; Unicorn x86 32-bit và x86-64 |
| Debugger | Run/continue, pause, stop, restart/reset, step into/over/out, step back; breakpoint/conditional breakpoint; run selection từ context menu editor; lịch sử 512 instruction |
| CPU | Thanh ghi riêng cho x86/x64; Hex/decimal signed/unsigned/binary; mở rộng bit/low bytes; double-click chỉnh register; flags không xác định hiển thị `?` |
| Memory/Stack | Dữ liệu thật từ vùng mapped; jump address; Hex/ASCII; LE/BE; 8/16/32/64-bit; edit/import/export; read/write highlight; raw stack slots và SP/BP |
| Watch | Tên register hoặc `[0xaddress]`; memory watch đọc 8 byte little endian; không `eval` biểu thức người dùng |
| Toolkit | Assemble/disassemble; encoding immediate/displacement/ModR/M/SIB/prefix/REX khi decoder xác định; BigInt converters, two's complement, bitwise, endian, ASCII, IEEE754 bit interpretation; đọc ELF/PE headers tĩnh |
| Visualizers | Sơ đồ CPU giảng dạy; các giá trị từ instruction vừa chạy; CFG basic blocks/branch targets từ disassembly; zoom/fit |
| Learning | 16 chủ đề lý thuyết ngắn; 10 chương trình mẫu thực thi được; kiểm tra register cho bài có kết quả xác định |
| Settings | Dark/light, accent, editor font/size/line height/tab size/ligatures/wrap/minimap, Auto Save, architecture, register format, speed, instruction budget, animations, language |

Các menu chạy action thật. Console chỉ cung cấp các lệnh giới hạn cho emulator, không phải PowerShell/cmd/bash.

## Console và I/O

Các lệnh: `help`, `assemble`, `run`, `step`, `back`, `stop`, `reset`, `regs`, `mem 0xADDRESS`, `stdin TEXT`, `clear`.

Chương trình dùng Linux ABI mô phỏng:

- x64 `syscall`: read=0, write=1, exit=60; tham số RDI/RSI/RDX, số syscall RAX.
- x86 `int 0x80`: read=3, write=4, exit=1; tham số EBX/ECX/EDX, số syscall EAX.
- Chỉ stdin=0, stdout=1, stderr=2. `stdin TEXT` đưa một dòng vào bộ đệm. Khi hết dữ liệu, read trả EOF; không block chờ host.
- HLT kết thúc phiên chạy theo quy ước học tập. Syscall khác trả lỗi rõ ràng.

## Phím tắt

| Phím | Thao tác |
|---|---|
| Ctrl+S | Lưu workspace |
| Ctrl+Shift+S | Tải file hiện tại về máy (Save As) |
| Ctrl+N / Ctrl+O / Ctrl+W | Tạo file / import / đóng tab |
| Ctrl+P / Ctrl+Shift+P | Quick Open / Command Palette |
| Ctrl+B / Ctrl+` | Sidebar / terminal |
| Ctrl+Shift+B | Assemble |
| Ctrl+, | Settings |
| Ctrl+F / Ctrl+H / Ctrl+Space | Find / replace / autocomplete (Monaco) |
| F5 / F6 / Shift+F5 | Run hoặc continue / pause / stop |
| F9 | Toggle breakpoint tại dòng con trỏ |
| F10 / F11 / Shift+F11 | Step over / into / out |
| Ctrl+F10 | Run to cursor |
| Alt+Left | Step back |

Conditional breakpoint: mở Run and Debug, nhấn `+` cạnh BREAKPOINTS; nhập dòng và điều kiện như `RAX == 0x2A`. Cú pháp điều kiện hỗ trợ register, một toán tử `== != > < >= <=` và số nguyên unsigned. Không thực thi Python/JS từ biểu thức.

## Giới hạn được chủ động giữ rõ

- Chỉ **x86 và x86-64 / Intel syntax** được thực thi. 8086, ARM32/64, MIPS32, RISC-V và AT&T chưa triển khai.
- NASM tạo flat binary chạy trong emulator; không phải linker/loader ELF/PE hay môi trường Linux/Windows đầy đủ. Include chủ yếu phù hợp constant; source-level stepping trong code từ include còn giới hạn.
- Chương trình có vùng Program gộp `.text`/static data/BSS. Data scratch và Stack có vùng riêng. Không gắn nhãn giả Heap; chưa có bộ cấp phát heap/syscall mmap.
- Lịch sử tối đa 512 instruction; mỗi instruction tối đa 64 KiB journal. Thay đổi CPU/memory thủ công hoặc Clear Memory xóa reverse history.
- Pause/Stop có hiệu lực sau batch đang chạy (batch tối đa khoảng 250 ms, instruction timeout 20 ms). Instruction budget tối đa 1 triệu; mặc định 100.000.
- Step Over/Out dùng CALL/RET và call depth được theo dõi từ session hiện tại; không có symbol debugger hay unwind metadata. Không đoán arguments/locals/return addresses từ các giá trị bất kỳ trên stack.
- Instruction encyclopedia là tập tra cứu được chọn lọc, không phải toàn bộ ISA. SIMD/FPU có thể được engine nhận tùy lệnh nhưng chưa có thanh ghi/vector inspector hay đảm bảo mọi CPU extension.
- Sơ đồ CPU là mô hình phục vụ học tập, không phải pipeline/vi kiến trúc Intel/AMD chính xác. CFG đánh dấu nhánh gián tiếp chưa xác định, giới hạn hiển thị 100 block.
- Memory view đọc tối đa 4 KiB mỗi request, mặc định 256 byte. Trace UI hiển thị 200 instruction gần nhất. Disassembly table hiển thị tối đa 2.000 instruction.
- File import source: 128 KiB/file; static file header analyzer: 4 MiB. Binary import không tự chạy. Editor binary hiện read-only; chỉnh byte thực hiện trong Memory khi đã có session.
- Giao diện tối ưu desktop. Trên màn nhỏ, hai sidebar thu lại; tool/hex tables cuộn bên trong. Các nhãn kỹ thuật IDE vẫn dùng tiếng Anh; tùy chọn ngôn ngữ đổi phần lý thuyết/mô tả và Settings, chưa phải bản dịch toàn bộ ứng dụng.
- Bài học hiện là phần giới thiệu và ví dụ chạy được; chưa phải khóa học nâng cao hay chấm bài tổng quát. Một số ví dụ memory/stdout cần quan sát thủ công.
- Chưa có shortcut remapping UI, syntax AT&T, đầy đủ OS syscalls hay workspace nhiều window. Không có các tùy chọn giả cho những phần này.

## Kiểm thử và build

```powershell
.\.venv\Scripts\python.exe -m pip install -r backend\requirements-dev.txt
.\.venv\Scripts\python.exe -m pytest -q
cd frontend
npm run build
npm run test:e2e
```

Playwright mặc định dùng Microsoft Edge trên Windows; frontend và backend phải đang chạy. Có thể đổi `channel` trong `frontend/playwright.config.ts` nếu máy dùng browser khác. Kết quả test và ảnh chụp nằm trong `frontend/test-results` (không đưa vào source control). `pytest.ini` tắt riêng faulthandler vì Unicorn trên Windows có SEH memory probes đã được xử lý; assertions và lỗi native thực tế vẫn làm test thất bại.

Dependency frontend khóa trong `package-lock.json`. DOMPurify được override lên 3.5.1 để tránh bản transitive cũ từ Monaco; không dùng `npm audit fix --force` hạ hoặc đổi major bừa bãi.

## Cấu trúc

```
frontend/src/
  components/  editor/  debugger/  visualizers/  tools/
  learning/  settings/  stores/  hooks/  services/  types/
backend/app/
  assembler.py  emulator.py  main.py  models.py
backend/tests/
examples/
docs/
scripts/launch.py
setup.bat
start.bat
```

Chi tiết semantics, snapshot và ranh giới an toàn: [docs/architecture.md](docs/architecture.md). Màu và bố cục: [DESIGN.md](DESIGN.md). Đây là công cụ cá nhân trên loopback; không triển khai server công khai.
