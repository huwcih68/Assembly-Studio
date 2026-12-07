import { mask, bits } from './validation';
import { decode, limits } from './signed';
import type { Step } from './types';
export type ShiftOp = 'LSL' | 'LSR' | 'ASL' | 'ASR' | 'ROL' | 'ROR';
export function shift(raw: bigint, width: number, count: number, operation: ShiftOp, signed: boolean, withSteps = true) {
  const m = mask(width); if (!Number.isInteger(count) || count < 0 || count > 1024) throw new Error('Số lần dịch từ 0 đến 1024.');
  raw &= m; const before = decode(raw, width, signed ? 'twos' : 'unsigned').value; const range = limits(width, signed ? 'twos' : 'unsigned'); let value = raw; const out: string[] = [], inserted: string[] = [], steps: Step[] = [];
  const left = ['LSL', 'ASL', 'ROL'].includes(operation), rotate = operation.startsWith('RO');
  for (let i = 0; i < count; i++) { const prior = value; const removed = left ? Number(value >> BigInt(width - 1)) : Number(value & 1n); const added = rotate ? removed : operation === 'ASR' ? Number(value >> BigInt(width - 1)) : 0; value = left ? ((value << 1n) | BigInt(added)) & m : (value >> 1n) | (BigInt(added) << BigInt(width - 1)); out.push(String(removed)); inserted.push(String(added)); if (withSteps && i < 1024) steps.push({ title: `${operation} · lần ${i + 1}`, detail: `Ra: ${removed} · vào: ${added}${rotate ? ' · quay vòng' : ''}`, before: bits(prior, width), values: { 'Bit ra': String(removed), 'Bit vào': String(added) }, bits: bits(value, width), kind: rotate ? left ? 'rotate-left' : 'rotate-right' : left ? 'shift-left' : 'shift-right' }); }
  const exact = before * (1n << BigInt(count)); const overflow = left && !rotate && (exact < range.min || exact > range.max);
  return { raw: value, before, after: decode(value, width, signed ? 'twos' : 'unsigned').value, out: out.join(''), inserted: inserted.join(''), overflow, steps };
}
