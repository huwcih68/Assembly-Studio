xor rax, rax
mov rbx, 1
mov rcx, 8
again:
mov rdx, rax
add rdx, rbx
mov rax, rbx
mov rbx, rdx
dec rcx
jnz again
hlt
