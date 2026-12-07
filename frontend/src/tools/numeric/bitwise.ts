import { mask } from './validation';
export type BitwiseOp = 'AND' | 'OR' | 'XOR' | 'NOT' | 'NAND' | 'NOR' | 'XNOR';
export function bitwise(a: bigint, b: bigint, width: number, operation: BitwiseOp): bigint { const m = mask(width); const v = operation === 'AND' ? a & b : operation === 'OR' ? a | b : operation === 'XOR' ? a ^ b : operation === 'NOT' ? ~a : operation === 'NAND' ? ~(a & b) : operation === 'NOR' ? ~(a | b) : ~(a ^ b); return v & m; }
