import type { Representation, Step } from './types';
import { mask, widthCheck, bits } from './validation';
export function limits(width: number, representation: Representation) { widthCheck(width); const half = 1n << BigInt(width - 1); return { min: representation === 'unsigned' ? 0n : representation === 'twos' ? -half : 1n - half, max: representation === 'unsigned' ? (half * 2n - 1n) : half - 1n }; }
export function decode(raw: bigint, width: number, representation: Representation) {
  raw &= mask(width); const sign = raw >> BigInt(width - 1), magnitude = raw & ((1n << BigInt(width - 1)) - 1n);
  const value = representation === 'unsigned' ? raw : !sign ? raw : representation === 'twos' ? raw - (1n << BigInt(width)) : representation === 'ones' ? -(~raw & mask(width)) : -magnitude;
  return { value, negativeZero: Boolean(sign && value === 0n && (representation === 'ones' || representation === 'sign-magnitude')) };
}
export function encode(value: bigint, width: number, representation: Representation, negativeZero = false) {
  const range = limits(width, representation), overflow = value < range.min || value > range.max; const negative = value < 0n || negativeZero;
  const magnitude = value < 0n ? -value : value; let raw: bigint;
  if (representation === 'unsigned' || representation === 'twos') raw = value & mask(width);
  else { const mag = magnitude & ((1n << BigInt(width - 1)) - 1n); raw = negative ? representation === 'ones' ? ~mag & mask(width) : mag | (1n << BigInt(width - 1)) : mag; }
  return { raw, binary: bits(raw, width), overflow, ...range, ...decode(raw, width, representation) };
}

// Diễn giải từng trọng số của mẫu bit; giữ nguyên quy tắc -0 và Overflow.
export function representationSteps(raw: bigint, width: number, representation: Representation): Step[] {
  const binary = bits(raw, width), result = decode(raw, width, representation);
  const sign = binary[0] === '1', negative = representation !== 'unsigned' && sign;
  const steps: Step[] = [{ title: 'Đọc mẫu bit', detail: `${width} bit · ${representation}`, bits: binary }];
  let total = 0n;
  for (let index = width - 1; index >= 0; index--) {
    const bit = (raw >> BigInt(index)) & 1n;
    const before = total;
    const weight = representation === 'twos' && index === width - 1 ? -(1n << BigInt(index)) : 1n << BigInt(index);
    if (representation === 'unsigned' || representation === 'twos') total += bit * weight;
    else if (index !== width - 1) total += (representation === 'ones' && negative ? 1n - bit : bit) * weight;
    steps.push({ title: index === width - 1 && representation !== 'unsigned' && representation !== 'twos' ? `MSB = ${bit}: ${negative ? 'âm' : 'dương'}` : `Bit ${index}: ${representation === 'ones' && negative ? `(1 − ${bit})` : bit} × ${weight}`, detail: index === width - 1 && representation !== 'unsigned' && representation !== 'twos' ? 'MSB chỉ mang dấu, không cộng vào độ lớn.' : representation === 'ones' && negative ? 'Đảo bit để lấy độ lớn của số bù 1 âm.' : 'Cộng trọng số vào tổng trung gian.', before: before.toString(), bits: binary, column: index, values: { 'Tổng trung gian': total.toString() } });
  }
  steps.push({ title: 'Kết quả diễn giải', detail: result.negativeZero ? '−0: giữ bit dấu.' : 'Áp dụng dấu và quy ước biểu diễn.', bits: binary, values: { 'Giá trị DEC': result.negativeZero ? '−0' : result.value.toString() } });
  return steps;
}
