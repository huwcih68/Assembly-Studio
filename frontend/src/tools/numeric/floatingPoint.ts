import type { FloatFormat, Rational, Step } from './types';
import { parseNumber, rational, formatNumber } from './converter';
export const floatPresets: Record<string, FloatFormat> = {
  binary16: { sign: 1, exponent: 5, fraction: 10, bias: 15, hidden: true, special: true, rounding: 'nearest-even' },
  binary32: { sign: 1, exponent: 8, fraction: 23, bias: 127, hidden: true, special: true, rounding: 'nearest-even' },
  binary64: { sign: 1, exponent: 11, fraction: 52, bias: 1023, hidden: true, special: true, rounding: 'nearest-even' },
  e3m4: { sign: 1, exponent: 3, fraction: 4, bias: 3, hidden: true, special: true, rounding: 'nearest-even' },
  e4m3: { sign: 1, exponent: 4, fraction: 3, bias: 7, hidden: true, special: true, rounding: 'nearest-even' },
};
export function validateFormat(f: FloatFormat) {
  if (![0, 1].includes(f.sign)) throw new Error('Sign bits hỗ trợ 0 (không dấu) hoặc 1.');
  if (!Number.isInteger(f.exponent) || f.exponent < 2 || f.exponent > 11 || !Number.isInteger(f.fraction) || f.fraction < 1 || f.fraction > 112 || f.sign + f.exponent + f.fraction > 128) throw new Error('Exponent: 2–11, Fraction: 1–112, tổng tối đa 128 bit.');
  if (!Number.isInteger(f.bias) || Math.abs(f.bias) > 4096) throw new Error('Bias là số nguyên trong ±4096.');
}
function timesPower(n: bigint, d: bigint, power: number) { return rational(power >= 0 ? n << BigInt(power) : n, power >= 0 ? d : d << BigInt(-power)); }
function floorLog2(n: bigint, d: bigint) { let e = n.toString(2).length - d.toString(2).length; if (e >= 0 ? n < d << BigInt(e) : n << BigInt(-e) < d) e--; return e; }
function rounded(n: bigint, d: bigint, sign: boolean, f: FloatFormat) { let q = n / d; const r = n % d; if (r && (f.rounding === 'nearest-even' ? r * 2n > d || (r * 2n === d && q % 2n === 1n) : f.rounding === 'up' ? !sign : f.rounding === 'down' ? sign : false)) q++; return { q, inexact: r !== 0n }; }
export function decodeFloat(raw: bigint, f: FloatFormat) {
  validateFormat(f); const width = f.sign + f.exponent + f.fraction, fmask = (1n << BigInt(f.fraction)) - 1n, emax = (1 << f.exponent) - 1;
  raw &= (1n << BigInt(width)) - 1n;
  const sign = f.sign ? Number(raw >> BigInt(f.exponent + f.fraction)) : 0, exponent = Number((raw >> BigInt(f.fraction)) & BigInt(emax)), fraction = raw & fmask;
  const special = f.special && exponent === emax; let classification = special ? fraction ? 'NaN' : sign ? 'Negative Infinity' : 'Positive Infinity' : exponent === 0 && fraction === 0n && (f.special || !f.hidden) ? sign ? 'Negative Zero' : 'Positive Zero' : exponent === 0 && f.special ? 'Subnormal' : 'Normalized';
  const actualExponent = (exponent === 0 && f.special ? 1 : exponent) - f.bias;
  const precision = f.hidden ? f.fraction : f.fraction - 1;
  const significand = fraction + (f.hidden && !(f.special && exponent === 0) ? 1n << BigInt(f.fraction) : 0n);
  const unsigned = timesPower(significand, 1n, actualExponent - precision); const value = rational(sign ? -unsigned.n : unsigned.n, unsigned.d, Boolean(sign));
  if (!special && !value.n) classification = sign ? 'Negative Zero' : 'Positive Zero';
  else if (!special && !f.hidden && significand < (1n << BigInt(precision)) && !(f.special && exponent === 0)) classification = 'Unnormalized · explicit';
  const text = special ? classification === 'NaN' ? 'NaN' : sign ? '-Infinity' : 'Infinity' : formatNumber(value, 10, 128).text;
  const binary = raw.toString(2).padStart(width, '0');
  const fractionBits = fraction.toString(2).padStart(f.fraction, '0');
  return { raw, width, sign, exponent, fraction, actualExponent, significand: f.hidden ? `${!(f.special && exponent === 0) ? '1' : '0'}.${fractionBits}` : `${fractionBits[0]}.${fractionBits.slice(1) || '0'}`, classification, value: special ? null : value, text, binary, signBits: f.sign ? binary.slice(0, 1) : '', exponentBits: exponent.toString(2).padStart(f.exponent, '0'), fractionBits, hex: raw.toString(16).toUpperCase().padStart(Math.ceil(width / 4), '0') };
}
export function encodeFloat(input: string, f: FloatFormat) {
  validateFormat(f); const specialInput = /^([+-]?)(infinity|inf|nan)$/i.exec(input.trim()); const value = specialInput ? null : parseNumber(input, 10);
  const negative = specialInput ? specialInput[1] === '-' : Boolean(value && (value.n < 0n || value.negativeZero));
  if (negative && !f.sign) throw new Error('Định dạng không có bit dấu không biểu diễn được số âm.');
  const maxE = (1 << f.exponent) - 1, lastE = f.special ? maxE - 1 : maxE, precision = f.hidden ? f.fraction : f.fraction - 1;
  const signRaw = negative ? 1n << BigInt(f.exponent + f.fraction) : 0n; let raw = signRaw, status = 'Exact', actual = 0;
  let inexact = false;
  if (specialInput) { if (!f.special) throw new Error('Định dạng all-finite không có Infinity/NaN.'); raw |= BigInt(maxE) << BigInt(f.fraction); if (specialInput[2].toLowerCase() === 'nan') raw |= 1n << BigInt(f.fraction - 1); }
  else if (value && value.n !== 0n) {
    const n = value.n < 0n ? -value.n : value.n, d = value.d;
    actual = floorLog2(n, d); let E = actual + f.bias;
    const minE = f.special ? 1 : 0, subnormal = E < minE;
    const scale = precision - (subnormal ? minE - f.bias : actual);
    const scaled = timesPower(n, d, scale), roundedValue = rounded(scaled.n, scaled.d, negative, f); let q = roundedValue.q; inexact = roundedValue.inexact;
    if (subnormal) { E = 0; if (q >= 1n << BigInt(precision)) E = minE; status = q === 0n ? 'Underflow → zero' : inexact ? 'Underflow · rounded subnormal' : 'Exact subnormal'; }
    else if (q >= 1n << BigInt(precision + 1)) { q >>= 1n; E++; }
    if (subnormal && !f.special && f.hidden) { q = 1n << BigInt(precision); E = 0; inexact = true; status = 'Underflow → min finite (no zero code)'; }
    if (E > lastE) {
      const useInfinity = f.special && (f.rounding === 'nearest-even' || (f.rounding === 'up' && !negative) || (f.rounding === 'down' && negative));
      raw |= useInfinity ? BigInt(maxE) << BigInt(f.fraction) : (BigInt(lastE) << BigInt(f.fraction)) | ((1n << BigInt(f.fraction)) - 1n); status = useInfinity ? 'Overflow → Infinity' : 'Overflow → max finite'; inexact = true;
    } else { const frac = f.hidden ? q & ((1n << BigInt(f.fraction)) - 1n) : q; raw |= BigInt(E) << BigInt(f.fraction) | frac; if (!subnormal) status = inexact ? 'Rounded' : 'Exact'; }
  } else if (!f.special && f.hidden) {
    throw new Error('All-finite + hidden bit không có mã zero. Chọn IEEE specials hoặc explicit significand.');
  }
  const decoded = decodeFloat(raw, f); let absoluteError: Rational | null = null, relativeError: Rational | null = null;
  if (value && decoded.value) { const delta = decoded.value.n * value.d - value.n * decoded.value.d; absoluteError = rational(delta < 0n ? -delta : delta, decoded.value.d * value.d); if (value.n) relativeError = rational(absoluteError.n * value.d, absoluteError.d * (value.n < 0n ? -value.n : value.n)); }
  return { ...decoded, status, inexact, inputValue: value, absoluteError, relativeError, normalizationExponent: actual };
}
export function floatingSteps(input: string, f: FloatFormat): Step[] {
  const r = encodeFloat(input, f); const v = r.inputValue;
  const abs = v ? { ...v, n: v.n < 0n ? -v.n : v.n, negativeZero: false } : null;
  if (!r.value || !v?.n) return [
    { title: floatLabel(r.classification), detail: 'Mã đặc biệt: không chuẩn hóa hoặc tính exponent như số hữu hạn khác 0.' },
    { title: 'Trường dấu', detail: r.signBits || 'Không có bit dấu', bits: r.signBits },
    { title: 'Trường số mũ', detail: r.exponentBits, bits: r.exponentBits },
    { title: 'Trường phần lẻ', detail: r.fractionBits, bits: r.fractionBits },
    { title: 'Ghép kết quả', detail: r.binary, bits: r.binary },
  ];
  return [
    { title: '01 · DEC → BIN', detail: abs ? formatNumber(abs, 2, Math.min(f.fraction + Math.abs(r.normalizationExponent) + 4, 128)).text : r.classification, kind: 'fp-binary' },
    { title: '02 · Chuẩn hóa', detail: v?.n ? `1.${formatNumber(timesPower(abs!.n, abs!.d, -r.normalizationExponent), 2, f.fraction + 2).text.split('.')[1] || '0'} × 2^${r.normalizationExponent}` : r.classification, kind: 'fp-normalize' },
    { title: '03 · Dấu', detail: `${r.sign} · ${r.sign ? 'âm' : 'dương'}`, bits: r.signBits, kind: 'fp-sign' },
    { title: '04 · Số mũ thực', detail: String(r.actualExponent), kind: 'fp-actual' },
    { title: '05 · Cộng bias', detail: `${r.actualExponent} + ${f.bias} → ${r.exponent}${r.classification === 'Subnormal' ? ' (exponent field = 0 cho subnormal)' : ''}`, kind: 'fp-bias' },
    { title: '06 · Trường số mũ', detail: r.exponentBits, bits: r.exponentBits, kind: 'fp-exponent' },
    { title: '07 · Phần lẻ và làm tròn', detail: `${r.fractionBits} · ${floatLabel(r.status)}`, bits: r.fractionBits, kind: 'fp-fraction' },
    { title: '08 · Ghép bit field', detail: `${r.signBits} | ${r.exponentBits} | ${r.fractionBits}`, bits: r.binary, kind: 'fp-assemble' },
  ];
}

export function decodingSteps(raw: bigint, f: FloatFormat): Step[] {
  const r = decodeFloat(raw, f);
  return [
    { title: 'Đọc mẫu bit', detail: `Độ rộng ${r.width} bit`, bits: r.binary },
    { title: 'Tách bit dấu', detail: r.sign ? 'Giá trị âm' : 'Giá trị dương', before: r.binary, bits: r.signBits, kind: 'fp-sign' },
    { title: 'Giải mã số mũ', detail: `${r.exponent} − ${f.bias}; xét mã đặc biệt trước khi dựng giá trị`, bits: r.exponentBits, values: { 'Số mũ thực': String(r.actualExponent) }, kind: 'fp-exponent' },
    { title: 'Đọc phần định trị', detail: f.hidden ? 'Khôi phục bit đầu theo phân loại số.' : 'Bit đầu được lưu tường minh.', bits: r.fractionBits, values: { 'Phần định trị': String(r.significand) }, kind: 'fp-fraction' },
    { title: 'Phân loại', detail: floatLabel(r.classification), values: { 'Mã HEX': r.hex } },
    { title: 'Dựng giá trị', detail: r.text, before: r.binary, bits: r.binary, values: { 'Kết quả': r.text }, kind: 'fp-assemble' },
  ];
}

export function floatLabel(value: string): string {
  const labels: Record<string,string> = {
    'Exact': 'Chính xác', 'Rounded': 'Đã làm tròn',
    'Negative Infinity': 'Vô cực âm', 'Positive Infinity': 'Vô cực dương',
    'Positive Zero': 'Số 0 dương', 'Negative Zero': 'Số 0 âm',
    'Normalized': 'Chuẩn hóa', 'Subnormal': 'Dưới chuẩn', 'Unnormalized · explicit': 'Chưa chuẩn hóa · tường minh',
    'Underflow → zero': 'Hụt miền → 0', 'Underflow · rounded subnormal': 'Hụt miền · làm tròn số dưới chuẩn',
    'Exact subnormal': 'Số dưới chuẩn chính xác', 'Underflow → min finite (no zero code)': 'Hụt miền → hữu hạn nhỏ nhất (không có mã 0)',
    'Overflow → Infinity': 'Overflow → Vô cực', 'Overflow → max finite': 'Overflow → Hữu hạn lớn nhất',
  };
  return labels[value] || value;
}
