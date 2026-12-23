import { Backpack, Headphones, IdCard, KeyRound, Laptop, Luggage, Package, Smartphone, Umbrella, Wallet } from 'lucide-preact';

export const kinds = [
  { kind: 'bag', name: 'Bag', Icon: Backpack },
  { kind: 'keys', name: 'Keys', Icon: KeyRound },
  { kind: 'phone', name: 'Phone', Icon: Smartphone },
  { kind: 'laptop', name: 'Laptop', Icon: Laptop },
  { kind: 'wallet', name: 'Wallet', Icon: Wallet },
  { kind: 'id', name: 'ID card', Icon: IdCard },
  { kind: 'headphones', name: 'Headphones', Icon: Headphones },
  { kind: 'luggage', name: 'Luggage', Icon: Luggage },
  { kind: 'umbrella', name: 'Umbrella', Icon: Umbrella },
  { kind: 'other', name: 'Other', Icon: Package },
];

export function KindIcon({ kind }: { kind: string }) {
  const { Icon } = kinds.find((k) => k.kind === kind) ?? kinds[kinds.length - 1];
  return <Icon size={20} strokeWidth={1.6} />;
}
