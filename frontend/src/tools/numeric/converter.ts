import type { Base, Rational, Step } from './types';
import { integer } from './validation';
export function gcd(a: bigint, b: bigint): bigint { a = a < 0n ? -a : a; while (b) [a, b] = [b, a % b]; return a || 1n; }
export function rational(n: bigint, d = 1n, negativeZero = false): Rational { if (!d) throw new Error('Mẫu số bằng 0.'); if (d < 0n) { n = -n; d = -d; } const g = gcd(n, d); return { n: n / g, d: d / g, negativeZero: n === 0n && negativeZero }; }
export function parseNumber(input: string, base: Base): Rational {
  let s = input.trim().replace(/[ _]/g, '');
  if (!s || s.length > 4096) throw new Error('Nhập từ 1 đến 4096 ký tự.');
  let exponent = 0;
  if (base === 10 && /e/i.test(s)) { const m = /^([+-]?(?:\d+(?:\.\d*)?|\.\d+))[eE]([+-]?\d+)$/.exec(s); if (!m) throw new Error('Số khoa học không hợp lệ.'); exponent = Number(m[2]); if (!Number.isInteger(exponent) || Math.abs(exponent) > 4096) throw new Error('Số mũ thập phân tối đa ±4096.'); s = m[1]; }
  const negative = s.startsWith('-'); s = s.replace(/^[+-]/, '');
  const p = /^0([box])/i.exec(s); if (p) { const expected = { b: 2, o: 8, x: 16 }[p[1].toLowerCase()]; if (base !== expected) throw new Error('Tiền tố không khớp cơ số.'); s = s.slice(2); }
  if (!s || s === '.' || s.split('.').length > 2) throw new Error('Dùng một dấu chấm để ngăn phần lẻ.');
  if (/[+-]/.test(s)) throw new Error('Chỉ được có một dấu ở đầu số.');
  const [whole, frac = ''] = s.split('.');
  const n = integer((whole || '0') + frac, base), d = BigInt(base) ** BigInt(frac.length);
  return rational((negative ? -n : n) * (exponent > 0 ? 10n ** BigInt(exponent) : 1n), d * (exponent < 0 ? 10n ** BigInt(-exponent) : 1n), negative && n === 0n);
}
export function formatNumber(v: Rational, base: Base, precision = 16): { text: string; approximate: boolean } {
  if (!Number.isInteger(precision) || precision < 0 || precision > 128) throw new Error('Số chữ số phần lẻ từ 0 đến 128.');
  const n = v.n < 0n ? -v.n : v.n; let remainder = n % v.d;
  const whole = (n / v.d).toString(base).toUpperCase(); let fraction = '';
  for (let i = 0; i < precision && remainder; i++) { remainder *= BigInt(base); fraction += (remainder / v.d).toString(base).toUpperCase(); remainder %= v.d; }
  return { text: `${v.n < 0n || v.negativeZero ? '-' : ''}${whole}${fraction ? '.' + fraction : ''}`, approximate: remainder !== 0n };
}
export function groupNumber(text: string, base: Base) { const [a, b] = text.split('.'); const size = base === 10 || base === 8 ? 3 : 4; return a.replace(new RegExp(`\\B(?=(.{${size}})+(?![\\s\\S]))`, 'g'), ' ') + (b ? '.' + (b.match(new RegExp(`.{1,${size}}`, 'g')) || []).join(' ') : ''); }
export function conversionSteps(input: string, from: Base, to: Base, precision: number): Step[] {
  const value = parseNumber(input, from), result: Step[] = [];
  if (from === 2 && (to === 8 || to === 16)) {
    const raw = formatNumber(value, 2, 128).text.replace('-', ''); const [w, f = ''] = raw.split('.'); const k = to === 8 ? 3 : 4;
    const left = w.padStart(Math.ceil(w.length / k) * k, '0').match(new RegExp(`.{${k}}`, 'g')) || [];
    const right = f.padEnd(Math.ceil(f.length / k) * k, '0').match(new RegExp(`.{${k}}`, 'g')) || [];
    for (const [side, groups] of [['Nguyên', left], ['Lẻ', right]] as const) groups.slice(0, 128).forEach(g => result.push({ title: `${g} → ${parseInt(g, 2).toString(to).toUpperCase()}`, detail: `${side} · nhóm ${k} bit từ dấu chấm ra ngoài`, bits: g, kind: 'group' }));
  } else if (to === 10 && from !== 10) {
    const raw = input.replace(/^[+-]/, '').replace(/^0[box]/i, '').replace(/[ _]/g, ''); const [w, f = ''] = raw.toUpperCase().split('.');
    (w + f).split('').slice(0, 128).forEach((c, i) => { const power = w.length - 1 - i; result.push({ title: `${c} × ${from}^${power}`, detail: `${parseInt(c, 16)} × ${power >= 0 ? (BigInt(from) ** BigInt(power)).toString() : `1/${BigInt(from) ** BigInt(-power)}`}`, kind: 'weight' }); });
  } else {
    let w = (value.n < 0n ? -value.n : value.n) / value.d; let r = (value.n < 0n ? -value.n : value.n) % value.d;
    do { result.push({ title: `${w} ÷ ${to} = ${w / BigInt(to)}`, before: w.toString(), values: { 'Thương': (w / BigInt(to)).toString(), 'Số dư': (w % BigInt(to)).toString(to).toUpperCase() }, detail: `Dư ${(w % BigInt(to)).toString(to).toUpperCase()} · đọc các số dư từ dưới lên`, kind: 'divide' }); w /= BigInt(to); } while (w && result.length < 128);
    for (let i = 0; i < precision && r && i < 128; i++) { const before = r; r *= BigInt(to); result.push({ title: `(${before}/${value.d}) × ${to}`, before: `${before}/${value.d}`, values: { 'Chữ số': (r / value.d).toString(to).toUpperCase(), 'Phần dư': `${r % value.d}/${value.d}` }, detail: `Lấy chữ số ${(r / value.d).toString(to).toUpperCase()} · phần lẻ còn ${r % value.d}/${value.d}`, kind: 'fraction' }); r %= value.d; }
  }
  if (value.n < 0n) result.unshift({ title: '− · tách dấu', detail: 'Chuyển trị tuyệt đối rồi đặt dấu âm trước kết quả.' });
  result.push({ title: `${formatNumber(value, to, precision).approximate ? '≈ ' : '= '}${formatNumber(value, to, precision).text}`, detail: `Kết quả cơ số ${to}. Tối đa 128 bước chi tiết; giới hạn là số chữ số phần lẻ (cắt cụt).` }); return result;
}
