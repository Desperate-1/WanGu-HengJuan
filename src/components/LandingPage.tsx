// 首页开场（第二十六轮）：「三张纸」版式——底下整屏画面带不动，上下两张宣纸各携题字向上/下抽离。
// 构图：左上「万古」+ 右上 ETERNAL/SCROLL + 朱印「恒卷」压上纸；右下「恒卷」+ 左下诗行落款 + 提示压底纸。
// 纸色块自带羽化 mask，文字是纸色的兄弟节点——纸色渐隐而字完整，字脚/字头压在画面带上。
// 点击 / 空格 / 回车（window 级监听）触发 onStart；退场 0.95s 双纸同速抽离 + 0.3–0.9s 宣纸色白幕。
import { useCallback, useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { primeAudio } from '../services/audio';

// 素材挂点 A：古画已入库（1920×1080 webp）；改回 null 即退回暖调墨晕占位，不产生 404。
const PAINTING_SRC: string | null = '/assets/landing-painting.webp';

// 抽离缓动：与全站 var(--ease) 同族，无弹簧
const PAPER_EASE: [number, number, number, number] = [0.22, 0.61, 0.36, 1];
const PAPER_EXIT = { duration: 0.95, ease: PAPER_EASE };

export default function LandingPage({ onStart }: { onStart: () => void }) {
  const [leaving, setLeaving] = useState(false);
  const [paintingReady, setPaintingReady] = useState(false);
  const reducedMotion = useReducedMotion();

  const start = useCallback(() => {
    if (leaving) return;
    setLeaving(true);
    onStart();
  }, [leaving, onStart]);

  // 键盘走 window 级监听：.lp 不自动获焦，绑在自身上的 onKeyDown 收不到空格
  useEffect(() => {
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.repeat || (e.key !== ' ' && e.key !== 'Enter')) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      // 全局静音按钮的回车/空格不触发开场
      if (t && t.closest && t.closest('.wg-audio-toggle')) return;
      e.preventDefault();
      start();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [start]);

  // 音频预热：第一次 pointerdown/keydown 里同步建 AudioContext 并 resume（只绑一次）
  useEffect(() => {
    const prime = () => {
      primeAudio();
      window.removeEventListener('pointerdown', prime);
      window.removeEventListener('keydown', prime);
    };
    window.addEventListener('pointerdown', prime);
    window.addEventListener('keydown', prime);
    return () => {
      window.removeEventListener('pointerdown', prime);
      window.removeEventListener('keydown', prime);
    };
  }, []);

  const veilExit = reducedMotion
    ? { opacity: 1, transition: { duration: 0.3, ease: 'easeInOut' as const } }
    : { opacity: 1, transition: { delay: 0.3, duration: 0.6, ease: 'easeInOut' as const } };

  return (
    <motion.div
      className={`lp${PAINTING_SRC ? ' lp--painted' : ''}`}
      role="button"
      tabIndex={0}
      aria-label="点击任意处开始"
      onClick={start}
    >
      <h1 className="sr-only">万古恒卷</h1>

      {/* 底纸：整屏画面带，退场只轻微推近提亮，不参与位移 */}
      <motion.div
        className="lp-base"
        aria-hidden="true"
        initial={{ scale: 1, filter: 'brightness(1)' }}
        exit={{ scale: 1.03, filter: 'brightness(1.04)', transition: { duration: 0.5, ease: 'easeInOut' } }}
      >
        <div className="lp-base-fallback" />
        {PAINTING_SRC && (
          <img
            className={`lp-base-img${paintingReady ? ' is-ready' : ''}`}
            src={PAINTING_SRC}
            alt=""
            aria-hidden="true"
            draggable={false}
            loading="eager"
            decoding="async"
            onLoad={() => setPaintingReady(true)}
          />
        )}
        <div className="lp-base-scrim" />
      </motion.div>

      {/* 上纸片：纸色羽化在下缘，题字不被 mask 裁切，字脚伸进画面带 */}
      <motion.div className="lp-half lp-half--top" initial={{ y: 0 }} exit={{ y: '-100%', transition: PAPER_EXIT }}>
        <div className="lp-paper" aria-hidden="true">
          <span className="lp-ghost lp-ghost--top">万古恒卷 · 万古恒卷</span>
        </div>
        <h1 className="lp-title lp-title--top" aria-hidden="true">万古</h1>
        <p className="lp-latin" aria-hidden="true"><span>ETERNAL</span> <span>SCROLL</span></p>
        {/* 朱印：竖条白文「恒卷」——mask 把字与缺角挖空（纸色/余影透出），湍流位移做印泥边、颗粒做渗墨 */}
        <svg className="lp-seal" viewBox="0 0 36 54" aria-hidden="true">
          <defs>
            <filter id="sw" x="-10%" y="-10%" width="120%" height="120%">
              <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7" result="n" />
              <feDisplacementMap in="SourceGraphic" in2="n" scale="1.1" xChannelSelector="R" yChannelSelector="G" />
            </filter>
            <filter id="sg">
              <feTurbulence type="fractalNoise" baseFrequency="0.75" numOctaves="3" seed="3" result="g" />
              <feColorMatrix in="g" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -1.6 0 0 0 1.55" result="m" />
              <feComposite in="SourceGraphic" in2="m" operator="in" />
            </filter>
            <mask id="sm">
              <rect width="36" height="54" fill="#fff" />
              <text x="18" y="23" fill="#000" fontFamily="SiyinSong" fontSize="19" textAnchor="middle">恒</text>
              <text x="18" y="47" fill="#000" fontFamily="SiyinSong" fontSize="19" textAnchor="middle">卷</text>
              <path d="M0 0 L7 0 L0 6 Z" fill="#000" />
              <path d="M36 54 L29 54 L36 47 Z" fill="#000" />
            </mask>
          </defs>
          <g filter="url(#sw)">
            <rect className="lp-seal-ink" width="36" height="54" fill="var(--cinnabar)" mask="url(#sm)" filter="url(#sg)" opacity=".94" />
          </g>
        </svg>
      </motion.div>

      {/* 下纸片：纸色羽化在上缘，恒卷字头压在画面带上 */}
      <motion.div className="lp-half lp-half--bottom" initial={{ y: 0 }} exit={{ y: '100%', transition: PAPER_EXIT }}>
        <div className="lp-paper" aria-hidden="true">
          <span className="lp-ghost lp-ghost--bottom">一眼千年 器以载道</span>
        </div>
        <h1 className="lp-title lp-title--bottom" aria-hidden="true">恒卷</h1>
        <div className="lp-colophon">
          <p className="lp-verse"><i className="lp-dot" aria-hidden="true" /><i className="lp-ring" aria-hidden="true" />一眼千年，器以载道</p>
          <i className="lp-rule" aria-hidden="true" />
          <p className="lp-latin-sub" aria-hidden="true">WANGU HENGJUAN</p>
        </div>
        <p className="lp-hint">点击任意处开始</p>
      </motion.div>

      {/* 宣纸色白幕：盖住两张纸片收尾，与 StoryTransition 的宣纸底衔接无闪白 */}
      <motion.div className="lp-veil" aria-hidden="true" initial={{ opacity: 0 }} exit={veilExit} />
    </motion.div>
  );
}