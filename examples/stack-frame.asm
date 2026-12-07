mov rdi, 20
mov rsi, 22
call add_numbers
hlt
add_numbers:
push rbp
mov rbp, rsp
sub rsp, 16
mov rax, rdi
add rax, rsi
leave
ret
