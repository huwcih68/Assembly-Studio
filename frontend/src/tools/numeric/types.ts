export type Base = 2 | 8 | 10 | 16;
export type Representation = 'unsigned' | 'sign-magnitude' | 'ones' | 'twos';
export type Rational = { n: bigint; d: bigint; negativeZero?: boolean };
export type Step = { title: string; detail: string; before?: string; values?: Record<string, string>; column?: number; carry?: number; bits?: string; kind?: string };
export type Rounding = 'nearest-even' | 'toward-zero' | 'up' | 'down';
export type FloatFormat = { sign: number; exponent: number; fraction: number; bias: number; hidden: boolean; special: boolean; rounding: Rounding };
