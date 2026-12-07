; Linux x64 · simulated stdout
section .text
global _start
_start:
    mov rax, 1
    mov rdi, 1
    mov rsi, message
    mov rdx, length
    syscall
    mov rax, 60
    xor rdi, rdi
    syscall
section .data
    message db "Hello, Assembly Studio!", 10
    length equ $ - message
