; Array summation · x86-64
; Step through with F11. Watch RAX and RCX.
; Expected result: RAX = 150 (0x96)

section .text
global _start

_start:
    xor     rax, rax        ; accumulator = 0
    mov     rcx, 5          ; number of elements
    mov     rsi, numbers    ; address of the array

.sum_loop:
    add     rax, [rsi]      ; add the current element
    add     rsi, 8          ; advance by one qword
    dec     rcx             ; decrement counter
    jnz     .sum_loop       ; repeat until RCX = 0

    mov     [result], rax   ; store the sum
    hlt                     ; stop the emulator

section .data
    numbers dq 10, 20, 30, 40, 50
    result  dq 0
