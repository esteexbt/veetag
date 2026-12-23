// JSON that can also hold money, which is a bigint.

export const write = (value: unknown) => JSON.stringify(value, (_, v) => (typeof v === 'bigint' ? { $n: `${v}` } : v));
export const unwrite = (saved: string) =>
  JSON.parse(saved, (_, v) => (v && typeof v === 'object' && '$n' in v ? BigInt(v.$n) : v));
export const same = (a: unknown, b: unknown) => write(a) === write(b);
