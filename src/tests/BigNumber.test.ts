import { describe, expect, it } from 'vitest';
import { BigNumber } from '@core/BigNumber';

describe('BigNumber', () => {
  it('performs basic arithmetic accurately', () => {
    const a = new BigNumber(150);
    const b = new BigNumber(50);

    expect(a.add(b).toNumber()).toBe(200);
    expect(a.sub(b).toNumber()).toBe(100);
    expect(a.mul(2).toNumber()).toBe(300);
    expect(a.div(3).toNumber()).toBe(50);
    expect(new BigNumber(2).pow(10).toNumber()).toBe(1024);
  });

  it('supports comparisons and rounding', () => {
    const val = new BigNumber(12.6);
    expect(val.floor().toNumber()).toBe(12);
    expect(val.ceil().toNumber()).toBe(13);
    expect(val.gt(12)).toBe(true);
    expect(val.gte(12.6)).toBe(true);
    expect(val.lt(13)).toBe(true);
    expect(val.eq(12.6)).toBe(true);
  });

  it('formats small, suffixed, and scientific numbers', () => {
    expect(new BigNumber(42).format()).toBe('42');
    expect(new BigNumber(1500).format(2)).toBe('1.50K');
    expect(new BigNumber(2_500_000).format(1)).toBe('2.5M');
    expect(new BigNumber('1e50').format(2)).toBe('1.00e50');
  });
});
