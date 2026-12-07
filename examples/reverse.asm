section .text
mov rsi, text
mov rdi, text + 4
mov rcx, 2
again:
mov al, [rsi]
mov bl, [rdi]
mov [rsi], bl
mov [rdi], al
inc rsi
dec rdi
loop again
hlt
section .data
text db "HELLO"
