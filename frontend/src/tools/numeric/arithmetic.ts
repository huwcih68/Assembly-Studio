import type { Representation, Step } from './types';
import { encode, limits } from './signed';
import { bits, mask } from './validation';
export type ArithmeticOp = 'add' | 'subtract' | 'multiply';
export function arithmetic(a: bigint, b: bigint, width: number, representation: Representation, operation: ArithmeticOp, withSteps = false, method = 'borrow') {
  const range = limits(width, representation); if (a < range.min || a > range.max || b < range.min || b > range.max) throw new Error(`Toán hạng vượt miền ${range.min} … ${range.max}.`);
  const A = encode(a, width, representation).raw, B = encode(b, width, representation).raw;
  const exact = operation === 'add' ? a + b : operation === 'subtract' ? a - b : a * b;
  const stored = encode(exact, width, representation); const signed = representation !== 'unsigned';
  const carry = operation === 'subtract' ? false : operation === 'add' ? A + B > mask(width) : A * B > mask(width);
  const borrow = operation === 'subtract' && A < B; const steps: Step[] = [];
  if (withSteps && operation === 'multiply') {
    const ma = a < 0n ? -a : a, mb = b < 0n ? -b : b; let sum = 0n;
    if (signed) steps.push({ title: `Dấu: ${a < 0n ? '−' : '+'} × ${b < 0n ? '−' : '+'} → ${exact < 0n ? '−' : '+'}`, detail: 'Nhân trị tuyệt đối rồi mã hóa lại kết quả có dấu.' });
    for (let i = 0; i < width; i++) { const before = bits(sum, Math.min(width * 2, 256)); const part = ((mb >> BigInt(i)) & 1n) ? ma << BigInt(i) : 0n; sum += part; steps.push({ title: `${ma.toString(2)} × ${(mb >> BigInt(i)) & 1n} << ${i}`, detail: `Tích riêng ${part.toString(2)} · tổng ${sum.toString(2)}`, before, values: { 'Tổng trung gian': bits(sum, Math.min(width * 2, 256)) }, bits: bits(part, Math.min(width * 2, 256)), column: i, kind: 'partial' }); }
  } else if (withSteps && signed && representation !== 'twos') {
    steps.push({ title: `${a} ${operation === 'add' ? '+' : '−'} ${b} = ${exact}`, detail: 'Giải mã giá trị có dấu trước; ALU cộng trực tiếp bit không áp dụng cho sign-magnitude/bù 1.' }, { title: stored.binary, detail: 'Mã hóa lại theo phương pháp đang chọn; nếu vượt miền, giữ các bit độ lớn thấp.', bits: stored.binary });
  } else if (withSteps) {
    let carryIn = 0, partial = 0n; const twosSubtract = operation === 'subtract' && method === 'twos'; const operandB = twosSubtract ? (~B & mask(width)) : B;
    if (twosSubtract) { steps.push({ title: `NOT B = ${bits(operandB, width)}`, detail: 'Đảo B rồi cộng 1 bằng carry-in ban đầu.', bits: bits(operandB, width), kind: 'flip' }); carryIn = 1; }
    for (let i = 0; i < width; i++) { const before = bits(partial, width); const incoming = carryIn; const x = Number((A >> BigInt(i)) & 1n), y = Number((operandB >> BigInt(i)) & 1n); const sub = operation === 'subtract' && !twosSubtract; const total = sub ? x - y - carryIn : x + y + carryIn; const digit = ((total % 2) + 2) % 2; carryIn = sub ? Number(total < 0) : Number(total > 1); partial |= BigInt(digit) << BigInt(i); steps.push({ title: `Cột ${i}: ${x} ${sub ? '−' : '+'} ${y} ${sub ? '− borrow' : '+ carry'} → ${digit}`, detail: `${sub ? 'Borrow' : 'Carry'} sang cột ${i + 1}: ${carryIn}`, before, values: { A: String(x), B: String(y), 'Carry/Borrow vào': String(incoming), 'Carry/Borrow ra': String(carryIn) }, column: i, carry: carryIn, bits: bits(partial, width), kind: sub ? 'borrow' : 'carry' }); }
    if (twosSubtract) steps.push({ title: `Carry out: ${carryIn} · bỏ bit ngoài ${width}-bit`, detail: `Borrow unsigned = ${borrow ? 1 : 0}. Overflow signed xét theo miền giá trị.`, bits: stored.binary });
  }
  return { exact, rawA: A, rawB: B, stored, carry, borrow, overflow: signed && stored.overflow, unsignedOverflow: !signed && stored.overflow, zero: stored.value === 0n, negative: stored.value < 0n, steps };
}
