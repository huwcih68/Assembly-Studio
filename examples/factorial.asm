mov rax, 1
mov rcx, 5
again:
imul rax, rcx
dec rcx
jnz again
hlt
