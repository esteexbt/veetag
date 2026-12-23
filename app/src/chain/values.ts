// Plain values, written the way contracts read them.
import { Address, nativeToScVal, type xdr } from '@stellar/stellar-sdk';

export const bytes = (value: Uint8Array): xdr.ScVal => nativeToScVal(value, { type: 'bytes' });
export const whole = (value: bigint | number, type: 'u32' | 'u64'): xdr.ScVal => nativeToScVal(value, { type });
export const units = (value: bigint): xdr.ScVal => nativeToScVal(value, { type: 'i128' });
export const symbol = (value: string): xdr.ScVal => nativeToScVal(value, { type: 'symbol' });
export const person = (address: string): xdr.ScVal => Address.fromString(address).toScVal();
/** Several values as the bytes a contract checks a signature against. */
export const message = (...parts: xdr.ScVal[]): Uint8Array => nativeToScVal(parts).toXdr();
