/** The pin: a tag shaped like a V, with its hole. */
export function Pin({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <path fill="currentColor" fillRule="evenodd" d="M50 89a14 14 0 0 1-12.4-7.5L13.5 37.1A14 14 0 0 1 18 19.500Q50-1 82 19.500a14 14 0 0 1 4.500 17.600L62.400 81.500A14 14 0 0 1 50 89ZM50 48.500a11.500 11.500 0 1 0 0-23 11.500 11.500 0 0 0 0 23Z" />
    </svg>
  );
}

export const Logo = () => (
  <span className="word"><Pin /> veetag</span>
);
