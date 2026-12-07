section .text
mov rdx, 4
outer:
mov rsi, values
mov rcx, rdx
inner:
mov al, [rsi]
cmp al, [rsi+1]
jbe ordered
xchg al, [rsi+1]
mov [rsi], al
ordered:
inc rsi
loop inner
dec rdx
jnz outer
hlt
section .data
values db 5, 3, 1, 4, 2
