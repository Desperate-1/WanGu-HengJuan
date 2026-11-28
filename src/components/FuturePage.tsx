// 「未来」占位舞台：明清卷已是长卷尽头，右下角按钮把 stage 拨到这里。
// 任务书要求暂时空白占位——只留宣纸底、一行宋体题辞与一枚归卷按钮，不做任何展陈内容。
// 占位不等于死路：归卷按钮把 stage 拨回 selector，来去同一条路（与展馆「返」字印同一语义）。
// 「封卷 · 重开」两段式确认（3s 内再点才清空），不弹窗；左下角「阅卷」进独立阅卷页。
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import OpenScrollButton from './OpenScrollButton';

const FADE = { duration: 0.7, ease: 'easeInOut' as const };

export default function FuturePage({ onBack, onReset, onOpenScroll }: {
  onBack: () => void;
  onReset: () => void;
  onOpenScroll: () => void;
}) {
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 3000);
    return () => clearTimeout(t);
  }, [armed]);

  const handleReset = () => {
    if (!armed) { setArmed(true); return; }
    setArmed(false);
    onReset();
  };

  return (
    <motion.div
      className="fp"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={FADE}
      data-stage="future"
      aria-label="未来之卷：待展"
    >
      <p className="fp-brand">万古恒卷</p>
      <div className="fp-center">
        <p className="fp-title">卷终</p>
        <p className="fp-sub">未来之卷 · 待展</p>
      </div>
      <button type="button" className="fp-back" onClick={onBack} aria-label="归卷：回到朝代长卷">
        归卷
      </button>
      <button
        type="button"
        className="sc-reset"
        data-armed={armed ? '1' : undefined}
        onClick={handleReset}
        aria-label={armed ? '再点一次，清空全卷' : '封卷 · 重开：清空收集进度'}
      >
        {armed ? '再点一次，清空全卷' : '封卷 · 重开'}
      </button>
      <OpenScrollButton onClick={onOpenScroll} />
    </motion.div>
  );
}