import { mask, bits } from './validation';
import type { Step } from './types';
export function complement(raw: bigint, width: number) { const original = raw & mask(width), ones = ~original & mask(width), twos = (ones + 1n) & mask(width); return { original, ones, twos }; }
export function complementSteps(raw: bigint, width: number, twos: boolean): Step[] {
  const c = complement(raw, width), s = bits(c.original, width).split('');
  const steps: Step[] = s.map((b, i) => { const before = s.join(''); s[i] = b === '1' ? '0' : '1'; return { title: `Đảo bit ${width - 1 - i}: ${b} → ${s[i]}`, before, detail: 'Bù 1 · giữ nguyên độ rộng', bits: s.join(''), column: width - 1 - i, kind: 'flip' }; });
  if (twos) { let value = c.ones, carry = 1; for (let i = 0; i < width && carry; i++) { const before = bits(value, width); const b = Number((value >> BigInt(i)) & 1n); value ^= 1n << BigInt(i); carry = b; steps.push({ title: `Bit ${i}: ${b} + 1 = ${b ? '10' : '1'}`, before, detail: `Carry sang bit ${i + 1}: ${carry}`, bits: bits(value, width), column: i, carry, kind: 'carry' }); } }
  return steps;
}
