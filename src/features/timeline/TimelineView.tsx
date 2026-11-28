import type { Dynasty, Artifact } from '../../types';
import { useProgressStore } from '../../stores/progressStore';
import { unlockedDynastyIds, isNodeComplete } from './unlockRules';

export default function TimelineView({ dynasties, artifacts }: { dynasties: Dynasty[]; artifacts: Artifact[] }) {
  const { viewed, useSuccess, currentDynastyId, currentArtifactId, selectDynasty, selectArtifact } = useProgressStore();
  const unlocked = unlockedDynastyIds(dynasties, artifacts, viewed, useSuccess);
  const sorted = [...dynasties].sort((a, b) => a.order - b.order);
  const nodeArts = artifacts.filter(a => a.dynastyId === currentDynastyId);
  return (
    <div className="wg-timeline">
      <ol className="wg-timeline__dynasties">
        {sorted.map(d => {
          const open = unlocked.includes(d.id);
          const done = isNodeComplete(d.id, artifacts, viewed, useSuccess);
          const active = currentDynastyId === d.id;
          return (
            <li key={d.id}>
              <button className={`wg-nav-btn${active ? ' is-active' : ''}`} disabled={!open}
                aria-current={active ? 'step' : undefined}
                onClick={() => selectDynasty(d.id)}>
                {open ? d.name : '[锁] ' + d.name}{done ? ' ✓' : ''}
              </button>
            </li>
          );
        })}
      </ol>
      {currentDynastyId && (
        <ul className="wg-timeline__artifacts">
          {nodeArts.map(a => (
            <li key={a.id}>
              <button className={`wg-chip${currentArtifactId === a.id ? ' is-active' : ''}`} onClick={() => selectArtifact(a.id)}
                aria-current={currentArtifactId === a.id ? 'true' : undefined}>
                {a.name}{viewed[a.id] ? <span className="wg-chip__note">（已浏览）</span> : null}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
