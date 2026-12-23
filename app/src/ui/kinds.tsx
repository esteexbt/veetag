import {
  Backpack,
  Headphones,
  IdCard,
  KeyRound,
  Laptop,
  Luggage,
  Package,
  Smartphone,
  Umbrella,
  Wallet,
} from 'lucide-preact';
import { thin } from './icons.ts';

export const kinds = [
  { kind: 'bag', name: 'Bag', example: 'bag', Icon: Backpack },
  { kind: 'keys', name: 'Keys', example: 'keys', Icon: KeyRound },
  { kind: 'phone', name: 'Phone', example: 'phone', Icon: Smartphone },
  { kind: 'laptop', name: 'Laptop', example: 'laptop', Icon: Laptop },
  { kind: 'wallet', name: 'Wallet', example: 'wallet', Icon: Wallet },
  { kind: 'headphones', name: 'Headset', example: 'headset', Icon: Headphones },
  { kind: 'id', name: 'ID card', example: 'ID card', Icon: IdCard },
  { kind: 'other', name: 'Other', example: 'thing', Icon: Package },
];
export type Kind = (typeof kinds)[number];
/** No longer offered, but some tags already have them. */
const older = [
  { kind: 'luggage', name: 'Luggage', Icon: Luggage },
  { kind: 'umbrella', name: 'Umbrella', Icon: Umbrella },
];

export function KindIcon({ kind }: { kind: string }) {
  const { Icon } = [...kinds, ...older].find((k) => k.kind === kind) ?? kinds.at(-1)!;
  return <Icon {...thin} />;
}
