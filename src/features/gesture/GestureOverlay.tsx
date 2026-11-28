import { useEffect } from 'react';
import { useGesture } from './useGesture';

export default function GestureOverlay({ type, onSuccess }: { type: 'nod' | 'ok' | 'wave'; onSuccess: (method: 'gesture' | 'click') => void }) {
  const { videoRef, status, fallback } = useGesture(type, () => onSuccess('gesture'));
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.repeat) return; if (e.code === 'Space') { e.preventDefault(); onSuccess('click'); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onSuccess]);
  const hint = type === 'nod' ? '请点头激活（光线充足、距摄像头约半米）' : type === 'wave' ? '请挥手激活（手在镜头前横向挥过）' : '请做 OK 手势激活（光线充足、手部入镜）';
  return (
    // 右下角小型半透明圆角标签（见 .wg-gesture），不遮挡居中模型。
    <div className="wg-gesture">
      <video ref={videoRef} muted playsInline className="wg-gesture__video" style={{ display: status === 'running' ? 'block' : 'none' }} />
      <p>{status === 'running' ? hint : status === 'loading' ? '摄像头/模型加载中…' : '摄像头不可用，已降级'}</p>
      {(fallback || status !== 'running') && <button onClick={() => onSuccess('click')}>点击激活（空格等价）</button>}
    </div>
  );
}