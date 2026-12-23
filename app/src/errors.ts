// The two kinds of failure a page can explain. Everything else is a surprise.

/** A problem already in words for the person. */
export class Told extends Error {}

/** A contract said no. The number alone means nothing: each contract has its own list. */
export class Refused extends Error {
  readonly method: string;
  readonly code: number;
  constructor(method: string, code: number) {
    super(`${method} was refused with error ${code}`);
    this.method = method;
    this.code = code;
  }
}

/** Stellar only passes the number along. This adds which action it was an answer to. */
export function refusal(method: string, error: unknown): unknown {
  const code = /Contract, #(\d+)/.exec(String((error as Error)?.message ?? error))?.[1];
  return code ? new Refused(method, Number(code)) : error;
}
