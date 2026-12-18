import type { SpotType } from '../types';

/** One flat, line-style icon set for the whole app (24×24, 2px stroke, currentColor). */
const PATHS = {
  pin: (
    <>
      <path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21Z" />
      <circle cx="12" cy="9.5" r="2.5" />
    </>
  ),
  fish: (
    <>
      <path d="M3 12c3-4.5 7.5-6 11-4.6 2.2.9 3.8 2.6 4.8 4.6-1 2-2.6 3.7-4.8 4.6C10.5 18 6 16.5 3 12Z" />
      <path d="M18.8 12 22 8.5v7Z" />
      <circle cx="8" cy="11" r="0.6" fill="currentColor" />
    </>
  ),
  family: (
    <>
      <circle cx="9" cy="8" r="3" />
      <path d="M3.5 19.5c.6-3.3 2.8-5 5.5-5s4.9 1.7 5.5 5" />
      <circle cx="17" cy="9.5" r="2.3" />
      <path d="M15.6 14.7c.5-.1.9-.2 1.4-.2 2.1 0 3.7 1.3 4.2 4" />
    </>
  ),
  chart: (
    <>
      <path d="M4 20h16" />
      <path d="M7 16v-5M12 16V6M17 16v-8" />
    </>
  ),
  book: (
    <>
      <path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5Z" />
      <path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H19v-3" />
      <path d="M9 7.5h6" />
    </>
  ),
  pier: (
    <>
      <path d="M3 9h18" />
      <path d="M6 9v8M12 9v8M18 9v8" />
      <path d="M2.5 19.5c1.5 0 1.5-1 3-1s1.5 1 3 1 1.5-1 3-1 1.5 1 3 1 1.5-1 3-1 1.5 1 3 1" />
    </>
  ),
  beach: (
    <>
      <circle cx="16.5" cy="7" r="3" />
      <path d="M2.5 15.5c1.5 0 1.5-1 3-1s1.5 1 3 1 1.5-1 3-1 1.5 1 3 1 1.5-1 3-1 1.5 1 3 1" />
      <path d="M2.5 19.5c1.5 0 1.5-1 3-1s1.5 1 3 1 1.5-1 3-1 1.5 1 3 1 1.5-1 3-1 1.5 1 3 1" />
    </>
  ),
  river: (
    <>
      <path d="M3 20 8.5 10l3.5 5 2.5-3.5L21 20Z" />
      <path d="M8 20c1.5-2 4.5-2 5.5-4" />
    </>
  ),
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 24, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      focusable="false"
    >
      {PATHS[name]}
    </svg>
  );
}

/** Spot type as a coloured tile with a line icon. */
export function SpotIcon({ type, size = 'md' }: { type: SpotType | null | undefined; size?: 'sm' | 'md' }) {
  const t = type ?? 'pier';
  return (
    <span className={`spot-tile ${t} ${size}`} aria-hidden>
      <Icon name={t} size={size === 'sm' ? 16 : 22} />
    </span>
  );
}
