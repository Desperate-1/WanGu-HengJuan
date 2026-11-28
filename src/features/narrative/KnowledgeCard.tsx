import type { InfoCard } from '../../types';
export default function KnowledgeCard({ card, name }: { card: InfoCard; name: string }) {
  return (
    <aside className="wg-card">
      <h2>{name}</h2>
      <dl>
        <dt>朝代</dt><dd>{card.dynasty}</dd>
        {card.excavated && (<><dt>出土</dt><dd>{card.excavated}</dd></>)}
        <dt>用途</dt><dd>{card.usage}</dd>
        <dt>工艺</dt><dd>{card.craft}</dd>
        <dt>故事</dt><dd>{card.story}</dd>
      </dl>
    </aside>
  );
}
