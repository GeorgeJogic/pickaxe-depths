import Decimal from 'break_infinity.js';

export type BigNumberSource = Decimal | number | string;

const SUFFIXES = [
  '',
  'K',
  'M',
  'B',
  'T',
  'Qa',
  'Qi',
  'Sx',
  'Sp',
  'Oc',
  'No',
  'Dc',
];

export class BigNumber {
  private readonly value: Decimal;

  constructor(source: BigNumberSource = 0) {
    if (source instanceof Decimal) {
      this.value = source;
    } else {
      this.value = new Decimal(source);
    }
  }

  static from(source: BigNumberSource | BigNumber): BigNumber {
    if (source instanceof BigNumber) {
      return source;
    }
    return new BigNumber(source);
  }

  static readonly ZERO = new BigNumber(0);
  static readonly ONE = new BigNumber(1);

  add(other: BigNumberSource | BigNumber): BigNumber {
    return new BigNumber(this.value.add(BigNumber.from(other).value));
  }

  sub(other: BigNumberSource | BigNumber): BigNumber {
    return new BigNumber(this.value.sub(BigNumber.from(other).value));
  }

  mul(other: BigNumberSource | BigNumber): BigNumber {
    return new BigNumber(this.value.mul(BigNumber.from(other).value));
  }

  div(other: BigNumberSource | BigNumber): BigNumber {
    return new BigNumber(this.value.div(BigNumber.from(other).value));
  }

  pow(exponent: number): BigNumber {
    return new BigNumber(this.value.pow(exponent));
  }

  floor(): BigNumber {
    return new BigNumber(this.value.floor());
  }

  ceil(): BigNumber {
    return new BigNumber(this.value.ceil());
  }

  max(other: BigNumberSource | BigNumber): BigNumber {
    return new BigNumber(Decimal.max(this.value, BigNumber.from(other).value));
  }

  min(other: BigNumberSource | BigNumber): BigNumber {
    return new BigNumber(Decimal.min(this.value, BigNumber.from(other).value));
  }

  gte(other: BigNumberSource | BigNumber): boolean {
    return this.value.gte(BigNumber.from(other).value);
  }

  gt(other: BigNumberSource | BigNumber): boolean {
    return this.value.gt(BigNumber.from(other).value);
  }

  lte(other: BigNumberSource | BigNumber): boolean {
    return this.value.lte(BigNumber.from(other).value);
  }

  lt(other: BigNumberSource | BigNumber): boolean {
    return this.value.lt(BigNumber.from(other).value);
  }

  eq(other: BigNumberSource | BigNumber): boolean {
    return this.value.eq(BigNumber.from(other).value);
  }

  toNumber(): number {
    return this.value.toNumber();
  }

  toJSON(): string {
    return this.value.toString();
  }

  toString(): string {
    return this.value.toString();
  }

  format(decimals = 2): string {
    if (this.value.lt(1000)) {
      const num = this.value.toNumber();
      return Number.isInteger(num) ? num.toString() : num.toFixed(decimals);
    }

    const exponent = this.value.e;
    const tier = Math.floor(exponent / 3);

    if (tier < SUFFIXES.length) {
      const scaled = this.value.div(Decimal.pow(10, tier * 3)).toNumber();
      return `${scaled.toFixed(decimals)}${SUFFIXES[tier]}`;
    }

    return `${this.value.m.toFixed(decimals)}e${exponent}`;
  }
}