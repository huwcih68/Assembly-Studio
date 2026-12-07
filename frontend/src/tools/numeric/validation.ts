import type { Base } from './types';
export function widthCheck(width: number, max = 256) { if (!Number.isInteger(width) || width < 2 || width > max) throw new Error(`Độ rộng phải là số nguyên từ 2 đến ${max} bit.`); }
export function integer(value: string, base: Base): bigint {
  const raw = value.trim().replace(/[ _]/g, '');
  if (raw.length > 4096) throw new Error('Tối đa 4096 ký tự cho một toán hạng.');
  const sign = raw.startsWith('-') ? -1n : 1n;
  let s = raw.replace(/^[+-]/, '');
  const prefix = /^0([box])/i.exec(s);
  if (prefix) { const b = { b: 2, o: 8, x: 16 }[prefix[1].toLowerCase()]; if (b !== base) throw new Error('Tiền tố không khớp cơ số đã chọn.'); s = s.slice(2); }
  const pattern = { 2: /^[01]+$/, 8: /^[0-7]+$/, 10: /^\d+$/, 16: /^[\da-f]+$/i }[base];
  if (!pattern.test(s)) throw new Error(`Cần số nguyên hợp lệ trong cơ số ${base}.`);
  let result = 0n; for (const c of s.toUpperCase()) result = result * BigInt(base) + BigInt(parseInt(c, 16));
  return result * sign;
}
export function mask(width: number) { widthCheck(width); return (1n << BigInt(width)) - 1n; }
export function bits(value: bigint, width: number) { return (value & mask(width)).toString(2).padStart(width, '0'); }
