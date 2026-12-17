import type { ReactNode } from 'react';
import type { SpotType } from '../types';
import { rating } from '../lib/biteScore';

export const SPOT_ICON: Record<SpotType, string> = { pier: '🌉', beach: '🏖️', river: '🏞️' };

export function ScoreBadge({ score, large }: { score: number; large?: boolean }) {
  const r = rating(score);
  return (
    <span className={`score-badge tone-${r.tone}${large ? ' large' : ''}`} aria-label={`Bite score ${score} out of 100, ${r.label}`}>
      <strong>{score}</strong>
      <span>{r.label}</span>
    </span>
  );
}

export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a className="back-link" href={href}>
      ← {children}
    </a>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}
