import type { Dynasty } from '../../types';
export default function NarrativeIntro({ dynasty }: { dynasty: Dynasty }) {
  return (
    <blockquote className="wg-narrative">
      <strong>{dynasty.name} · {dynasty.period}</strong>
      <p>{dynasty.narrative}</p>
    </blockquote>
  );
}
